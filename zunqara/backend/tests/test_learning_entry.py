import json
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Barrier
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4

import pytest
from sqlalchemy import select, update

from zungara.identity.infrastructure.models import account, device_pairing, session
from zungara.identity.infrastructure.store import digest
from zungara.infrastructure.postgres import DatabaseRole, database


pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(not os.getenv("B1_TEST_PASSWORD"), reason="requires disposable B1 fixtures"),
]
BASE = "http://api:8080/api/v1"


def call(method, route, body=None, token=None, key=None, expected=200, *, app=None):
    headers = {"Content-Type": "application/json"}
    if app:
        headers["X-Zungara-App"] = app
    if token:
        headers["Authorization"] = "Bearer " + token
    if key:
        headers["Idempotency-Key"] = str(key)
    request = Request(BASE + route, method=method, headers=headers,
                      data=None if body is None else json.dumps(body).encode())
    try:
        response = urlopen(request, timeout=15)
    except HTTPError as error:
        response = error
    with response:
        payload = response.read()
        result = json.loads(payload) if payload else None
        assert response.headers["Cache-Control"] == "no-store"
        assert response.headers["X-Request-ID"]
        if expected is not None:
            assert response.status == expected, (method, route, response.status, result)
            return result
        return response.status, result


def exchange(code, device_id=None, expected=200):
    return call("POST", "/sessions/child", {"code": code, "deviceId": str(device_id or uuid4())}, expected=expected)


def login(email, password, expected=200):
    return call("POST", "/sessions/adult",
                {"login": email, "password": password, "deviceId": str(uuid4())}, expected=expected)


@pytest.fixture(scope="module")
def setup():
    password = os.environ["B1_TEST_PASSWORD"]
    adult = login("zungara-parent-a@example.com", password)
    outsider = login("zungara-parent-b@example.com", password)
    token = adult["accessToken"]
    family = call("POST", "/families", {"timeZone": "Asia/Yekaterinburg"}, token, uuid4(), 201)
    child_path = f"/families/{family['id']}/children"
    children = [
        call("POST", child_path, {"displayName": name, "ageBand": band, "avatarKey": "bird"}, token, uuid4(), 201)
        for name, band in [("Алия", "3-5"), ("Юсуф", "6-8")]
    ]
    courses = {value["code"]: value for value in call("GET", "/catalog/courses", token=token)}
    return adult, outsider, family, children, courses


def test_bad_password_equals_unknown_account():
    first = login("zungara-parent-a@example.com", "wrong-password", 401)
    second = login("unknown-person@example.com", "wrong-password", 401)
    assert first["code"] == second["code"] == "unauthorized"
    assert first["message"] == second["message"]
    error = call("POST", "/sessions/adult",
                 {"login": "not-an-address", "password": "forbidden-debug-value", "deviceId": str(uuid4())}, expected=422)
    assert "forbidden-debug-value" not in repr(error)


def test_family_isolation_validation_and_receipts(setup):
    adult, outsider, family, children, _ = setup
    own, foreign = adult["accessToken"], outsider["accessToken"]
    path = f"/families/{family['id']}/children"
    assert {c["id"] for c in call("GET", path, token=own)} == {c["id"] for c in children}
    assert call("GET", "/families", token=foreign) == []
    call("GET", path, token=foreign, expected=404)
    call("POST", path, {"displayName": "Чужой", "ageBand": "3-5", "avatarKey": "bird"}, foreign, uuid4(), 404)
    call("POST", "/families", {"timeZone": "Not/IANA"}, own, uuid4(), 422)
    call("POST", path, {"displayName": "  ", "ageBand": "6-8", "avatarKey": "bird"}, own, uuid4(), 422)
    key = uuid4()
    body = {"timeZone": "UTC"}
    first = call("POST", "/families", body, own, key, 201)
    assert call("POST", "/families", body, own, key, 201) == first
    assert call("POST", "/families", {"timeZone": "Asia/Yekaterinburg"}, own, key, 409)["code"] == "idempotency_mismatch"


