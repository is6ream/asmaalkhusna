"""Regression contract across both clients before enabling the islands client."""

from uuid import uuid4

from test_learning_entry import call, pytestmark  # noqa: F401 - module-wide integration markers
from test_lesson_attempts import finish, respond, start
from test_optional_accounts import ACCOUNT, INBOX, family, guest, request


def linked_family():
    parent, _ = guest("adult")
    child, learner = guest("child")
    fid = family(parent)
    address = call("GET", ACCOUNT, token=child)["publicId"]
    request(parent, fid, address)
    (invitation,) = call("GET", INBOX, token=child)
    call("PUT", INBOX + "/" + invitation["id"], {"accept": True}, child, expected=204)
    return parent, child, learner, fid


def legacy_credit(child):
    entry = call("GET", "/me/learning-entry", token=child, app="book-of-names")
    lesson = entry["progress"]["units"][0]["lesson"]
    run = start(child, lesson)
    for choice in ("rain", "apple", "hug", "cat", "bed", "sun"):
        run = respond(child, run, choice)["attempt"]
    key = uuid4()
    receipt = finish(child, run, key)
    assert receipt == finish(child, run, key)
    return receipt


def test_existing_clients_share_credit_but_isolate_families():
    parent, child, learner, _ = linked_family()
    outsider, _ = guest("adult")
    path = f"/children/{learner}/reports/week"
    assert legacy_credit(child)["firstCredit"]
    assert not legacy_credit(child)["firstCredit"]
    for app in ("book-of-names", None):
        progress = call("GET", "/me/learning-entry", token=child, app=app)["progress"]
        assert progress["completedCount"] == 1
    week = call("GET", path, token=parent)
    assert week["newLessonCount"] == 1 and len(week["items"]) == 2
    assert call("GET", path, token=outsider, expected=404)["code"] == "not_found"
