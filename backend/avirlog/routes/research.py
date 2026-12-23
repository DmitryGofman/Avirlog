import csv
import hashlib
import hmac
import io
import json
from typing import AsyncIterator, Literal, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.responses import StreamingResponse

from ..config import CONSENT_VERSION
from ..deps import Ctx, client_ip, current_user, get_ctx
from ..models import LocalDate
from ..util import iso_now

router = APIRouter(prefix="/research")

# The only log fields that ever leave the system. No email, name, user id,
# note or tags: add a column here only after thinking about re-identification.
LOG_COLUMNS = (
    "nostril_state", "blend", "left_open", "right_open", "mood_score", "energy_score", "focus_score",
    "local_date", "local_hour", "tz_offset_minutes", "created_at",
)
COLUMNS = ("participant_id",) + LOG_COLUMNS

DICTIONARY = {
    "participant_id": "First 16 hex chars of HMAC-SHA256(server secret, user id). Stable per person, not reversible without the secret.",
    "nostril_state": "Dominant nostril logged: left, right or both.",
    "blend": "Right nostril's share of airflow, 0-100 (0 = all left). Empty for simple taps.",
    "left_open": "How open the left nostril felt, 0-100. Empty unless logged with the breath pad.",
    "right_open": "How open the right nostril felt, 0-100. Empty unless logged with the breath pad.",
    "mood_score": "Self-rated mood, 1-10. Empty if not given.",
    "energy_score": "Self-rated energy, 1-10. Empty if not given.",
    "focus_score": "Self-rated focus, 1-10. Empty if not given.",
    "local_date": "Calendar date in the participant's timezone, YYYY-MM-DD.",
    "local_hour": "Hour of day in the participant's timezone, 0-23.",
    "tz_offset_minutes": "Minutes east of UTC when the entry was made. Empty for older entries.",
    "created_at": "UTC timestamp (ISO 8601) when the entry was recorded.",
}

KEY_HEADER = "X-Research-Key"


async def researcher_key(request: Request, x_research_key: Optional[str] = Header(default=None)) -> str:
    """Authorize a researcher; returns a fingerprint of the key for the access log."""
    cfg = get_ctx(request).cfg
    if not cfg.research_enabled or not cfg.research_api_keys or not cfg.research_pepper:
        raise HTTPException(status_code=503, detail="Research access is not configured")
    if not x_research_key:
        raise HTTPException(status_code=401, detail="Missing research key")
    presented = x_research_key.encode()
    # Check every key (no early exit) so timing doesn't reveal which one matched.
    matches = [hmac.compare_digest(presented, key.encode()) for key in cfg.research_api_keys]
    if not any(matches):
        raise HTTPException(status_code=403, detail="Invalid research key")
    return hashlib.sha256(presented).hexdigest()[:8]


def participant_id(pepper: str, user_id: str) -> str:
    return hmac.new(pepper.encode(), user_id.encode(), hashlib.sha256).hexdigest()[:16]


async def consenting_user_ids(ctx: Ctx) -> AsyncIterator[str]:
    """Users whose consent is on right now; revoking drops them from every later read."""
    async for doc in ctx.db.user_settings.find({"research_consent": True}, {"_id": 0, "user_id": 1}):
        yield doc["user_id"]


async def iter_rows(ctx: Ctx, since: Optional[str], until: Optional[str]) -> AsyncIterator[dict]:
    date_range = {}
    if since:
        date_range["$gte"] = since
    if until:
        date_range["$lte"] = until
    projection = {"_id": 0, **{c: 1 for c in LOG_COLUMNS}}
    async for user_id in consenting_user_ids(ctx):
        pid = participant_id(ctx.cfg.research_pepper, user_id)
        query = {"user_id": user_id, **({"local_date": date_range} if date_range else {})}
        async for log in ctx.db.breath_logs.find(query, projection).sort("created_at", 1):
            yield {"participant_id": pid, **{c: log.get(c) for c in LOG_COLUMNS}}


