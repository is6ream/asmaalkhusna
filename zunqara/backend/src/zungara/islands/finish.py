from datetime import timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

from zungara.application import Rejection
from zungara.infrastructure.transactions import learning_guardian
from zungara.islands.content import TRACKS
from zungara.islands.db import check_version, must, one, query
from zungara.islands.economy import reward
from zungara.islands.energy import no_lease
from zungara.islands.profiles import allowed, lesson, preferences
from zungara.islands.voyage import load


def record_attempt(conn, viewer, run):
    """Only materialize legacy-compatible completed rows. Active games use voyage checkpoints."""
    current = lesson(conn)
    attempt = must(
        conn,
        """INSERT INTO zungara.attempt
        (id,learner_id,activity_id,revision_id,device_id,state,version,step_index,started_at,finished_at)
        VALUES(:id,:who,:aid,:rev,:device,'completed',:v,:step,:started,clock_timestamp())
        RETURNING id,finished_at""",
        id=uuid4(),
        who=viewer.learner_id,
        aid=current.activity_id,
        rev=run.revision_id,
        device=viewer.device_id,
        v=run.version + 1,
        step=run.step,
        started=run.started_at,
    )
    return attempt, current


def complete(conn, viewer, voyageId, expectedVersion):
    run = load(conn, viewer, voyageId)
    check_version(run.version, expectedVersion)
    if run.finished_at or run.step != len(TRACKS[run.kind]):
        raise Rejection(409, "not_ready", "Complete the current question")
    first = False
    attempt_id = None
    if run.kind == "lesson":
        no_lease(conn, viewer)
        attempt, current = record_attempt(conn, viewer, run)
        attempt_id = attempt.id
        first = (
            one(
                conn,
                """INSERT INTO zungara.course_completion
            (learner_id,activity_id,attempt_id,award_key,completed_at)
            VALUES(:who,:aid,:id,'names.ar-rahman.card',:at)
            ON CONFLICT DO NOTHING RETURNING award_key""",
                who=viewer.learner_id,
                aid=current.activity_id,
                id=attempt.id,
                at=attempt.finished_at,
            )
            is not None
        )
    coins = 10 if first and reward(conn, viewer.learner_id, "lesson", current.code) else 0
    if run.kind == "review":
        no_lease(conn, viewer)
        attempt, _ = record_attempt(conn, viewer, run)
        attempt_id = attempt.id
        fulfilled = one(
            conn,
            """UPDATE zungara.family_service_run SET status='complete',version=version+1,
            source_attempt_id=:attempt,completed_at=:stamp WHERE id=:sid AND learner_id=:who
            AND status='active' AND kind='review' AND revision_id=:rev RETURNING assigned_by""",
            attempt=attempt.id,
            stamp=attempt.finished_at,
            sid=run.target_id,
            who=viewer.learner_id,
            rev=run.revision_id,
        )
        if not fulfilled:
            raise Rejection(409, "assignment_closed", "Review is no longer active")
        learning_guardian(conn, fulfilled.assigned_by, viewer.learner_id)
        coins = 10 if reward(conn, viewer.learner_id, "assignment", run.target_id) else 0
    query(
        conn,
        """UPDATE zungara.voyage SET finished_at=clock_timestamp(),version=version+1,attempt_id=:attempt
        WHERE id=:id""",
        id=run.id,
        attempt=attempt_id,
    )
    return {
        "voyageId": run.id,
        "attemptId": attempt_id,
        "firstCredit": first,
        "coins": coins,
        "badge": "Первый росток" if first else None,
        "proofs": run.state["proofs"],
    }


def collection(conn, viewer):
    allowed(conn, viewer)
    credit = one(
        conn,
        """SELECT completed_at FROM zungara.course_completion
        WHERE learner_id=:who AND award_key='names.ar-rahman.card'""",
        who=viewer.learner_id,
    )
    if not credit:
        return {"badges": [], "review": None}
    zone = ZoneInfo(preferences(conn, viewer)["timeZone"])
    when = credit.completed_at.astimezone(zone).date() + timedelta(days=1)
    today = query(conn, "SELECT clock_timestamp()").scalar_one().astimezone(zone).date()
    repeated = one(
        conn,
        """SELECT 1 FROM zungara.voyage WHERE learner_id=:who AND kind='practice'
        AND (finished_at AT TIME ZONE :zone)::date>=:day LIMIT 1""",
        who=viewer.learner_id,
        zone=zone.key,
        day=when,
    )
    return {
        "badges": [{"nameCode": "ar-rahman", "title": "Первый росток", "earnedAt": credit.completed_at}],
        "review": {"date": when, "due": when <= today and not repeated, "done": bool(repeated)},
    }


OPERATIONS = {"complete": complete, "collection": collection}
