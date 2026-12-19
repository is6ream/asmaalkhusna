from datetime import UTC, date, datetime, time
from uuid import uuid4
from zoneinfo import ZoneInfo

from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.engine import Engine

from zungara.adult.infrastructure.models import (
    audio_progress, credit, edition, favorite, name, position, practice, preference, quiz_attempt, repeat_plan, section,
)
from zungara.adult.infrastructure.store import audio_state, credit_for, lesson_audio, load_edition
from zungara.adult.playback import merged_ranges, validate_playback
from zungara.application import Rejection, check_mode, missing
from zungara.family.infrastructure.models import Learner
from zungara.infrastructure.transactions import command, lock_learner
from zungara.learning.application import require_version


QUIZ_OPTIONS = (
    ("knowing", "Всезнающий"), ("merciful", None), ("powerful", "Могущественный"), ("forgiving", "Прощающий"),
)


def profile_row(conn, learner):
    row = conn.execute(select(
        Learner.display_name, preference.c.time_zone, preference.c.text_scale, preference.c.sound_enabled,
    ).outerjoin(preference, preference.c.learner_id == Learner.id).where(Learner.id == learner)).one()
    return dict(displayName=row.display_name, timeZone=row.time_zone or "UTC", textScale=row.text_scale or "standard",
                soundEnabled=True if row.sound_enabled is None else row.sound_enabled)


def repeat_reply(row):
    return dict(nameCode=row.name_code, date=row.scheduled_date.isoformat(), kind="repeat",
                completedAt=row.completed_at.isoformat() if row.completed_at else None)


