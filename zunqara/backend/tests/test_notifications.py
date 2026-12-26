from uuid import uuid4

import pytest

from test_learning_entry import call, pytestmark
from test_lesson_attempts import answer_all, assign, cancel, device, finish, make_platform, new_child, start


@pytest.fixture(scope="module")
def platform():
    return make_platform("zungara-release-reader@example.com")


def test_notification_follows_fulfilled_assignment_and_per_family_settings(platform):
    parent, foreign, family, _, lessons = platform
    child_id = new_child(platform, "Семейное уведомление")
    student = device(parent, child_id)
    lesson = lessons["letters"][0]
    url = f"/families/{family}/notifications"
    task = assign(parent, child_id, lesson)
    ready = answer_all(student, start(student, lesson, task["id"]), ["ba", "middle", "door"])
    cancel(parent, task | {"version": task["version"] + 1})
    assert not finish(student, ready)["assignmentFulfilled"]
    assert call("GET", url, token=parent) == []

    next_task = assign(parent, child_id, lesson)
    nominated = answer_all(student, start(student, lesson, next_task["id"]), ["ba", "middle", "door"])
    key = uuid4()
    result = finish(student, nominated, key)
    assert result == finish(student, nominated, key)
    note, = call("GET", url, token=parent)
    assert note["id"] == result["attemptId"] and note["learnerId"] == child_id and not note["read"]
    assert call("GET", url, token=foreign, expected=404)["code"] == "not_found"
    assert call("GET", url, token=student, expected=403)["code"] == "forbidden"
    read = url + f"/lesson/{note['id']}/read"
    assert call("PUT", read, token=parent, expected=204) is None
    assert call("PUT", read, token=parent, expected=204) is None
    assert call("GET", url + "?unreadOnly=true", token=parent) == []
    assert call("GET", url, token=parent)[0]["read"]
    assert call("PUT", url + f"/lesson/{uuid4()}/read", token=parent, expected=404)["code"] == "not_found"
    settings = {"lessons": False, "services": True}
    assert call("PUT", url + "/settings", settings, parent) == settings
    assert call("GET", url, token=parent) == []
    assert call("GET", f"/children/{child_id}/reports/week", token=parent)["lessonAttemptCount"] == 2
