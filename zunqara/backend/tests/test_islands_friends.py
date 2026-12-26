from uuid import uuid4

from test_islands_baseline import legacy_credit, linked_family
from test_learning_entry import call, pytestmark  # noqa: F401 - module-wide integration markers


def member(nickname):
    adult, token, child, _ = linked_family()
    path = f"/children/{child}/social"
    call("GET", "/me/friends", token=token, expected=404)
    call("PUT", path, {"enabled": True, "nickname": nickname}, adult, uuid4())
    return adult, token, child


def connect(a, b):
    invite = call("POST", "/me/friend-invitations", token=a)
    path = "/me/friend-requests"
    data = {"code": invite["code"]}
    call("POST", path, data, a, expected=404)
    call("POST", path, data, b)
    call("POST", path, data, b, expected=404)
    pending = call("GET", "/me/friends", token=a)
    assert not pending["items"] and pending["invitations"][0]["id"] == invite["id"]
    call("PUT", path + "/" + invite["id"], {"accept": True}, b, expected=404)
    call("PUT", path + "/" + invite["id"], {"accept": True}, a)
    return call("GET", "/me/friends", token=a)["items"][0]["id"]


def test_private_graph_and_tied_places():
    _, a, _ = member("Алия")
    parent, b, child = member("Юсуф")
    _, other, _ = member("Марьям")
    peer = connect(a, b)
    url = f"/friends/{peer}/profile"
    assert peer != child
    again = call("POST", "/me/friend-invitations", token=a)
    call("POST", "/me/friend-requests", {"code": again["code"]}, b, expected=404)
    call("GET", url, token=other, expected=404)
    call("GET", f"/friends/{child}/profile", token=a, expected=404)
    ranking = "/me/names/leaderboard"
    assert [r["rank"] for r in call("GET", ranking, token=a)] == [1, 1]
    legacy_credit(b)
    profile = call("GET", url, token=a)
    assert profile["readOnly"] and [c["code"] for c in profile["courses"]] == ["names"]
    assert child not in str(profile) and "balance" not in profile
    top, me = call("GET", ranking, token=a)
    assert top["id"] == peer and me["rank"] == 2 and me["me"]
    assert call("GET", "/me/names/map", token=a)["markers"][0]["id"] == peer
    (news,) = call("GET", "/me/friends/feed", token=a)
    assert news["event"] == "lesson" and set(news) == {"id", "nickname", "event", "object"}
    call("PUT", f"/children/{child}/social", {"enabled": False, "nickname": "Юсуф"}, parent, uuid4())
    call("GET", url, token=a, expected=404)
    call("GET", ranking, token=b, expected=404)
    assert not call("GET", "/me/names/map", token=a)["markers"]
    assert not call("GET", "/me/friends/feed", token=a)


def test_block_and_no_retroactive_activity():
    _, a, _ = member("Алия")
    _, b, _ = member("Юсуф")
    legacy_credit(b)
    peer = connect(a, b)
    assert call("GET", "/me/friends/feed", token=a) == []
    call("DELETE", f"/me/friends/{peer}?block=true", token=a)
    assert not call("GET", "/me/friends", token=b)["items"]
    invite = call("POST", "/me/friend-invitations", token=b)
    call("POST", "/me/friend-requests", {"code": invite["code"]}, a, expected=404)
