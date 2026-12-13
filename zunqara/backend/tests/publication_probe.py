"""Verify publication against a running API with disposable adult accounts."""

import argparse
import json
import os

from urllib.error import HTTPError
from urllib.request import urlopen
from uuid import uuid4

from test_learning_entry import BASE, call, login


NAME = "/me/adult/names/ar-rahman"
CATALOG = "/me/adult/names"
QUOTES = "/me/adult/quotes"


def lesson_package():
    return {
        "schemaVersion": 1,
        "nameCode": "ar-rahman",
        "sourceEdition": "acceptance-example",
        "review": {"status": "approved", "reference": "Acceptance fixture, synthetic text"},
        "arabic": "Sample Arabic label",
        "translation": "Sample translation",
        "definition": "New sample definition",
        "sections": [
            {"code": "lesson", "title": "Sample lesson", "text": "Opening.\n\nA complete example excerpt."},
            {"code": "root", "title": "Sample root", "text": "Sample root analysis."},
            {"code": "practice", "title": "Sample practice", "text": "Sample everyday practice."},
        ],
        "passages": [{
            "anchor": "ar-rahman.distinction.1",
            "sectionCode": "lesson",
            "paragraphIndex": 1,
            "sourceKey": "example-reference",
            "sourceTitle": "Sample reference",
            "sourceUrl": "https://example.com/reference",
        }],
    }


def session(email):
    return login(email, os.environ["B1_TEST_PASSWORD"])["accessToken"]


def before_publication():
    reader = session("zungara-release-reader@example.com")
    current = call("GET", NAME, token=reader)
    old_revision = current["revisionId"]
    old = NAME + "/revisions/" + old_revision
    snippet = current["passages"][0]
    saved_url = f"{old}/passages/{snippet['anchor']}/saved"
    saved_quote = call("PUT", saved_url, token=reader)
    assert saved_quote["text"] == snippet["text"] and saved_quote["replacement"] is None
    assert call("PUT", old + "/sections/lesson/read", token=reader)["readCount"] == 1
    # This account can revisit its citation but hasn't begun reading the old lesson.
    viewer = session("zungara-parent-b@example.com")
    call("PUT", saved_url, token=viewer)
    return {"current": old_revision, "package": lesson_package(),
            "oldAudio": [current[key]["url"] for key in ("audio", "pronunciation", "definitionAudio")]}


def after_publication(old_revision, new_revision):
    reader = session("zungara-release-reader@example.com")
    viewer = session("zungara-parent-b@example.com")
    fresh = session("zungara-release-fresh@example.com")
    old = NAME + "/revisions/" + old_revision
    current = call("GET", NAME, token=fresh)
    assert (current["revisionId"], current["editorialStatus"], current["definition"], current["readCount"]) == (
        new_revision, "approved", lesson_package()["definition"], 0,
    )
    assert current["passages"][0]["text"] == "A complete example excerpt."
    assert current["pronunciation"] is None and current["definitionAudio"] is None
    assert call("GET", old, token=fresh, expected=404)["code"] == "not_found"
    assert not call("GET", old, token=viewer)["isCurrent"]
    assert call("PUT", old + "/sections/lesson/read", token=viewer, expected=404)["code"] == "not_found"

    item = call("GET", CATALOG, token=reader)["items"][0]
    assert (item["status"], item["revisionId"], item["resumeRevisionId"]) == ("started", new_revision, old_revision)
    saved_quote, = call("GET", QUOTES, token=reader)
    archived = call("GET", old, token=reader)
    assert saved_quote["text"] == archived["passages"][0]["text"] != current["passages"][0]["text"]
    assert saved_quote["revisionId"] == old_revision and not saved_quote["isCurrent"] and saved_quote["sourceAvailable"]
    assert saved_quote["replacement"] == {
        "revisionId": new_revision, "sectionId": "lesson", "paragraphIndex": 1,
        "sourceTitle": "Sample reference", "sourceEdition": "acceptance-example",
    }
    assert archived["readCount"] == 1 and not archived["isCurrent"]
    call("PUT", old + "/sections/root/read", token=reader)
    assert call("PUT", old + "/sections/practice/read", token=reader)["readyToComplete"]
    credit = call("PUT", old + "/completion", token=reader)
    assert credit["revisionId"] == old_revision
    assert call("PUT", NAME + f"/revisions/{new_revision}/completion", token=reader) == credit
    item = call("GET", CATALOG, token=reader)["items"][0]
    assert (item["status"], item["resumeRevisionId"]) == ("completed", None)
    new = f"{NAME}/revisions/{new_revision}"
    saved = call("PUT", f"{new}/passages/{current['passages'][0]['anchor']}/saved", token=fresh)
    assert saved["sourceAvailable"] and saved["isCurrent"]
    call("PUT", new + "/sections/lesson/read", token=fresh)
    print("PASS: new readers get the new edition; archived progress and citations still work", flush=True)


