from datetime import timedelta

from zungara.application import Rejection
from zungara.islands.db import one, query

HOUR = timedelta(hours=1)


def restored(hearts, deadline, now):
    if deadline and now >= deadline:
        n = 1 + (now - deadline) // HOUR
        hearts = min(5, hearts + n)
        deadline = None if hearts == 5 else deadline + n * HOUR
    return hearts, deadline


def snapshot(conn, viewer, now=None, *, spend=False):
    now = now or query(conn, "SELECT clock_timestamp()").scalar_one()
    who = viewer.learner_id
    row = one(conn, "SELECT * FROM zungara.learner_energy WHERE learner_id=:who", who=who)
    hearts, deadline = restored(row.hearts, row.next_refill_at, now) if row else (5, None)
    if spend:
        if not hearts:
            raise Rejection(409, "no_energy", "Wait for a refill or practice")
        hearts -= 1
        deadline = deadline or now + HOUR
        query(
            conn,
            """INSERT INTO zungara.learner_energy VALUES(:who,:hearts,:deadline)
            ON CONFLICT(learner_id) DO UPDATE SET hearts=:hearts,next_refill_at=:deadline""",
            who=who,
            hearts=hearts,
            deadline=deadline,
        )
    return {
        "hearts": hearts,
        "maximum": 5,
        "serverTime": now,
        "nextRefillAt": deadline,
        "fullAt": deadline + (4 - hearts) * HOUR if deadline else None,
    }


def no_lease(conn, viewer):
    if one(
        conn,
        """SELECT 1 FROM zungara.voyage_lease q JOIN zungara.voyage v ON v.id=q.voyage_id
           LEFT JOIN zungara.family_service_run s ON s.id=v.target_id
           WHERE q.learner_id=:who AND q.expires_at>now() AND (v.target_id IS NULL OR s.status='active')""",
        who=viewer.learner_id,
    ):
        raise Rejection(409, "offline_reserved", "Sync the offline device first or release its reservation")
