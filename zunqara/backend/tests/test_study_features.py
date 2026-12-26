import hashlib
import json
import os
from datetime import UTC, datetime, timedelta
from urllib.request import Request, urlopen
from uuid import uuid4

import pytest

from test_learning_entry import BASE, call, login, pytestmark
from test_lesson_attempts import answer_all, assign, device, finish, new_child, parallel, make_platform, progress, start, tasks


NAMES = "/me/adult/names"
ADULT = "/me/adult"


@pytest.fixture(scope="module")
def platform():
    return make_platform("zungara-study-audio@example.com")


def test_full_alphabet_assignments_progress_and_letters_media(platform):
    parent, foreign, _, courses, lessons = platform
    learner = new_child(platform, "Весь алфавит")
    sibling = new_child(platform, "Другая история", "names")
    child = device(parent, learner)
    units = lessons["letters"]
    assert courses["letters"]["unitCount"] == len(units) == 14
    assert [unit["ordinal"] for unit in units] == list(range(1, 15))

    third = assign(parent, learner, units[2])
    assert call("GET", "/me/learning-entry", token=child)["nextAction"]["assignmentId"] == third["id"]
    assert assign(foreign, learner, units[2], expected=404)["code"] == "not_found"
    run = start(child, units[2], third["id"])
    sample = run["cards"][0]["media"][0]
    origin = BASE.removesuffix("/api/v1")
    with urlopen(origin + sample["url"], timeout=10) as response:
        assert response.headers["Content-Type"] == "audio/mpeg"
        assert response.headers["ETag"] == f'"{sample["sha256"]}"'
        assert hashlib.sha256(response.read()).hexdigest() == sample["sha256"]
    with urlopen(Request(origin + sample["url"], headers={"Range": "bytes=0-63"}), timeout=10) as response:
        assert response.status == 206 and len(response.read()) == 64
    assert "GNU FDL" in sample["credit"]

    result = finish(child, answer_all(child, run, ["abc-05", "abc-06", "abc-05", "abc-06"]))
    assert result["assignmentFulfilled"] and result["nextLesson"] == units[3]
    assert call("GET", "/me/learning-entry", token=child)["nextAction"]["lesson"] == units[0]
    assert finish(child, answer_all(child, start(child, units[0]), ["ba", "middle", "door"]))["firstCredit"]
    assert finish(child, answer_all(child, start(child, units[1]), ["ta", "tha", "ta", "tha"]))["nextLesson"] == units[3]

    for pair, lesson in enumerate(units[3:], start=4):
        indexes = [pair * 2 - 1, pair * 2] * 2
        ready = answer_all(child, start(child, lesson), [f"abc-{index:02}" for index in indexes])
        result = finish(child, ready)
        assert result["firstCredit"] and result["courseComplete"] == (pair == 14)

    final = progress(parent, learner, courses["letters"])
    assert final["completedCount"] == final["availableCount"] == 14
    assert all(unit["status"] == "completed" for unit in final["units"])
    repeat = answer_all(child, start(child, units[-1]), ["abc-27", "abc-28", "abc-27", "abc-28"])
    assert not finish(child, repeat)["firstCredit"]
    assert progress(parent, sibling, courses["letters"])["completedCount"] == 0
    assert tasks(parent, learner, "?status=fulfilled")[0]["id"] == third["id"]


def test_adult_audio_tracks_seek_overlap_and_awards_once(platform):
    parent, _, _, _, _ = platform
    child = device(parent, new_child(platform, "Звук", "names"))
    adult = login("zungara-study-audio@example.com", os.environ["B1_TEST_PASSWORD"])["accessToken"]
    lesson = call("GET", NAMES + "/ar-rahman", token=adult)
    audio = lesson["audio"]
    assert audio["editorialStatus"] == "demo"
    for field in ("childMeaningAudio", "childStoryAudio"):
        preview = lesson[field]
        assert preview["durationMs"] > 0 and preview["sha256"] != audio["sha256"]
    route = f"{NAMES}/ar-rahman/revisions/{lesson['revisionId']}"
    duration = audio["durationMs"]
    request = dict(sha256=audio["sha256"], expectedVersion=0, positionMs=duration)
    audio_route = route + "/audio-progress"
    clips = [lesson["pronunciation"], lesson["definitionAudio"]]
    assert len({audio["sha256"], *(clip["sha256"] for clip in clips)}) == 3
    for clip in clips:
        assert 0 < clip["durationMs"] < duration and clip["editorialStatus"] == "demo"
        with urlopen(BASE.removesuffix("/api/v1") + clip["url"], timeout=10) as response:
            assert response.headers["Content-Type"] == "audio/wav"
            assert hashlib.sha256(response.read()).hexdigest() == clip["sha256"]
        assert call("PUT", audio_route, request | {"sha256": clip["sha256"]},
                    adult, uuid4(), 404)["code"] == "not_found"
    assert call("PUT", audio_route, request, child, uuid4(), 403)["code"] == "forbidden"
    assert call("PUT", audio_route, request | {"sha256": "0" * 64}, adult, uuid4(), 404)["code"] == "not_found"
    key = uuid4()
    current = call("PUT", audio_route, request, adult, key)
    assert current["coveredMs"] == 0 and not current["complete"]
    assert call("PUT", route + "/completion", token=adult, expected=409)["code"] == "adult_lesson_not_ready"
    assert call("PUT", audio_route, request, adult, key) == current
    assert call("PUT", audio_route, request | {"positionMs": 1}, adult, key, 409)["code"] == "idempotency_mismatch"
    assert call("PUT", audio_route, request, adult, uuid4(), 409)["code"] == "version_conflict"

    def play(state, start_at, end_at):
        values = request | {"expectedVersion": state["version"], "positionMs": end_at,
                            "played": {"startMs": start_at, "endMs": end_at}}
        return call("PUT", audio_route, values, adult, uuid4())

    current = play(current, 5000, 10000)
    current = play(current, 7000, 14000)
    assert current["coveredMs"] == 9000 and current["ranges"] == [[5000, 14000]]
    for start_at in range(14000, duration, 15000):
        current = play(current, start_at, min(start_at + 15000, duration))
    assert not current["complete"] and current["coveredMs"] == duration - 5000
    assert play(current, 0, 5000)["complete"]
    ready = call("GET", route, token=adult)
    assert ready["readyToComplete"] and ready["readCount"] == 0
    results = parallel(*[lambda: call("PUT", route + "/completion", token=adult)] * 2)
    assert results[0] == results[1] and results[0]["method"] == "audio"