def test_course_choice_and_child_scope(setup):
    adult, outsider, _, children, courses = setup
    own, foreign = adult["accessToken"], outsider["accessToken"]
    alia, yusuf = (c["id"] for c in children)
    path = f"/children/{yusuf}/learning-plan"
    default = call("GET", path, token=own)
    assert default["version"] == 0 and default["activeCourse"] == courses["names"]
    call("GET", path, token=foreign, expected=404)
    key = uuid4()
    body = {"courseId": courses["letters"]["courseId"], "expectedVersion": 0}
    chosen = call("PUT", path, body, own, key)
    assert chosen["version"] == 1 and chosen["selection"] == "parent"
    assert call("PUT", path, body, own, key) == chosen
    assert call("PUT", path, body, own, uuid4(), 409)["currentVersion"] == 1
    code = call("POST", f"/children/{yusuf}/pairings", token=own, expected=201)["code"]
    device = uuid4()
    child = exchange(code, device)
    token = child["accessToken"]
    assert child["learnerId"] == yusuf and child["mode"] == "child" and child["deviceId"] == str(device)
    other_code = call("POST", f"/children/{alia}/pairings", token=own, expected=201)["code"]
    alia_token = exchange(other_code)["accessToken"]
    entry = call("GET", "/me/learning-entry", token=token)
    assert entry["plan"] == chosen and entry["nextAction"]["lesson"]["title"] == "Алиф и ба"
    assert entry["progress"]["availableCount"] == 14 and entry["progress"]["completedCount"] == 0
    assert call("GET", "/me/learning-entry", token=alia_token)["nextAction"]["lesson"]["title"] == "Ар-Рахман"
    assert call("GET", "/catalog/courses", token=token) == [courses["letters"]]
    names = courses["names"]["releaseId"]
    call("GET", f"/catalog/releases/{names}/lessons", token=token, expected=404)
    call("GET", "/families", token=token, expected=403)
    call("GET", f"/children/{alia}/learning-plan", token=token, expected=403)
    call("POST", f"/children/{yusuf}/pairings", token=foreign, expected=404)
    call("GET", "/me/learning-entry", token=own, expected=403)
    body = {"courseId": courses["names"]["courseId"], "expectedVersion": 1}
    call("PUT", path, body, own, uuid4())
    assert call("GET", "/me/learning-entry", token=token)["nextAction"]["lesson"]["title"] == "Ар-Рахман"
    call("DELETE", f"/children/{yusuf}/devices/{device}", token=own, expected=204)
    call("GET", "/me/learning-entry", token=token, expected=401)
    assert call("GET", "/me/learning-entry", token=alia_token)["plan"]["learnerId"] == alia


def test_concurrent_pairing_and_single_use(setup):
    adult, _, _, children, _ = setup
    token = adult["accessToken"]
    endpoint = f"/children/{children[0]['id']}/pairings"
    replaced = call("POST", endpoint, token=token, expected=201)["code"]
    code = call("POST", endpoint, token=token, expected=201)["code"]
    exchange(replaced, expected=401)
    barrier = Barrier(2)

    def contender(_):
        barrier.wait(timeout=10)
        return exchange(code, expected=None)

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(contender, range(2)))
    assert sorted(status for status, _ in results) == [200, 401]
    token = next(reply["accessToken"] for status, reply in results if status == 200)
    exchange(code, expected=401)
    call("DELETE", "/sessions/current", token=token, expected=204)
    call("GET", "/me/learning-entry", token=token, expected=401)


def test_concurrent_course_changes_use_the_same_version_once(setup):
    adult, _, family, _, courses = setup
    own = adult["accessToken"]
    profile = call("POST", f"/families/{family['id']}/children",
                   {"displayName": "Test race", "ageBand": "6-8", "avatarKey": "bird"}, own, uuid4(), 201)
    endpoint = f"/children/{profile['id']}/learning-plan"
    barrier = Barrier(2)

    def choose(course):
        body = {"courseId": courses[course]["courseId"], "expectedVersion": 0}
        barrier.wait(timeout=10)
        return call("PUT", endpoint, body, own, uuid4(), expected=None)

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(choose, ["names", "letters"]))
    assert sorted(status for status, _ in results) == [200, 409]
    saved = next(value for status, value in results if status == 200)
    assert saved["version"] == 1
    assert call("GET", endpoint, token=own) == saved


def test_expiry_and_only_hashes_are_stored(setup):
    adult, _, _, children, _ = setup
    endpoint = f"/children/{children[0]['id']}/pairings"
    code = call("POST", endpoint, token=adult["accessToken"], expected=201)["code"]
    engine = database(DatabaseRole.APP)
    try:
        with engine.begin() as conn:
            count = conn.execute(update(device_pairing).where(device_pairing.c.digest == digest(code))
                                 .values(expires_at=datetime.now(UTC) - timedelta(seconds=1))).rowcount
            assert count == 1
            assert conn.scalar(select(session.c.digest).where(session.c.digest == digest(adult["accessToken"])))
            assert conn.scalar(select(account.c.password_hash).where(account.c.login == "zungara-parent-a@example.com")).startswith("$argon2id$")
        exchange(code, expected=401)
    finally:
        engine.dispose()
