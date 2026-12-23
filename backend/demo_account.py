"""Make (or reset) the demo account App Review signs in with.

    DEMO_EMAIL=... DEMO_PASSWORD=... python demo_account.py

Run it where the API's environment variables are set (on Render: the service's
Shell). The account is verified and holds two weeks of made-up logs, up to now.
Running it again gives it the new password and fresh logs.
"""
import asyncio
import os
import random
import uuid
from datetime import timedelta
from pathlib import Path

from avirlog.util import iso_now, now_utc


async def make_demo(db, pwd, email: str, password: str) -> int:
    email = email.strip().lower()
    if len(password) < 8:
        raise SystemExit("DEMO_PASSWORD needs 8 characters or more")
    found = await db.users.find_one({"email": email})
    if found and not found.get("demo"):
        raise SystemExit("That email belongs to a real account. Choose another.")
    uid = found["id"] if found else f"user_{uuid.uuid4().hex[:12]}"
    await db.users.update_one(
        {"id": uid},
        {
            "$set": {"email": email, "password_hash": pwd.hash(password), "email_verified": True, "demo": True},
            "$setOnInsert": {"name": None, "picture": None, "auth_provider": "password", "created_at": iso_now()},
        },
        upsert=True,
    )
    await db.breath_logs.delete_many({"user_id": uid})
    rng, now, logs = random.Random(7), now_utc(), []
    at, side = now - timedelta(days=14), "left"
    while at < now:
        if 7 <= at.hour <= 22:
            logs.append({
                "id": str(uuid.uuid4()), "user_id": uid, "nostril_state": side,
                "blend": None, "left_open": None, "right_open": None,
                "mood_score": rng.randint(5, 9), "energy_score": rng.randint(4, 9), "focus_score": rng.randint(4, 9),
                "note": None, "tags": [], "local_date": at.date().isoformat(), "local_hour": at.hour,
                "tz_offset_minutes": 0, "created_at": at.isoformat(), "updated_at": at.isoformat(),
            })
            side = "both" if rng.random() < 0.12 else {"left": "right", "right": "left"}.get(side, rng.choice(["left", "right"]))
        at += timedelta(minutes=rng.randint(70, 150))
    await db.breath_logs.insert_many(logs)
    return len(logs)


async def main() -> None:
    from dotenv import load_dotenv
    from motor.motor_asyncio import AsyncIOMotorClient
    from passlib.context import CryptContext

    from avirlog.config import Settings

    load_dotenv(Path(__file__).parent / ".env")
    cfg = Settings.from_env()
    client = AsyncIOMotorClient(cfg.mongo_url)
    pwd = CryptContext(schemes=["bcrypt"], deprecated="auto", bcrypt__rounds=cfg.bcrypt_rounds)
    count = await make_demo(client[cfg.db_name], pwd, os.environ["DEMO_EMAIL"], os.environ["DEMO_PASSWORD"])
    client.close()
    print(f"Demo account ready with {count} logs.")


if __name__ == "__main__":
    asyncio.run(main())
