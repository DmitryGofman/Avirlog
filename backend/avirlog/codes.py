import hashlib
import hmac
import secrets
from datetime import timedelta

from pymongo import ReturnDocument

from .deps import Ctx
from .util import utcnow_naive

CODE_TTL = timedelta(minutes=15)
MAX_ATTEMPTS = 5


def _digest(ctx: Ctx, purpose: str, email: str, code: str) -> str:
    # Keyed, so a leaked collection can't be brute-forced offline without the secret.
    return hmac.new(ctx.cfg.jwt_secret.encode(), f"{purpose}:{email}:{code}".encode(), hashlib.sha256).hexdigest()


async def issue_code(ctx: Ctx, user_id: str, email: str, purpose: str) -> str:
    """Create a 6-digit code, replacing any earlier one for the same email and purpose."""
    code = f"{secrets.randbelow(10**6):06d}"
    await ctx.db.auth_codes.replace_one(
        {"email": email, "purpose": purpose},
        {
            "email": email,
            "purpose": purpose,
            "user_id": user_id,
            "code_hash": _digest(ctx, purpose, email, code),
            "attempts": 0,
            "expires_at": utcnow_naive() + CODE_TTL,
        },
        upsert=True,
    )
    return code


async def consume_code(ctx: Ctx, email: str, purpose: str, code: str) -> bool:
    """True if the code is right, unexpired and unused; it is spent on success."""
    # Count the attempt before comparing so concurrent guesses can't exceed the cap.
    doc = await ctx.db.auth_codes.find_one_and_update(
        {"email": email, "purpose": purpose, "expires_at": {"$gt": utcnow_naive()}, "attempts": {"$lt": MAX_ATTEMPTS}},
        {"$inc": {"attempts": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if not doc or not hmac.compare_digest(doc["code_hash"], _digest(ctx, purpose, email, code)):
        return False
    # The delete is the single-use gate: of two concurrent correct submissions only one deletes.
    return (await ctx.db.auth_codes.delete_one({"_id": doc["_id"]})).deleted_count == 1
