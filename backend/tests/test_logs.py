from datetime import datetime, timedelta, timezone

import pytest

from avirlog.app import create_indexes
from conftest import bearer, log_payload, register, run

DAY = "2026-03-10"


@pytest.fixture
def user(client):
    return register(client)


def test_create_and_get_by_date(client, user):
    r = client.post("/api/logs", headers=bearer(user), json=log_payload(tags=["Work"]))
    assert r.status_code == 200
    log = r.json()
    assert log["nostril_state"] == "left" and "_id" not in log and "user_id" in log
    listed = client.get("/api/logs", headers=bearer(user), params={"date": DAY}).json()
    assert [row["id"] for row in listed] == [log["id"]]


def test_blend_pad_and_tz_round_trip(client, user):
    payload = log_payload(nostril_state="right", blend=80, left_open=30, right_open=40, tz_offset_minutes=180)
    log = client.post("/api/logs", headers=bearer(user), json=payload).json()
    stored = client.get("/api/logs", headers=bearer(user), params={"date": DAY}).json()[0]
    for key in ("blend", "left_open", "right_open", "tz_offset_minutes"):
        assert log[key] == stored[key] == payload[key]


def test_idempotent_create_first_write_wins(client, user):
    payload = log_payload(id="notif_0123456789")
    first = client.post("/api/logs", headers=bearer(user), json=payload)
    second = client.post("/api/logs", headers=bearer(user), json={**payload, "nostril_state": "right"})
    assert second.status_code == 200 and second.json()["nostril_state"] == "left"
    assert first.json()["id"] == second.json()["id"] == "notif_0123456789"
    assert len(client.get("/api/logs", headers=bearer(user), params={"date": DAY}).json()) == 1


def test_same_log_id_for_two_users(client, user):
    other = register(client)
    payload = log_payload(id="shared_id_12345")
    a = client.post("/api/logs", headers=bearer(user), json=payload)
    b = client.post("/api/logs", headers=bearer(other), json={**payload, "nostril_state": "right"})
    assert a.status_code == b.status_code == 200
    assert b.json() is not None and b.json()["nostril_state"] == "right"
    assert a.json()["user_id"] != b.json()["user_id"]
    # Patching by id only touches the caller's own row.
    client.patch("/api/logs/shared_id_12345", headers=bearer(other), json={"mood_score": 3})
    mine = client.get("/api/logs", headers=bearer(user), params={"date": DAY}).json()[0]
    assert mine["mood_score"] is None


def test_startup_replaces_legacy_global_id_index(client):
    run(client.db.breath_logs.drop_index("user_id_1_id_1"))
    run(client.db.breath_logs.create_index("id", unique=True, name="id_1"))
    run(create_indexes(client.db))
    names = run(client.db.breath_logs.index_information())
    assert "id_1" not in names and "user_id_1_id_1" in names


def test_delete_day_and_single(client, user):
    ids = [client.post("/api/logs", headers=bearer(user), json=log_payload()).json()["id"] for _ in range(3)]
    assert client.delete(f"/api/logs/{ids[0]}", headers=bearer(user)).status_code == 200
    assert client.delete(f"/api/logs/{ids[0]}", headers=bearer(user)).status_code == 404
    assert client.delete("/api/logs", headers=bearer(user), params={"date": DAY}).json() == {"deleted": 2}
    assert client.delete("/api/logs", headers=bearer(user)).status_code == 422


def test_list_requires_filter_and_supports_range(client, user):
    assert client.get("/api/logs", headers=bearer(user)).status_code == 400
    client.post("/api/logs", headers=bearer(user), json=log_payload())
    r = client.get("/api/logs", headers=bearer(user), params={"start": "2026-03-01", "end": "2026-03-31"})
    assert len(r.json()) == 1


def test_dates_summary_and_patch(client, user):
    log = client.post("/api/logs", headers=bearer(user), json=log_payload(created_at=f"{DAY}T09:00:00Z")).json()
    client.post("/api/logs", headers=bearer(user), json=log_payload(nostril_state="both", created_at=f"{DAY}T10:00:00Z"))
    row = client.get("/api/logs/dates", headers=bearer(user)).json()[0]
    assert (row["date"], row["count"], row["left"], row["both"]) == (DAY, 2, 1, 1)
    patched = client.patch(f"/api/logs/{log['id']}", headers=bearer(user),
                           json={"mood_score": 7, "tags": ["a"], "nostril_state": "right"}).json()
    assert (patched["mood_score"], patched["tags"], patched["nostril_state"]) == (7, ["a"], "right")


def test_user_scoping(client, user):
    other = register(client)
    log = client.post("/api/logs", headers=bearer(user), json=log_payload()).json()
    assert client.patch(f"/api/logs/{log['id']}", headers=bearer(other), json={"mood_score": 1}).status_code == 404
    assert client.delete(f"/api/logs/{log['id']}", headers=bearer(other)).status_code == 404
    assert client.get("/api/logs", headers=bearer(other), params={"date": DAY}).json() == []


