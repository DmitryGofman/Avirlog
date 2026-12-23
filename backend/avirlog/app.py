import logging
import os
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import APIRouter, FastAPI, HTTPException
from motor.motor_asyncio import AsyncIOMotorClient
from passlib.context import CryptContext
from starlette.middleware.cors import CORSMiddleware

from .config import Settings
from .deps import Ctx
from .routes import auth, logs, research, settings

logger = logging.getLogger("avirlog")


async def create_indexes(db) -> None:
    await db.users.create_index("id", unique=True)
    await db.users.create_index("email", unique=True)
    await db.user_sessions.create_index("session_token", unique=True)
    await db.user_sessions.create_index("user_id")
    await db.sessions.create_index("id", unique=True)
    await db.sessions.create_index("user_id")
    await db.sessions.create_index("refresh_hash")
    await db.sessions.create_index("previous_hashes")
    await db.sessions.create_index("expires_at", expireAfterSeconds=0)
    await db.auth_codes.create_index([("email", 1), ("purpose", 1)], unique=True)
    await db.auth_codes.create_index("user_id")
    await db.auth_codes.create_index("expires_at", expireAfterSeconds=0)
    await db.rate_limits.create_index([("key", 1), ("at", 1)])
    await db.rate_limits.create_index("at", expireAfterSeconds=86400)
    await db.breath_logs.create_index([("user_id", 1), ("local_date", 1)])
    await db.breath_logs.create_index([("user_id", 1), ("created_at", 1)])
    # Ids come from clients, so they are only unique within one user. The first
    # release made "id" globally unique, which let one user's id block another's.
    if "id_1" in await db.breath_logs.index_information():
        await db.breath_logs.drop_index("id_1")
    await db.breath_logs.create_index([("user_id", 1), ("id", 1)], unique=True)
    await db.user_settings.create_index("user_id", unique=True)
    await db.user_settings.create_index("research_consent")
    await db.consent_events.create_index([("user_id", 1), ("at", 1)])
    await db.research_access_log.create_index("at")


def create_app(cfg: Optional[Settings] = None, db=None) -> FastAPI:
    """Build the app. Tests pass their own settings and an in-memory database."""
    cfg = cfg or Settings.from_env()
    production = os.environ.get("APP_ENV", "").lower() == "production"
    if production and (problems := cfg.problems()):
        raise RuntimeError("Not safe to start: " + "; ".join(problems))
    client = None
    if db is None:
        client = AsyncIOMotorClient(cfg.mongo_url)
        db = client[cfg.db_name]
    pwd = CryptContext(schemes=["bcrypt"], deprecated="auto", bcrypt__rounds=cfg.bcrypt_rounds)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        await create_indexes(db)
        yield
        if client:
            client.close()

    # The generated docs pages are for development only.
    hidden = {"docs_url": None, "redoc_url": None, "openapi_url": None} if production else {}
    app = FastAPI(title="AvirLog API", lifespan=lifespan, **hidden)
    app.state.ctx = Ctx(db=db, cfg=cfg, pwd=pwd, dummy_hash=pwd.hash("not-a-real-password"))

    api = APIRouter(prefix="/api")
    api.include_router(auth.router)
    api.include_router(logs.router)
    api.include_router(settings.router)
    api.include_router(research.router)

    @api.get("/")
    async def root():
        return {"message": "AvirLog API"}

    # Unauthenticated health check for the hosting platform.
    @app.get("/health")
    async def health():
        return {"status": "ok"}

    # Also checks the database. For an uptime monitor, not for the platform's
    # health check: restarting the API does not bring a database back.
    @app.get("/ready")
    async def ready():
        try:
            await db.users.find_one({}, {"_id": 1})
        except Exception:
            logger.exception("Database check failed")
            raise HTTPException(status_code=503, detail="Database unavailable")
        return {"status": "ok"}

    app.include_router(api)
    app.add_middleware(
        CORSMiddleware,
        allow_credentials=False,
        allow_origins=list(cfg.cors_origins),
        allow_methods=["*"],
        allow_headers=["*"],
    )
    return app
