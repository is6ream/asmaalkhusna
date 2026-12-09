from sqlalchemy import and_, exists, literal, not_, select, union_all
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.engine import Engine

from zungara.application import check_mode, missing
from zungara.family.infrastructure.learning_models import release_lesson
from zungara.family.infrastructure.models import Learner
from zungara.family.infrastructure.notification_models import seen, settings
from zungara.family.infrastructure.service_models import service_run
from zungara.infrastructure.transactions import require_family
from zungara.learning.infrastructure.models import assignment, attempt


def preference(conn, viewer, family):
    data = conn.execute(select(settings.c.lessons, settings.c.services)
                        .where(settings.c.family_id == family, settings.c.account_id == viewer.account_id)).one_or_none()
    return dict(lessons=data.lessons, services=data.services) if data else dict(lessons=True, services=True)


def scoped_events(family):
    lessons = select(
        attempt.c.id, attempt.c.learner_id, release_lesson.c.title, attempt.c.finished_at.label("recorded_at"),
        literal("lesson").label("category"),
    ).join(release_lesson, release_lesson.c.revision_id == attempt.c.revision_id).join(
        assignment, assignment.c.fulfilled_by_attempt_id == attempt.c.id,
    ).join(
        Learner, Learner.id == attempt.c.learner_id,
    ).where(
        Learner.family_id == family, attempt.c.state == "completed",
    )
    services = select(
        service_run.c.id, service_run.c.learner_id, release_lesson.c.title, service_run.c.completed_at, literal("service"),
    ).join(release_lesson, release_lesson.c.revision_id == service_run.c.revision_id).join(
        Learner, Learner.id == service_run.c.learner_id,
    ).where(
        Learner.family_id == family, service_run.c.status == "complete", service_run.c.assigned_by.is_not(None),
        service_run.c.kind != "home",
    )
    return union_all(lessons, services).subquery()


class PostgresGuardianInbox:
    def __init__(self, engine: Engine):
        self.engine = engine

    def settings(self, viewer, family, payload=None):
        check_mode(viewer, "adult")
        with self.engine.begin() as conn:
            require_family(conn, viewer.account_id, family)
            if payload is not None:
                conn.execute(insert(settings).values(family_id=family, account_id=viewer.account_id, **payload)
                             .on_conflict_do_update(index_elements=[settings.c.family_id, settings.c.account_id], set_=payload))
            return preference(conn, viewer, family)

    def list(self, viewer, family, limit, unread_only):
        check_mode(viewer, "adult")
        with self.engine.connect().execution_options(isolation_level="REPEATABLE READ") as conn:
            require_family(conn, viewer.account_id, family)
            config = preference(conn, viewer, family)
            categories = [category for category in ("lesson", "service") if config[category + "s"]]
            events = scoped_events(family)
            read = exists().where(and_(seen.c.family_id == family, seen.c.account_id == viewer.account_id,
                                       seen.c.category == events.c.category, seen.c.event_id == events.c.id))
            query = select(events, read.label("read")).where(events.c.category.in_(categories))
            if unread_only:
                query = query.where(not_(read))
            result = conn.execute(query.order_by(events.c.recorded_at.desc(), events.c.id.desc(), events.c.category)
                                  .limit(limit))
            return [dict(id=row.id, learnerId=row.learner_id, title=row.title, category=row.category,
                         recordedAt=row.recorded_at, read=row.read) for row in result]

    def mark_read(self, viewer, family, category, event_id):
        check_mode(viewer, "adult")
        with self.engine.begin() as conn:
            require_family(conn, viewer.account_id, family)
            events = scoped_events(family)
            if conn.scalar(select(events.c.id).where(events.c.id == event_id, events.c.category == category)) is None:
                raise missing()
            conn.execute(insert(seen).values(family_id=family, account_id=viewer.account_id,
                                            category=category, event_id=event_id).on_conflict_do_nothing())
