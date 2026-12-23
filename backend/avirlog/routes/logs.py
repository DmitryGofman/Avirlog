import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import ValidationError
from pymongo import UpdateOne
from pymongo.errors import DuplicateKeyError

from ..deps import Ctx, current_user, get_ctx
from ..models import LocalDate, LogBulkIn, LogBulkItem, LogCreate, LogUpdate
from ..settle import settle
from ..util import iso_now

router = APIRouter(prefix="/logs")

# Far above a month of eager tapping; only there to bound one reply.
MAX_ROWS = 20000


@router.post("")
async def create_log(body: LogCreate, user: dict = Depends(current_user), ctx: Ctx = Depends(get_ctx)):
    # Idempotent create: a client-supplied id that already exists for this user
    # returns the stored row unchanged, so a retried notification quick-log
    # never duplicates. Scoped to the user — one client's key can't collide
    # with or read another's.
    if body.id:
        existing = await ctx.db.breath_logs.find_one({"id": body.id, "user_id": user["id"]}, {"_id": 0})
        if existing:
            return existing
    now = iso_now()
    doc = {
        **body.model_dump(exclude={"id", "created_at"}),
        "id": body.id or str(uuid.uuid4()),
        "user_id": user["id"],
        "created_at": body.created_at or now,
        "updated_at": now,
    }
    try:
        await ctx.db.breath_logs.insert_one({**doc})
    except DuplicateKeyError:
        # Two retries of the same quick-log raced past the pre-check; the row
        # the other one inserted is the answer.
        return await ctx.db.breath_logs.find_one({"id": doc["id"], "user_id": user["id"]}, {"_id": 0})
    return doc


@router.post("/bulk")
async def bulk_import(body: LogBulkIn, user: dict = Depends(current_user), ctx: Ctx = Depends(get_ctx)):
    """Import logs from a device's local store. Safe to repeat: rows are keyed by (user, id).

    Rows are validated one by one; bad ones come back in `rejected` and the rest still import.
    """
    now = iso_now()
    ops, rejected = [], []
    for raw in body.logs:
        try:
            item = LogBulkItem.model_validate(raw)
        except ValidationError as exc:
            err = exc.errors()[0]
            row_id = raw.get("id") if isinstance(raw, dict) else None
            rejected.append({
                "id": row_id if isinstance(row_id, str) else None,
                "reason": f"{'.'.join(map(str, err['loc']))}: {err['msg']}",
            })
            continue
        fields = item.model_dump(exclude={"id", "created_at"})
        fields.update(created_at=item.created_at or now, updated_at=now)
        ops.append(UpdateOne({"user_id": user["id"], "id": item.id}, {"$setOnInsert": fields}, upsert=True))
    imported = (await ctx.db.breath_logs.bulk_write(ops, ordered=True)).upserted_count if ops else 0
    return {"imported": imported, "skipped": len(ops) - imported, "rejected": rejected}


@router.get("")
async def list_logs(
    date: Optional[LocalDate] = None,
    start: Optional[LocalDate] = None,
    end: Optional[LocalDate] = None,
    user: dict = Depends(current_user),
    ctx: Ctx = Depends(get_ctx),
):
    query: dict = {"user_id": user["id"]}
    if date:
        query["local_date"] = date
    elif start and end:
        query["local_date"] = {"$gte": start, "$lte": end}
    else:
        raise HTTPException(status_code=400, detail="Provide ?date= or ?start=&end=")
    return await ctx.db.breath_logs.find(query, {"_id": 0}).sort("created_at", 1).to_list(MAX_ROWS)


@router.get("/dates")
async def log_dates(user: dict = Depends(current_user), ctx: Ctx = Depends(get_ctx)):
    # Every tap is stored, but taps within a minute are one reading (settle.py),
    # so a day's figures here match what the app shows for it.
    days: dict = {}
    rows = ctx.db.breath_logs.find(
        {"user_id": user["id"]}, {"_id": 0, "local_date": 1, "nostril_state": 1, "created_at": 1}
    ).sort("created_at", 1)
    async for row in rows:
        days.setdefault(row["local_date"], []).append(row)
    out = []
    for date in sorted(days, reverse=True):
        states = [r["nostril_state"] for r in settle(days[date])]
        out.append({"date": date, "count": len(states), **{k: states.count(k) for k in ("left", "right", "both")}})
    return out


@router.patch("/{log_id}")
async def update_log(log_id: str, body: LogUpdate, user: dict = Depends(current_user), ctx: Ctx = Depends(get_ctx)):
    # Ids are only unique per user, so every write below is scoped to the user too.
    scope = {"id": log_id, "user_id": user["id"]}
    updates = body.model_dump(exclude_unset=True)
    updates["updated_at"] = iso_now()
    result = await ctx.db.breath_logs.update_one(scope, {"$set": updates})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Log not found")
    return await ctx.db.breath_logs.find_one(scope, {"_id": 0})


# Clear a whole day at once — mirrors the local store's DELETE /logs?date=.
# The date is required so this can never wipe a whole account by accident.
@router.delete("")
async def delete_day(date: LocalDate, user: dict = Depends(current_user), ctx: Ctx = Depends(get_ctx)):
    result = await ctx.db.breath_logs.delete_many({"user_id": user["id"], "local_date": date})
    return {"deleted": result.deleted_count}


@router.delete("/{log_id}")
async def delete_log(log_id: str, user: dict = Depends(current_user), ctx: Ctx = Depends(get_ctx)):
    result = await ctx.db.breath_logs.delete_one({"id": log_id, "user_id": user["id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Log not found")
    return {"ok": True}
