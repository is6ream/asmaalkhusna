from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest

from test_learning_entry import call, pytestmark
from test_lesson_attempts import device, finish, lesson_body, make_platform, new_child, progress, respond, start


@pytest.fixture(scope="module")
def platform():
    return make_platform("zungara-release-reader@example.com")


def study_rahman(token, lesson):
    run = start(token, lesson)
    for choice in ("apple", "rain", "hug", "cat", "bed", "apple"):
        # The first game records distinct choices; the last apple is for the gratitude scene.
        if choice not in {option["id"] for option in run["currentStep"]["choices"]}:
            choice = run["currentStep"]["choices"][0]["id"]
        run = respond(token, run, choice)["attempt"]
    return finish(token, run)


def test_family_services_are_separate_from_course_credit(platform):
    parent, foreign, _, courses, lessons = platform
    learner = new_child(platform, "Разные сервисы", "names")
    sibling = new_child(platform, "Без сервисов", "names")
    child = device(parent, learner)
    other_child = device(parent, sibling)
    lesson = lessons["names"][0]
    target = lesson_body(lesson)
    parent_url = f"/children/{learner}/services"
    child_url = "/me/services"

    def assign(kind, expected=201, key=None, token=parent):
        return call("POST", parent_url + "/assignments", target | {"kind": kind}, token, key or uuid4(), expected)

    assert assign("review", 409)["code"] == "lesson_credit_required"
    assert assign("audio", 404, token=foreign)["code"] == "not_found"
    assert call("GET", parent_url, token=child, expected=403)["code"] == "forbidden"
    assert call("GET", child_url, token=parent, expected=403)["code"] == "forbidden"
    assert study_rahman(child, lesson)["firstCredit"]

    key = uuid4()
    assigned = assign("review", key=key)
    # A legacy platform service has no island letter and cannot be cancelled as one.
    assert call("PUT", f"/children/{learner}/reviews/{assigned['id']}/cancel",
                {"expectedVersion": 1}, parent, uuid4(), 409)["code"] == "assignment_closed"
    assert assign("review", key=key) == assigned
    assert assign("review", 409)["code"] == "service_active"
    assert call("GET", child_url, token=child)[0]["id"] == assigned["id"]
    assert call("GET", child_url, token=other_child) == []
    review_body = target | {"kind": "review", "assignmentId": assigned["id"]}
    assert call("POST", child_url + "/sessions", review_body, other_child, uuid4(), 409)
    review = call("POST", child_url + "/sessions", review_body, child, uuid4())
    assert review["status"] == "active" and review["version"] == 2
    review_url = child_url + f"/sessions/{review['id']}/complete"
    assert call("PUT", review_url, {"expectedVersion": 2, "attemptId": str(uuid4())}, child, uuid4(), 409)[
        "code"
    ] == "review_evidence_required"
    repeat = study_rahman(child, lesson)
    assert not repeat["firstCredit"]
    finish_key = uuid4()
    done = call("PUT", review_url, {"expectedVersion": 2, "attemptId": repeat["attemptId"]}, child, finish_key)
    assert done["sourceAttemptId"] == repeat["attemptId"] and done["status"] == "complete"
    assert call("PUT", review_url, {"expectedVersion": 2, "attemptId": repeat["attemptId"]}, child, finish_key) == done

    home_task = assign("home")
    assert "поблагодарить" in home_task["homePrompt"]
    home_body = target | {"assignmentId": home_task["id"]}
    assert call("POST", parent_url + "/home-practice", home_body, child, uuid4(), 403)["code"] == "forbidden"
    confirmed = call("POST", parent_url + "/home-practice", home_body, parent, uuid4())
    assert confirmed["confirmedByParent"] and confirmed["status"] == "complete"

    world = call("POST", child_url + "/sessions", target | {"kind": "world"}, child, uuid4())
    assert call("PUT", child_url + f"/sessions/{world['id']}/complete", {"expectedVersion": world["version"]},
                child, uuid4())["status"] == "complete"

    audio_task = assign("audio")
    audio = call("POST", child_url + "/sessions", target | {"kind": "audio", "assignmentId": audio_task["id"]},
                 child, uuid4())
    audio_base = child_url + f"/sessions/{audio['id']}"
    assert call("PUT", audio_base + "/complete", {"expectedVersion": audio["version"]}, child, uuid4(), 409)[
        "code"
    ] == "service_not_ready"
    recording = audio["audio"]
    for offset in range(0, recording["durationMs"], 15000):
        end = min(offset + 15000, recording["durationMs"])
        audio = call("PUT", audio_base + "/audio",
                     {"sha256": recording["sha256"], "expectedVersion": audio["version"], "positionMs": end,
                      "played": {"startMs": offset, "endMs": end}}, child, uuid4())
    assert audio["playback"]["complete"]
    assert call("PUT", audio_base + "/complete", {"expectedVersion": audio["version"]}, child, uuid4())["status"] == "complete"
    assert progress(parent, learner, courses["names"])["completedCount"] == 1

    cancelled = assign("world")
    cancel_url = parent_url + f"/assignments/{cancelled['id']}/cancel"
    assert call("PUT", cancel_url, {"expectedVersion": 1}, foreign, uuid4(), 404)["code"] == "not_found"
    assert call("PUT", cancel_url, {"expectedVersion": 1}, parent, uuid4())["status"] == "cancelled"
    history = call("GET", child_url + "?history=true", token=child)
    assert [(item["id"], item["status"]) for item in history] == [
        (cancelled["id"], "cancelled"), (audio["id"], "complete"),
        (home_task["id"], "complete"), (review["id"], "complete"),
    ]
    assert call("GET", child_url + "?history=true", token=other_child) == []
    page = call("GET", parent_url + "?limit=1", token=parent)
    assert page["nextOffset"] == 1 and page["completedCounts"] == dict.fromkeys(("review", "audio", "world", "home"), 1)
    assert call("GET", parent_url, token=foreign, expected=404)["code"] == "not_found"
    assert call("GET", f"/children/{sibling}/services", token=parent)["items"] == []
    today = datetime.now(UTC).date()
    query = f"?kind=review&startDate={today - timedelta(days=1)}&through={today + timedelta(days=1)}"
    assert call("GET", parent_url + "?startDate=0001-01-01&through=0001-01-01", token=parent, expected=422)[
        "code"
    ] == "invalid_service_window"
    filtered = call("GET", parent_url + query, token=parent)
    assert [item["id"] for item in filtered["items"]] == [review["id"]]
    assert filtered["completedCounts"]["home"] == 0

    weekly = f"/children/{learner}/reports/week"
    first = call("GET", weekly + "?limit=2", token=parent)
    assert first["lessonAttemptCount"] == 2 and first["newLessonCount"] == 1
    assert first["serviceSessionCount"] == 3 and first["homePracticeCount"] == 1
    events = list(first["items"])
    cursor = first["nextCursor"]
    while cursor:
        page = call("GET", weekly + "?limit=2&cursor=" + cursor, token=parent)
        events.extend(page["items"])
        cursor = page["nextCursor"]
    assert len({item["id"] for item in events}) == len(events) == 5
    audio_event = next(item for item in events if item["serviceKind"] == "audio")
    assert audio_event["title"] == lesson["title"] and audio_event["serviceTitle"] == recording["alt"]
    review_event = next(item for item in events if item["serviceKind"] == "review")
    assert review_event["id"] == review["id"] and review_event["answers"]
    assert not any(item["id"] == repeat["attemptId"] for item in events)
    assert call("GET", f"/children/{sibling}/reports/week", token=parent)["items"] == []
    notifications = call("GET", f"/families/{platform[2]}/notifications", token=parent)
    assert {item["id"] for item in notifications} == {review["id"], audio["id"]}


