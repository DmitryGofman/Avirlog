from fastapi import APIRouter, Depends

from ..config import CONSENT_VERSION
from ..deps import Ctx, current_user, get_ctx, public_user
from ..models import SettingsIn
from ..usersettings import ensure_settings
from ..util import iso_now

router = APIRouter()


@router.get("/settings")
async def get_settings(user: dict = Depends(current_user), ctx: Ctx = Depends(get_ctx)):
    return await ensure_settings(ctx, user["id"])


@router.put("/settings")
async def update_settings(body: SettingsIn, user: dict = Depends(current_user), ctx: Ctx = Depends(get_ctx)):
    current = await ensure_settings(ctx, user["id"])
    # exclude_unset: only fields the client actually sent are written, so saving
    # one toggle no longer resets the reminder interval and everything else.
    updates = body.model_dump(exclude_unset=True)
    granted = updates.pop("research_consent", None)
    # Not before the research is approved. Turning consent off always works.
    if granted and not ctx.cfg.research_enabled:
        granted = None
    # Consent is stamped server-side and every change is appended to an
    # immutable event log — the audit trail research use depends on.
    if granted is not None and granted != bool(current.get("research_consent")):
        now = iso_now()
        await ctx.db.consent_events.insert_one(
            {"user_id": user["id"], "granted": granted, "version": CONSENT_VERSION, "at": now}
        )
        updates["research_consent"] = granted
        if granted:
            updates.update(research_consent_at=now, research_consent_version=CONSENT_VERSION)
        else:
            updates["research_revoked_at"] = now
    updates["updated_at"] = iso_now()
    await ctx.db.user_settings.update_one({"user_id": user["id"]}, {"$set": updates})
    return await ensure_settings(ctx, user["id"])


@router.get("/export")
async def export_data(user: dict = Depends(current_user), ctx: Ctx = Depends(get_ctx)):
    logs = await ctx.db.breath_logs.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", 1).to_list(None)
    return {
        "exported_at": iso_now(),
        "user": public_user(user),
        "settings": await ensure_settings(ctx, user["id"]),
        "logs": logs,
    }
