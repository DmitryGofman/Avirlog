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
    # "log" (dev: the code goes to the server log), "smtp", or "resend" (sent over
    # HTTPS, for hosts that block the mail ports).
    mail_backend: str = "log"
    resend_api_key: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    mail_from: str = "AvirLog <no-reply@example.com>"
    rate_limit_enabled: bool = True
    rate_limit_window_seconds: int = 900
    rate_limit_per_email: int = 10
    rate_limit_per_ip: int = 60
    # Off until an ethics board has approved the research (App Store rule 5.1.3).
    # While off, consent cannot be turned on and nothing can be exported.
    research_enabled: bool = False
    research_pepper: str = ""
    research_api_keys: Tuple[str, ...] = ()
    research_min_cohort: int = 5

    def problems(self) -> Tuple[str, ...]:
        """What is unsafe or missing for real users. Checked at start when APP_ENV=production."""
        out = []
        if len(self.jwt_secret) < 32 or self.jwt_secret.startswith("replace-with"):
            out.append("JWT_SECRET must be a random secret of 32 characters or more")
        if not self.mongo_url or not self.db_name:
            out.append("MONGO_URL and DB_NAME must be set")
        if "*" in self.cors_origins:
            out.append("CORS_ORIGINS must list exact origins, not *")
        if self.mail_backend == "smtp":
            if not self.smtp_host:
                out.append("MAIL_BACKEND=smtp needs SMTP_HOST")
        elif self.mail_backend == "resend":
            if not self.resend_api_key:
                out.append("MAIL_BACKEND=resend needs RESEND_API_KEY")
        else:
            out.append("MAIL_BACKEND must be smtp or resend; log writes sign-in codes to the server log")
        if "example.com" in self.mail_from or "yourdomain" in self.mail_from:
            out.append("MAIL_FROM must be an address you own")
        if not self.rate_limit_enabled:
            out.append("RATE_LIMIT_ENABLED must be true")
        if self.research_enabled and not self.research_pepper:
            out.append("RESEARCH_ENABLED=true needs RESEARCH_PEPPER")
        return tuple(out)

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
            resend_api_key=env.get("RESEND_API_KEY", ""),
            smtp_host=env.get("SMTP_HOST", ""),
            smtp_port=int(env.get("SMTP_PORT", "587")),
            smtp_user=env.get("SMTP_USER", ""),
            smtp_password=env.get("SMTP_PASSWORD", ""),
            mail_from=env.get("MAIL_FROM", cls.mail_from),
            rate_limit_enabled=env.get("RATE_LIMIT_ENABLED", "true").lower() != "false",
            rate_limit_window_seconds=int(env.get("RATE_LIMIT_WINDOW_SECONDS", "900")),
            rate_limit_per_email=int(env.get("RATE_LIMIT_PER_EMAIL", "10")),
            rate_limit_per_ip=int(env.get("RATE_LIMIT_PER_IP", "60")),
            research_enabled=env.get("RESEARCH_ENABLED", "false").lower() == "true",
            research_pepper=env.get("RESEARCH_PEPPER", ""),
            research_api_keys=_csv(env.get("RESEARCH_API_KEYS", "")),
            research_min_cohort=int(env.get("RESEARCH_MIN_COHORT", "5")),
        )
