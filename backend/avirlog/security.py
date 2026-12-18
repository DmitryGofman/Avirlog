import asyncio
import hashlib
import secrets
import uuid
from datetime import timedelta
from typing import Optional

import jwt
from pymongo import ReturnDocument

from .deps import JWT_ALG, Ctx
from .util import now_utc, utcnow_naive


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def hash_password(ctx: Ctx, password: str) -> str:
    # bcrypt is deliberately slow; keep it off the event loop.
    return await asyncio.to_thread(ctx.pwd.hash, password)


async def verify_password(ctx: Ctx, password: str, password_hash: str) -> bool:
    return await asyncio.to_thread(ctx.pwd.verify, password, password_hash)


def make_access_token(ctx: Ctx, user_id: str, sid: str) -> str:
    now = now_utc()
    payload = {
        "sub": user_id,
        "sid": sid,
        "iat": now,
        "exp": now + timedelta(minutes=ctx.cfg.access_ttl_minutes),
    }
    return jwt.encode(payload, ctx.cfg.jwt_secret, algorithm=JWT_ALG)


def _new_refresh_token() -> str:
    return secrets.token_urlsafe(48)


def _refresh_expiry(ctx: Ctx):
    return utcnow_naive() + timedelta(days=ctx.cfg.refresh_ttl_days)


async def start_session(ctx: Ctx, user_id: str) -> dict:
    sid = uuid.uuid4().hex
    refresh = _new_refresh_token()
    await ctx.db.sessions.insert_one({
        "id": sid,
        "user_id": user_id,
        "refresh_hash": hash_token(refresh),
        # Hashes of already-used refresh tokens: seeing one again means a
        # stolen copy is being replayed.
        "previous_hashes": [],
        "revoked": False,
        "created_at": utcnow_naive(),
        "expires_at": _refresh_expiry(ctx),
    })
    return {"access_token": make_access_token(ctx, user_id, sid), "refresh_token": refresh}


async def rotate_refresh(ctx: Ctx, session_filter: dict, presented_hash: Optional[str] = None) -> Optional[tuple]:
    """Give the one live session matching the filter a fresh refresh token.

    Returns (session, new_refresh_token), or None if no live session matched.
    When the caller presents the old token's hash it goes into previous_hashes
    in the same atomic update, so of two concurrent refreshes with the same
    token exactly one wins and the other is seen as reuse.
    """
    new_refresh = _new_refresh_token()
    update = {"$set": {"refresh_hash": hash_token(new_refresh), "expires_at": _refresh_expiry(ctx)}}
    if presented_hash:
        update["$push"] = {"previous_hashes": {"$each": [presented_hash], "$slice": -20}}
    session = await ctx.db.sessions.find_one_and_update(
        {**session_filter, "revoked": False, "expires_at": {"$gt": utcnow_naive()}},
        update,
        return_document=ReturnDocument.AFTER,
    )
    return (session, new_refresh) if session else None


async def revoke_sessions(ctx: Ctx, user_id: str, except_sid: Optional[str] = None) -> None:
    flt = {"user_id": user_id}
    if except_sid:
        flt["id"] = {"$ne": except_sid}
    await ctx.db.sessions.update_many(flt, {"$set": {"revoked": True}})
