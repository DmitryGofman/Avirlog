from datetime import datetime

import jwt
import pytest

from avirlog import mailer
from conftest import PASSWORD, bearer, last_code, new_email, register, run

API = "/api/auth"


def test_register_returns_tokens_and_user(client):
    body = register(client, name="Ada")
    assert body["token"] == body["access_token"]
    assert body["refresh_token"] and body["refresh_token"] != body["access_token"]
    user = body["user"]
    assert set(user) == {"id", "email", "name", "picture", "auth_provider", "email_verified", "created_at"}
    assert user["name"] == "Ada" and user["email_verified"] is False
    claims = jwt.decode(body["access_token"], options={"verify_signature": False})
    assert {"sub", "sid", "iat", "exp"} <= set(claims)
    assert claims["exp"] - claims["iat"] == 30 * 60


def test_register_duplicate_email_is_case_insensitive(client):
    body = register(client, email="Dup@Avirlog.com")
    r = client.post(f"{API}/register", json={"email": "dup@avirlog.com", "password": PASSWORD})
    assert r.status_code == 400 and r.json()["detail"] == "Email already registered"
    assert body["user"]["email"] == "dup@avirlog.com"


@pytest.mark.parametrize("password", ["short", "x" * 129])
def test_register_password_length(client, password):
    r = client.post(f"{API}/register", json={"email": new_email(), "password": password})
    assert r.status_code == 422


def test_login(client):
    reg = register(client)
    ok = client.post(f"{API}/login", json={"email": reg["email"], "password": PASSWORD})
    assert ok.status_code == 200
    assert ok.json()["token"] == ok.json()["access_token"]
    bad = client.post(f"{API}/login", json={"email": reg["email"], "password": "wrong-password"})
    unknown = client.post(f"{API}/login", json={"email": new_email(), "password": PASSWORD})
    for r in (bad, unknown):
        assert r.status_code == 401 and r.json()["detail"] == "Incorrect email or password"


def test_me_requires_a_live_session(client):
    assert client.get(f"{API}/me").status_code == 401
    assert client.get(f"{API}/me", headers={"Authorization": "Bearer junk"}).status_code == 401
    reg = register(client)
    assert client.get(f"{API}/me", headers=bearer(reg)).json()["email"] == reg["email"]


def test_refresh_rotates_and_old_token_is_single_use(client):
    reg = register(client)
    first = client.post(f"{API}/refresh", json={"refresh_token": reg["refresh_token"]})
    assert first.status_code == 200
    new = first.json()
    assert new["refresh_token"] != reg["refresh_token"]
    assert client.get(f"{API}/me", headers=bearer(new)).status_code == 200


def test_refresh_reuse_revokes_the_whole_session(client):
    reg = register(client)
    new = client.post(f"{API}/refresh", json={"refresh_token": reg["refresh_token"]}).json()
    replay = client.post(f"{API}/refresh", json={"refresh_token": reg["refresh_token"]})
    assert replay.status_code == 401
    # The legitimate holder of the newest token is cut off too, as is its access token.
    assert client.post(f"{API}/refresh", json={"refresh_token": new["refresh_token"]}).status_code == 401
    assert client.get(f"{API}/me", headers=bearer(new)).status_code == 401
    assert client.get(f"{API}/me", headers=bearer(reg)).status_code == 401


def test_refresh_unknown_and_expired_tokens(client):
    assert client.post(f"{API}/refresh", json={"refresh_token": "nope"}).status_code == 401
    reg = register(client)
    run(client.db.sessions.update_many({}, {"$set": {"expires_at": datetime(2020, 1, 1)}}))
    assert client.post(f"{API}/refresh", json={"refresh_token": reg["refresh_token"]}).status_code == 401
    assert client.get(f"{API}/me", headers=bearer(reg)).status_code == 401


def test_refresh_token_stored_only_as_hash(client):
    reg = register(client)
    stored = run(client.db.sessions.find_one({}))
    assert reg["refresh_token"] not in str(stored)


