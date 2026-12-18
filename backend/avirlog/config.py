import os
from dataclasses import dataclass
from typing import Mapping, Tuple

# Bump when the consent wording changes; recorded with every consent event.
CONSENT_VERSION = "2026-12-1"


def _csv(value: str) -> Tuple[str, ...]:
    return tuple(v.strip() for v in value.split(",") if v.strip())


@dataclass(frozen=True)
class Settings:
    jwt_secret: str
    mongo_url: str = ""
    db_name: str = ""
    # Email/password is the production auth path. The Emergent-hosted Google
    # session flow is a sandbox dependency and stays OFF unless enabled.
    google_enabled: bool = False
    # The app authenticates with a Bearer token, not cookies, so credentials
    # are not allowed and "*" is valid. Restrict this in production.
    cors_origins: Tuple[str, ...] = ("*",)
    access_ttl_minutes: int = 30
    refresh_ttl_days: int = 60
    bcrypt_rounds: int = 12
    mail_backend: str = "log"  # "log" (dev: code goes to the server log) or "smtp"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    mail_from: str = "AvirLog <no-reply@avirlog.app>"
    rate_limit_enabled: bool = True
    rate_limit_window_seconds: int = 900
    rate_limit_per_email: int = 10
    rate_limit_per_ip: int = 60
    research_pepper: str = ""
    research_api_keys: Tuple[str, ...] = ()
    research_min_cohort: int = 5

    @classmethod
    def from_env(cls, env: Mapping[str, str] = os.environ) -> "Settings":
        return cls(
            jwt_secret=env["JWT_SECRET"],
            mongo_url=env.get("MONGO_URL", ""),
            db_name=env.get("DB_NAME", ""),
            google_enabled=env.get("EMERGENT_GOOGLE_ENABLED", "false").lower() == "true",
            cors_origins=_csv(env.get("CORS_ORIGINS", "*")) or ("*",),
            bcrypt_rounds=int(env.get("BCRYPT_ROUNDS", "12")),
            mail_backend=env.get("MAIL_BACKEND", "log").lower(),
            smtp_host=env.get("SMTP_HOST", ""),
            smtp_port=int(env.get("SMTP_PORT", "587")),
            smtp_user=env.get("SMTP_USER", ""),
            smtp_password=env.get("SMTP_PASSWORD", ""),
            mail_from=env.get("MAIL_FROM", cls.mail_from),
            rate_limit_enabled=env.get("RATE_LIMIT_ENABLED", "true").lower() != "false",
            rate_limit_window_seconds=int(env.get("RATE_LIMIT_WINDOW_SECONDS", "900")),
            rate_limit_per_email=int(env.get("RATE_LIMIT_PER_EMAIL", "10")),
            rate_limit_per_ip=int(env.get("RATE_LIMIT_PER_IP", "60")),
            research_pepper=env.get("RESEARCH_PEPPER", ""),
            research_api_keys=_csv(env.get("RESEARCH_API_KEYS", "")),
            research_min_cohort=int(env.get("RESEARCH_MIN_COHORT", "5")),
        )
