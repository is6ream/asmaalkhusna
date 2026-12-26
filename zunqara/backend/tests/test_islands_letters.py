from uuid import uuid4

from test_islands_baseline import legacy_credit, linked_family
from test_islands_energy import complete
from test_islands_voyage import correct, move, url
from test_learning_entry import call, pytestmark  # noqa: F401 - module-wide integration markers
from test_optional_accounts import guest


def test_letter_to_two_skills_to_week_and_no_second_payment():
    parent, child, learner, _ = linked_family()
    outsider, _ = guest("adult")
    base = f"/children/{learner}"
    body = {"message": "Алия, вспомним имя?"}
    call("POST", base + "/reviews", body, parent, uuid4(), 409)
    legacy_credit(child)
    key = uuid4()
    task = call("POST", base + "/reviews", body, parent, key)
    assert task == call("POST", base + "/reviews", body, parent, key)
    call("POST", base + "/reviews", body, parent, uuid4(), 409)
    call("GET", base + "/diary", token=outsider, expected=404)
    (item,) = call("GET", "/me/letters", token=child)["items"]
    assert item["message"] == body["message"] and item["coins"] == 0
    run = call("POST", "/me/letters/" + item["id"] + "/review", token=child)
    assert run["scene"] == "sound"
    run = correct(child, run)
    run = move(child, run, kind="hint")["voyage"]
    run = correct(child, run)
    key = uuid4()
    receipt = complete(child, run, key)
    assert receipt["coins"] == 10 and not receipt["firstCredit"]
    assert complete(child, run, key) == receipt
    result = call("GET", base + "/results/" + task["id"], token=parent)
    assert [q["assisted"] for q in result["proofs"]] == [False, True]
    assert result["status"] == "complete" and result["coins"] == 10
    week = call("GET", base + "/reports/week", token=parent)
    assert week["lessonAttemptCount"] == week["newLessonCount"] == week["serviceSessionCount"] == 1
    assert len(week["items"]) == 2 and len(week["items"][0]["answers"]) == 2
    assert call("GET", "/me/wallet", token=child)["balance"] == 20
    assert call("GET", "/me/energy", token=child)["hearts"] == 5


def test_cancel_review_cannot_claim():
    parent, child, learner, _ = linked_family()
    legacy_credit(child)
    path = f"/children/{learner}/reviews"
    task = call("POST", path, {}, parent, uuid4())
    run = call("POST", "/me/letters/" + task["id"] + "/review", token=child)
    call("PUT", path + "/" + task["id"] + "/cancel", {"expectedVersion": 2}, parent, uuid4())
    call("GET", url(run), token=child, expected=409)
    assert call("GET", "/me/wallet", token=child)["balance"] == 10