def test_logout_revokes_only_current_session(client):
    reg = register(client)
    other = client.post(f"{API}/login", json={"email": reg["email"], "password": PASSWORD}).json()
    r = client.post(f"{API}/logout", headers=bearer(reg), json={"refresh_token": reg["refresh_token"]})
    assert r.status_code == 200
    assert client.get(f"{API}/me", headers=bearer(reg)).status_code == 401
    assert client.post(f"{API}/refresh", json={"refresh_token": reg["refresh_token"]}).status_code == 401
    assert client.get(f"{API}/me", headers=bearer(other)).status_code == 200


def test_logout_without_body(client):
    reg = register(client)
    assert client.post(f"{API}/logout", headers=bearer(reg)).status_code == 200
    assert client.get(f"{API}/me", headers=bearer(reg)).status_code == 401


def test_logout_all(client):
    reg = register(client)
    other = client.post(f"{API}/login", json={"email": reg["email"], "password": PASSWORD}).json()
    assert client.post(f"{API}/logout-all", headers=bearer(reg)).status_code == 200
    for tokens in (reg, other):
        assert client.get(f"{API}/me", headers=bearer(tokens)).status_code == 401
        assert client.post(f"{API}/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code == 401


def test_forgot_does_not_reveal_accounts(client):
    reg = register(client)
    known = client.post(f"{API}/forgot", json={"email": reg["email"]})
    unknown = client.post(f"{API}/forgot", json={"email": new_email()})
    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json() == {"ok": True}


def test_reset_password_flow(client):
    reg = register(client)
    other = client.post(f"{API}/login", json={"email": reg["email"], "password": PASSWORD}).json()
    client.post(f"{API}/forgot", json={"email": reg["email"]})
    code = last_code(reg["email"])
    r = client.post(f"{API}/reset", json={"email": reg["email"], "code": code, "password": "brand new password"})
    assert r.status_code == 200 and r.json() == {"ok": True}
    assert client.post(f"{API}/login", json={"email": reg["email"], "password": PASSWORD}).status_code == 401
    assert client.post(f"{API}/login", json={"email": reg["email"], "password": "brand new password"}).status_code == 200
    for tokens in (reg, other):
        assert client.get(f"{API}/me", headers=bearer(tokens)).status_code == 401
    # Single use.
    again = client.post(f"{API}/reset", json={"email": reg["email"], "code": code, "password": "another password"})
    assert again.status_code == 400 and again.json()["detail"] == "Invalid or expired code"


def test_reset_rejects_wrong_expired_and_locked_codes(client):
    reg = register(client)
    email = reg["email"]
    client.post(f"{API}/forgot", json={"email": email})
    code = last_code(email)
    wrong = "000000" if code != "000000" else "111111"

    def reset(c):
        return client.post(f"{API}/reset", json={"email": email, "code": c, "password": "brand new password"})

    for _ in range(5):
        r = reset(wrong)
        assert r.status_code == 400 and r.json()["detail"] == "Invalid or expired code"
    # After five wrong attempts even the right code is dead.
    assert reset(code).status_code == 400

    client.post(f"{API}/forgot", json={"email": email})
    fresh = last_code(email)
    run(client.db.auth_codes.update_many({}, {"$set": {"expires_at": datetime(2020, 1, 1)}}))
    assert reset(fresh).status_code == 400

    assert client.post(f"{API}/reset", json={"email": new_email(), "code": "123456", "password": "brand new password"}).status_code == 400


def test_codes_are_stored_hashed(client):
    reg = register(client)
    code = last_code(reg["email"])
    stored = run(client.db.auth_codes.find_one({"email": reg["email"]}))
    assert code not in str(stored) and stored["purpose"] == "verify"


def test_verify_email(client):
    reg = register(client)
    code = last_code(reg["email"])
    wrong = "000000" if code != "000000" else "111111"
    assert client.post(f"{API}/verify", headers=bearer(reg), json={"code": wrong}).status_code == 400
    r = client.post(f"{API}/verify", headers=bearer(reg), json={"code": code})
    assert r.status_code == 200 and r.json()["user"]["email_verified"] is True
    assert client.get(f"{API}/me", headers=bearer(reg)).json()["email_verified"] is True
    assert client.post(f"{API}/verify", headers={}, json={"code": code}).status_code == 401


def test_verify_resend_issues_a_new_code(client):
    reg = register(client)
    assert client.post(f"{API}/verify/resend", headers=bearer(reg)).status_code == 200
    code = last_code(reg["email"])
    assert client.post(f"{API}/verify", headers=bearer(reg), json={"code": code}).status_code == 200
    sent = len(mailer.outbox)
    assert client.post(f"{API}/verify/resend", headers=bearer(reg)).status_code == 200
    assert len(mailer.outbox) == sent  # already verified: no mail


def test_change_password(client):
    reg = register(client)
    other = client.post(f"{API}/login", json={"email": reg["email"], "password": PASSWORD}).json()
    bad = client.post(f"{API}/change-password", headers=bearer(reg),
                      json={"current_password": "not it", "new_password": "a brand new password"})
    assert bad.status_code == 400 and bad.json()["detail"] == "Current password is incorrect"
    r = client.post(f"{API}/change-password", headers=bearer(reg),
                    json={"current_password": PASSWORD, "new_password": "a brand new password"})
    assert r.status_code == 200
    new = r.json()
    assert set(new) == {"access_token", "refresh_token"}
    assert client.get(f"{API}/me", headers=bearer(new)).status_code == 200
    assert client.get(f"{API}/me", headers=bearer(other)).status_code == 401
    assert client.post(f"{API}/refresh", json={"refresh_token": reg["refresh_token"]}).status_code == 401
    assert client.post(f"{API}/refresh", json={"refresh_token": new["refresh_token"]}).status_code == 200
    assert client.post(f"{API}/login", json={"email": reg["email"], "password": "a brand new password"}).status_code == 200


def test_rate_limit_per_email_and_ip(make_client):
    client = make_client(rate_limit_enabled=True, rate_limit_per_email=3, rate_limit_per_ip=6)
    body = {"email": new_email(), "password": "wrong-password"}
    codes = [client.post(f"{API}/login", json=body).status_code for _ in range(4)]
    assert codes == [401, 401, 401, 429]
    r = client.post(f"{API}/login", json=body)
    assert r.json()["detail"] == "Too many attempts. Try again later."
    # A different email is fine until the IP budget (6) is spent.
    assert client.post(f"{API}/login", json={**body, "email": new_email()}).status_code == 401
    assert client.post(f"{API}/login", json={**body, "email": new_email()}).status_code == 429


@pytest.mark.parametrize("path,body", [
    ("register", {"email": "a@avirlog.com", "password": "long enough pw"}),
    ("forgot", {"email": "a@avirlog.com"}),
    ("reset", {"email": "a@avirlog.com", "code": "123456", "password": "long enough pw"}),
    ("refresh", {"refresh_token": "x"}),
])
def test_rate_limit_covers_other_auth_routes(make_client, path, body):
    client = make_client(rate_limit_enabled=True, rate_limit_per_email=2, rate_limit_per_ip=2)
    statuses = [client.post(f"{API}/{path}", json=body).status_code for _ in range(3)]
    assert statuses[-1] == 429 and 429 not in statuses[:2]


def test_rate_limit_on_verify(make_client):
    client = make_client(rate_limit_enabled=True, rate_limit_per_email=2, rate_limit_per_ip=100)
    reg = register(client)
    statuses = [client.post(f"{API}/verify", headers=bearer(reg), json={"code": "000000"}).status_code for _ in range(3)]
    assert statuses == [400, 400, 429]


def test_delete_account_cascades(client):
    reg = register(client)
    h = bearer(reg)
    client.post("/api/logs", headers=h, json={"nostril_state": "left", "tags": [], "local_date": "2026-03-10", "local_hour": 9})
    client.put("/api/settings", headers=h, json={"research_consent": True})
    uid = reg["user"]["id"]
    assert client.delete(f"{API}/account", headers=h).status_code == 200
    assert client.get(f"{API}/me", headers=h).status_code == 401
    for name in ("users", "breath_logs", "user_settings", "sessions", "auth_codes", "consent_events"):
        key = "id" if name == "users" else "user_id"
        assert run(client.db[name].count_documents({key: uid})) == 0, name
    assert client.post(f"{API}/login", json={"email": reg["email"], "password": PASSWORD}).status_code == 401


def test_google_session_is_off_by_default(client):
    assert client.post(f"{API}/session", json={"session_id": "x"}).status_code == 503
