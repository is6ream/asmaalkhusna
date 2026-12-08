from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest

from test_learning_entry import call, pytestmark
from test_lesson_attempts import assign, device, make_platform, new_child, progress, start, tasks
from zungara.application import Rejection
from zungara.identity.application import Principal
from zungara.learning.offline import encode_lease, require_lease


@pytest.fixture(scope="module")
def platform():
    return make_platform("zungara-release-reader@example.com")


def test_offline_access_atomic_replay_and_progress_after_reconnect(platform):
    owner, _, _, courses, lessons = platform
    child_id = new_child(platform, "Офлайн")
    sibling = new_child(platform, "Соседний профиль")
    tablet = device(owner, child_id)
    second_tablet = device(owner, child_id)
    sibling_token = device(owner, sibling)
    run = start(tablet, lessons["letters"][0])
    url = f"/me/attempts/{run['id']}"
    assert call("GET", url + "/offline", token=owner, expected=403)["code"] == "forbidden"
    assert call("GET", url + "/offline", token=sibling_token, expected=404)["code"] == "not_found"
    packet = call("GET", url + "/offline", token=tablet)
    assert packet["attempt"] == run and len(packet["steps"]) == 3
    actions = [dict(kind="answer", stepId=step["id"], choiceId=step["correct"], expectedVersion=index)
               for index, step in enumerate(packet["steps"], start=1)]
    wrong_actions = [actions[0], actions[1] | {"stepId": "first-letter"}]
    key = uuid4()
    body = {"lease": packet["lease"], "actions": actions, "completeVersion": 4}
    assert call("POST", url + "/sync", body, second_tablet, uuid4(), 404)["code"] == "not_found"
    assert call("POST", url + "/sync", body | {"lease": packet["lease"][::-1]}, tablet, uuid4(), 422)[
        "code"
    ] == "invalid_offline_lease"
    assert call("POST", url + "/sync", body | {"actions": wrong_actions}, tablet, key, 409)["code"] == "step_mismatch"
    assert call("GET", url, token=tablet) == run
    assert progress(owner, child_id, courses["letters"])["completedCount"] == 0

    plan = f"/children/{child_id}/learning-plan"
    call("PUT", plan, {"courseId": courses["names"]["courseId"], "expectedVersion": 1}, owner, uuid4())
    assert call("POST", url + "/sync", body, tablet, key, 404)["code"] == "not_found"
    call("PUT", plan, {"courseId": courses["letters"]["courseId"], "expectedVersion": 2}, owner, uuid4())
    result = call("POST", url + "/sync", body, tablet, key)
    assert result["outcomes"] == ["correct"] * 3 and result["attempt"]["state"] == "completed"
    assert result["completion"]["firstCredit"]
    assert call("POST", url + "/sync", body, tablet, key) == result
    assert call("GET", url + "/offline", token=tablet, expected=409)["code"] == "attempt_closed"
    assert progress(owner, child_id, courses["letters"])["completedCount"] == 1
    assert progress(owner, sibling, courses["letters"])["completedCount"] == 0


def test_assigned_rahman_sync_confirms_one_reward_for_the_right_child(platform):
    parent, _, _, courses, lessons = platform
    child = new_child(platform, "Юсуф", "names")
    sibling = new_child(platform, "Юсуф", "names")
    token = device(parent, child)
    rahman, = lessons["names"]
    task = assign(parent, child, rahman)
    independent = start(token, rahman)
    assert independent["assignmentId"] is None
    assert tasks(parent, child)[0]["status"] == "pending"

    attempt = start(token, rahman, task["id"])
    endpoint = f"/me/attempts/{attempt['id']}"
    packet = call("GET", endpoint + "/offline", token=token)
    report = f"/children/{child}/reports/week"
    assert call("GET", report, token=parent)["items"] == []
    assert progress(parent, child, courses["names"])["completedCount"] == 0
    assert tasks(parent, child)[0]["status"] == "in_progress"

    gifts = ["rain", "apple", "hug", "cat", "bed"]
    actions = [
        {
            "kind": "answer",
            "stepId": "gifts",
            "choiceId": gift,
            "expectedVersion": attempt["version"] + index,
        }
        for index, gift in enumerate(gifts)
    ]
    actions.append({
        "kind": "answer",
        "stepId": "thanks",
        "choiceId": "sun",
        "expectedVersion": attempt["version"] + len(gifts),
    })
    command = {"lease": packet["lease"], "actions": actions, "completeVersion": attempt["version"] + len(actions)}
    key = uuid4()
    confirmed = call("POST", endpoint + "/sync", command, token, key)
    assert call("POST", endpoint + "/sync", command, token, key) == confirmed

    result = confirmed["completion"]
    assert result["courseComplete"] and result["nextLesson"] is None
    assert result["assignmentFulfilled"] and result["firstCredit"]
    assert result["awardKey"] == "names.ar-rahman.card"
    assert tasks(parent, child)[0]["fulfilledByAttemptId"] == attempt["id"]
    item, = call("GET", report, token=parent)["items"]
    assert item["id"] == attempt["id"] and item["source"] == "parent_assignment"
    assert len(item["answers"]) == 6
    assert call("GET", f"/children/{sibling}/reports/week", token=parent)["items"] == []



def test_signed_offline_package_expires_and_is_bound_to_child_and_device():
    subject = Principal("unused", uuid4(), uuid4(), uuid4(), "child")
    now = datetime.now(UTC)
    run, revision = uuid4(), uuid4()
    key = b"test-signing-key"
    token, expiry = encode_lease(key, subject, run, revision, now)
    require_lease(key, token, subject, run, revision, now + timedelta(days=6))
    with pytest.raises(Rejection) as rejected:
        require_lease(key, token, subject, run, revision, expiry)
    assert rejected.value.status == 409 and rejected.value.code == "offline_lease_expired"
