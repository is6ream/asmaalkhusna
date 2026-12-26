from concurrent.futures import ThreadPoolExecutor
import json
import os
from threading import Barrier
from urllib.request import Request, urlopen
from uuid import UUID, uuid4

import pytest
from sqlalchemy import func, select

from test_learning_entry import BASE, call, exchange, login, pytestmark
from zungara.infrastructure.postgres import DatabaseRole, database
from zungara.learning.infrastructure.models import action, attempt, completion


@pytest.fixture(scope="module")
def platform():
    return make_platform("zungara-parent-a@example.com")


def make_platform(email):
    password = os.environ["B1_TEST_PASSWORD"]
    adult = login(email, password)["accessToken"]
    outsider = login("zungara-parent-b@example.com", password)["accessToken"]
    family = call("POST", "/families", {"timeZone": "Asia/Yekaterinburg"}, adult, uuid4(), 201)
    catalog = {row["code"]: row for row in call("GET", "/catalog/courses", token=adult)}
    lessons = {code: call("GET", f"/catalog/releases/{course['releaseId']}/lessons", token=adult)
               for code, course in catalog.items()}
    return adult, outsider, family["id"], catalog, lessons


def new_child(platform, name, course="letters"):
    adult, _, family, catalog, _ = platform
    child = call("POST", f"/families/{family}/children", {"displayName": name, "ageBand": "6-8", "avatarKey": "bird"},
                 adult, uuid4(), 201)["id"]
    if course != "names":
        call("PUT", f"/children/{child}/learning-plan",
             {"courseId": catalog[course]["courseId"], "expectedVersion": 0}, adult, uuid4())
    return child


def device(adult, child, identifier=None):
    code = call("POST", f"/children/{child}/pairings", token=adult, expected=201)["code"]
    return exchange(code, identifier)["accessToken"]


def lesson_body(lesson):
    return {key: lesson[key] for key in ("activityId", "revisionId")}


def assign(adult, child, lesson, due=None, key=None, expected=201):
    return call("POST", f"/children/{child}/assignments", dict(lesson_body(lesson), dueDate=due),
                adult, key or uuid4(), expected)


def start(token, lesson, assignment=None, key=None, expected=200):
    return call("POST", "/me/attempts", dict(lesson_body(lesson), assignmentId=assignment),
                token, key or uuid4(), expected)


def respond(token, run, choice=None, key=None, expected=200):
    body = dict(kind="answer" if choice is not None else "reveal_hint",
                stepId=run["currentStep"]["id"], expectedVersion=run["version"])
    if choice is not None:
        body["choiceId"] = choice
    return call("POST", f"/me/attempts/{run['id']}/actions", body, token, key or uuid4(), expected)


def answer_all(token, run, choices):
    for choice in choices:
        result = respond(token, run, choice)
        assert result["outcome"] == "correct"
        run = result["attempt"]
    assert run["state"] == "ready" and run["currentStep"] is None
    return run


def finish(token, run, key=None, expected=200):
    return call("POST", f"/me/attempts/{run['id']}/complete", {"expectedVersion": run["version"]},
                token, key or uuid4(), expected)


def cancel(token, task, expected=200):
    return call("POST", f"/assignments/{task['id']}/cancel", {"expectedVersion": task["version"]},
                token, uuid4(), expected)


def progress(adult, child, course, expected=200):
    return call("GET", f"/children/{child}/courses/{course['courseId']}/progress", token=adult, expected=expected)


def tasks(adult, child, query=""):
    return call("GET", f"/children/{child}/assignments{query}", token=adult)["items"]


def parallel(*commands):
    barrier = Barrier(len(commands))

    def submit(handler):
        barrier.wait(timeout=10)
        return handler()

    with ThreadPoolExecutor(max_workers=len(commands)) as pool:
        return list(pool.map(submit, commands))


