from uuid import uuid4

import pytest
from test_islands_baseline import legacy_credit, linked_family
from test_islands_energy import complete
from test_islands_voyage import begin, correct, move, until, url
from test_learning_entry import call, pytestmark  # noqa: F401 - module-wide integration markers
from test_optional_accounts import ACCOUNT, child_login, credentials, guest

from zungara.application import Rejection
from zungara.islands.rollout import FEATURES, enabled, require


def test_switches_default_to_closed_and_can_be_rolled_back(monkeypatch):
    monkeypatch.delenv("ZUNGARA_ISLANDS", raising=False)
    assert not any(enabled(feature) for feature in FEATURES)
    monkeypatch.setenv("ZUNGARA_ISLANDS", "route,economy")
    require("route")
    require("economy")
    with pytest.raises(Rejection):
        require("friends")


def test_cross_device_and_shared_screen():
    parent, child, uid, _ = linked_family()
    details = credentials()
    call("PUT", ACCOUNT, details, child)
    other = child_login(details)["accessToken"]
    run = until(child, begin(child), "apple")
    assert begin(other) == run
    next_run = correct(other, run)
    move(child, run, "merciful", status=409)
    done = complete(child, until(child, next_run, None))
    assert done["coins"] == 10 and done["firstCredit"]
    assert call("GET", "/me/relatives", token=parent)[0]["id"] == uid
    call("GET", "/me/relatives", token=other)
    path = "/children/" + uid
    call("GET", path + "/diary", token=other, expected=403)
    assert call("GET", path + "/pair-play/cards?first=adult", token=parent)["roles"] == ["adult", "child"]
    call("POST", path + "/praises", {"template": "together", "context": "pair"}, parent, uuid4())
    call("POST", path + "/reviews", {}, parent, uuid4())
    letters = call("GET", "/me/letters", token=other)["items"]
    review = next(row for row in letters if row["kind"] == "review")
    run = call("POST", "/me/letters/" + review["id"] + "/review", token=child)
    assert complete(other, until(other, run, None))["coins"] == 10
    ledger = call("GET", "/me/wallet", token=child)
    assert ledger["balance"] == sum(ledger["totals"].values()) == 30
    assert call("GET", path + "/reports/week", token=parent)["newLessonCount"] == 1


def test_withdraw_guardian_while_assignment_is_offline():
    parent, child, uid, _ = linked_family()
    second, _ = guest("adult")
    path = f"/children/{uid}"
    legacy_credit(child)
    invite = call("POST", path + "/guardian-invitations", {"relation": "Папа"}, parent)
    call("POST", "/me/guardian-invitations", {"code": invite["code"]}, second)
    call("PUT", "/me/guardian-invitations/" + invite["id"], {"accept": True}, child)
    letter = call("POST", path + "/reviews", {}, second, uuid4())
    review = call("POST", "/me/letters/" + letter["id"] + "/review", token=child)
    call("POST", url(review) + "/offline", token=child)
    call("DELETE", path + "/additional-guardian", token=parent)
    call("GET", path + "/diary", token=second, expected=404)
    call("GET", url(review), token=child, expected=409)
    run = begin(child)
    call("POST", url(run) + "/offline", token=child)
    call("DELETE", url(run) + "/offline", token=child)
    assert not complete(child, until(child, run, None))["coins"]
    assert call("GET", "/me/wallet", token=child)["balance"] == 10
    assert call("POST", path + "/reviews", {}, parent, uuid4())["status"] == "pending"


def test_whole_lesson_without_connection_and_no_answer_key_online():
    from test_islands_voyage import CHOICES, gesture

    _, child, _, _ = linked_family()
    package = call("GET", "/me/names/ar-rahman/package", token=child)
    assert "rules" not in package and "hints" not in package
    run = begin(child)
    play = call("POST", url(run) + "/offline", token=child)
    options = CHOICES | {"shells": play["shell"], "sound": play["finalShell"]}
    events = [
        gesture({"scene": scene, "version": n}, options.get(scene)) | {"elapsed": 0}
        for n, scene in enumerate(play["content"]["tracks"]["lesson"], 1)
    ]
    body = {"actions": events, "finish": True, "ticket": play["ticket"]}
    result = call("POST", url(run) + "/sync", body, child, uuid4())
    assert result["receipt"]["firstCredit"] and len(result["receipt"]["proofs"]) == 3
    assert result["energy"]["hearts"] == 5


def test_reject_incomplete_package_and_unknown_pilot(monkeypatch, tmp_path):
    from zungara.islands.content import CORRECT
    from zungara.islands.publication import validate
    from zungara.islands.rollout import enrolled

    monkeypatch.setitem(CORRECT, "sound", "unknown")
    with pytest.raises(ValueError, match="Invalid answer"):
        validate(tmp_path)
    pilot = uuid4()
    monkeypatch.setenv("ZUNGARA_ISLANDS_PROFILES", str(pilot))
    assert enrolled(pilot) and not enrolled(uuid4())
