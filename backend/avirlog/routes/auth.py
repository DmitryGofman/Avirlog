import uuid
from datetime import timedelta
from typing import Optional

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pymongo.errors import DuplicateKeyError

from .. import mailer
from ..codes import consume_code, issue_code
from ..deps import Ctx, Principal, authenticate, current_user, get_ctx, public_user
from ..models import (
    ChangePasswordIn, CodeIn, EmailIn, LoginIn, LogoutIn, RefreshIn, RegisterIn, ResetIn, SessionIn,
)
from ..ratelimit import rate_limit
from ..security import (
    hash_password, hash_token, make_access_token, revoke_sessions, rotate_refresh, start_session, verify_password,
)
from ..usersettings import ensure_settings
from ..util import iso_now, now_utc

router = APIRouter(prefix="/auth")

EMERGENT_SESSION_API = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"
INVALID_CODE = HTTPException(status_code=400, detail="Invalid or expired code")


async def _auth_response(ctx: Ctx, user: dict) -> dict:
    tokens = await start_session(ctx, user["id"])
    # "token" duplicates access_token for clients that predate refresh tokens.
    return {**tokens, "token": tokens["access_token"], "user": public_user(user)}


async def _send_code(ctx: Ctx, tasks: BackgroundTasks, user: dict, purpose: str) -> None:
    code = await issue_code(ctx, user["id"], user["email"], purpose)
    # Sent after the response so the reply time doesn't depend on the mail backend.
    tasks.add_task(mailer.send_code, ctx.cfg, user["email"], purpose, code)


@router.post("/register")
async def register(body: RegisterIn, request: Request, tasks: BackgroundTasks, ctx: Ctx = Depends(get_ctx)):
    await rate_limit(ctx, request, "register", body.email)
    if await ctx.db.users.find_one({"email": body.email}, {"_id": 1}):
        raise HTTPException(status_code=400, detail="Email already registered")
    user = {
        "id": f"user_{uuid.uuid4().hex[:12]}",
        "email": body.email,
        "name": (body.name or "").strip() or None,
        "picture": None,
        "auth_provider": "password",
        "password_hash": await hash_password(ctx, body.password),
        "email_verified": False,
        "created_at": iso_now(),
    }
    try:
        await ctx.db.users.insert_one({**user})
    except DuplicateKeyError:
        raise HTTPException(status_code=400, detail="Email already registered")
    await ensure_settings(ctx, user["id"])
    await _send_code(ctx, tasks, user, "verify")
    return await _auth_response(ctx, user)


@router.post("/login")
async def login(body: LoginIn, request: Request, ctx: Ctx = Depends(get_ctx)):
    await rate_limit(ctx, request, "login", body.email)
    user = await ctx.db.users.find_one({"email": body.email}, {"_id": 0})
    stored = (user or {}).get("password_hash")
    # Always run one bcrypt verify so unknown emails cost the same as wrong passwords.
    ok = await verify_password(ctx, body.password, stored or ctx.dummy_hash)
    if not (user and stored and ok):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    return await _auth_response(ctx, user)


@router.post("/refresh")
async def refresh(body: RefreshIn, request: Request, ctx: Ctx = Depends(get_ctx)):
    await rate_limit(ctx, request, "refresh")
    presented = hash_token(body.refresh_token)
    rotated = await rotate_refresh(ctx, {"refresh_hash": presented}, presented_hash=presented)
    if rotated is None:
        # An old token that was already rotated away: someone is replaying a
        # copy, so burn the whole session and make everyone sign in again.
        await ctx.db.sessions.update_one({"previous_hashes": presented}, {"$set": {"revoked": True}})
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    session, new_refresh = rotated
    if not await ctx.db.users.find_one({"id": session["user_id"]}, {"_id": 1}):
        await ctx.db.sessions.update_one({"id": session["id"]}, {"$set": {"revoked": True}})
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    return {
        "access_token": make_access_token(ctx, session["user_id"], session["id"]),
        "refresh_token": new_refresh,
    }


@router.post("/logout")
async def logout(body: Optional[LogoutIn] = None, principal: Principal = Depends(authenticate), ctx: Ctx = Depends(get_ctx)):
    match = [{"id": principal.sid}]
    if body and body.refresh_token:
        match.append({"refresh_hash": hash_token(body.refresh_token)})
    await ctx.db.sessions.update_many(
        {"user_id": principal.user["id"], "$or": match}, {"$set": {"revoked": True}}
    )
    return {"ok": True}


@router.post("/logout-all")
async def logout_all(user: dict = Depends(current_user), ctx: Ctx = Depends(get_ctx)):
    await revoke_sessions(ctx, user["id"])
    return {"ok": True}


