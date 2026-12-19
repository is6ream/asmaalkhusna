from datetime import UTC, date, datetime
import hmac
from uuid import UUID, uuid4

from sqlalchemy import and_, case, func, insert, select, tuple_, update
from sqlalchemy.dialects.postgresql import insert as upsert

from zungara.application import Rejection, check_mode, missing
from zungara.family.infrastructure.learning_models import course, release_lesson
from zungara.family.infrastructure.learning_store import child_plan, course_payload, course_rows, lesson_rows
from zungara.islands.economy import reward
from zungara.infrastructure.transactions import command, lock_learner, owned_child, require_live_session
from zungara.learning.application import decide, require_version
from zungara.learning.offline import encode_lease, require_lease
from zungara.learning.infrastructure.models import OPEN_ASSIGNMENT, OPEN_ATTEMPT, action, assignment, attempt, completion, content


def assignment_rows():
    fulfilled = attempt.alias("fulfilled")
    return select(assignment, release_lesson.c.title, fulfilled.c.finished_at.label("fulfilled_at")).join(
        release_lesson, release_lesson.c.revision_id == assignment.c.revision_id,
    ).outerjoin(fulfilled, fulfilled.c.id == assignment.c.fulfilled_by_attempt_id)


def assignment_reply(row):
    return dict(id=str(row.id), learnerId=str(row.learner_id), activityId=str(row.activity_id),
                revisionId=str(row.revision_id), title=row.title, status=row.status, version=row.version,
                dueDate=row.due_date.isoformat() if row.due_date else None, createdAt=row.created_at.isoformat(),
                fulfilledAt=row.fulfilled_at.isoformat() if row.fulfilled_at else None,
                fulfilledByAttemptId=str(row.fulfilled_by_attempt_id) if row.fulfilled_by_attempt_id else None)


def assignment_by_id(conn, assignment_id, *conditions):
    row = conn.execute(assignment_rows().where(assignment.c.id == assignment_id, *conditions)).one_or_none()
    if row is None:
        raise missing()
    return row


def attempt_rows():
    return select(attempt, content.c.definition, release_lesson.c.release_id).join(
        content, content.c.revision_id == attempt.c.revision_id,
    ).join(release_lesson, release_lesson.c.revision_id == attempt.c.revision_id)


def attempt_by_id(conn, learner_id, release_id, attempt_id):
    row = conn.execute(attempt_rows().where(
        attempt.c.id == attempt_id, attempt.c.learner_id == learner_id, release_lesson.c.release_id == release_id,
    )).one_or_none()
    if row is None:
        raise missing()
    return row


def selected_choices(conn, attempt_id, step):
    if step["rule"] != "collect":
        return set()
    return set(conn.scalars(select(action.c.choice_id).where(
        action.c.attempt_id == attempt_id, action.c.step_id == step["id"], action.c.outcome == "recorded",
    )))


def attempt_reply(conn, row):
    steps = row.definition["steps"]
    step = None
    if row.state == "active":
        current = steps[row.step_index]
        step = dict(id=current["id"], prompt=current["prompt"], choices=current["choices"],
                    media=current.get("media", []), hintAvailable=bool(current.get("hint")),
                    selectedChoiceIds=sorted(selected_choices(conn, row.id, current)))
    return dict(id=str(row.id), learnerId=str(row.learner_id), activityId=str(row.activity_id),
                revisionId=str(row.revision_id), assignmentId=str(row.assignment_id) if row.assignment_id else None,
                version=row.version, state=row.state, cards=row.definition["cards"], currentStep=step,
                stepIndex=row.step_index, stepCount=len(steps), shownHint=row.shown_hint)


def active_release(conn, principal):
    active = child_plan(conn, principal)["activeCourse"]
    return UUID(active["releaseId"]) if active else None


def writable_child_release(conn, principal):
    lock_learner(conn, principal.learner_id)
    require_live_session(conn, principal)
    return active_release(conn, principal)