def test_assignment_resume_lost_response_and_next_lesson(platform):
    adult, outsider, _, catalog, lessons = platform
    yusuf, alia = new_child(platform, "Юсуф"), new_child(platform, "Алия", "names")
    alif, ta = lessons["letters"][:2]
    task_key = uuid4()
    task = assign(adult, yusuf, alif, "2035-09-11", task_key)
    assert task["dueDate"] == "2035-09-11"
    assert assign(adult, yusuf, alif, "2035-09-11", task_key) == task
    assert assign(adult, yusuf, alif, "2035-09-12", task_key, 409)["code"] == "idempotency_mismatch"
    assert assign(adult, yusuf, alif, expected=409)["code"] == "assignment_active"
    assert progress(outsider, yusuf, catalog["letters"], 404)["code"] == "not_found"
    assert cancel(outsider, task, 404)["code"] == "not_found"
    foreign_task = assign(adult, yusuf, lessons["names"][0])
    token = device(adult, yusuf)
    entry = call("GET", "/me/learning-entry", token=token)
    assert [item["id"] for item in entry["assignments"]] == [task["id"]]
    assert entry["nextAction"] == dict(kind="assignment", assignmentId=task["id"], lesson=alif)
    start(token, lessons["names"][0], foreign_task["id"], expected=404)
    start(device(adult, alia), alif, task["id"], expected=404)

    run = start(token, alif, task["id"])
    assert start(token, alif, task["id"]) == run and "correct" not in run["currentStep"]
    assert finish(token, run, expected=409)["code"] == "attempt_not_ready"
    action_key = uuid4()
    assert respond(token, run, "unknown", action_key, 422)["code"] == "unknown_choice"
    wrong = respond(token, run, "alif", action_key)
    assert wrong["outcome"] == "retry" and wrong["attempt"]["stepIndex"] == 0
    assert respond(token, run, "alif", action_key) == wrong
    assert respond(token, run, "ba", expected=409)["code"] == "version_conflict"
    hint = respond(token, wrong["attempt"])
    assert hint["outcome"] == "hint" and hint["attempt"]["shownHint"] == hint["message"]

    other = device(adult, yusuf)
    assert call("GET", "/me/learning-entry", token=other)["nextAction"]["attemptId"] == run["id"]
    saved = call("GET", f"/me/attempts/{run['id']}", token=other)
    assert saved == hint["attempt"]
    ready = answer_all(other, saved, ["ba", "middle", "door"])
    key = uuid4()
    request = Request(BASE + f"/me/attempts/{ready['id']}/complete", method="POST",
                      headers={"Authorization": f"Bearer {other}", "Idempotency-Key": str(key),
                               "Content-Type": "application/json"},
                      data=json.dumps({"expectedVersion": ready["version"]}).encode())
    with urlopen(request, timeout=15) as dropped:
        assert dropped.status == 200
        # The API committed before returning headers. Simulate losing the response body.
    result = finish(other, ready, key)
    assert finish(other, ready, key) == result
    assert result["assignmentFulfilled"] and result["firstCredit"]
    assert result["nextLesson"] == ta and result["awardKey"] == "letters.alif-ba"
    assert tasks(adult, yusuf, "?status=fulfilled")[0]["fulfilledByAttemptId"] == ready["id"]

    page = call("GET", f"/children/{yusuf}/assignments?limit=1", token=adult)
    rest = tasks(adult, yusuf, f"?limit=1&cursor={page['nextCursor']}")
    assert {page["items"][0]["id"], rest[0]["id"]} == {task["id"], foreign_task["id"]}
    assert call("GET", "/me/learning-entry", token=token)["nextAction"]["lesson"] == ta
    end = answer_all(token, start(token, ta), ["ta", "tha", "ta", "tha"])
    assert finish(token, end)["nextLesson"] == lessons["letters"][2]
    assert [unit["status"] for unit in progress(adult, yusuf, catalog["letters"])["units"][:2]] == ["completed", "completed"]
    assert progress(adult, alia, catalog["letters"])["completedCount"] == 0