def test_parent_changes_one_child_and_manages_only_its_devices(platform):
    parent, foreign, family, _, _ = platform
    first, second = new_child(platform, "Первый"), new_child(platform, "Второй")
    first_device = uuid4()
    child = device(parent, first, first_device)
    second_token = device(parent, second)
    profile_url = f"/children/{first}/profile"
    devices_url = f"/children/{first}/devices"
    profile = {"displayName": "Новый псевдоним", "ageBand": "3-5", "avatarKey": "leaf"}
    assert call("PUT", profile_url, profile, foreign, uuid4(), 404)["code"] == "not_found"
    assert call("PUT", profile_url, profile, child, uuid4(), 403)["code"] == "forbidden"
    assert call("PUT", profile_url, profile, parent, uuid4())["displayName"] == profile["displayName"]
    children = {item["id"]: item for item in call("GET", f"/families/{family}/children", token=parent)}
    assert children[first]["ageBand"] == "3-5" and children[second]["displayName"] == "Второй"
    assert call("GET", devices_url, token=foreign, expected=404)["code"] == "not_found"
    assert call("GET", devices_url, token=child, expected=403)["code"] == "forbidden"
    assert [item["deviceId"] for item in call("GET", devices_url, token=parent)] == [str(first_device)]
    call("DELETE", devices_url + f"/{first_device}", token=parent, expected=204)
    assert call("GET", devices_url, token=parent) == []
    assert call("GET", "/me/services", token=child, expected=401)["code"] == "unauthorized"
    assert call("GET", "/me/services", token=second_token) == []
