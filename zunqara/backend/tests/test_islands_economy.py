from uuid import uuid4

from test_islands_baseline import legacy_credit
from test_islands_energy import complete
from test_islands_voyage import begin, until
from test_learning_entry import call, pytestmark  # noqa: F401 - module-wide integration markers
from test_lesson_attempts import parallel
from test_optional_accounts import guest

from zungara.islands.economy import BRANCHES, PRICES, next_branch


def adult_credit(adult):
    path = "/me/adult/names/ar-rahman"
    revision = path + "/revisions/" + call("GET", path, token=adult)["revisionId"]
    for s in ("lesson", "root", "practice"):
        call("PUT", revision + "/sections/" + s + "/read", token=adult)
    return parallel(*[lambda: call("PUT", revision + "/completion", token=adult)] * 2)


def test_adult_first_credit_and_auto_switch():
    adult, _ = guest("adult")
    receipts = adult_credit(adult)
    assert receipts[0] == receipts[1]
    dashboard = call("GET", "/me/island", token=adult)
    assert dashboard["showIntro"] and dashboard["balance"] == 0 and dashboard["levels"]["aircraft"] == 1
    assert dashboard["nextAuto"] == "house"
    assert call("GET", "/me/wallet", token=adult)["totals"] == {"auto": -10, "lesson": 10}
    other, _ = guest("adult")
    body = {"autoBuild": False, "acknowledge": True, "expectedVersion": 0}
    call("PUT", "/me/island/settings", body, other, uuid4())
    adult_credit(other)
    other_island = call("GET", "/me/island", token=other)
    assert not other_island["showIntro"] and other_island["balance"] == 10
    body.update(autoBuild=True, expectedVersion=other_island["version"])
    assert call("PUT", "/me/island/settings", body, other, uuid4())["balance"] == 10


def test_wallet_purchase_is_atomic_across_clients():
    child, _ = guest("child")
    run = until(child, begin(child), None)
    assert complete(child, run)["coins"] == 10
    assert not legacy_credit(child)["firstCredit"]
    item = {"expectedVersion": 1, "priceVersion": 1, "branch": "aircraft", "level": 1}
    path = "/me/island/upgrades"
    call("POST", path, item | {"level": 5}, child, uuid4(), 409)
    call("POST", path, item | {"cost": 0}, child, uuid4(), 422)

    def buy():
        return call("POST", path, item, child, uuid4(), None)[0]

    assert sorted(parallel(buy, buy)) == [200, 409]
    wallet = call("GET", "/me/wallet?limit=1", token=child)
    assert wallet["balance"] == 0 and wallet["nextCursor"]
    second = call("GET", "/me/wallet?cursor=" + wallet["nextCursor"], token=child)
    assert second["items"][0]["amount"] == 10 and not second["nextCursor"]
    assert (
        call("POST", path, item | {"level": 2, "expectedVersion": 2}, child, uuid4(), 409)["code"]
        == "insufficient_coins"
    )


def test_catalog_totals_and_order():
    current = dict.fromkeys(BRANCHES, 0)
    for _ in range(5):
        for b in BRANCHES:
            assert next_branch(current) == b
            current[b] += 1
    assert next_branch(current) is None
    for earned, lvls, rest in [
        (100, [2, 1, 1, 1, 1], 30),
        (350, [3, 3, 2, 3, 3], 80),
        (750, [5, 4, 4, 4, 5], 40),
        (990, [5] * 5, 40),
    ]:
        assert earned - sum(sum(PRICES[:n]) for n in lvls) == rest