def test_parallel_assignments_and_two_valid_finishes(platform):
    adult, _, _, catalog, lessons = platform
    child = new_child(platform, "Два устройства")
    alif = lessons["letters"][0]
    requests = parallel(lambda: assign(adult, child, alif, expected=None),
                        lambda: assign(adult, child, alif, expected=None))
    assert sorted(status for status, _ in requests) == [201, 409]
    task = next(item for status, item in requests if status == 201)
    first, second = device(adult, child), device(adult, child)
    left = answer_all(first, start(first, alif, task["id"]), ["ba", "middle", "door"])
    right = answer_all(second, start(second, alif, task["id"]), ["ba", "middle", "door"])
    assert left["id"] != right["id"]
    both = parallel(lambda: finish(first, left), lambda: finish(second, right))
    assert sum(result["firstCredit"] for result in both) == 1
    assert sum(result["assignmentFulfilled"] for result in both) == 1
    assert {result["awardKey"] for result in both} == {"letters.alif-ba", None}

    engine = database(DatabaseRole.APP)
    try:
        with engine.connect() as conn:
            learner_id = UUID(child)
            assert conn.scalar(select(func.count()).select_from(attempt).where(
                attempt.c.learner_id == learner_id, attempt.c.state == "completed")) == 2
            assert conn.scalar(select(func.count()).select_from(completion).where(
                completion.c.learner_id == learner_id)) == 1
            assert conn.scalar(select(func.count()).select_from(action).join(attempt).where(
                attempt.c.learner_id == learner_id)) == 6
    finally:
        engine.dispose()
    assert progress(adult, child, catalog["letters"])["completedCount"] == 1


def test_cancel_and_finish_race_preserves_history(platform):
    adult, _, _, _, lessons = platform
    child = new_child(platform, "Отмена и завершение")
    alif, ta = lessons["letters"][:2]
    token = device(adult, child)
    task = assign(adult, child, alif)
    ready = answer_all(token, start(token, alif, task["id"]), ["ba", "middle", "door"])
    current = tasks(adult, child)[0]
    (cancel_status, _), finished = parallel(lambda: cancel(adult, current, expected=None), lambda: finish(token, ready))
    settled = tasks(adult, child)[0]
    if cancel_status == 200:
        assert not finished["assignmentFulfilled"] and settled["status"] == "cancelled"
    else:
        assert cancel_status == 409 and finished["assignmentFulfilled"] and settled["status"] == "fulfilled"
    assert finished["firstCredit"]
    start(token, alif, task["id"], expected=409)

    removed = assign(adult, child, ta)
    draft = start(token, ta, removed["id"])
    cancel(adult, next(row for row in tasks(adult, child) if row["id"] == removed["id"]))
    replacement = assign(adult, child, ta)
    finished_old = finish(token, answer_all(token, draft, ["ta", "tha", "ta", "tha"]))
    assert not finished_old["assignmentFulfilled"]
    assert tasks(adult, child, "?status=pending")[0]["id"] == replacement["id"]
    repeat = finish(token, answer_all(token, start(token, ta, replacement["id"]), ["ta", "tha", "ta", "tha"]))
    assert repeat["assignmentFulfilled"] and not repeat["firstCredit"] and repeat["awardKey"] is None