class PostgresAdultStudy:
    def __init__(self, engine: Engine):
        self.engine = engine

    def profile(self, viewer):
        check_mode(viewer, "adult")
        with self.engine.connect() as conn:
            return profile_row(conn, viewer.learner_id)

    def set_profile(self, viewer, body):
        check_mode(viewer, "adult")
        learner = viewer.learner_id
        with self.engine.begin() as conn:
            lock_learner(conn, learner)
            conn.execute(update(Learner).where(Learner.id == learner).values(display_name=body["displayName"]))
            values = dict(time_zone=body["timeZone"], text_scale=body["textScale"], sound_enabled=body["soundEnabled"])
            conn.execute(insert(preference).values(learner_id=learner, **values)
                         .on_conflict_do_update(index_elements=[preference.c.learner_id], set_=values))
            return profile_row(conn, learner)

    def favorites(self, viewer):
        check_mode(viewer, "adult")
        with self.engine.connect() as conn:
            rows = conn.execute(select(favorite.c.name_code, name.c.title, favorite.c.saved_at)
                                .join(name, name.c.code == favorite.c.name_code)
                                .where(favorite.c.learner_id == viewer.learner_id)
                                .order_by(favorite.c.saved_at.desc(), favorite.c.name_code))
            return [dict(nameCode=row.name_code, title=row.title, savedAt=row.saved_at) for row in rows]

    def set_favorite(self, viewer, code, enabled):
        check_mode(viewer, "adult")
        learner = viewer.learner_id
        with self.engine.begin() as conn:
            if enabled:
                load_edition(conn, learner, code, None, writing=True)
                conn.execute(insert(favorite).values(learner_id=learner, name_code=code).on_conflict_do_nothing())
            else:
                conn.execute(delete(favorite).where(favorite.c.learner_id == learner, favorite.c.name_code == code))

    def set_position(self, viewer, code, revision_id, body):
        check_mode(viewer, "adult")
        learner = viewer.learner_id
        with self.engine.begin() as conn:
            load_edition(conn, learner, code, revision_id, archive="continue", writing=True)
            text = conn.scalar(select(section.c.body).where(section.c.revision_id == revision_id,
                                                           section.c.code == body["sectionId"]))
            index = body["paragraphIndex"]
            if text is None or index >= len(text.split("\n\n")):
                raise Rejection(422, "invalid_reading_position", "Paragraph is unavailable")
            values = dict(section_code=body["sectionId"], paragraph_index=index)
            conn.execute(insert(position).values(learner_id=learner, revision_id=revision_id, **values)
                         .on_conflict_do_update(index_elements=[position.c.learner_id, position.c.revision_id], set_=values))
        return body

    def set_practice(self, viewer, code, revision_id):
        check_mode(viewer, "adult")
        learner = viewer.learner_id
        with self.engine.begin() as conn:
            load_edition(conn, learner, code, revision_id, archive="view", writing=True)
            conn.execute(insert(practice).values(learner_id=learner, revision_id=revision_id).on_conflict_do_nothing())
            return conn.scalar(select(practice.c.completed_at).where(practice.c.learner_id == learner,
                                                                     practice.c.revision_id == revision_id))

    def record_audio(self, viewer, code, revision_id, body, key):
        check_mode(viewer, "adult")
        learner = viewer.learner_id
        with self.engine.begin() as conn:
            lock_learner(conn, learner)
            load_edition(conn, learner, code, revision_id, archive="continue", writing=True)
            track = lesson_audio(revision_id)
            if track is None or track["sha256"] != body["sha256"]:
                raise missing()
            segment = body["played"]
            interval = (segment["startMs"], segment["endMs"]) if segment else None
            validate_playback(track["durationMs"], body["positionMs"], interval)

            def record():
                previous = audio_state(conn, learner, revision_id)
                require_version(previous["version"], body["expectedVersion"])
                ranges = merged_ranges(previous["ranges"], interval) if interval else previous["ranges"]
                version = previous["version"] + 1
                values = dict(position_ms=body["positionMs"], ranges=ranges, version=version)
                conn.execute(insert(audio_progress).values(
                    learner_id=learner, revision_id=revision_id, file_digest=track["sha256"], **values,
                ).on_conflict_do_update(index_elements=[audio_progress.c.learner_id, audio_progress.c.revision_id],
                                        set_=values))
                return audio_state(conn, learner, revision_id)

            return command(conn, viewer, "adult.audio", key, dict(revisionId=str(revision_id), **body), record)

    def quiz(self, viewer, code, revision_id):
        check_mode(viewer, "adult")
        with self.engine.connect() as conn:
            row = load_edition(conn, viewer.learner_id, code, revision_id, archive="view")
        return dict(prompt=f"Что означает имя «{row.title}»?",
                    choices=[dict(id=key, label=label or row.translation) for key, label in QUIZ_OPTIONS])

    def answer(self, viewer, code, revision_id, choice, day, key):
        check_mode(viewer, "adult")
        learner = viewer.learner_id
        with self.engine.begin() as conn:
            lock_learner(conn, learner)
            row = load_edition(conn, learner, code, revision_id, archive="view", writing=True)
            if choice not in {value for value, _ in QUIZ_OPTIONS}:
                raise Rejection(422, "unknown_choice", "Choice is unavailable")

            def record():
                if day is not None and conn.scalar(select(repeat_plan.c.scheduled_date).where(
                    repeat_plan.c.learner_id == learner, repeat_plan.c.name_code == code,
                    repeat_plan.c.scheduled_date == day,
                )) is None:
                    raise missing()
                correct = choice == "merciful"
                quiz_id = uuid4()
                stamp = conn.scalar(insert(quiz_attempt).values(
                    id=quiz_id, learner_id=learner, revision_id=revision_id, choice_code=choice, correct=correct,
                ).returning(quiz_attempt.c.answered_at))
                if day is not None and correct:
                    conn.execute(update(repeat_plan).where(
                        repeat_plan.c.learner_id == learner, repeat_plan.c.name_code == code,
                        repeat_plan.c.scheduled_date == day, repeat_plan.c.completed_at.is_(None),
                    ).values(completed_at=stamp))
                return dict(id=str(quiz_id), choiceId=choice, correct=correct,
                            explanation=row.definition, answeredAt=stamp.isoformat())

            return command(conn, viewer, "adult.quiz", key, dict(revisionId=str(revision_id),
                           choiceId=choice, date=day.isoformat() if day else None), record)

    def history(self, viewer):
        check_mode(viewer, "adult")
        with self.engine.connect() as conn:
            rows = conn.execute(select(quiz_attempt, edition.c.name_code).join(
                edition, edition.c.id == quiz_attempt.c.revision_id,
            ).where(quiz_attempt.c.learner_id == viewer.learner_id)
                .order_by(quiz_attempt.c.answered_at.desc(), quiz_attempt.c.id).limit(100))
            return [dict(id=row.id, nameCode=row.name_code, revisionId=row.revision_id, choiceId=row.choice_code,
                         correct=row.correct, answeredAt=row.answered_at) for row in rows]

    def schedule(self, viewer, code, day):
        check_mode(viewer, "adult")
        learner = viewer.learner_id
        with self.engine.begin() as conn:
            if credit_for(conn, learner, code) is None:
                raise missing()
            match = (repeat_plan.c.learner_id == learner, repeat_plan.c.name_code == code, repeat_plan.c.scheduled_date == day)
            existing = conn.execute(select(repeat_plan).where(*match)).one_or_none()
            if existing is not None:
                return repeat_reply(existing)
            load_edition(conn, learner, code, None, writing=True)
            zone = ZoneInfo(profile_row(conn, learner)["timeZone"])
            if day.year >= 9999:
                raise Rejection(422, "invalid_review_date", "Review date is outside the calendar")
            if day < datetime.now(zone).date():
                raise Rejection(422, "review_date_in_past", "Choose today or a future date")
            conn.execute(insert(repeat_plan).values(learner_id=learner, name_code=code, scheduled_date=day)
                         .on_conflict_do_nothing())
            return repeat_reply(conn.execute(select(repeat_plan).where(*match)).one())

    def calendar(self, viewer, year, month):
        check_mode(viewer, "adult")
        learner = viewer.learner_id
        first = date(year, month, 1)
        end = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
        with self.engine.connect().execution_options(isolation_level="REPEATABLE READ") as conn:
            zone = ZoneInfo(profile_row(conn, learner)["timeZone"])
            start_at = datetime.combine(first, time(), zone).astimezone(UTC)
            end_at = datetime.combine(end, time(), zone).astimezone(UTC)
            credits = conn.execute(select(credit).where(
                credit.c.learner_id == learner, credit.c.completed_at >= start_at, credit.c.completed_at < end_at,
            ))
            items = [dict(kind="learned", date=row.completed_at.astimezone(zone).date().isoformat(),
                          nameCode=row.name_code, completedAt=row.completed_at.isoformat()) for row in credits]
            plans = conn.execute(select(repeat_plan).where(
                repeat_plan.c.learner_id == learner, repeat_plan.c.scheduled_date >= first, repeat_plan.c.scheduled_date < end,
            ))
            items.extend(repeat_reply(row) for row in plans)
        return dict(timeZone=zone.key, year=year, month=month,
                    items=sorted(items, key=lambda item: (item["date"], item["nameCode"], item["kind"])))
