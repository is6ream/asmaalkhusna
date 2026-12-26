from datetime import UTC, datetime, timedelta
from uuid import uuid4

from test_islands_baseline import linked_family
from test_islands_voyage import begin, gesture, move, until, url
from test_learning_entry import call, pytestmark  # noqa: F401 - module-wide integration markers
from test_optional_accounts import guest

from zungara.islands.energy import restored


def complete(child, run, key=None):
    return call("POST", url(run) + "/complete", {"expectedVersion": run["version"]}, child, key or uuid4())


def test_refill_boundaries():
    now = datetime.now(UTC)
    hour = timedelta(hours=1)
    assert restored(3, now, now - timedelta(seconds=1)) == (3, now)
    assert restored(3, now, now) == (4, now + hour)
    assert restored(0, now, now + 4 * hour) == (5, None)


def test_errors_are_confirmed_once_and_zero_allows_free_practice():
    child, _ = guest("child")
    run = until(child, begin(child), "mercy")
    path = url(run) + "/actions"
    payload, key = gesture(run, "humans"), uuid4()
    result = call("POST", path, payload, child, key)
    assert result == call("POST", path, payload, child, key)
    assert result["energy"]["hearts"] == 4
    run = result["voyage"]
    for n in range(3, -1, -1):
        next_result = move(child, run, "humans")
        assert next_result["energy"]["nextRefillAt"] == result["energy"]["nextRefillAt"]
        assert next_result["energy"]["hearts"] == n
        run = next_result["voyage"]
    assert move(child, run, "everyone", status=409)["code"] == "no_energy"
    assert begin(child)["answered"] == 2
    practice = until(child, begin(child, "practice"), None)
    assert not complete(child, practice)["firstCredit"]
    assert not call("GET", "/me/collection", token=child)["badges"]


def test_sync_rolls_back_bad_batch_and_credits_once():
    parent, child, learner, _ = linked_family()
    run = until(child, begin(child), "mercy")
    lease = call("POST", url(run) + "/offline", token=child)
    assert move(child, run, "everyone", status=409)["code"] == "offline_reserved"
    batch = {"ticket": lease["ticket"], "actions": [gesture(run, "humans") | {"elapsed": 0}], "finish": True}
    path = url(run) + "/sync"
    call("POST", path, batch, child, uuid4(), 409)
    assert call("GET", "/me/energy", token=child)["hearts"] == 5
    batch["actions"].append(gesture(run, "everyone") | {"elapsed": 0, "expectedVersion": run["version"] + 1})
    key = uuid4()
    result = call("POST", path, batch, child, key)
    assert result == call("POST", path, batch, child, key)
    assert result["energy"]["hearts"] == 4 and result["receipt"]["firstCredit"]
    assert result["receipt"]["proofs"][2]["errors"] == 1
    assert len(call("GET", "/me/collection", token=child)["badges"]) == 1
    report = call("GET", f"/children/{learner}/reports/week", token=parent)
    assert report["newLessonCount"] == 1 and report["items"][0]["answers"][2]["assisted"]
    call("POST", path, batch, child, uuid4(), 409)
