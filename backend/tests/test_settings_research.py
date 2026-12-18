import json

import pytest

from avirlog.config import CONSENT_VERSION
from avirlog.routes.research import COLUMNS, participant_id
from conftest import RESEARCH_KEY, bearer, log_payload, register, run

RK = {"X-Research-Key": RESEARCH_KEY}


# ---------- Settings ----------

def test_settings_defaults_and_shape(client):
    data = client.get("/api/settings", headers=bearer(register(client))).json()
    for key in ("reminder_enabled", "reminder_interval_seconds", "theme", "skin", "advanced_style",
                "research_consent", "research_consent_at", "research_revoked_at", "research_consent_version"):
        assert key in data, key
    assert data["research_consent"] is False and data["research_revoked_at"] is None
    assert "reminder_interval_minutes" not in data


def test_partial_put_keeps_other_fields(client):
    h = bearer(register(client))
    client.put("/api/settings", headers=h, json={"reminder_interval_seconds": 300})
    data = client.put("/api/settings", headers=h, json={"advanced_logging": True}).json()
    assert data["advanced_logging"] is True and data["reminder_interval_seconds"] == 300
    assert client.get("/api/settings", headers=h).json()["advanced_logging"] is True


def test_put_settings_ignores_unknown_keys_and_stores_known_ones(client):
    h = bearer(register(client))
    r = client.put("/api/settings", headers=h, json={
        "haptics_enabled": False, "widget_tap_feedback": False, "reminder_sound": False,
        "advanced_style": "pad", "reminder_style": "live", "some_future_key": 1, "id": "hack", "user_id": "x",
    })
    assert r.status_code == 200
    data = r.json()
    assert (data["haptics_enabled"], data["widget_tap_feedback"], data["reminder_sound"]) == (False, False, False)
    assert (data["advanced_style"], data["reminder_style"]) == ("pad", "live")
    assert "some_future_key" not in data and data["id"] != "hack" and data["user_id"] != "x"


def test_consent_is_stamped_and_logged_append_only(client):
    user = register(client)
    h = bearer(user)
    on = client.put("/api/settings", headers=h,
                    json={"research_consent": True, "research_consent_at": "1999-01-01T00:00:00"}).json()
    assert on["research_consent"] is True and not on["research_consent_at"].startswith("1999")
    assert on["research_consent_version"] == CONSENT_VERSION
    client.put("/api/settings", headers=h, json={"research_consent": True})  # unchanged: no event
    off = client.put("/api/settings", headers=h, json={"research_consent": False}).json()
    assert off["research_consent"] is False and off["research_revoked_at"] is not None
    client.put("/api/settings", headers=h, json={"theme": "dark"})  # unrelated: no event
    events = run(client.db.consent_events.find({"user_id": user["user"]["id"]}).sort("at", 1).to_list(10))
    assert [(e["granted"], e["version"]) for e in events] == [(True, CONSENT_VERSION), (False, CONSENT_VERSION)]


def test_export_contains_user_data(client):
    user = register(client)
    client.post("/api/logs", headers=bearer(user), json=log_payload())
    data = client.get("/api/export", headers=bearer(user)).json()
    assert data["user"]["email"] == user["email"] and len(data["logs"]) == 1 and "settings" in data


# ---------- Research export ----------

def consenting_user(client, logs=1, consent=True, **log_extra):
    user = register(client)
    h = bearer(user)
    if consent:
        client.put("/api/settings", headers=h, json={"research_consent": True})
    for hour in range(logs):
        client.post("/api/logs", headers=h, json=log_payload(
            local_hour=hour, mood_score=6, note="private note", tags=["Work"], blend=70, **log_extra))
    return user


def export_json(client, **params):
    r = client.get("/api/research/export", headers=RK, params=params)
    assert r.status_code == 200, r.text
    return r.json()


def test_export_rows_have_only_research_fields(client):
    user = consenting_user(client, logs=2)
    rows = export_json(client)
    assert len(rows) == 2
    pid = participant_id("test-pepper", user["user"]["id"])
    for row in rows:
        assert tuple(row) == COLUMNS and row["participant_id"] == pid and len(pid) == 16
        assert row["mood_score"] == 6 and row["blend"] == 70
    blob = json.dumps(rows)
    for secret in (user["email"], user["user"]["id"], "private note", "Work"):
        assert secret not in blob
    assert not {"email", "name", "user_id", "note", "tags", "id"} & set(rows[0])


def test_export_includes_only_consenting_users(client):
    consenting_user(client, logs=1)
    consenting_user(client, logs=3, consent=False)
    assert len(export_json(client)) == 1


def test_revoking_consent_removes_rows_and_regranting_restores(client):
    user = consenting_user(client, logs=2)
    h = bearer(user)
    assert len(export_json(client)) == 2
    client.put("/api/settings", headers=h, json={"research_consent": False})
    assert export_json(client) == []
    client.put("/api/settings", headers=h, json={"research_consent": True})
    assert len(export_json(client)) == 2


