from datetime import UTC
from typing import Literal
from uuid import NAMESPACE_URL, UUID, uuid5

from sqlalchemy import and_, case, delete, exists, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.engine import Connection, Engine

from zungara.adult.infrastructure.models import (
    audio_progress, credit, edition, favorite, name, passage, position, practice, reading, repeat_plan, saved, section,
)
from zungara.adult.playback import coverage
from zungara.learning.infrastructure.media import audio_reply
from zungara.application import Rejection, check_mode, missing
from zungara.identity.application import Principal
from zungara.infrastructure.transactions import lock_adult_name, lock_learner
from zungara.islands.economy import reward


DEMO_REVISION = uuid5(NAMESPACE_URL, "https://zungara.local/catalog/names/adult/ar-rahman/ru-draft-01")


DEMO_AUDIO_IDS = ("adult", "rahman-name", "rahman-definition")


def demo_audio_available(conn: Connection) -> bool:
    return conn.scalar(select(edition.c.id).where(
        edition.c.id == DEMO_REVISION, edition.c.withdrawn_at.is_(None),
    )) is not None


def lesson_audio(revision_id):
    return audio_reply("adult") if revision_id == DEMO_REVISION else None


def started_in(learner, revision):
    return or_(*(
        exists().where(table.c.learner_id == learner, table.c.revision_id == revision)
        for table in (reading, audio_progress, position)
    ))


def audio_state(conn, learner, revision_id):
    track = lesson_audio(revision_id)
    if track is None:
        return None
    duration = track["durationMs"]
    row = conn.execute(select(audio_progress).where(
        audio_progress.c.learner_id == learner, audio_progress.c.revision_id == revision_id,
        audio_progress.c.file_digest == track["sha256"],
    )).one_or_none()
    covered = coverage(row.ranges) if row else 0
    return dict(durationMs=duration, positionMs=row.position_ms if row else 0, version=row.version if row else 0,
                ranges=row.ranges if row else [], coveredMs=covered, complete=covered == duration)


def load_edition(
    conn: Connection, learner: UUID, code: str, revision: UUID | None, *,
    archive: Literal["view", "continue"] | None = None, writing: bool = False,
):
    if writing:
        lock_adult_name(conn, code)
    allowed = edition.c.is_current
    if archive and revision is not None:
        allowed = or_(allowed, started_in(learner, edition.c.id))
        if archive == "view":
            allowed = or_(
                allowed,
                exists().where(saved.c.learner_id == learner, saved.c.revision_id == edition.c.id),
                exists().where(credit.c.learner_id == learner, credit.c.revision_id == edition.c.id),
            )
    query = select(edition, name.c.title, name.c.ordinal).join(name, name.c.code == edition.c.name_code).where(
        edition.c.name_code == code, allowed,
    )
    if revision is not None:
        query = query.where(edition.c.id == revision)
    row = conn.execute(query).one_or_none()
    if row is None:
        raise missing()
    if row.withdrawn_at is not None:
        raise Rejection(410, "adult_edition_withdrawn", "Lesson edition was withdrawn")
    return row


def read_sections(conn: Connection, learner: UUID, revision: UUID):
    return conn.execute(
        select(section, reading.c.learner_id.is_not(None).label("read")).outerjoin(reading, and_(
            reading.c.revision_id == section.c.revision_id, reading.c.section_code == section.c.code,
            reading.c.learner_id == learner,
        )).where(section.c.revision_id == revision).order_by(section.c.ordinal)
    ).all()


def credit_for(conn: Connection, learner: UUID, code: str):
    return conn.execute(select(credit).where(credit.c.learner_id == learner, credit.c.name_code == code)).one_or_none()


def credit_reply(row) -> dict:
    return dict(nameCode=row.name_code, revisionId=row.revision_id, completedAt=row.completed_at.astimezone(UTC),
                method=row.method)


def passage_reply(row) -> dict:
    return dict(anchor=row.anchor, sectionId=row.section_code, paragraphIndex=row.paragraph_index,
                text=row.body, sourceKey=row.source_key, sourceTitle=row.source_title, sourceUrl=row.source_url,
                editorialStatus=row.review_status)


