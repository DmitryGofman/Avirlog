import uuid

from .deps import Ctx
from .util import iso_now

# Defaults mirror DEFAULT_SETTINGS in frontend/src/lib/localStore.ts.
SETTINGS_DEFAULTS = {
    "reminder_enabled": False,
    "reminder_interval_seconds": 3600,
    "quiet_hours_enabled": False,
    "quiet_start_minutes": 22 * 60,  # 22:00
    "quiet_end_minutes": 7 * 60,  # 07:00
    "theme": "light",
    "mood_journaling": False,
    "skin": "banners",
    "advanced_logging": False,
    "advanced_style": "blend",
    "reminder_style": "both",
    "reminder_sound": True,
    "widget_tap_feedback": True,
    "haptics_enabled": True,
    "research_consent": False,
    "research_consent_at": None,
    "research_revoked_at": None,
    "research_consent_version": None,
}


async def ensure_settings(ctx: Ctx, user_id: str) -> dict:
    existing = await ctx.db.user_settings.find_one({"user_id": user_id}, {"_id": 0})
    if existing:
        # Migrate pre-seconds documents and backfill fields added since the doc
        # was created, so clients always see the full current shape.
        if existing.get("reminder_interval_seconds") is None and existing.get("reminder_interval_minutes") is not None:
            existing["reminder_interval_seconds"] = int(existing["reminder_interval_minutes"]) * 60
        existing.pop("reminder_interval_minutes", None)
        return {**SETTINGS_DEFAULTS, **existing}
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        **SETTINGS_DEFAULTS,
        "created_at": iso_now(),
        "updated_at": iso_now(),
    }
    await ctx.db.user_settings.insert_one({**doc})
    return doc
