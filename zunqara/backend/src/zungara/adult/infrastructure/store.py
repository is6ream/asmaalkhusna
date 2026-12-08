from datetime import UTC
from typing import Literal
from uuid import NAMESPACE_URL, UUID, uuid5

from sqlalchemy import and_, case, delete, exists, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.engine import Connection, Engine

from zungara.adult.infrastructure.models import (
    audio_progress, credit, edition, favorite, name, passage, position, practice, reading, saved, section,
)
from zungara.adult.playback import coverage
from zungara.learning.infrastructure.media import audio_reply
from zungara.application import Rejection, check_mode, missing
from zungara.identity.application import Principal
from zungara.infrastructure.transactions import lock_learner


DEMO_REVISION = uuid5(NAMESPACE_URL, "https://zungara.local/catalog/names/adult/ar-rahman/ru-draft-01")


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
    archive: Literal["view", "continue"] | None = None,
):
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
        readingPosition=dict(sectionId=bookmark.section_code, paragraphIndex=bookmark.paragraph_index) if bookmark else None,
        completion=credit_reply(done) if done else None,
    )


def saved_quotes(learner: UUID):
    source = saved.join(passage, and_(passage.c.revision_id == saved.c.revision_id, passage.c.anchor == saved.c.anchor))
    source = source.join(edition, edition.c.id == saved.c.revision_id).join(name, name.c.code == edition.c.name_code)
    return select(
        passage, edition.c.name_code, edition.c.source_edition, edition.c.is_current, name.c.title, saved.c.saved_at,
    ).select_from(source).where(saved.c.learner_id == learner)


def quote_reply(row) -> dict:
    return dict(**passage_reply(row), nameCode=row.name_code, title=row.title, revisionId=row.revision_id,
                sourceEdition=row.source_edition, isCurrent=row.is_current, savedAt=row.saved_at.astimezone(UTC))


class PostgresAdultLearning:
    def __init__(self, engine: Engine):
        self.engine = engine

    def catalog(self, principal: Principal) -> dict:
        check_mode(principal, "adult")
        learner = principal.learner_id
        started_edition = edition.alias("started_edition")
        resume = (
            select(started_edition.c.id)
            .where(started_edition.c.name_code == name.c.code, started_in(learner, started_edition.c.id))
            .order_by(started_edition.c.is_current.desc(), started_edition.c.published_at.desc().nulls_last(),
                      started_edition.c.id)
            .limit(1)
            .scalar_subquery()
        )
        resume_id = case((credit.c.learner_id.is_(None), resume), else_=None)
        with self.engine.connect() as conn:
            rows = conn.execute(select(name, edition.c.id.label("revision_id"), resume_id.label("resume_id"),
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
                              revisionId=row.revision_id, resumeRevisionId=row.resume_id))
        return dict(totalCount=len(rows), completedCount=sum(row.completed for row in rows), items=items)

    def lesson(self, principal: Principal, code: str, revision_id: UUID | None = None) -> dict:
        check_mode(principal, "adult")
        with self.engine.connect() as conn:
            row = load_edition(conn, principal.learner_id, code, revision_id, archive="view")
            return lesson_reply(conn, principal.learner_id, row)

    def mark_read(self, principal: Principal, code: str, revision_id: UUID, section_code: str) -> dict:
        check_mode(principal, "adult")
        learner = principal.learner_id
        with self.engine.begin() as conn:
            row = load_edition(conn, learner, code, revision_id, archive="continue")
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
            load_edition(conn, learner, code, revision_id, archive="continue")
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
            conn.execute(insert(credit).values(learner_id=learner, name_code=code, revision_id=revision_id, method=method)
                         .on_conflict_do_nothing())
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
            load_edition(conn, learner, code, revision_id, archive="view")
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
