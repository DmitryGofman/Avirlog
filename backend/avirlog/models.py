from datetime import datetime, timedelta, timezone
from typing import Annotated, Any, List, Literal, Optional

from pydantic import AfterValidator, BaseModel, EmailStr, Field, StringConstraints, field_validator

from .util import check_date, normalize_iso

NostrilState = Literal["left", "right", "both"]
NormEmail = Annotated[EmailStr, AfterValidator(lambda e: e.strip().lower())]
LocalDate = Annotated[str, AfterValidator(check_date)]
Tag = Annotated[str, StringConstraints(max_length=40)]
Password = Annotated[str, Field(min_length=8, max_length=128)]


# ---------- Auth ----------

class RegisterIn(BaseModel):
    email: NormEmail
    password: Password
    name: Optional[str] = Field(default=None, max_length=80)


class LoginIn(BaseModel):
    email: NormEmail
    # Capped so an oversized body can't be used to burn bcrypt time.
    password: str = Field(max_length=128)


class RefreshIn(BaseModel):
    refresh_token: str = Field(max_length=200)


class LogoutIn(BaseModel):
    refresh_token: Optional[str] = Field(default=None, max_length=200)


class EmailIn(BaseModel):
    email: NormEmail


class CodeIn(BaseModel):
    code: str = Field(pattern=r"^\d{6}$")


class ResetIn(BaseModel):
    email: NormEmail
    code: str = Field(pattern=r"^\d{6}$")
    password: Password


class ChangePasswordIn(BaseModel):
    current_password: str = Field(max_length=128)
    new_password: Password


class SessionIn(BaseModel):
    session_id: str


# ---------- Logs ----------

class LogCreate(BaseModel):
    # Client-supplied idempotency key. Notification quick-logs send a stable id
    # so a retried delivery upserts the same row instead of duplicating it —
    # the local store honours this and the API must match.
    id: Optional[str] = Field(default=None, min_length=1, max_length=128)
    nostril_state: NostrilState
    # Advanced logging: the RIGHT nostril's share, 0–100. Absent for simple
    # Left/Right/Both taps.
    blend: Optional[int] = Field(default=None, ge=0, le=100)
    # Breath-pad logging: how open each nostril is, 0–100 per side and
    # independent of each other. `blend` still carries the balance between
    # them, so every blend consumer works unchanged on pad logs.
    left_open: Optional[int] = Field(default=None, ge=0, le=100)
    right_open: Optional[int] = Field(default=None, ge=0, le=100)
    mood_score: Optional[int] = Field(default=None, ge=1, le=10)
    energy_score: Optional[int] = Field(default=None, ge=1, le=10)
    focus_score: Optional[int] = Field(default=None, ge=1, le=10)
    note: Optional[str] = Field(default=None, max_length=1000)
    tags: List[Tag] = Field(default_factory=list, max_length=20)
    local_date: LocalDate  # YYYY-MM-DD in the user's timezone
    local_hour: int = Field(ge=0, le=23)
    # Minutes EAST of UTC at the moment of logging (JS: -getTimezoneOffset()).
    # local_date/local_hour alone can't be re-anchored to the solar day once
    # users span timezones; this can't be backfilled, so capture it from day one.
    tz_offset_minutes: Optional[int] = Field(default=None, ge=-840, le=840)
    # Lets a log saved offline keep its real time when it is sent later.
    created_at: Optional[str] = None

    @field_validator("created_at")
    @classmethod
    def _created_at(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        normalized = normalize_iso(value)
        if datetime.fromisoformat(normalized) > datetime.now(timezone.utc) + timedelta(hours=24):
            raise ValueError("created_at is in the future")
        return normalized


class LogBulkItem(LogCreate):
    id: str = Field(min_length=1, max_length=128)


class LogBulkIn(BaseModel):
    # Rows stay raw so one malformed row is rejected on its own, not the batch.
    logs: List[Any] = Field(max_length=500)


class LogUpdate(BaseModel):
    nostril_state: Optional[NostrilState] = None
    blend: Optional[int] = Field(default=None, ge=0, le=100)
    left_open: Optional[int] = Field(default=None, ge=0, le=100)
    right_open: Optional[int] = Field(default=None, ge=0, le=100)
    mood_score: Optional[int] = Field(default=None, ge=1, le=10)
    energy_score: Optional[int] = Field(default=None, ge=1, le=10)
    focus_score: Optional[int] = Field(default=None, ge=1, le=10)
    note: Optional[str] = Field(default=None, max_length=1000)
    tags: Optional[List[Tag]] = Field(default=None, max_length=20)


# ---------- Settings ----------

# Partial update: every field optional, applied with exclude_unset so a PUT
# carrying one setting no longer resets the rest to defaults. Mirrors the
# LocalSettings shape in frontend/src/lib/localStore.ts — keep in sync.
class SettingsIn(BaseModel):
    reminder_enabled: Optional[bool] = None
    reminder_interval_seconds: Optional[int] = Field(default=None, ge=5, le=86400)
    quiet_hours_enabled: Optional[bool] = None
    quiet_start_minutes: Optional[int] = Field(default=None, ge=0, le=1439)
    quiet_end_minutes: Optional[int] = Field(default=None, ge=0, le=1439)
    theme: Optional[Literal["light", "dark"]] = None
    mood_journaling: Optional[bool] = None
    skin: Optional[Literal["classic", "banners", "instrument"]] = None
    advanced_logging: Optional[bool] = None
    # Which advanced control the Log screen shows: the one-axis blend control
    # ("blend") or the two-axis breath pad ("pad"). Ignored while
    # advanced_logging is off, so switching advanced off and on again keeps
    # the last choice.
    advanced_style: Optional[Literal["blend", "pad"]] = None
    reminder_style: Optional[Literal["banner", "live", "both"]] = None
    reminder_sound: Optional[bool] = None
    widget_tap_feedback: Optional[bool] = None
    haptics_enabled: Optional[bool] = None
    # Research opt-in. Timestamps and the consent version are stamped
    # server-side so the client can't fabricate them.
    research_consent: Optional[bool] = None
