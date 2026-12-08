"""Verify publication against a running API with disposable adult accounts."""

import argparse
import json
import os

from test_learning_entry import call, login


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
    assert call("PUT", saved_url, token=reader)["text"] == snippet["text"]
    assert call("PUT", old + "/sections/lesson/read", token=reader)["readCount"] == 1
    # This account can revisit its citation but hasn't begun reading the old lesson.
    viewer = session("zungara-parent-b@example.com")
    call("PUT", saved_url, token=viewer)
    return {"current": old_revision, "package": lesson_package()}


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
    assert call("GET", old, token=fresh, expected=404)["code"] == "not_found"
    assert not call("GET", old, token=viewer)["isCurrent"]
    assert call("PUT", old + "/sections/lesson/read", token=viewer, expected=404)["code"] == "not_found"

    item = call("GET", CATALOG, token=reader)["items"][0]
    assert (item["status"], item["revisionId"], item["resumeRevisionId"]) == ("started", new_revision, old_revision)
    saved_quote, = call("GET", QUOTES, token=reader)
    archived = call("GET", old, token=reader)
    assert saved_quote["text"] == archived["passages"][0]["text"] != current["passages"][0]["text"]
    assert saved_quote["revisionId"] == old_revision and not saved_quote["isCurrent"]
    assert archived["readCount"] == 1 and not archived["isCurrent"]
    call("PUT", old + "/sections/root/read", token=reader)
    assert call("PUT", old + "/sections/practice/read", token=reader)["readyToComplete"]
    credit = call("PUT", old + "/completion", token=reader)
    assert credit["revisionId"] == old_revision
    assert call("PUT", NAME + f"/revisions/{new_revision}/completion", token=reader) == credit
    item = call("GET", CATALOG, token=reader)["items"][0]
    assert (item["status"], item["resumeRevisionId"]) == ("completed", None)
    print("PASS: new readers get the new edition; archived progress and citations still work", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    command = parser.add_subparsers(dest="action", required=True)
    command.add_parser("before")
    after = command.add_parser("after")
    after.add_argument("old_revision")
    after.add_argument("new_revision")
    args = parser.parse_args()
    if args.action == "before":
        print(json.dumps(before_publication()))
    else:
        after_publication(args.old_revision, args.new_revision)