def collection_progress(conn, learner_id, release_id, activity_ids):
    if not activity_ids:
        return {}
    drafts = conn.execute(attempt_rows().where(
        attempt.c.learner_id == learner_id, release_lesson.c.release_id == release_id,
        attempt.c.activity_id.in_(activity_ids), OPEN_ATTEMPT,
    ).distinct(attempt.c.activity_id).order_by(
        attempt.c.activity_id, attempt.c.updated_at.desc(), attempt.c.id.desc(),
    ))
    progress = {}
    for draft in drafts:
        for index, step in enumerate(draft.definition["steps"]):
            if step["rule"] != "collect" or index > draft.step_index:
                continue
            total = len(step["choices"])
            found = total if index < draft.step_index else len(selected_choices(conn, draft.id, step))
            progress[draft.activity_id] = dict(found=found, total=total)
            break
    return progress


def progress_for(conn, learner_id, active, *, checkpoints=False):
    release_id = UUID(active["releaseId"])
    lessons = lesson_rows(conn, release_id)
    credits = set(conn.scalars(select(completion.c.activity_id).join(
        release_lesson, release_lesson.c.activity_id == completion.c.activity_id,
    ).where(completion.c.learner_id == learner_id, release_lesson.c.release_id == release_id)))
    started = set(conn.scalars(select(attempt.c.activity_id).join(
        release_lesson, release_lesson.c.revision_id == attempt.c.revision_id,
    ).where(attempt.c.learner_id == learner_id, release_lesson.c.release_id == release_id, OPEN_ATTEMPT)))
    collected = collection_progress(conn, learner_id, release_id, started - credits) if checkpoints else {}
    units = []
    for lesson in lessons:
        activity_id = UUID(lesson["activityId"])
        status = "completed" if activity_id in credits else "started" if activity_id in started else "available"
        units.append(dict(lesson=lesson, status=status, collection=collected.get(activity_id)))
    return dict(learnerId=str(learner_id), course=active, completedCount=len(credits), availableCount=len(lessons),
                units=units, asOf=datetime.now(UTC))


def active_assignments(conn, learner_id, device_id, release_id):
    resume_id = select(attempt.c.id).where(
        attempt.c.learner_id == learner_id, attempt.c.assignment_id == assignment.c.id, OPEN_ATTEMPT,
    ).order_by(case((attempt.c.device_id == device_id, 0), else_=1),
               attempt.c.updated_at.desc(), attempt.c.id.desc()).limit(1).scalar_subquery()
    return conn.execute(assignment_rows().add_columns(resume_id.label("resume_attempt_id"))
                        .where(assignment.c.learner_id == learner_id, release_lesson.c.release_id == release_id, OPEN_ASSIGNMENT)
                        .order_by(assignment.c.due_date.asc().nulls_last(), assignment.c.created_at, assignment.c.id)
                        .limit(100)).all()


def next_action(conn, learner_id, device_id, release_id, tasks, units):
    draft = conn.execute(select(attempt.c.id, attempt.c.activity_id, attempt.c.assignment_id, attempt.c.device_id)
        .join(release_lesson, release_lesson.c.revision_id == attempt.c.revision_id)
        .where(attempt.c.learner_id == learner_id, release_lesson.c.release_id == release_id, OPEN_ATTEMPT)
        .order_by(case((attempt.c.device_id == device_id, 0), else_=1),
                  attempt.c.updated_at.desc(), attempt.c.id.desc()).limit(1)).one_or_none()
    lessons = {UUID(unit["lesson"]["activityId"]): unit["lesson"] for unit in units}
    if draft and (draft.device_id == device_id or not tasks or draft.assignment_id == tasks[0].id):
        return dict(kind="resume", attemptId=str(draft.id), lesson=lessons[draft.activity_id])
    if tasks:
        return dict(kind="assignment", assignmentId=str(tasks[0].id), lesson=lessons[tasks[0].activity_id])
    return next((dict(kind="lesson", lesson=unit["lesson"]) for unit in units if unit["status"] != "completed"), None)