def lesson_reply(conn: Connection, learner: UUID, row) -> dict:
    done = credit_for(conn, learner, row.name_code)
    sections = read_sections(conn, learner, row.id)
    anchors = conn.execute(select(passage).where(passage.c.revision_id == row.id)
                           .order_by(passage.c.section_code, passage.c.paragraph_index, passage.c.anchor))
    count = sum(item.read for item in sections)
    audio = audio_state(conn, learner, row.id)
    bookmark = conn.execute(select(position.c.section_code, position.c.paragraph_index).where(
        position.c.learner_id == learner, position.c.revision_id == row.id,
    )).one_or_none()
    is_favorite = conn.scalar(select(favorite.c.name_code).where(
        favorite.c.learner_id == learner, favorite.c.name_code == row.name_code,
    )) is not None
    practice_at = conn.scalar(select(practice.c.completed_at).where(
        practice.c.learner_id == learner, practice.c.revision_id == row.id,
    ))
    return dict(
        nameCode=row.name_code, title=row.title, ordinal=row.ordinal, revisionId=row.id,
        sourceEdition=row.source_edition, editorialStatus=row.editorial_status, isCurrent=row.is_current,
        arabic=row.arabic, translation=row.translation, definition=row.definition,
        sections=[dict(id=item.code, title=item.title, text=item.body, read=item.read) for item in sections],
        passages=[passage_reply(anchor) for anchor in anchors],
        readCount=count, sectionCount=len(sections),
        readyToComplete=bool((sections and count == len(sections)) or (audio and audio["complete"])),
        audio=lesson_audio(row.id), audioProgress=audio, isFavorite=is_favorite, practiceCompletedAt=practice_at,
        pronunciation=audio_reply("rahman-name") if row.id == DEMO_REVISION else None,
        definitionAudio=audio_reply("rahman-definition") if row.id == DEMO_REVISION else None,
        childMeaningAudio=audio_reply("intro") if row.id == DEMO_REVISION else None,
        childStoryAudio=audio_reply("story") if row.id == DEMO_REVISION else None,
        readingPosition=dict(sectionId=bookmark.section_code, paragraphIndex=bookmark.paragraph_index) if bookmark else None,
        completion=credit_reply(done) if done else None,
    )


def saved_quotes(learner: UUID):
    source = saved.join(passage, and_(passage.c.revision_id == saved.c.revision_id, passage.c.anchor == saved.c.anchor))
    source = source.join(edition, edition.c.id == saved.c.revision_id).join(name, name.c.code == edition.c.name_code)
    current_edition = edition.alias("current_edition")
    current_passage = passage.alias("current_passage")
    source = source.outerjoin(current_edition, and_(
        current_edition.c.name_code == edition.c.name_code, current_edition.c.is_current,
        current_edition.c.withdrawn_at.is_(None), current_edition.c.id != edition.c.id,
    )).outerjoin(current_passage, and_(
        current_passage.c.revision_id == current_edition.c.id, current_passage.c.anchor == saved.c.anchor,
    ))
    return select(
        passage, edition.c.name_code, edition.c.source_edition, edition.c.is_current, edition.c.withdrawn_at,
        name.c.title, saved.c.saved_at,
        current_passage.c.revision_id.label("replacement_revision_id"),
        current_passage.c.section_code.label("replacement_section"),
        current_passage.c.paragraph_index.label("replacement_index"),
        current_passage.c.source_title.label("replacement_title"),
        current_edition.c.source_edition.label("replacement_edition"),
    ).select_from(source).where(saved.c.learner_id == learner)


def quote_reply(row) -> dict:
    replacement = None
    if row.replacement_revision_id:
        replacement = dict(revisionId=row.replacement_revision_id, sectionId=row.replacement_section,
                           paragraphIndex=row.replacement_index, sourceTitle=row.replacement_title,
                           sourceEdition=row.replacement_edition)
    return dict(**passage_reply(row), nameCode=row.name_code, title=row.title, revisionId=row.revision_id,
                sourceEdition=row.source_edition, isCurrent=row.is_current and row.withdrawn_at is None,
                sourceAvailable=row.withdrawn_at is None, savedAt=row.saved_at.astimezone(UTC), replacement=replacement)