@router.post("/forgot")
async def forgot(body: EmailIn, request: Request, tasks: BackgroundTasks, ctx: Ctx = Depends(get_ctx)):
    await rate_limit(ctx, request, "forgot", body.email)
    user = await ctx.db.users.find_one({"email": body.email}, {"_id": 0})
    if user:
        await _send_code(ctx, tasks, user, "reset")
    # Same answer either way so the endpoint can't be used to find accounts.
    return {"ok": True}


@router.post("/reset")
async def reset(body: ResetIn, request: Request, ctx: Ctx = Depends(get_ctx)):
    await rate_limit(ctx, request, "reset", body.email)
    if not await consume_code(ctx, body.email, "reset", body.code):
        raise INVALID_CODE
    user = await ctx.db.users.find_one({"email": body.email}, {"_id": 0})
    if not user:
        raise INVALID_CODE
    await ctx.db.users.update_one(
        {"id": user["id"]}, {"$set": {"password_hash": await hash_password(ctx, body.password)}}
    )
    await revoke_sessions(ctx, user["id"])
    return {"ok": True}


@router.post("/verify")
async def verify(body: CodeIn, request: Request, user: dict = Depends(current_user), ctx: Ctx = Depends(get_ctx)):
    await rate_limit(ctx, request, "verify", user["id"])
    if not user.get("email_verified"):
        if not await consume_code(ctx, user["email"], "verify", body.code):
            raise INVALID_CODE
        await ctx.db.users.update_one({"id": user["id"]}, {"$set": {"email_verified": True}})
        user["email_verified"] = True
    return {"user": public_user(user)}


@router.post("/verify/resend")
async def verify_resend(
    request: Request, tasks: BackgroundTasks, user: dict = Depends(current_user), ctx: Ctx = Depends(get_ctx)
):
    await rate_limit(ctx, request, "resend", user["id"])
    if not user.get("email_verified"):
        await _send_code(ctx, tasks, user, "verify")
    return {"ok": True}


@router.post("/change-password")
async def change_password(
    body: ChangePasswordIn, principal: Principal = Depends(authenticate), ctx: Ctx = Depends(get_ctx)
):
    user = principal.user
    stored = user.get("password_hash")
    if not principal.sid or not stored:
        raise HTTPException(status_code=400, detail="This account has no password to change")
    if not await verify_password(ctx, body.current_password, stored):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    await ctx.db.users.update_one(
        {"id": user["id"]}, {"$set": {"password_hash": await hash_password(ctx, body.new_password)}}
    )
    await revoke_sessions(ctx, user["id"], except_sid=principal.sid)
    # The caller keeps its session but gets a fresh refresh token, so any copy
    # of the old one stops working too.
    _, new_refresh = await rotate_refresh(ctx, {"id": principal.sid})
    return {"access_token": make_access_token(ctx, user["id"], principal.sid), "refresh_token": new_refresh}


@router.post("/session")
async def google_session(body: SessionIn, ctx: Ctx = Depends(get_ctx)):
    if not ctx.cfg.google_enabled:
        raise HTTPException(status_code=503, detail="Google sign-in is not configured")
    async with httpx.AsyncClient(timeout=15) as http:
        resp = await http.get(EMERGENT_SESSION_API, headers={"X-Session-ID": body.session_id})
    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid session")
    data = resp.json()
    email = data["email"].lower()

    user = await ctx.db.users.find_one({"email": email}, {"_id": 0})
    if not user:
        user = {
            "id": f"user_{uuid.uuid4().hex[:12]}",
            "email": email,
            "name": data.get("name"),
            "picture": data.get("picture"),
            "auth_provider": "google",
            "email_verified": True,
            "created_at": iso_now(),
        }
        await ctx.db.users.insert_one({**user})
        await ensure_settings(ctx, user["id"])
    else:
        updates = {}
        if data.get("name") and not user.get("name"):
            updates["name"] = data["name"]
        if data.get("picture") and not user.get("picture"):
            updates["picture"] = data["picture"]
        if updates:
            await ctx.db.users.update_one({"id": user["id"]}, {"$set": updates})
            user.update(updates)

    session_token = data["session_token"]
    await ctx.db.user_sessions.insert_one({
        "session_token": session_token,
        "user_id": user["id"],
        "created_at": iso_now(),
        "expires_at": (now_utc() + timedelta(days=7)).isoformat(),
    })
    return {"session_token": session_token, "user": public_user(user)}


@router.get("/me")
async def me(user: dict = Depends(current_user)):
    return public_user(user)


@router.delete("/account")
async def delete_account(user: dict = Depends(current_user), ctx: Ctx = Depends(get_ctx)):
    uid = user["id"]
    for collection in ("breath_logs", "user_settings", "sessions", "user_sessions", "auth_codes", "consent_events"):
        await ctx.db[collection].delete_many({"user_id": uid})
    await ctx.db.users.delete_one({"id": uid})
    return {"ok": True}