class PostgresLessonLearning:
    def __init__(self, engine, signing_key: bytes):
        self.engine = engine
        self.offline_key = hmac.digest(signing_key, b"zungara-child-lesson-offline", "sha256")

    def snapshot(self):
        return self.engine.connect().execution_options(isolation_level="REPEATABLE READ")

    def assign(self, principal, child_id, body, key):
        check_mode(principal, "adult")
        activity_id, revision_id = UUID(body["activityId"]), UUID(body["revisionId"])
        with self.engine.begin() as conn:
            owned_child(conn, principal.account_id, child_id)
            lock_learner(conn, child_id)
            owned_child(conn, principal.account_id, child_id)
            exists = conn.scalar(select(content.c.revision_id).join(
                release_lesson, release_lesson.c.revision_id == content.c.revision_id,
            ).where(release_lesson.c.activity_id == activity_id, content.c.revision_id == revision_id))
            if exists is None:
                raise missing()

            def create():
                if conn.scalar(select(assignment.c.id).where(
                    assignment.c.learner_id == child_id, assignment.c.activity_id == activity_id, OPEN_ASSIGNMENT,
                )):
                    raise Rejection(409, "assignment_active", "An open assignment already exists for this lesson")
                assignment_id = uuid4()
                conn.execute(insert(assignment).values(
                    id=assignment_id, learner_id=child_id, creator_id=principal.account_id, activity_id=activity_id,
                    revision_id=revision_id, due_date=date.fromisoformat(body["dueDate"]) if body["dueDate"] else None,
                    status="pending", version=1,
                ))
                return assignment_reply(assignment_by_id(conn, assignment_id))

            return command(conn, principal, "lesson.assign", key, dict(childId=str(child_id), **body), create)

    def assignments(self, principal, child_id, status, cursor, limit):
        check_mode(principal, "adult")
        with self.snapshot() as conn:
            owned_child(conn, principal.account_id, child_id)
            query = assignment_rows().where(assignment.c.learner_id == child_id)
            if status:
                query = query.where(assignment.c.status == status)
            if cursor:
                row = conn.execute(select(assignment.c.created_at, assignment.c.id).where(
                    assignment.c.learner_id == child_id, assignment.c.id == cursor,
                )).one_or_none()
                if row is None:
                    raise Rejection(422, "invalid_cursor", "Invalid assignment cursor")
                query = query.where(tuple_(assignment.c.created_at, assignment.c.id) < (row.created_at, row.id))
            rows = conn.execute(query.order_by(assignment.c.created_at.desc(), assignment.c.id.desc())
                                .limit(limit + 1)).all()
            return dict(items=[assignment_reply(row) for row in rows[:limit]],
                        nextCursor=str(rows[limit - 1].id) if len(rows) > limit else None)

    def cancel(self, principal, assignment_id, version, key):
        check_mode(principal, "adult")
        with self.engine.begin() as conn:
            child_id = assignment_by_id(conn, assignment_id).learner_id
            owned_child(conn, principal.account_id, child_id)
            lock_learner(conn, child_id)
            owned_child(conn, principal.account_id, child_id)

            def cancel_assignment():
                current = assignment_by_id(conn, assignment_id)
                require_version(current.version, version)
                if current.status not in ("pending", "in_progress"):
                    raise Rejection(409, "assignment_closed", "This assignment is already closed")
                conn.execute(update(assignment).where(assignment.c.id == assignment_id)
                             .values(status="cancelled", version=version + 1))
                return assignment_reply(assignment_by_id(conn, assignment_id))

            return command(conn, principal, "lesson.cancel", key,
                           dict(assignmentId=str(assignment_id), expectedVersion=version), cancel_assignment)

    def start(self, principal, body, key):
        check_mode(principal, "child")
        learner_id = principal.learner_id
        activity_id, revision_id = UUID(body["activityId"]), UUID(body["revisionId"])
        assignment_id = UUID(body["assignmentId"]) if body["assignmentId"] else None
        with self.engine.begin() as conn:
            release_id = writable_child_release(conn, principal)
            lesson = conn.scalar(select(content.c.revision_id).join(
                release_lesson, release_lesson.c.revision_id == content.c.revision_id,
            ).where(release_lesson.c.release_id == release_id, release_lesson.c.activity_id == activity_id,
                    content.c.revision_id == revision_id))
            if lesson is None:
                raise missing()
            task = assignment_by_id(conn, assignment_id, assignment.c.learner_id == learner_id,
                                    assignment.c.activity_id == activity_id,
                                    assignment.c.revision_id == revision_id) if assignment_id else None

            def start_attempt():
                existing = conn.scalar(select(attempt.c.id).where(
                    attempt.c.learner_id == learner_id, attempt.c.device_id == principal.device_id,
                    attempt.c.revision_id == revision_id, attempt.c.assignment_id == assignment_id, OPEN_ATTEMPT,
                ))
                if existing:
                    return attempt_reply(conn, attempt_by_id(conn, learner_id, release_id, existing))
                if task and task.status not in ("pending", "in_progress"):
                    raise Rejection(409, "assignment_closed", "This assignment is already closed")
                if task and task.status == "pending":
                    conn.execute(update(assignment).where(assignment.c.id == assignment_id)
                                 .values(status="in_progress", version=task.version + 1))
                attempt_id = uuid4()
                conn.execute(insert(attempt).values(
                    id=attempt_id, learner_id=learner_id, activity_id=activity_id, revision_id=revision_id,
                    device_id=principal.device_id, assignment_id=assignment_id, state="active", version=1, step_index=0,
                ))
                return attempt_reply(conn, attempt_by_id(conn, learner_id, release_id, attempt_id))

            return command(conn, principal, "lesson.start", key, dict(learnerId=str(learner_id), **body), start_attempt)

    def read(self, principal, attempt_id):
        check_mode(principal, "child")
        learner_id = principal.learner_id
        with self.snapshot() as conn:
            row = attempt_by_id(conn, learner_id, active_release(conn, principal), attempt_id)
            return attempt_reply(conn, row)

    def record(self, principal, attempt_id, body, key):
        check_mode(principal, "child")
        learner_id = principal.learner_id
        with self.engine.begin() as conn:
            release_id = writable_child_release(conn, principal)
            row = attempt_by_id(conn, learner_id, release_id, attempt_id)
            return command(conn, principal, "lesson.action", key,
                           dict(learnerId=str(learner_id), attemptId=str(attempt_id), **body),
                           lambda: self._record_action(conn, learner_id, release_id, row, body))

    def complete(self, principal, attempt_id, version, key):
        check_mode(principal, "child")
        learner_id = principal.learner_id
        with self.engine.begin() as conn:
            release_id = writable_child_release(conn, principal)
            row = attempt_by_id(conn, learner_id, release_id, attempt_id)
            return command(conn, principal, "lesson.complete", key,
                           dict(learnerId=str(learner_id), attemptId=str(attempt_id), expectedVersion=version),
                           lambda: self._finish_attempt(conn, learner_id, row, version))

    @staticmethod
    def _record_action(conn, learner_id, release_id, row, body):
        require_version(row.version, body["expectedVersion"])
        if row.state != "active":
            raise Rejection(409, "attempt_closed", "This attempt does not accept answers")
        steps = row.definition["steps"]
        step = steps[row.step_index]
        decision = decide(step, body, selected_choices(conn, row.id, step))
        index = row.step_index + int(decision.advance)
        conn.execute(insert(action).values(attempt_id=row.id, sequence=row.version, step_id=step["id"],
                     kind=body["kind"], choice_id=body.get("choiceId"), outcome=decision.outcome))
        conn.execute(update(attempt).where(attempt.c.id == row.id).values(
            step_index=index, state="ready" if index == len(steps) else "active",
            shown_hint=None if decision.advance else decision.hint or row.shown_hint,
            version=row.version + 1, updated_at=func.now(),
        ))
        current = attempt_by_id(conn, learner_id, release_id, row.id)
        return dict(outcome=decision.outcome, message=decision.message, attempt=attempt_reply(conn, current))

    @staticmethod
    def _finish_attempt(conn, learner_id, row, version):
        require_version(row.version, version)
        if row.state != "ready":
            raise Rejection(409, "attempt_not_ready", "The attempt has no pending completion")
        finished_at = conn.execute(select(func.clock_timestamp())).scalar_one().astimezone(UTC)
        conn.execute(update(attempt).where(attempt.c.id == row.id)
                     .values(state="completed", version=row.version + 1, finished_at=finished_at,
                             updated_at=finished_at))
        credit = conn.scalar(upsert(completion).values(
            learner_id=learner_id, activity_id=row.activity_id, attempt_id=row.id,
            award_key=row.definition["awardKey"], completed_at=finished_at,
        ).on_conflict_do_nothing(index_elements=[completion.c.learner_id, completion.c.activity_id])
            .returning(completion.c.award_key))
        fulfilled = row.assignment_id is not None and conn.scalar(
            update(assignment).where(assignment.c.id == row.assignment_id, OPEN_ASSIGNMENT)
            .values(status="fulfilled", version=assignment.c.version + 1, fulfilled_by_attempt_id=row.id)
            .returning(assignment.c.id),
        ) is not None
        if credit == "names.ar-rahman.card":
            reward(conn, learner_id, "lesson", "ar-rahman")
        if fulfilled and row.definition["awardKey"] == "names.ar-rahman.card":
            reward(conn, learner_id, "assignment", row.assignment_id)
        current_course = conn.execute(course_rows().where(course.c.release_id == row.release_id)).one()
        units = progress_for(conn, learner_id, course_payload(current_course))["units"]
        remaining = [unit["lesson"] for unit in units if unit["status"] != "completed"]
        current = next(unit["lesson"] for unit in units if unit["lesson"]["activityId"] == str(row.activity_id))
        next_lesson = next((lesson for lesson in remaining if lesson["ordinal"] > current["ordinal"]),
                           remaining[0] if remaining else None)
        return dict(attemptId=str(row.id), learnerId=str(learner_id), completedAt=finished_at.isoformat(),
                    firstCredit=credit is not None, awardKey=credit, assignmentFulfilled=fulfilled,
                    courseComplete=not remaining, nextLesson=next_lesson)

    def offline(self, principal, attempt_id):
        check_mode(principal, "child")
        learner = principal.learner_id
        with self.snapshot() as conn:
            row = attempt_by_id(conn, learner, active_release(conn, principal), attempt_id)
            if row.state == "completed":
                raise Rejection(409, "attempt_closed", "Choose an open attempt")
            token, expires = encode_lease(self.offline_key, principal, attempt_id, row.revision_id, datetime.now(UTC))
            return dict(attempt=attempt_reply(conn, row), steps=row.definition["steps"], lease=token, expiresAt=expires)

    def sync_offline(self, principal, attempt_id, body, key):
        check_mode(principal, "child")
        learner = principal.learner_id
        with self.engine.begin() as conn:
            release = writable_child_release(conn, principal)
            row = attempt_by_id(conn, learner, release, attempt_id)

            def sync():
                require_lease(self.offline_key, body["lease"], principal, attempt_id, row.revision_id, datetime.now(UTC))
                outcomes = []
                current = row
                for action_body in body["actions"]:
                    result = self._record_action(conn, learner, release, current, action_body)
                    outcomes.append(result["outcome"])
                    current = attempt_by_id(conn, learner, release, attempt_id)
                version = body["completeVersion"]
                receipt = self._finish_attempt(conn, learner, current, version) if version is not None else None
                current = attempt_by_id(conn, learner, release, attempt_id)
                return dict(attempt=attempt_reply(conn, current), outcomes=outcomes, completion=receipt)

            return command(conn, principal, "lesson.sync", key, dict(learnerId=str(learner),
                           attemptId=str(attempt_id), **body), sync)

    def progress(self, principal, child_id, course_id):
        check_mode(principal, "adult")
        with self.snapshot() as conn:
            owned_child(conn, principal.account_id, child_id)
            row = conn.execute(course_rows().where(course.c.id == course_id)).one_or_none()
            if row is None:
                raise missing()
            return progress_for(conn, child_id, course_payload(row), checkpoints=True)

    def entry(self, principal):
        check_mode(principal, "child")
        learner_id = principal.learner_id
        with self.snapshot() as conn:
            selected = child_plan(conn, principal)
            active = selected["activeCourse"]
            if not active:
                return dict(plan=selected, nextAction=None, progress=None, assignments=[], assignmentHistory=[])
            release_id = UUID(active["releaseId"])
            progress = progress_for(conn, learner_id, active)
            tasks = active_assignments(conn, learner_id, principal.device_id, release_id)
            next_step = next_action(conn, learner_id, principal.device_id, release_id, tasks, progress["units"])
            history = conn.execute(assignment_rows().where(
                assignment.c.learner_id == learner_id, release_lesson.c.release_id == release_id,
                assignment.c.status.in_(("fulfilled", "cancelled")),
            ).order_by(assignment.c.created_at.desc(), assignment.c.id.desc()).limit(20))
            return dict(plan=selected, nextAction=next_step, progress=progress,
                        assignments=[assignment_reply(row) | {
                            "resumeAttemptId": str(row.resume_attempt_id) if row.resume_attempt_id else None,
                        } for row in tasks],
                        assignmentHistory=[assignment_reply(row) for row in history])
