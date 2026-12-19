from datetime import UTC, date, datetime, time, timedelta
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from sqlalchemy import and_, func, insert, select, update
from sqlalchemy.engine import Engine

from zungara.adult.playback import coverage, merged_ranges, validate_playback
from zungara.application import Rejection, check_mode, missing
from zungara.family.infrastructure.learning_models import course, release_lesson
from zungara.family.infrastructure.models import Family
from zungara.family.infrastructure.service_models import service_run
from zungara.islands.db import one as fetch_one
from zungara.infrastructure.transactions import command, lock_learner, owned_child
from zungara.learning.application import require_version
from zungara.learning.infrastructure.media import audio_reply
from zungara.learning.infrastructure.models import attempt, completion
from zungara.learning.infrastructure.store import active_release, writable_child_release


OPEN = ("pending", "active")
KINDS = ("review", "audio", "world", "home")
S = service_run.c


def rows():
    return select(service_run, release_lesson.c.title, release_lesson.c.code, release_lesson.c.release_id).join(
        release_lesson, release_lesson.c.revision_id == S.revision_id,
    )


def find(conn, learner, run_id, *filters):
    row = conn.execute(rows().where(S.learner_id == learner, S.id == run_id, *filters)).one_or_none()
    if row is None:
        raise missing()
    return row


def lesson_for(conn, learner, data, selected=None):
    criteria = [
        release_lesson.c.activity_id == data["activityId"], release_lesson.c.revision_id == data["revisionId"],
    ]
    if selected is not None:
        criteria.append(release_lesson.c.release_id == selected)
    row = conn.execute(select(release_lesson).where(*criteria)).one_or_none()
    if row is None:
        raise missing()
    if data["kind"] == "audio":
        if row.code != "ar-rahman":
            raise missing()
    elif conn.scalar(select(completion.c.activity_id).where(
        completion.c.learner_id == learner, completion.c.activity_id == row.activity_id,
    )) is None:
        raise Rejection(409, "lesson_credit_required", "Complete the lesson before using this service")
    return row


def open_run(conn, learner, lesson, kind):
    return conn.execute(rows().where(S.learner_id == learner, S.activity_id == lesson.activity_id,
                                    S.kind == kind, S.status.in_(OPEN))).one_or_none()


def reply(row):
    audio = audio_reply("story") if row.kind == "audio" else None
    playback = None
    if audio:
        stored = row.playback or {"positionMs": 0, "ranges": []}
        covered = coverage(stored["ranges"])
        playback = dict(**stored, coveredMs=covered, complete=covered == audio["durationMs"])
    home = None
    if row.kind == "home":
        home = ("За что тебе хочется поблагодарить сегодня?" if row.code == "ar-rahman"
                else "Попросите ребёнка назвать буквы урока и показать одну из них в слове.")
    return dict(
        id=str(row.id), learnerId=str(row.learner_id), activityId=str(row.activity_id), revisionId=str(row.revision_id),
        title=row.title, kind=row.kind, status=row.status, version=row.version, assigned=row.assigned_by is not None,
        dueDate=row.due_date.isoformat() if row.due_date else None,
        completedAt=row.completed_at.isoformat() if row.completed_at else None,
        createdAt=row.created_at.isoformat(),
        sourceAttemptId=str(row.source_attempt_id) if row.source_attempt_id else None, homePrompt=home,
        confirmedByParent=row.confirmed_by is not None, audio=audio, playback=playback,
    )


