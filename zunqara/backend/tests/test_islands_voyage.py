from uuid import uuid4

from test_learning_entry import call, pytestmark  # noqa: F401 - module-wide integration markers
from test_optional_accounts import guest

BASE = "/me/voyages"
CHOICES = {
    "boat": "amber",
    "path": "left",
    "apple": "merciful",
    "arches": "everyone",
    "care": "plaid",
    "gratitude": "food",
    "meaning": "merciful",
    "mercy": "everyone",
}


def begin(child, kind="lesson"):
    return call("POST", BASE, {"ordinal": 1, "kind": kind}, child, uuid4())


def url(run):
    return BASE + "/" + run["id"]


def gesture(run, choice=None, kind=None):
    return {
        "expectedVersion": run["version"],
        "scene": run["scene"],
        "actionId": str(uuid4()),
        "kind": kind or ("confirm" if choice else "advance"),
        "choice": choice,
    }


def move(child, run, choice=None, kind=None, status=200):
    return call("POST", url(run) + "/actions", gesture(run, choice, kind), child, uuid4(), status)


def correct(child, run):
    scene = run["scene"]
    choice = CHOICES.get(scene)
    if scene in ("shells", "sound"):
        audio = call("GET", url(run) + "/shells/left", token=child)
        choice = "left" if audio["cue"] == "rahman-name" else "right"
    return move(child, run, choice)["voyage"]


def until(child, run, scene):
    for _ in range(20):
        if run["scene"] == scene:
            return run
        run = correct(child, run)
    raise AssertionError(scene)


def test_journey_checkpoints_closed_nodes_and_variants():
    child, _ = guest("child")
    other, _ = guest("child")
    call("POST", BASE, {"ordinal": 2}, child, uuid4(), 404)
    run = begin(child)
    call("GET", url(run), token=other, expected=404)
    invalid = gesture(run) | {"scene": "dua"}
    assert call("POST", url(run) + "/actions", invalid, child, uuid4(), 409)["code"] == "unexpected_scene"
    run = until(child, run, "apple")
    assert begin(child) == run and run["boat"] == "amber" and run["path"] == "left"
    move(child, run, "invalid", status=422)
    retry = move(child, run, "brave")["voyage"]
    assert retry["scene"] == "apple" and retry["hint"]
    move(child, run, "merciful", status=409)
    pref = {
        "expectedVersion": 0,
        "people": False,
        "sound": True,
        "downloads": True,
        "avatars": False,
        "timeZone": "UTC",
    }
    call("PUT", "/me/game-preferences", pref, child, uuid4())
    package = call("GET", "/me/names/ar-rahman/package", token=child)
    assert package["dua"]["default"] == "translation"
    assert not {"adam", "kittens", "hug"} & {s["artwork"] for s in package["scenes"]}
    run = until(child, retry, "arches")
    assert "яблоню" in move(child, run, kind="hint")["voyage"]["hint"]
    run = until(child, begin(child), "sound")
    assert run["question"] == 1 and run["selected"] == "food"
