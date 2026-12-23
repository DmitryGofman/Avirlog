import asyncio
import logging
import smtplib
from collections import deque
from email.message import EmailMessage

import httpx

from .config import Settings

logger = logging.getLogger("avirlog.mail")

# Test hook: the log backend also keeps the last messages in memory so tests
# can read the verification/reset code without parsing log output.
outbox: deque = deque(maxlen=50)


def _smtp_send(cfg: Settings, msg: EmailMessage) -> None:
    if cfg.smtp_port == 465:
        server = smtplib.SMTP_SSL(cfg.smtp_host, cfg.smtp_port, timeout=15)
    else:
        server = smtplib.SMTP(cfg.smtp_host, cfg.smtp_port, timeout=15)
    with server:
        if cfg.smtp_port != 465:
            server.starttls()
        if cfg.smtp_user:
            server.login(cfg.smtp_user, cfg.smtp_password)
        server.send_message(msg)


async def _resend_send(cfg: Settings, to: str, subject: str, body: str) -> None:
    async with httpx.AsyncClient(timeout=15) as http:
        resp = await http.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {cfg.resend_api_key}"},
            json={"from": cfg.mail_from, "to": [to], "subject": subject, "text": body},
        )
    resp.raise_for_status()


async def send_mail(cfg: Settings, to: str, subject: str, body: str) -> None:
    """Deliver an email. Never raises: a mail outage must not fail a request."""
    try:
        if cfg.mail_backend == "smtp":
            msg = EmailMessage()
            msg["From"], msg["To"], msg["Subject"] = cfg.mail_from, to, subject
            msg.set_content(body)
            await asyncio.to_thread(_smtp_send, cfg, msg)
        elif cfg.mail_backend == "resend":
            await _resend_send(cfg, to, subject, body)
        else:
            logger.info("MAIL to=%s subject=%s\n%s", to, subject, body)
            outbox.append({"to": to, "subject": subject, "body": body})
    except Exception:
        logger.exception("Could not send mail to %s", to)


CODE_SUBJECTS = {
    "verify": "Verify your AvirLog email",
    "reset": "Reset your AvirLog password",
}


async def send_code(cfg: Settings, to: str, purpose: str, code: str) -> None:
    body = f"Your AvirLog code is {code}\n\nIt expires in 15 minutes. If you did not ask for it, ignore this email."
    await send_mail(cfg, to, CODE_SUBJECTS[purpose], body)