def test_adult_profile_independent_saves_quiz_and_calendar(platform):
    owner, _, _, _, _ = platform
    other = login("zungara-release-reader@example.com", os.environ["B1_TEST_PASSWORD"])["accessToken"]
    child = device(owner, new_child(platform, "Не взрослый", "names"))
    profile = {"displayName": "Личный профиль", "timeZone": "Asia/Yekaterinburg", "textScale": "large",
               "soundEnabled": False}
    assert call("PUT", ADULT + "/profile", profile, child, expected=403)["code"] == "forbidden"
    assert call("PUT", ADULT + "/profile", profile | {"timeZone": "Unknown/Place"}, owner, expected=422)
    assert call("PUT", ADULT + "/profile", profile, owner) == profile == call("GET", ADULT + "/profile", token=owner)
    assert call("GET", ADULT + "/profile", token=other)["displayName"] != profile["displayName"]
    name = NAMES + "/ar-rahman"
    lesson = call("GET", name, token=owner)
    route = f"{name}/revisions/{lesson['revisionId']}"
    assert call("PUT", NAMES + "/ar-rahim/favorite", token=owner, expected=404)["code"] == "not_found"
    assert call("PUT", name + "/favorite", token=owner, expected=204) is None
    call("PUT", name + "/favorite", token=owner, expected=204)
    assert len(call("GET", ADULT + "/favorites", token=owner)) == 1
    assert call("GET", ADULT + "/favorites", token=other) == []
    assert call("GET", route, token=owner)["isFavorite"]
    position = {"sectionId": "lesson", "paragraphIndex": 0}
    assert call("PUT", route + "/position", position | {"paragraphIndex": 999}, owner, expected=422)
    assert call("PUT", route + "/position", position, owner) == position
    assert call("GET", route, token=owner)["readingPosition"] == position
    assert call("GET", route, token=other)["readingPosition"] is None
    practice = call("PUT", route + "/practice", token=owner)
    assert call("PUT", route + "/practice", token=owner) == practice
    assert call("GET", route, token=owner)["practiceCompletedAt"] == practice["completedAt"]
    prompt = call("GET", route + "/quiz", token=owner)
    assert "correct" not in json.dumps(prompt)

    when = datetime.now(UTC).date() + timedelta(days=2)
    day = when.isoformat()
    schedule_route = f"{ADULT}/calendar/{day}/repeat/ar-rahman"
    assert call("PUT", schedule_route, token=other, expected=404)["code"] == "not_found"
    for section in ("lesson", "root", "practice"):
        call("PUT", route + f"/sections/{section}/read", token=owner)
    call("PUT", route + "/completion", token=owner)
    outside = f"{ADULT}/calendar/9999-12-30/repeat/ar-rahman"
    assert call("PUT", outside, token=owner, expected=422)["code"] == "invalid_review_date"
    planned = call("PUT", schedule_route, token=owner)
    assert planned["completedAt"] is None and call("PUT", schedule_route, token=owner) == planned
    old = f"{ADULT}/calendar/2001-01-01/repeat/ar-rahman"
    assert call("PUT", old, token=owner, expected=422)["code"] == "review_date_in_past"
    answer_url = route + "/quiz/answers"
    wrong = call("POST", answer_url, {"choiceId": "powerful", "reviewDate": day}, owner, uuid4())
    assert not wrong["correct"]
    path = f"{ADULT}/calendar?year={when.year}&month={when.month}"
    events = call("GET", path, token=owner)["items"]
    assert next(item for item in events if item["kind"] == "repeat")["completedAt"] is None
    key = uuid4()
    correct = call("POST", answer_url, {"choiceId": "merciful", "reviewDate": day}, owner, key)
    assert correct["correct"] and call("POST", answer_url, {"choiceId": "merciful", "reviewDate": day}, owner, key) == correct
    history = call("GET", ADULT + "/quiz-attempts", token=owner)
    assert [item["id"] for item in history[:2]] == [correct["id"], wrong["id"]]
    assert call("GET", ADULT + "/quiz-attempts", token=other) == []
    events = call("GET", path, token=owner)["items"]
    assert next(item for item in events if item["kind"] == "repeat")["completedAt"] == correct["answeredAt"]
    assert call("GET", path, token=other)["items"] == []
    assert call("GET", NAMES, token=owner)["completedRepeatCount"] == 1
    assert call("GET", NAMES, token=other)["completedRepeatCount"] == 0
    call("DELETE", name + "/favorite", token=owner, expected=204)
    assert call("GET", ADULT + "/favorites", token=owner) == []
