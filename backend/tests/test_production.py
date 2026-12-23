from dataclasses import replace

import pytest
from conftest import PASSWORD, bearer, log_payload, register, run
from mongomock_motor import AsyncMongoMockClient
from passlib.context import CryptContext

from avirlog import mailer
from avirlog.app import create_app
from avirlog.settle import settle
from demo_account import make_demo


def safe(cfg):
    return replace(
        cfg, jwt_secret="x" * 40, mongo_url="mongodb://db", db_name="avirlog", cors_origins=("https://a.test",),
        mail_backend="resend", resend_api_key="k", mail_from="AvirLog <hi@a.test>", rate_limit_enabled=True,
    )


@pytest.mark.parametrize("change, word", [
    ({"jwt_secret": "short"}, "JWT_SECRET"),
    ({"mongo_url": ""}, "MONGO_URL"),
    ({"cors_origins": ("*",)}, "CORS_ORIGINS"),
    ({"mail_backend": "log"}, "MAIL_BACKEND"),
    ({"mail_backend": "smtp"}, "SMTP_HOST"),
    ({"resend_api_key": ""}, "RESEND_API_KEY"),
    ({"mail_from": "AvirLog <no-reply@example.com>"}, "MAIL_FROM"),
    ({"rate_limit_enabled": False}, "RATE_LIMIT"),
    ({"research_enabled": True, "research_pepper": ""}, "RESEARCH_PEPPER"),
])
def test_production_refuses_unsafe_settings(cfg, monkeypatch, change, word):
    assert safe(cfg).problems() == ()
    monkeypatch.setenv("APP_ENV", "production")
    with pytest.raises(RuntimeError, match=word):
        create_app(replace(safe(cfg), **change), db=AsyncMongoMockClient()["t"])


def test_production_hides_docs(cfg, monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    assert create_app(safe(cfg), db=AsyncMongoMockClient()["t"]).openapi_url is None


def test_ready(client):
    assert client.get("/ready").json() == {"status": "ok"}


def test_resend_mail(cfg, monkeypatch):
    sent = {}

    class Http:
        def __init__(self, **_): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *_): pass
        async def post(self, url, headers, json):
            sent.update(url=url, headers=headers, json=json)
            return type("R", (), {"raise_for_status": lambda self: None})()

    monkeypatch.setattr(mailer.httpx, "AsyncClient", Http)
    run(mailer.send_code(safe(cfg), "p@a.test", "reset", "123456"))
    assert sent["json"]["to"] == ["p@a.test"] and "123456" in sent["json"]["text"]
    assert sent["headers"]["Authorization"] == "Bearer k"


def test_quick_taps_are_one_reading_in_dates(client):
    h = bearer(register(client))
    for i, (sec, side) in enumerate([(0, "left"), (20, "right"), (59, "right"), (60, "left"), (200, "both")]):
        at = f"2026-03-10T09:{sec // 60:02d}:{sec % 60:02d}+00:00"
        client.post("/api/logs", headers=h, json=log_payload(id=f"a{i}", nostril_state=side, created_at=at))
    assert client.get("/api/logs/dates", headers=h).json() == [
        {"date": "2026-03-10", "count": 3, "left": 1, "right": 1, "both": 1}
    ]
    # Every tap is still there.
    assert len(client.get("/api/logs?date=2026-03-10", headers=h).json()) == 5
    assert settle([]) == []


def test_research_is_off_until_enabled(make_client):
    client = make_client(research_enabled=False)
    h = bearer(register(client))
    assert client.put("/api/settings", headers=h, json={"research_consent": True}).json()["research_consent"] is False
    assert client.get("/api/research/summary", headers=h).json()["available"] is False
    assert client.get("/api/research/export", headers={"X-Research-Key": "test-research-key"}).status_code == 503


def test_demo_account(client):
    pwd = CryptContext(schemes=["bcrypt"], bcrypt__rounds=4)
    for _ in range(2):  # running it again resets it
        count = run(make_demo(client.db, pwd, "review@avirlog.com", PASSWORD))
    tokens = client.post("/api/auth/login", json={"email": "review@avirlog.com", "password": PASSWORD}).json()
    assert tokens["user"]["email_verified"] is True
    assert sum(d["count"] for d in client.get("/api/logs/dates", headers=bearer(tokens)).json()) == count
    real = register(client)
    with pytest.raises(SystemExit):
        run(make_demo(client.db, pwd, real["email"], PASSWORD))
