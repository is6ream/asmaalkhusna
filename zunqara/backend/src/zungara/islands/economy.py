"""One ledger for both modes. Caller holds the transaction-scoped learner lock."""

from uuid import uuid4

from zungara.application import Rejection
from zungara.islands.db import check_version, must, one, query, rows
from zungara.islands.rollout import enabled, enrolled

BRANCHES = ("aircraft", "house", "pool", "island", "landscape")
PRICES = (10, 20, 30, 50, 80)
PRICE_VERSION = 1


def account(conn, who, adult):
    query(
        conn,
        """INSERT INTO zungara.island(learner_id,auto_build)
        VALUES(:who,:adult) ON CONFLICT DO NOTHING""",
        who=who,
        adult=adult,
    )
    return must(conn, "SELECT * FROM zungara.island WHERE learner_id=:who FOR UPDATE", who=who)


def levels(conn, who):
    result = dict.fromkeys(BRANCHES, 0)
    for r in rows(conn, "SELECT branch,level FROM zungara.island_branch WHERE learner_id=:id", id=who):
        result[r.branch] = r.level
    return result


def next_branch(current):
    return min((b for b in BRANCHES if current[b] < len(PRICES)), key=current.get, default=None)


def post(conn, who, reason, source, amount):
    previous = one(
        conn,
        """SELECT id FROM zungara.wallet_entry
        WHERE learner_id=:who AND reason=:reason AND source=:source""",
        who=who,
        reason=reason,
        source=source,
    )
    if previous:
        return None
    changed = one(
        conn,
        """UPDATE zungara.island SET balance=balance+:delta, version=version+1
        WHERE learner_id=:who AND balance+:delta>=0 RETURNING balance""",
        delta=amount,
        who=who,
    )
    if not changed:
        raise Rejection(409, "insufficient_coins", "Not enough coins")
    return must(
        conn,
        """INSERT INTO zungara.wallet_entry(id,learner_id,reason,source,amount,balance_after)
        VALUES(:id,:who,:reason,:source,:amount,:balance) RETURNING id""",
        id=uuid4(),
        who=who,
        reason=reason,
        source=source,
        amount=amount,
        balance=changed.balance,
    ).id


def purchase(conn, who, branch, before, automatic):
    if before >= len(PRICES):
        raise Rejection(409, "max_level", "Fully upgraded")
    entry = post(conn, who, "auto" if automatic else "manual", f"{branch}/{before + 1}", -PRICES[before])
    if not entry:
        raise Rejection(409, "already_built", "Already built")
    query(
        conn,
        """INSERT INTO zungara.island_branch(learner_id,branch,level,entry_id)
        VALUES(:id,:branch,:level,:entry) ON CONFLICT(learner_id,branch)
        DO UPDATE SET level=:level,entry_id=:entry""",
        id=who,
        branch=branch,
        level=before + 1,
        entry=entry,
    )


def reward(conn, who, reason, source, adult=False):
    wallet = account(conn, who, adult)
    entry = post(conn, who, reason, str(source), 10)
    if entry and adult and enabled("economy") and enrolled(who) and wallet.auto_build and reason == "lesson":
        current = levels(conn, who)
        branch = next_branch(current)
        if branch and wallet.balance + 10 >= PRICES[current[branch]]:
            purchase(conn, who, branch, current[branch], True)
    return entry


def island(conn, viewer):
    wallet = account(conn, viewer.learner_id, viewer.mode == "adult")
    current = levels(conn, viewer.learner_id)
    return {
        "balance": wallet.balance,
        "version": wallet.version,
        "autoBuild": wallet.auto_build,
        "showIntro": viewer.mode == "adult" and not wallet.introduced,
        "levels": current,
        "priceVersion": PRICE_VERSION,
        "prices": PRICES,
        "nextAuto": next_branch(current) if wallet.auto_build else None,
        "nextCosts": {b: PRICES[v] if v < len(PRICES) else None for b, v in current.items()},
    }


def settings(conn, viewer, expectedVersion, autoBuild, acknowledge):
    wallet = account(conn, viewer.learner_id, True)
    check_version(wallet.version, expectedVersion)
    query(
        conn,
        """UPDATE zungara.island SET introduced=introduced OR :ack,auto_build=:auto,version=version+1
        WHERE learner_id=:id""",
        ack=acknowledge,
        auto=autoBuild,
        id=viewer.learner_id,
    )
    return island(conn, viewer)


def upgrade(conn, viewer, expectedVersion, branch, level, priceVersion):
    wallet = account(conn, viewer.learner_id, viewer.mode == "adult")
    check_version(wallet.version, expectedVersion)
    check_version(PRICE_VERSION, priceVersion)
    before = levels(conn, viewer.learner_id)[branch]
    if before == 5:
        raise Rejection(409, "max_level", "Fully upgraded")
    if level != before + 1:
        raise Rejection(409, "next_level_only", "Confirm the next level")
    if wallet.balance < PRICES[before]:
        raise Rejection(409, "insufficient_coins", f"Missing {PRICES[before] - wallet.balance} coins")
    purchase(conn, viewer.learner_id, branch, before, False)
    return island(conn, viewer) | {"spent": PRICES[before]}


def ledger(conn, viewer, cursor, limit):
    who = viewer.learner_id
    wallet = account(conn, who, viewer.mode == "adult")
    cutoff = ""
    if cursor:
        must(conn, "SELECT id FROM zungara.wallet_entry WHERE learner_id=:who AND id=:id", who=who, id=cursor)
        cutoff = " AND (stamp,id)<(SELECT stamp,id FROM zungara.wallet_entry WHERE id=:cursor)"
    items = rows(
        conn,
        """SELECT id,reason,source,amount,balance_after AS "balanceAfter",stamp
        FROM zungara.wallet_entry WHERE learner_id=:who"""
        + cutoff
        + " ORDER BY stamp DESC,id DESC LIMIT :n",
        cursor=cursor,
        who=who,
        n=limit + 1,
    )
    totals = rows(
        conn,
        """SELECT reason, sum(amount) AS total FROM zungara.wallet_entry
        WHERE learner_id=:who GROUP BY reason""",
        who=who,
    )
    return {
        "balance": wallet.balance,
        "items": items[:limit],
        "totals": {r.reason: int(r.total) for r in totals},
        "nextCursor": items[limit - 1].id if len(items) > limit else None,
    }


OPERATIONS = {"island": island, "settings": settings, "upgrade": upgrade, "ledger": ledger}