async def _json_stream(rows: AsyncIterator[dict]) -> AsyncIterator[str]:
    yield "["
    first = True
    async for row in rows:
        yield ("" if first else ",") + json.dumps(row, separators=(",", ":"))
        first = False
    yield "]"


async def _csv_stream(rows: AsyncIterator[dict]) -> AsyncIterator[str]:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(COLUMNS)
    yield buf.getvalue()
    async for row in rows:
        buf.seek(0)
        buf.truncate()
        writer.writerow(["" if row[c] is None else row[c] for c in COLUMNS])
        yield buf.getvalue()


@router.get("/export")
async def export(
    request: Request,
    format: Literal["json", "csv"] = "json",
    since: Optional[LocalDate] = None,
    until: Optional[LocalDate] = None,
    fingerprint: str = Depends(researcher_key),
    ctx: Ctx = Depends(get_ctx),
):
    # Logged before streaming so even an aborted download leaves a record;
    # row_count stays null for a download that never finished.
    entry = await ctx.db.research_access_log.insert_one({
        "key_fingerprint": fingerprint,
        "at": iso_now(),
        "params": {"format": format, "since": since, "until": until},
        "row_count": None,
        "ip": client_ip(request),
    })

    async def counted() -> AsyncIterator[dict]:
        count = 0
        async for row in iter_rows(ctx, since, until):
            count += 1
            yield row
        await ctx.db.research_access_log.update_one({"_id": entry.inserted_id}, {"$set": {"row_count": count}})

    body = _json_stream(counted()) if format == "json" else _csv_stream(counted())
    media = "application/json" if format == "json" else "text/csv"
    return StreamingResponse(
        body, media_type=media, headers={"Content-Disposition": f'attachment; filename="avirlog-research.{format}"'}
    )


@router.get("/dictionary")
async def dictionary(_: str = Depends(researcher_key)):
    return {
        "consent_version": CONSENT_VERSION,
        "inclusion_rule": (
            "Only logs of users whose research consent is on at the time of the export. "
            "Revoking consent removes all of that user's rows from every later export."
        ),
        "columns": [{"name": name, "description": DICTIONARY[name]} for name in COLUMNS],
    }


def _shares(totals: dict, logs: int) -> dict:
    """Fractions in thousandths that sum to exactly 1 (largest-remainder rounding)."""
    floors = {k: n * 1000 // logs for k, n in totals.items()}
    by_remainder = sorted(totals, key=lambda k: totals[k] * 1000 % logs, reverse=True)
    for k in by_remainder[: 1000 - sum(floors.values())]:
        floors[k] += 1
    return {k: v / 1000 for k, v in floors.items()}


@router.get("/summary")
async def summary(_: dict = Depends(current_user), ctx: Ctx = Depends(get_ctx)):
    """Aggregates across the consenting cohort, for the in-app "Everyone" view."""
    if not ctx.cfg.research_enabled:
        return {"available": False, "participants": 0}
    ids = [uid async for uid in consenting_user_ids(ctx)]
    scope = {"user_id": {"$in": ids}}
    participants = len(await ctx.db.breath_logs.distinct("user_id", scope)) if ids else 0
    # Below the minimum cohort even aggregate counts could single someone out.
    if participants < ctx.cfg.research_min_cohort:
        return {"available": False, "participants": participants}
    groups = await ctx.db.breath_logs.aggregate([
        {"$match": scope},
        {"$group": {"_id": {"hour": "$local_hour", "state": "$nostril_state"}, "n": {"$sum": 1}}},
    ]).to_list(None)
    by_hour = {h: {"hour": h, "left": 0, "right": 0, "both": 0} for h in range(24)}
    totals = {"left": 0, "right": 0, "both": 0}
    for g in groups:
        by_hour[g["_id"]["hour"]][g["_id"]["state"]] += g["n"]
        totals[g["_id"]["state"]] += g["n"]
    logs = sum(totals.values())
    return {
        "available": True,
        "participants": participants,
        "logs": logs,
        "share": _shares(totals, logs),
        "by_hour": list(by_hour.values()),
    }
