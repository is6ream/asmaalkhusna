from uuid import uuid4

from test_islands_baseline import linked_family
from test_learning_entry import call, pytestmark  # noqa: F401 - module-wide integration markers
from test_optional_accounts import guest


def test_chapters_preferences_and_age():
    parent, child, learner, _ = linked_family()
    profile = call(
        "PUT", "/me/child-profile", {"displayName": "Алия", "ageBand": "9-11", "avatarKey": "star"}, child
    )
    assert profile["ageBand"] == "9-11"
    path = "/me/names/map"
    first = call("GET", path, token=child)
    assert first["nodes"][0]["status"] == "available" and len(first["chapters"]) == 11
    last = call("GET", path + "?chapter=11", token=child)
    assert last["nodes"][-1]["ordinal"] == 99 and all(n["status"] == "locked" for n in last["nodes"])
    call("GET", path + "?chapter=12", token=child, expected=422)
    call("PUT", f"/children/{learner}/names-illustrations", {"namesPeopleAllowed": False}, parent)
    body = {
        "people": True,
        "avatars": False,
        "downloads": False,
        "sound": True,
        "timeZone": "UTC",
        "expectedVersion": 0,
    }
    settings = call("PUT", "/me/game-preferences", body, child, uuid4())
    assert not settings["peopleVisible"] and not settings["avatars"]
    call("PUT", "/me/game-preferences", body, child, uuid4(), 409)


def test_second_guardian_scoped_and_revocable():
    parent, child, learner, fid = linked_family()
    dad, _ = guest("adult")
    path = f"/children/{learner}/reports/week"
    invite = call("POST", f"/children/{learner}/guardian-invitations", {"relation": "Папа"}, parent)
    claim = {"code": invite["code"]}
    call("POST", "/me/guardian-invitations", claim, dad)
    call("POST", "/me/guardian-invitations", claim, parent, expected=404)
    call("GET", path, token=dad, expected=404)
    assert any(g["state"] == "requested" for g in call("GET", "/me/relatives", token=child))
    approval = "/me/guardian-invitations/" + invite["id"]
    call("PUT", approval, {"accept": True}, child)
    assert len(call("GET", "/me/relatives", token=child)) == 2
    assert call("GET", "/me/relatives", token=dad)[0]["id"] == learner
    call("GET", path, token=dad)
    call("GET", f"/families/{fid}/children", token=dad, expected=404)
    call("DELETE", f"/children/{learner}/additional-guardian", token=parent)
    call("GET", path, token=dad, expected=404)
    assert len(call("GET", "/me/relatives", token=child)) == 1