def test_child_letters_resume_their_own_assignment_and_show_recent_history(platform):
    parent, _, _, catalog, lessons = platform
    learner = new_child(platform, "Письма", "names")
    child = device(parent, learner)
    sibling = device(parent, new_child(platform, "Другие письма", "names"))
    lesson = lessons["names"][0]
    entry_url = "/me/learning-entry"
    task = assign(parent, learner, lesson)
    assigned_run = start(child, lesson, task["id"])
    personal = start(child, lesson)
    personal = respond(child, personal, "rain")["attempt"]
    entry = call("GET", entry_url, token=child)
    course_id = catalog["names"]["courseId"]
    progress = call("GET", f"/children/{learner}/courses/{course_id}/progress", token=parent)
    assert progress["units"][0]["collection"] == {"found": 1, "total": 5}
    assert entry["nextAction"]["attemptId"] == personal["id"]
    assert entry["assignments"][0]["resumeAttemptId"] == assigned_run["id"]

    current, = tasks(parent, learner)
    assert cancel(parent, current)["status"] == "cancelled"
    later = assign(parent, learner, lesson)
    run = start(child, lesson, later["id"])
    for gift in ("rain", "apple", "hug", "cat", "bed"):
        run = respond(child, run, gift)["attempt"]
    assert run["currentStep"]["id"] == "thanks"
    finish(child, answer_all(child, run, ["sun"]))
    entry = call("GET", entry_url, token=child)
    assert entry["assignments"] == []
    assert entry["assignmentHistory"][0]["fulfilledAt"]
    assert entry["assignmentHistory"][1]["fulfilledAt"] is None
    assert [(item["id"], item["status"]) for item in entry["assignmentHistory"]] == [
        (later["id"], "fulfilled"), (task["id"], "cancelled"),
    ]
    assert call("GET", entry_url, token=sibling)["assignmentHistory"] == []
    call("PUT", f"/children/{learner}/learning-plan",
         {"courseId": catalog["letters"]["courseId"], "expectedVersion": entry["plan"]["version"]}, parent, uuid4())
    assert call("GET", entry_url, token=child)["assignmentHistory"] == []


def test_course_switch_hides_saved_attempt_and_receipt(platform):
    adult, _, _, catalog, lessons = platform
    first = new_child(platform, "Общий планшет 1")
    second = new_child(platform, "Общий планшет 2")
    tablet = uuid4()
    token, sibling = device(adult, first, tablet), device(adult, second, tablet)
    alif = lessons["letters"][0]
    key = uuid4()
    run = start(token, alif, key=key)
    assert start(sibling, alif, key=key, expected=409)["code"] == "idempotency_mismatch"
    call("GET", f"/me/attempts/{run['id']}", token=sibling, expected=404)
    route = f"/children/{first}/learning-plan"
    call("PUT", route, {"courseId": catalog["names"]["courseId"], "expectedVersion": 1}, adult, uuid4())
    assert call("GET", "/me/learning-entry", token=token)["nextAction"]["lesson"] == lessons["names"][0]
    call("GET", f"/me/attempts/{run['id']}", token=token, expected=404)
    assert start(token, alif, key=key, expected=404)["code"] == "not_found"
    respond(token, run, "ba", expected=404)
    call("PUT", route, {"courseId": catalog["letters"]["courseId"], "expectedVersion": 2}, adult, uuid4())
    assert call("GET", "/me/learning-entry", token=token)["nextAction"]["attemptId"] == run["id"]


def test_rahman_requires_five_distinct_gifts_then_one_choice(platform):
    adult, _, _, _, lessons = platform
    child = new_child(platform, "Сад милости", "names")
    token = device(adult, child)
    run = start(token, lessons["names"][0])
    assert run["currentStep"]["id"] == "gifts"
    run = respond(token, run, "apple")["attempt"]
    duplicate = respond(token, run, "apple")
    assert duplicate["outcome"] == "retry"
    run = duplicate["attempt"]
    assert run["currentStep"]["selectedChoiceIds"] == ["apple"]
    assert call("GET", f"/me/attempts/{run['id']}", token=token) == run
    for gift in ("rain", "hug", "cat"):
        result = respond(token, run, gift)
        assert result["outcome"] == "recorded"
        run = result["attempt"]
    run = respond(token, run, "bed")["attempt"]
    assert run["currentStep"]["id"] == "thanks"
    result = finish(token, answer_all(token, run, ["sun"]))
    assert result["awardKey"] == "names.ar-rahman.card" and result["courseComplete"]
