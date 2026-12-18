from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Optional

import jwt
from fastapi import Depends, Header, HTTPException, Request
from passlib.context import CryptContext

from .config import Settings
from .util import utcnow_naive

JWT_ALG = "HS256"


@dataclass
class Ctx:
    db: Any
    cfg: Settings
    pwd: CryptContext
    dummy_hash: str  # verified against when the email is unknown, so timing doesn't reveal it


@dataclass
class Principal:
    user: dict
    sid: Optional[str]  # None for legacy Google session tokens


def get_ctx(request: Request) -> Ctx:
    return request.app.state.ctx


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def public_user(doc: dict) -> dict:
    return {
        "id": doc["id"],
        "email": doc["email"],
        "name": doc.get("name"),
        "picture": doc.get("picture"),
        "auth_provider": doc.get("auth_provider", "password"),
        "email_verified": bool(doc.get("email_verified", False)),
        "created_at": doc.get("created_at"),
    }


async def _google_session_user(ctx: Ctx, token: str) -> Optional[dict]:
    sess = await ctx.db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not sess:
        return None
    exp = sess.get("expires_at")
    if isinstance(exp, str):
        exp = datetime.fromisoformat(exp)
    if exp is None or (exp.replace(tzinfo=timezone.utc) if exp.tzinfo is None else exp) <= datetime.now(timezone.utc):
        return None
    return await ctx.db.users.find_one({"id": sess["user_id"]}, {"_id": 0})


async def authenticate(request: Request, authorization: Optional[str] = Header(default=None)) -> Principal:
    ctx = get_ctx(request)
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    token = authorization.split(" ", 1)[1].strip()
    invalid = HTTPException(status_code=401, detail="Invalid or expired token")

    try:
        payload = jwt.decode(token, ctx.cfg.jwt_secret, algorithms=[JWT_ALG], options={"require": ["sub", "sid", "exp"]})
    except jwt.PyJWTError:
        payload = None

    if payload is None:
        if ctx.cfg.google_enabled:
            user = await _google_session_user(ctx, token)
            if user:
                return Principal(user, None)
        raise invalid

    # A signed token is only good while its session is live: logout, password
    # reset and reuse detection all work by revoking the session row.
    session = await ctx.db.sessions.find_one({
        "id": payload["sid"], "user_id": payload["sub"], "revoked": False, "expires_at": {"$gt": utcnow_naive()},
    })
    user = session and await ctx.db.users.find_one({"id": payload["sub"]}, {"_id": 0})
    if not user:
        raise invalid
    return Principal(user, payload["sid"])


async def current_user(principal: Principal = Depends(authenticate)) -> dict:
    return principal.user
