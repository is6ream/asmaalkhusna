from datetime import UTC, datetime, timedelta
from urllib.parse import urlencode
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from sqlalchemy import insert

from test_lesson_attempts import answer_all, assign, device, finish, new_child, platform, respond, start
from test_learning_entry import call, pytestmark
from zungara.infrastructure.postgres import DatabaseRole, database
from zungara.learning.infrastructure.models import attempt, completion


def week(child, token, expected=200, **filters):
    query = urlencode(filters)
    return call("GET", f"/children/{child}/reports/week?{query}", token=token, expected=expected)


def test_report_counts_repeats_and_preserves_a_page_snapshot(platform):
    adult, outsider, _, catalog, lessons = platform
    child, sibling = new_child(platform, "Отчёт · Юсуф"), new_child(platform, "Отчёт · Алия")
    token = device(adult, child)
    alif, ta = lessons["letters"][:2]
    task = assign(adult, child, alif)
    run = start(token, alif, task["id"])
    hint = respond(token, run)["attempt"]
    first_answer = respond(token, hint, "ba")["attempt"]
    wrong = respond(token, first_answer, "right")
    assert wrong["outcome"] == "retry" and wrong["attempt"]["shownHint"]
    first = finish(token, answer_all(token, wrong["attempt"], ["middle", "door"]))
    repeat = finish(token, answer_all(token, start(token, alif), ["ba", "middle", "door"]))

    local_date = datetime.fromisoformat(first["completedAt"]).astimezone(ZoneInfo("Asia/Yekaterinburg")).date()
    through = (local_date + timedelta(days=1)).isoformat()
    page = week(child, adult, limit=1, throughDate=through)
    assert page["throughDate"] == through and page["timeZone"] == "Asia/Yekaterinburg"
    assert page["newLessonCount"] == 1 and page["lessonAttemptCount"] == 2
    assert page["serviceSessionCount"] == page["homePracticeCount"] == 0
    newer, = page["items"]
    assert (newer["id"], newer["repeat"], newer["source"]) == (repeat["attemptId"], True, "self")
    assert [answer["assisted"] for answer in newer["answers"]] == [False, False, False]

    recent = finish(token, answer_all(token, start(token, ta), ["ta", "tha", "ta", "tha"]))
    cursor = page["nextCursor"]
    rest = week(child, adult, limit=1, cursor=cursor)
    assert rest["asOf"] == page["asOf"] and rest["throughDate"] == through and rest["lessonAttemptCount"] == 2
    assert rest["newLessonCount"] == 1 and rest["nextCursor"] is None
    older, = rest["items"]
    assert (older["id"], older["repeat"], older["source"]) == (first["attemptId"], False, "parent_assignment")
    assert [answer["assisted"] for answer in older["answers"]] == [True, True, False]
    assert older["answers"][0]["choiceLabel"] == next(
        option["label"] for option in run["currentStep"]["choices"] if option["id"] == "ba"
    )
    fresh = week(child, adult, throughDate=through)
    assert fresh["newLessonCount"] == 2 and fresh["lessonAttemptCount"] == 3
    assert fresh["items"][0]["id"] == recent["attemptId"] and len(fresh["items"][0]["answers"]) == 4
    assert fresh["items"][0]["activityId"] == ta["activityId"]
    assert week(sibling, adult)["items"] == []
    assert week(child, None, expected=401)["code"] == "unauthorized"
    assert week(child, token, expected=403)["code"] == "forbidden"
    assert week(child, outsider, expected=404, cursor=cursor)["code"] == "not_found"
    assert week(sibling, adult, expected=422, cursor=cursor)["code"] == "invalid_cursor"
    assert week(child, adult, expected=422, cursor=cursor, throughDate=local_date.isoformat())["code"] == "invalid_cursor"
    plan_path = f"/children/{child}/learning-plan"
    plan = call("GET", plan_path, token=adult)
    call("PUT", plan_path, {"courseId": catalog["names"]["courseId"], "expectedVersion": plan["version"]}, adult, uuid4())
    assert week(child, adult, throughDate=through)["items"] == fresh["items"]


def test_local_midnight_window_and_same_timestamp_are_stable(platform):
    adult, _, _, _, lessons = platform
    child = new_child(platform, "Границы недели")
    alif, ta = lessons["letters"][:2]
    lower = datetime(2024, 5, 6, 19, tzinfo=UTC)
    upper = lower + timedelta(days=7)
    entries = [
        (alif, lower - timedelta(microseconds=1), "letters.alif-ba", 3), (alif, lower, None, 3),
        (ta, lower, "letters.ta-tha", 4), (ta, upper, None, 4),
    ]
    identifiers = [uuid4() for _ in entries]
    engine = database(DatabaseRole.APP)
    try:
        with engine.begin() as conn:
            for attempt_id, (lesson, stamp, award, step_count) in zip(identifiers, entries, strict=True):
                activity = UUID(lesson["activityId"])
                conn.execute(insert(attempt).values(
                    id=attempt_id, learner_id=UUID(child), activity_id=activity, revision_id=UUID(lesson["revisionId"]),
                    device_id=uuid4(), state="completed", version=step_count + 2, step_index=step_count,
                    started_at=stamp, finished_at=stamp, updated_at=stamp,
                ))
                if award:
                    conn.execute(insert(completion).values(learner_id=UUID(child), activity_id=activity,
                                 attempt_id=attempt_id, award_key=award, completed_at=stamp))
    finally:
        engine.dispose()

    page = week(child, adult, limit=1, throughDate="2024-05-13")
    assert page["fromDate"] == "2024-05-07" and page["throughDate"] == "2024-05-13"
    assert page["newLessonCount"] == 1 and page["lessonAttemptCount"] == 2
    rest = week(child, adult, limit=1, cursor=page["nextCursor"])
    ordered = page["items"] + rest["items"]
    assert [item["id"] for item in ordered] == sorted(map(str, identifiers[1:3]), reverse=True)
    assert [item["id"] for item in ordered if item["repeat"]] == [str(identifiers[1])]
    assert rest["nextCursor"] is None


def test_rahman_collect_preserves_actions_before_and_after_a_hint(platform):
    adult, _, _, _, lessons = platform
    child = new_child(platform, "Отчёт · Ар-Рахман", "names")
    token = device(adult, child)
    run = start(token, lessons["names"][0])
    first = respond(token, run, "rain")["attempt"]
    duplicate = respond(token, first, "rain")
    assert duplicate["outcome"] == "retry"
    run = duplicate["attempt"]
    for choice in ("apple", "hug", "cat", "bed"):
        run = respond(token, run, choice)["attempt"]
    finish(token, answer_all(token, run, ["sun"]))

    item, = week(child, adult)["items"]
    assert [proof["stepId"] for proof in item["answers"]] == ["gifts"] * 5 + ["thanks"]
    assert [proof["assisted"] for proof in item["answers"]] == [False, True, True, True, True, False]
