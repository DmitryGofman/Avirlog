import asyncio
import re
import sys
import uuid
from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from avirlog import mailer  # noqa: E402
from avirlog.app import create_app  # noqa: E402
from avirlog.config import Settings  # noqa: E402

RESEARCH_KEY = "test-research-key"
PASSWORD = "correct horse battery"


@pytest.fixture
def cfg():
    return Settings(
        jwt_secret="test-secret-test-secret-test-secret",
        bcrypt_rounds=4,
        rate_limit_enabled=False,
        research_enabled=True,
        research_pepper="test-pepper",
        research_api_keys=(RESEARCH_KEY, "second-key"),
        research_min_cohort=3,
    )


@pytest.fixture
def make_client(cfg):
    """Factory so a test can override settings; every client gets a fresh in-memory database."""
    clients = []

    def make(**overrides):
        db = AsyncMongoMockClient()["avirlog_test"]
        client = TestClient(create_app(replace(cfg, **overrides), db=db))
        client.__enter__()  # runs startup, including index creation
        client.db = db
        clients.append(client)
        return client

    yield make
    for client in clients:
        client.__exit__(None, None, None)


@pytest.fixture
def client(make_client):
    return make_client()


@pytest.fixture(autouse=True)
def clear_outbox():
    mailer.outbox.clear()


def run(coro):
    """Run a database coroutine from a sync test."""
    loop = asyncio.new_event_loop()
    try:
        return loop.run_until_complete(coro)
    finally:
        loop.close()


def last_code(email):
    """The most recent 6-digit code mailed to the address (log mailer test hook)."""
    for message in reversed(mailer.outbox):
        if message["to"] == email:
            return re.search(r"\b(\d{6})\b", message["body"]).group(1)
    raise AssertionError(f"no mail sent to {email}")


def bearer(tokens):
    return {"Authorization": f"Bearer {tokens['access_token']}"}


def new_email():
    return f"user_{uuid.uuid4().hex[:8]}@avirlog.com"


def register(client, email=None, password=PASSWORD, **extra):
    email = email or new_email()
    resp = client.post("/api/auth/register", json={"email": email, "password": password, **extra})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    body["email"] = email
    return body


def log_payload(**overrides):
    return {"nostril_state": "left", "tags": [], "local_date": "2026-03-10", "local_hour": 9, **overrides}
