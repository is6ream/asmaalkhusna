from uuid import uuid4

from test_islands_baseline import legacy_credit, linked_family
from test_learning_entry import call, pytestmark  # noqa: F401 - module-wide integration markers
from test_lesson_attempts import parallel
from test_optional_accounts import guest


def test_praise_once_across_views_and_one_thank_you():
    mom, child, uid, _ = linked_family()
    outsider, _ = guest("adult")
    path = f"/children/{uid}/praises"
    message = {"template": "effort", "context": "diary"}
    call("POST", path, message, outsider, uuid4(), 404)
    call("POST", path, message | {"message": "also"}, mom, uuid4(), 422)

    def submit(ctx):
        return call("POST", path, message | {"context": ctx}, mom, uuid4(), None)[0]

    assert sorted(parallel(lambda: submit("pair"), lambda: submit("visit"))) == [200, 409]
    rule = call("GET", path, token=mom)
    assert not rule["available"] and rule["nextDay"]
    (letter,) = call("GET", "/me/letters", token=child)["items"]
    assert letter["coins"] == 10 and letter["id"] == rule["letterId"]
    ack = "/me/letters/" + letter["id"] + "/thanks"
    assert call("PUT", ack, token=child) == call("PUT", ack, token=child)
    assert call("GET", path, token=mom)["thankedAt"]
    assert call("GET", "/me/wallet/today", token=child)["earned"] == 10
    assert call("GET", "/me/wallet", token=mom)["balance"] == 0


def test_family_visits_and_local_game_have_no_side_effects():
    mom, child, uid, _ = linked_family()
    other, _ = guest("child")
    legacy_credit(child)
    parent = call("GET", "/me/relatives", token=child)[0]["id"]
    visit = f"/islands/{parent}/visit"
    assert call("GET", visit, token=child)["readOnly"]
    call("GET", visit, token=other, expected=404)
    assert "balance" not in call("GET", f"/islands/{uid}/visit", token=mom)
    for first in ("child", "adult"):
        pair = call("GET", f"/children/{uid}/pair-play/cards?first=" + first, token=mom)
        assert pair["roles"][0] == first and not pair["coins"] and not pair["heartsCost"]
        assert pair["peopleVisible"]
    settings = {"expectedVersion": 0, "people": False, "sound": True, "downloads": True,
                "timeZone": "UTC", "avatars": True}
    call("PUT", "/me/game-preferences", settings, child, uuid4())
    pair = call("GET", f"/children/{uid}/pair-play/cards?first=child", token=mom)
    assert pair["peopleVisible"] is False
    assert call("GET", "/me/wallet", token=child)["balance"] == 10