def test_export_date_filters_and_csv(client):
    user = consenting_user(client, logs=1)
    client.post("/api/logs", headers=bearer(user), json=log_payload(local_date="2026-04-01"))
    assert len(export_json(client, since="2026-04-01")) == 1
    assert len(export_json(client, until="2026-03-31")) == 1
    assert len(export_json(client, since="2026-03-01", until="2026-04-30")) == 2
    r = client.get("/api/research/export", headers=RK, params={"format": "csv"})
    assert r.headers["content-type"].startswith("text/csv")
    lines = r.text.strip().splitlines()
    assert lines[0] == ",".join(COLUMNS) and len(lines) == 3
    assert "private note" not in r.text and user["email"] not in r.text
    april = next(line for line in lines[1:] if "2026-04-01" in line).split(",")
    assert april[COLUMNS.index("blend")] == ""


def test_export_validation(client):
    assert client.get("/api/research/export", headers=RK, params={"since": "April"}).status_code == 422
    assert client.get("/api/research/export", headers=RK, params={"format": "xml"}).status_code == 422


def test_export_streams_every_row(client):
    # Kept small: mongomock's async cursor is quadratic. The code path has no row cap (no to_list).
    user = consenting_user(client, logs=0)
    docs = [{"id": f"id_{i:06d}", "user_id": user["user"]["id"], "nostril_state": "left", "local_date": "2026-03-10",
             "local_hour": 1, "created_at": f"2026-03-10T00:00:00.{i:06d}+00:00"} for i in range(1500)]
    run(client.db.breath_logs.insert_many(docs))
    assert len(export_json(client)) == 1500


def test_research_key_checks(client, make_client):
    url = "/api/research/export"
    assert client.get(url).status_code == 401
    assert client.get(url, headers={"X-Research-Key": "wrong"}).status_code == 403
    assert client.get(url, headers={"X-Research-Key": "second-key"}).status_code == 200
    assert client.get("/api/research/dictionary", headers={"X-Research-Key": "wrong"}).status_code == 403
    assert client.get(url, headers=bearer(register(client))).status_code == 401  # a user token is not a key
    for overrides in ({"research_api_keys": ()}, {"research_pepper": ""}):
        unset = make_client(**overrides)
        assert unset.get(url, headers=RK).status_code == 503
        assert unset.get("/api/research/dictionary", headers=RK).status_code == 503


def test_every_export_is_logged_without_the_key(client):
    consenting_user(client, logs=2)
    export_json(client, since="2026-01-01")
    client.get("/api/research/export", headers=RK, params={"format": "csv"})
    entries = run(client.db.research_access_log.find({}).sort("at", 1).to_list(10))
    assert len(entries) == 2
    first = entries[0]
    assert first["row_count"] == 2 and first["params"]["since"] == "2026-01-01"
    assert len(first["key_fingerprint"]) == 8 and first["at"] and first["ip"]
    assert RESEARCH_KEY not in str(entries)
    assert entries[1]["params"]["format"] == "csv"


def test_rejected_export_is_not_logged(client):
    client.get("/api/research/export", headers={"X-Research-Key": "wrong"})
    assert run(client.db.research_access_log.count_documents({})) == 0


def test_dictionary(client):
    d = client.get("/api/research/dictionary", headers=RK).json()
    assert d["consent_version"] == CONSENT_VERSION and d["inclusion_rule"]
    assert [c["name"] for c in d["columns"]] == list(COLUMNS)
    assert all(c["description"] for c in d["columns"])


# ---------- Research summary ----------

def test_summary_needs_login(client):
    assert client.get("/api/research/summary").status_code == 401


def test_summary_hidden_below_min_cohort(client):
    for _ in range(2):  # min cohort in tests is 3
        consenting_user(client)
    consenting_user(client, consent=False)
    viewer = register(client)
    assert client.get("/api/research/summary", headers=bearer(viewer)).json() == {"available": False, "participants": 2}


def test_summary_aggregates_consenting_cohort(client):
    for state in ("left", "right", "both"):
        consenting_user(client, logs=2, nostril_state=state)
    consenting_user(client, logs=5, consent=False)
    data = client.get("/api/research/summary", headers=bearer(register(client))).json()
    assert data["available"] is True and data["participants"] == 3 and data["logs"] == 6
    assert sorted(data["share"].values()) == [0.333, 0.333, 0.334]
    assert sum(data["share"].values()) == pytest.approx(1.0)
    assert len(data["by_hour"]) == 24
    assert data["by_hour"][0] == {"hour": 0, "left": 1, "right": 1, "both": 1}
    assert data["by_hour"][5] == {"hour": 5, "left": 0, "right": 0, "both": 0}
    assert set(data) == {"available", "participants", "logs", "share", "by_hour"}


def test_summary_drops_revoked_participants(client):
    users = [consenting_user(client) for _ in range(3)]
    viewer = bearer(register(client))
    assert client.get("/api/research/summary", headers=viewer).json()["available"] is True
    client.put("/api/settings", headers=bearer(users[0]), json={"research_consent": False})
    assert client.get("/api/research/summary", headers=viewer).json() == {"available": False, "participants": 2}


def test_server_module_exposes_app(monkeypatch):
    monkeypatch.setenv("JWT_SECRET", "s")
    monkeypatch.setenv("MONGO_URL", "mongodb://localhost:27017")
    monkeypatch.setenv("DB_NAME", "x")
    import server
    paths = {route.path for route in server.app.routes}
    assert {"/health", "/api/auth/register", "/api/logs/bulk", "/api/research/export"} <= paths
