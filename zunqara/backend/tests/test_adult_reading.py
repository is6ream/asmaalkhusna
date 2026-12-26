import os
from uuid import uuid4

from test_learning_entry import call, login, pytestmark
from test_lesson_attempts import device, new_child, parallel, platform, progress


NAMES = "/me/adult/names"
QUOTES = "/me/adult/quotes"


def test_adult_first_name_reading_and_personal_quote(platform):
    adult, other, _, courses, _ = platform
    same_adult = login("zungara-parent-a@example.com", os.environ["B1_TEST_PASSWORD"])["accessToken"]
    child_id = new_child(platform, "Взрослый маршрут · ребёнок", "names")
    child = device(adult, child_id)

    catalog = call("GET", NAMES, token=adult)
    first, second = catalog["items"][:2]
    assert catalog["totalCount"] == len(catalog["items"]) == 99 and catalog["completedCount"] == 0
    assert (first["nameCode"], first["status"], second["nameCode"], second["status"]) == (
        "ar-rahman", "available", "ar-rahim", "locked",
    )
    assert call("GET", NAMES + "/ar-rahim", token=adult, expected=404)["code"] == "not_found"
    assert call("GET", NAMES + "/ar-rahman", expected=401)["code"] == "unauthorized"
    lesson = call("GET", NAMES + "/ar-rahman", token=adult)
    assert lesson["revisionId"] == first["revisionId"]
    assert lesson["sourceEdition"] == "author-v2" and lesson["editorialStatus"] == "editorial_review"
    assert lesson["translation"] == "Милостивый" and lesson["arabic"] == "الرَّحْمَٰنُ"
    assert lesson["readCount"] == 0 and lesson["sectionCount"] == 3 and not lesson["readyToComplete"]
    revision = NAMES + "/ar-rahman/revisions/" + lesson["revisionId"]
    assert call("GET", revision, token=child, expected=403)["code"] == "forbidden"
    assert call("GET", revision.replace(lesson["revisionId"], str(uuid4())), token=adult, expected=404)
    assert call("PUT", revision + "/completion", token=adult, expected=409)["code"] == "adult_lesson_not_ready"

    excerpt, = lesson["passages"]
    assert excerpt["anchor"] == "ar-rahman.distinction.1"
    assert excerpt["text"] == lesson["sections"][0]["text"].split("\n\n")[excerpt["paragraphIndex"]]
    assert excerpt["sourceKey"] == "IQ" and excerpt["sourceTitle"] and excerpt["editorialStatus"] == "editorial_review"
    save = revision + "/passages/" + excerpt["anchor"] + "/saved"
    assert call("PUT", revision + "/passages/unknown/saved", token=adult, expected=404)
    assert call("PUT", save, token=child, expected=403)
    saved = call("PUT", save, token=adult)
    assert call("PUT", save, token=same_adult) == saved
    assert call("GET", QUOTES, token=same_adult) == [saved]
    assert call("GET", QUOTES, token=other) == []
    assert call("DELETE", save, token=other, expected=204) is None
    assert call("GET", revision, token=adult)["readCount"] == 0

    for count, section in enumerate(("lesson", "root", "practice"), start=1):
        route = revision + "/sections/" + section + "/read"
        progress_state = call("PUT", route, token=adult)
        assert progress_state["readCount"] == count and progress_state["readyToComplete"] == (count == 3)
        assert call("PUT", route, token=same_adult) == progress_state
        assert call("GET", revision, token=same_adult) == progress_state
        if count == 1:
            assert call("GET", NAMES, token=same_adult)["items"][0]["status"] == "started"
    assert call("GET", revision, token=other)["readCount"] == 0

    left, right = parallel(lambda: call("PUT", revision + "/completion", token=adult),
                           lambda: call("PUT", revision + "/completion", token=same_adult))
    assert left == right == call("PUT", revision + "/completion", token=adult)
    assert left["method"] == "reading" and left["revisionId"] == lesson["revisionId"]
    updated = call("GET", NAMES, token=same_adult)
    assert updated["completedCount"] == 1 and updated["items"][0]["status"] == "completed"
    assert updated["items"][1]["status"] == "locked"
    assert call("GET", NAMES, token=other)["completedCount"] == 0
    assert progress(adult, child_id, courses["names"])["completedCount"] == 0

    deleted, saved_again = parallel(lambda: call("DELETE", save, token=adult, expected=204),
                                    lambda: call("PUT", save, token=same_adult))
    assert deleted is None and saved_again["text"] == saved["text"]
    call("DELETE", save, token=same_adult, expected=204)
    assert call("GET", QUOTES, token=adult) == []
