import hashlib
from datetime import timedelta

from fastapi import HTTPException, Request

from .deps import Ctx, client_ip
from .util import utcnow_naive

# Rows only need to outlive the longest sensible window; the query itself uses
# the configured window, so changing it never needs an index rebuild.
ROW_TTL_SECONDS = 86400


async def rate_limit(ctx: Ctx, request: Request, bucket: str, identity: str = "") -> None:
    """Sliding-window limit per client IP and, when given, per identity (email or user id).

    Every attempt is recorded in Mongo so the count survives restarts and is
    shared by all instances. Over the limit raises 429.
    """
    cfg = ctx.cfg
    if not cfg.rate_limit_enabled:
        return
    now = utcnow_naive()
    cutoff = now - timedelta(seconds=cfg.rate_limit_window_seconds)
    checks = [(f"{bucket}:ip:{client_ip(request)}", cfg.rate_limit_per_ip)]
    if identity:
        checks.append((f"{bucket}:id:{hashlib.sha256(identity.encode()).hexdigest()[:16]}", cfg.rate_limit_per_email))
    for key, limit in checks:
        await ctx.db.rate_limits.insert_one({"key": key, "at": now})
        if await ctx.db.rate_limits.count_documents({"key": key, "at": {"$gt": cutoff}}) > limit:
            raise HTTPException(
                status_code=429,
                detail="Too many attempts. Try again later.",
                headers={"Retry-After": str(cfg.rate_limit_window_seconds)},
            )