def after_withdrawal(old_revision, new_revision, audio_urls):
    reader = session("zungara-release-reader@example.com")
    fresh = session("zungara-release-fresh@example.com")
    code = "adult_edition_withdrawn"
    old = f"{NAME}/revisions/{old_revision}"
    new = f"{NAME}/revisions/{new_revision}"
    assert call("GET", NAME, token=fresh, expected=410)["code"] == code
    assert call("GET", old, token=reader, expected=410)["code"] == code
    assert call("GET", new, token=fresh, expected=410)["code"] == code
    assert call("PUT", new + "/sections/root/read", token=fresh, expected=410)["code"] == code
    assert call("PUT", new + "/completion", token=fresh, expected=410)["code"] == code
    assert call("GET", new + "/quiz", token=fresh, expected=410)["code"] == code
    assert call("POST", new + "/quiz/answers", {"choiceId": "merciful"}, fresh, uuid4(), 410)["code"] == code
    assert call("PUT", new + "/passages/ar-rahman.distinction.1/saved", token=fresh, expected=410)["code"] == code
    for url in audio_urls:
        try:
            urlopen(BASE.removesuffix("/api/v1") + url, timeout=10).close()
        except HTTPError as error:
            assert error.code == 410 and error.headers["Cache-Control"] == "no-store"
        else:
            raise AssertionError("Withdrawn audio is still published")

    data = call("GET", CATALOG, token=reader)
    assert data["completedCount"] == 1
    assert data["items"][0] == {
        "nameCode": "ar-rahman", "title": "Ар-Рахман", "ordinal": 1, "status": "completed",
        "revisionId": None, "resumeRevisionId": None, "withdrawn": True,
    }
    item = call("GET", CATALOG, token=fresh)["items"][0]
    assert item["status"] == "locked" and item["withdrawn"] and not item["resumeRevisionId"]
    saved_quote, = call("GET", QUOTES, token=fresh)
    assert saved_quote["text"] == "A complete example excerpt."
    assert not saved_quote["sourceAvailable"] and not saved_quote["isCurrent"] and saved_quote["replacement"] is None
    archived, = call("GET", QUOTES, token=reader)
    assert archived["revisionId"] == old_revision and not archived["sourceAvailable"]
    print("PASS: withdrawal closes reader and audio routes while preserving credit and saved copies", flush=True)


def after_replacement(new_revision):
    reader = session("zungara-release-reader@example.com")
    fresh = session("zungara-release-fresh@example.com")
    current = call("GET", NAME, token=fresh)
    assert current["revisionId"] == new_revision
    assert call("GET", CATALOG, token=reader)["completedCount"] == 1
    quote, = call("GET", QUOTES, token=fresh)
    assert not quote["sourceAvailable"] and quote["replacement"]["revisionId"] == new_revision
    remove = f"{NAME}/revisions/{quote['revisionId']}/passages/{quote['anchor']}/saved"
    call("DELETE", remove, token=fresh, expected=204)
    assert call("GET", QUOTES, token=fresh) == []
    print("PASS: new edition opens after withdrawal and old copies remain removable", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    command = parser.add_subparsers(dest="action", required=True)
    command.add_parser("before")
    after = command.add_parser("after")
    after.add_argument("old_revision")
    after.add_argument("new_revision")
    withdrawn = command.add_parser("after-withdrawal")
    withdrawn.add_argument("old_revision")
    withdrawn.add_argument("new_revision")
    withdrawn.add_argument("audio_urls", nargs="+")
    replacement = command.add_parser("after-replacement")
    replacement.add_argument("new_revision")
    args = parser.parse_args()
    if args.action == "before":
        print(json.dumps(before_publication()))
    elif args.action == "after":
        after_publication(args.old_revision, args.new_revision)
    elif args.action == "after-withdrawal":
        after_withdrawal(args.old_revision, args.new_revision, args.audio_urls)
    else:
        after_replacement(args.new_revision)
