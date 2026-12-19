from collections import defaultdict
from datetime import UTC, date
from uuid import UUID

from sqlalchemy import text, and_, case, exists, func, literal, null, select, tuple_, union_all
from sqlalchemy.engine import Connection, Engine

from zungara.application import check_mode
from zungara.islands.db import rows as evidence_rows
from zungara.family.infrastructure.learning_models import release_lesson
from zungara.family.infrastructure.models import Family
from zungara.family.infrastructure.service_models import service_run
from zungara.identity.application import Principal
from zungara.infrastructure.transactions import lock_learner, learning_guardian
from zungara.learning.infrastructure.media import audio_reply
from zungara.learning.infrastructure.models import action, attempt, completion, content
from zungara.reporting.application import WeekCursor, invalid_cursor, week_window


def answer_evidence(conn: Connection, rows: list) -> dict:
    by_id = {row.evidence_id: {step["id"]: step for step in row.definition["steps"]} for row in rows if row.evidence_id}
    evidence = defaultdict(list)
    if not by_id:
        return evidence

    for run in evidence_rows(conn, """SELECT attempt_id,state FROM zungara.voyage
        WHERE attempt_id=ANY(:ids) AND finished_at IS NOT NULL""", ids=list(by_id)):
        evidence[run.attempt_id] = run.state["proofs"]
    previous = action.alias("previous")
    earlier = select(previous.c.sequence).where(
        previous.c.attempt_id == action.c.attempt_id,
        previous.c.step_id == action.c.step_id,
        previous.c.sequence < action.c.sequence,
    )
    accepted = select(
        action.c.attempt_id, action.c.step_id, action.c.choice_id,
        earlier.where(previous.c.kind == "reveal_hint").exists().label("hinted"),
        earlier.where(previous.c.outcome == "retry").exists().label("retried"),
    ).where(action.c.attempt_id.in_(by_id), action.c.outcome.in_(("correct", "recorded")))
    for row in conn.execute(accepted.order_by(action.c.attempt_id, action.c.sequence)):
        step = by_id[row.attempt_id][row.step_id]
        label = next(choice["label"] for choice in step["choices"] if choice["id"] == row.choice_id)
        evidence[row.attempt_id].append(dict(stepId=row.step_id, label=step["prompt"], choiceLabel=label,
                                             assisted=row.hinted or (row.retried and bool(step.get("hint")))))
    return evidence


class PostgresWeeklyReporting:
    def __init__(self, engine: Engine, signing_key: bytes):
        self.engine = engine
        self.signing_key = signing_key

    def week(
        self, principal: Principal, child_id: UUID, through_date: date | None, cursor: str | None, limit: int,
    ) -> dict:
        check_mode(principal, "adult")
        with self.engine.begin() as conn:
            family_id = learning_guardian(conn, principal.account_id, child_id)
            if cursor is None:
                # Set the cutoff only after earlier completion transactions have committed.
                lock_learner(conn, child_id)
                family_id = learning_guardian(conn, principal.account_id, child_id)
            zone = conn.execute(select(Family.time_zone).where(Family.id == family_id)).scalar_one()
            now = conn.execute(select(func.clock_timestamp())).scalar_one().astimezone(UTC)
            page = WeekCursor.decode(cursor, self.signing_key) if cursor is not None else None
            if page is not None and (page.learner_id != child_id or page.time_zone != zone or page.as_of > now
                                     or (through_date is not None and through_date != page.through_date)):
                raise invalid_cursor()
            as_of = page.as_of if page else now
            window = week_window(as_of, zone, page.through_date if page else through_date)

            match = (text("NOT EXISTS (SELECT 1 FROM zungara.voyage v WHERE v.attempt_id=zungara.attempt.id AND v.kind='review')"),
                     attempt.c.learner_id == child_id, attempt.c.finished_at >= window.starts_at,
                     attempt.c.finished_at < window.ends_at, attempt.c.finished_at <= as_of)
            with_credit = attempt.outerjoin(completion, and_(
                completion.c.learner_id == attempt.c.learner_id, completion.c.activity_id == attempt.c.activity_id,
                completion.c.attempt_id == attempt.c.id,
            ))
            aggregate = select(func.count(attempt.c.id), func.count(completion.c.attempt_id)).select_from(with_credit)
            attempt_count, new_count = conn.execute(aggregate.where(*match)).one()
            service = service_run.c
            service_match = (
                service.learner_id == child_id, service.status == "complete", service.completed_at >= window.starts_at,
                service.completed_at < window.ends_at, service.completed_at <= as_of,
            )
            sessions, home_count = conn.execute(select(
                func.count().filter(service.kind != "home"), func.count().filter(service.kind == "home"),
            ).select_from(service_run).where(*service_match)).one()
            # A review linked to a completed lesson repeat occupies a single timeline row.
            already_linked = exists().where(*service_match, service.source_attempt_id == attempt.c.id)
            lesson_events = select(
                attempt.c.id, attempt.c.finished_at.label("stamp"), literal("lesson").label("category"),
                release_lesson.c.title, attempt.c.assignment_id.is_not(None).label("assigned"),
                completion.c.attempt_id.is_(None).label("repeat"), attempt.c.id.label("evidence_id"),
                content.c.definition, null().label("service_kind"), attempt.c.activity_id,
            ).select_from(
                with_credit.join(release_lesson, release_lesson.c.revision_id == attempt.c.revision_id)
                .join(content, content.c.revision_id == attempt.c.revision_id)
            ).where(*match, ~already_linked)
            service_events = select(
                service.id, service.completed_at,
                case((service.kind == "home", "home"), else_="service"), release_lesson.c.title,
                service.assigned_by.is_not(None), service.kind == "review",
                service.source_attempt_id, content.c.definition, service.kind, service.activity_id,
            ).select_from(service_run.join(
                release_lesson, release_lesson.c.revision_id == service.revision_id,
            ).join(content, content.c.revision_id == service.revision_id)).where(*service_match)
            events = union_all(lesson_events, service_events).subquery()
            query = select(events)
            if page is not None:
                marker = conn.execute(select(events.c.stamp).where(
                    events.c.id == page.after, events.c.category == page.category,
                )).scalar_one_or_none()
                if marker is None:
                    raise invalid_cursor()
                query = query.where(tuple_(events.c.stamp, events.c.id, events.c.category) < (marker, page.after, page.category))
            rows = conn.execute(query.order_by(events.c.stamp.desc(), events.c.id.desc(), events.c.category.desc())
                                .limit(limit + 1)).all()
            items = rows[:limit]
            evidence = answer_evidence(conn, items)
            next_cursor = None
            if len(rows) > limit:
                last = items[-1]
                next_cursor = WeekCursor(child_id, zone, window.through_date, as_of, last.id, last.category).encode(self.signing_key)
            return dict(
                learnerId=child_id, fromDate=window.from_date, throughDate=window.through_date, timeZone=zone,
                newLessonCount=new_count, lessonAttemptCount=attempt_count, serviceSessionCount=sessions,
                homePracticeCount=home_count,
                items=[dict(id=row.id, activityId=row.activity_id, category=row.category, title=row.title, recordedAt=row.stamp,
                            source="guardian_mark" if row.category == "home" else "parent_assignment" if row.assigned else "self",
                            repeat=row.repeat, answers=evidence[row.evidence_id], serviceKind=row.service_kind,
                            serviceTitle=audio_reply("story")["alt"] if row.service_kind == "audio" else None)
                       for row in items],
                nextCursor=next_cursor, asOf=as_of,
            )
