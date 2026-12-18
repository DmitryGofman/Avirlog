import re
from datetime import datetime, timezone

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def iso_now() -> str:
    return now_utc().isoformat()


def utcnow_naive() -> datetime:
    # Mongo stores datetimes as naive UTC; queries and TTL fields use the same
    # form so comparisons behave identically on a real server and in tests.
    return now_utc().replace(tzinfo=None)


def check_date(value: str) -> str:
    if not DATE_RE.match(value):
        raise ValueError("must be YYYY-MM-DD")
    datetime.strptime(value, "%Y-%m-%d")  # rejects 2026-02-31
    return value


def normalize_iso(value: str) -> str:
    """Parse an ISO-8601 timestamp (naive means UTC) and return it as UTC."""
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc).isoformat()