class PostgresAdultLearning:
    def __init__(self, engine: Engine):
        self.engine = engine

    def catalog(self, principal: Principal) -> dict:
        check_mode(principal, "adult")
        learner = principal.learner_id
        started_edition = edition.alias("started_edition")
        resume = (
            select(started_edition.c.id)
            .where(started_edition.c.name_code == name.c.code, started_edition.c.withdrawn_at.is_(None),
                   started_in(learner, started_edition.c.id))
            .order_by(started_edition.c.is_current.desc(), started_edition.c.published_at.desc().nulls_last(),
                      started_edition.c.id)
            .limit(1)
            .scalar_subquery()
        )
        resume_id = case((credit.c.learner_id.is_(None), resume), else_=None)
        with self.engine.connect().execution_options(isolation_level="REPEATABLE READ") as conn:
            repeat_count = conn.scalar(select(func.count()).select_from(repeat_plan).where(
                repeat_plan.c.learner_id == learner, repeat_plan.c.completed_at.is_not(None),
            ))
            available = case((edition.c.withdrawn_at.is_(None), edition.c.id), else_=None)
            rows = conn.execute(select(name, available.label("revision_id"), resume_id.label("resume_id"),
                                       edition.c.withdrawn_at.is_not(None).label("withdrawn"),
                                       credit.c.learner_id.is_not(None).label("completed"))
                                .outerjoin(edition, and_(edition.c.name_code == name.c.code, edition.c.is_current))
                                .outerjoin(credit, and_(credit.c.name_code == name.c.code, credit.c.learner_id == learner))
                                .order_by(name.c.ordinal)).all()
        items = []
        for row in rows:
            if row.completed:
                status = "completed"
            elif row.resume_id:
                status = "started"
            elif row.revision_id:
                status = "available"
            else:
                status = "locked"
            items.append(dict(nameCode=row.code, title=row.title, ordinal=row.ordinal, status=status,
                              revisionId=row.revision_id, resumeRevisionId=row.resume_id, withdrawn=row.withdrawn))
        return dict(totalCount=len(rows), completedCount=sum(row.completed for row in rows),
                    completedRepeatCount=repeat_count, items=items)

    def lesson(self, principal: Principal, code: str, revision_id: UUID | None = None) -> dict:
        check_mode(principal, "adult")
        with self.engine.connect() as conn:
            row = load_edition(conn, principal.learner_id, code, revision_id, archive="view")
            return lesson_reply(conn, principal.learner_id, row)

    def mark_read(self, principal: Principal, code: str, revision_id: UUID, section_code: str) -> dict:
        check_mode(principal, "adult")
        learner = principal.learner_id
        with self.engine.begin() as conn:
            row = load_edition(conn, learner, code, revision_id, archive="continue", writing=True)
            if conn.scalar(select(section.c.code).where(section.c.revision_id == revision_id,
                                                       section.c.code == section_code)) is None:
                raise missing()
            conn.execute(insert(reading).values(learner_id=learner, revision_id=revision_id, section_code=section_code)
                         .on_conflict_do_nothing())
            return lesson_reply(conn, learner, row)

    def complete(self, principal: Principal, code: str, revision_id: UUID) -> dict:
        check_mode(principal, "adult")
        learner = principal.learner_id
        with self.engine.begin() as conn:
            load_edition(conn, learner, code, revision_id, archive="continue", writing=True)
            lock_learner(conn, learner)
            previous = credit_for(conn, learner, code)
            if previous:
                return credit_reply(previous)
            sections = read_sections(conn, learner, revision_id)
            if sections and all(item.read for item in sections):
                method = "reading"
            else:
                audio = audio_state(conn, learner, revision_id)
                if audio is None or not audio["complete"]:
                    raise Rejection(409, "adult_lesson_not_ready", "Read all sections or finish the full recording")
                method = "audio"
            earned = conn.scalar(insert(credit).values(
                learner_id=learner, name_code=code, revision_id=revision_id, method=method,
            ).on_conflict_do_nothing().returning(credit.c.name_code))
            if earned:
                reward(conn, learner, "lesson", code, adult=True)
            return credit_reply(credit_for(conn, learner, code))

    def quotes(self, principal: Principal) -> list[dict]:
        check_mode(principal, "adult")
        with self.engine.connect() as conn:
            return [quote_reply(row) for row in conn.execute(saved_quotes(principal.learner_id)
                    .order_by(saved.c.saved_at.desc(), saved.c.revision_id, saved.c.anchor))]

    def save_quote(self, principal: Principal, code: str, revision_id: UUID, anchor: str) -> dict:
        check_mode(principal, "adult")
        learner = principal.learner_id
        with self.engine.begin() as conn:
            lock_learner(conn, learner)
            load_edition(conn, learner, code, revision_id, archive="view", writing=True)
            if conn.scalar(select(passage.c.anchor).where(passage.c.revision_id == revision_id,
                                                         passage.c.anchor == anchor)) is None:
                raise missing()
            conn.execute(insert(saved).values(learner_id=learner, revision_id=revision_id, anchor=anchor)
                         .on_conflict_do_nothing())
            return quote_reply(conn.execute(saved_quotes(learner).where(saved.c.revision_id == revision_id,
                                                                       saved.c.anchor == anchor)).one())

    def remove_quote(self, principal: Principal, code: str, revision_id: UUID, anchor: str) -> None:
        check_mode(principal, "adult")
        with self.engine.begin() as conn:
            lock_learner(conn, principal.learner_id)
            conn.execute(delete(saved).where(saved.c.learner_id == principal.learner_id,
                        saved.c.revision_id == revision_id, saved.c.anchor == anchor,
                        exists().where(edition.c.id == revision_id, edition.c.name_code == code)))