class PostgresFamilyServices:
    def __init__(self, engine: Engine):
        self.engine = engine

    def assign(self, viewer, learner, data, key):
        check_mode(viewer, "adult")
        with self.engine.begin() as conn:
            owned_child(conn, viewer.account_id, learner)
            lock_learner(conn, learner)
            owned_child(conn, viewer.account_id, learner)

            def create():
                lesson = lesson_for(conn, learner, data)
                if open_run(conn, learner, lesson, data["kind"]):
                    raise Rejection(409, "service_active", "An open service already exists for this lesson")
                run = uuid4()
                conn.execute(insert(service_run).values(
                    id=run, learner_id=learner, activity_id=lesson.activity_id, revision_id=lesson.revision_id,
                    kind=data["kind"], status="pending", due_date=data["dueDate"], assigned_by=viewer.account_id, version=1,
                ))
                return reply(find(conn, learner, run))

            return command(conn, viewer, "service.assign", key, dict(childId=str(learner), **serial(data)), create)

    def start(self, viewer, data, key):
        check_mode(viewer, "child")
        learner = viewer.learner_id
        if data["kind"] == "home":
            raise Rejection(403, "parent_confirmation_required", "Home practice is confirmed by the parent")
        with self.engine.begin() as conn:
            selected = writable_child_release(conn, viewer)
            if selected is None:
                raise missing()
            lesson = lesson_for(conn, learner, data, selected)

            def start_run():
                active = open_run(conn, learner, lesson, data["kind"])
                requested = data["assignmentId"]
                if requested is not None and (active is None or active.id != requested or active.assigned_by is None):
                    raise missing()
                if active is not None:
                    if active.revision_id != lesson.revision_id or (active.assigned_by is not None and requested is None):
                        raise Rejection(409, "service_active", "Open the existing service assignment")
                    if active.status == "pending":
                        conn.execute(update(service_run).where(S.id == active.id)
                                     .values(status="active", version=active.version + 1, started_at=func.clock_timestamp()))
                    return reply(find(conn, learner, active.id))
                run = uuid4()
                conn.execute(insert(service_run).values(
                    id=run, learner_id=learner, activity_id=lesson.activity_id, revision_id=lesson.revision_id,
                    kind=data["kind"], status="active", started_at=func.clock_timestamp(), version=1,
                ))
                return reply(find(conn, learner, run))

            return command(conn, viewer, "service.start", key, dict(childId=str(learner), **serial(data)), start_run)

    def audio(self, viewer, run_id, body, key):
        check_mode(viewer, "child")
        learner = viewer.learner_id
        with self.engine.begin() as conn:
            selected = writable_child_release(conn, viewer)
            row = find(conn, learner, run_id, release_lesson.c.release_id == selected, S.kind == "audio")
            track = audio_reply("story")
            if body["sha256"] != track["sha256"]:
                raise missing()
            played = body["played"]
            interval = (played["startMs"], played["endMs"]) if played else None
            validate_playback(track["durationMs"], body["positionMs"], interval)

            def record():
                require_version(row.version, body["expectedVersion"])
                if row.status != "active":
                    raise Rejection(409, "service_inactive", "The service is no longer active")
                previous = row.playback["ranges"] if row.playback else []
                ranges = merged_ranges(previous, interval) if interval else previous
                conn.execute(update(service_run).where(S.id == run_id)
                             .values(playback={"positionMs": body["positionMs"], "ranges": ranges}, version=row.version + 1))
                return reply(find(conn, learner, run_id))

            return command(conn, viewer, "service.audio", key, dict(childId=str(learner), id=str(run_id), **body), record)

    def complete(self, viewer, run_id, body, key):
        check_mode(viewer, "child")
        learner = viewer.learner_id
        with self.engine.begin() as conn:
            selected = writable_child_release(conn, viewer)
            row = find(conn, learner, run_id, release_lesson.c.release_id == selected)
            if row.kind == "home":
                raise Rejection(403, "parent_confirmation_required", "Home practice is confirmed by the parent")

            def finish():
                require_version(row.version, body["expectedVersion"])
                if row.status != "active":
                    raise Rejection(409, "service_inactive", "The service is no longer active")
                evidence = body["attemptId"]
                if row.kind == "review":
                    if fetch_one(conn, "SELECT id FROM zungara.family_letter WHERE service_id=:id", id=row.id):
                        raise Rejection(409, "short_review", "Finish this review from the letter")
                    self._review_evidence(conn, row, evidence)
                elif evidence is not None:
                    raise Rejection(422, "unexpected_attempt", "Only reviews accept a lesson attempt")
                if row.kind == "audio" and not reply(row)["playback"]["complete"]:
                    raise Rejection(409, "service_not_ready", "The recording has uncovered intervals")
                return self._finish(conn, row, source_attempt_id=evidence)

            return command(conn, viewer, "service.complete", key,
                           dict(childId=str(learner), id=str(run_id), **serial(body)), finish)

    def confirm_home(self, viewer, learner, data, key):
        check_mode(viewer, "adult")
        with self.engine.begin() as conn:
            owned_child(conn, viewer.account_id, learner)
            lock_learner(conn, learner)
            owned_child(conn, viewer.account_id, learner)

            def confirm():
                lesson = lesson_for(conn, learner, data | {"kind": "home"})
                active = open_run(conn, learner, lesson, "home")
                requested = data["assignmentId"]
                if requested is not None:
                    if active is None or active.id != requested or active.revision_id != lesson.revision_id:
                        raise missing()
                    return self._finish(conn, active, confirmed_by=viewer.account_id)
                if active:
                    raise Rejection(409, "service_active", "Confirm the existing practice assignment")
                new_id = uuid4()
                conn.execute(insert(service_run).values(
                    id=new_id, learner_id=learner, activity_id=lesson.activity_id, revision_id=lesson.revision_id,
                    kind="home", status="complete", completed_at=func.clock_timestamp(),
                    confirmed_by=viewer.account_id, version=1,
                ))
                return reply(find(conn, learner, new_id))

            return command(conn, viewer, "service.home", key, dict(childId=str(learner), **serial(data)), confirm)

    def cancel(self, viewer, learner, run_id, version, key):
        check_mode(viewer, "adult")
        with self.engine.begin() as conn:
            owned_child(conn, viewer.account_id, learner)
            lock_learner(conn, learner)
            owned_child(conn, viewer.account_id, learner)
            row = find(conn, learner, run_id, S.assigned_by.is_not(None))

            def cancel_run():
                require_version(row.version, version)
                if row.status not in OPEN:
                    raise Rejection(409, "service_inactive", "The assignment is no longer open")
                conn.execute(update(service_run).where(S.id == run_id).values(status="cancelled", version=version + 1))
                return reply(find(conn, learner, run_id))

            return command(conn, viewer, "service.cancel", key,
                           dict(id=str(run_id), childId=str(learner), expectedVersion=version), cancel_run)

    def child_page(self, viewer, limit, *, history=False):
        check_mode(viewer, "child")
        learner = viewer.learner_id
        with self.engine.connect().execution_options(isolation_level="REPEATABLE READ") as conn:
            current = active_release(conn, viewer)
            query = rows().where(S.learner_id == learner, release_lesson.c.release_id == current)
            if history:
                query = query.where(S.assigned_by.is_not(None), S.status.in_(("complete", "cancelled")))
                query = query.order_by(S.created_at.desc(), S.id.desc())
            else:
                query = query.where(S.status.in_(OPEN)).order_by(S.due_date.asc().nulls_last(), S.created_at, S.id)
            return [reply(row) for row in conn.execute(query.limit(limit))]

    def parent_page(self, viewer, learner, course_id, kind, from_day, through, offset, limit):
        check_mode(viewer, "adult")
        with self.engine.connect().execution_options(isolation_level="REPEATABLE READ") as conn:
            family = owned_child(conn, viewer.account_id, learner)
            zone = ZoneInfo(conn.scalar(select(Family.time_zone).where(Family.id == family)))
            filters = [S.learner_id == learner]
            if course_id is not None:
                release = conn.scalar(select(course.c.release_id).where(course.c.id == course_id))
                if release is None:
                    raise missing()
                filters.append(release_lesson.c.release_id == release)
            if kind:
                filters.append(S.kind == kind)
            if from_day is not None or through is not None:
                if (from_day is None or through is None or not 0 <= (through - from_day).days <= 92
                        or from_day.year < 2000 or through.year >= 9999):
                    raise Rejection(422, "invalid_service_window", "Specify a valid range of up to 93 local dates")
                stamp = func.coalesce(S.completed_at, S.created_at)
                start = datetime.combine(from_day, time(), zone).astimezone(UTC)
                end = datetime.combine(through + timedelta(days=1), time(), zone).astimezone(UTC)
                filters.extend((stamp >= start, stamp < end))
            query = rows().where(*filters)
            found = conn.execute(query.order_by(S.created_at.desc(), S.id.desc()).offset(offset).limit(limit + 1)).all()
            summary = conn.execute(query.with_only_columns(S.kind, func.count(), maintain_column_froms=True)
                                   .where(S.status == "complete").group_by(S.kind)).all()
            counts = dict.fromkeys(KINDS, 0)
            counts.update(summary)
            return dict(learnerId=str(learner), timeZone=zone.key, completedCounts=counts,
                        items=[reply(row) for row in found[:limit]],
                        nextOffset=offset + limit if len(found) > limit else None)

    @staticmethod
    def _finish(conn, row, **evidence):
        conn.execute(update(service_run).where(S.id == row.id).values(
            status="complete", completed_at=func.clock_timestamp(), version=row.version + 1, **evidence,
        ))
        return reply(find(conn, row.learner_id, row.id))

    @staticmethod
    def _review_evidence(conn, row, attempt_id):
        valid = conn.scalar(select(attempt.c.id).join(completion, and_(
            completion.c.activity_id == attempt.c.activity_id, completion.c.learner_id == attempt.c.learner_id,
        )).where(attempt.c.id == attempt_id, attempt.c.learner_id == row.learner_id, attempt.c.revision_id == row.revision_id,
                 attempt.c.state == "completed", attempt.c.id != completion.c.attempt_id, attempt.c.started_at >= row.started_at))
        if fetch_one(conn, "SELECT id FROM zungara.voyage WHERE attempt_id=:id AND kind='review'", id=attempt_id):
            raise Rejection(409, "review_evidence_required", "A short review is not a full lesson")
        if valid is None or conn.scalar(select(S.id).where(S.source_attempt_id == attempt_id)) is not None:
            raise Rejection(409, "review_evidence_required", "Complete a new repetition of the lesson")


def serial(data):
    return {key: value.isoformat() if isinstance(value, date) else str(value) if isinstance(value, UUID) else value
            for key, value in data.items()}