@pytest.mark.parametrize("overrides", [
    {"local_date": "10-03-2026"},
    {"local_date": "2026-02-31"},
    {"local_date": "20260310"},
    {"local_hour": 24},
    {"nostril_state": "up"},
    {"tags": ["t"] * 21},
    {"tags": ["x" * 41]},
    {"mood_score": 11},
    {"id": ""},
    {"id": "x" * 129},
    {"created_at": "not a date"},
    {"created_at": "2999-01-01T00:00:00Z"},
])
def test_create_validation(client, user, overrides):
    assert client.post("/api/logs", headers=bearer(user), json=log_payload(**overrides)).status_code == 422


def test_query_dates_are_validated(client, user):
    h = bearer(user)
    assert client.get("/api/logs", headers=h, params={"date": "yesterday"}).status_code == 422
    assert client.get("/api/logs", headers=h, params={"start": "2026-13-01", "end": "2026-03-01"}).status_code == 422
    assert client.delete("/api/logs", headers=h, params={"date": "nope"}).status_code == 422
    assert client.patch("/api/logs/abc", headers=h, json={"tags": ["x" * 41]}).status_code == 422


def test_client_generated_ids_are_accepted(client, user):
    h = bearer(user)
    for key in ("notif_breath-1797612946_log-left", "a", "x" * 128):
        assert client.post("/api/logs", headers=h, json=log_payload(id=key)).json()["id"] == key


def test_create_keeps_offline_created_at(client, user):
    h = bearer(user)
    log = client.post("/api/logs", headers=h, json=log_payload(created_at="2026-03-10T08:00:00Z")).json()
    assert log["created_at"] == "2026-03-10T08:00:00+00:00"
    soon = (datetime.now(timezone.utc) + timedelta(hours=23)).isoformat()
    assert client.post("/api/logs", headers=h, json=log_payload(created_at=soon)).status_code == 200


def bulk_item(n, **extra):
    return {**log_payload(id=f"bulk_id_{n:04d}"), **extra}


def test_bulk_import_is_idempotent_and_keeps_created_at(client, user):
    created = "2026-01-05T08:30:00+00:00"
    logs = [bulk_item(1, created_at=created), bulk_item(2, created_at="2026-01-05T09:30:00Z"), bulk_item(3)]
    first = client.post("/api/logs/bulk", headers=bearer(user), json={"logs": logs})
    assert first.status_code == 200 and first.json() == {"imported": 3, "skipped": 0, "rejected": []}
    again = client.post("/api/logs/bulk", headers=bearer(user), json={"logs": logs + [bulk_item(4)]})
    assert again.json() == {"imported": 1, "skipped": 3, "rejected": []}
    rows = {r["id"]: r for r in client.get("/api/logs", headers=bearer(user), params={"date": DAY}).json()}
    assert len(rows) == 4
    assert rows["bulk_id_0001"]["created_at"] == created
    assert rows["bulk_id_0002"]["created_at"] == "2026-01-05T09:30:00+00:00"
    assert rows["bulk_id_0003"]["created_at"] > "2026-12"  # defaults to now


def test_bulk_duplicates_within_a_call_and_across_users(client, user):
    other = register(client)
    r = client.post("/api/logs/bulk", headers=bearer(user), json={"logs": [bulk_item(1), bulk_item(1)]})
    assert r.json() == {"imported": 1, "skipped": 1, "rejected": []}
    r = client.post("/api/logs/bulk", headers=bearer(other), json={"logs": [bulk_item(1)]})
    assert r.json() == {"imported": 1, "skipped": 0, "rejected": []}


def test_bulk_bad_rows_are_rejected_individually(client, user):
    h = bearer(user)
    rows = [
        bulk_item(1),
        bulk_item(2, local_date="2026-02-31"),
        bulk_item(3, nostril_state="up"),
        log_payload(),  # no id
        "garbage",
        bulk_item(4, created_at="2999-01-01T00:00:00Z"),
        bulk_item(5, id="notif_breath-1797612946_log-left"),
    ]
    r = client.post("/api/logs/bulk", headers=h, json={"logs": rows}).json()
    assert (r["imported"], r["skipped"]) == (2, 0)
    assert [x["id"] for x in r["rejected"]] == ["bulk_id_0002", "bulk_id_0003", None, None, "bulk_id_0004"]
    assert all(x["reason"] for x in r["rejected"])
    assert len(client.get("/api/logs", headers=h, params={"date": DAY}).json()) == 2


def test_bulk_limits(client, user):
    h = bearer(user)
    assert client.post("/api/logs/bulk", headers=h, json={"logs": []}).json() == {"imported": 0, "skipped": 0, "rejected": []}
    assert client.post("/api/logs/bulk", headers=h, json={"logs": [bulk_item(i) for i in range(500)]}).json()["imported"] == 500
    assert client.post("/api/logs/bulk", headers=h, json={"logs": [bulk_item(i) for i in range(501)]}).status_code == 422
    assert client.post("/api/logs/bulk", json={"logs": []}).status_code == 401
