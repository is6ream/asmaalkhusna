"""Publish an approved lesson in one PostgreSQL transaction."""

from uuid import UUID

from sqlalchemy import func, insert, select, update
from sqlalchemy.engine import Engine

from zungara.adult.infrastructure.models import edition, name, passage, section
from zungara.adult.release import AdultRelease
from zungara.infrastructure.transactions import lock_adult_name


class ReleaseConflict(ValueError):
    pass


def publish_release(engine: Engine, package: AdultRelease, expected_current: UUID) -> bool:
    """Make an edition current. Return False for a retry of the current release."""
    revision = package.revision_id
    with engine.begin() as conn:
        lock_adult_name(conn, package.nameCode, editorial=True)
        conn.execute(select(name.c.code).where(name.c.code == package.nameCode)).scalar_one()
        prior = conn.execute(select(edition.c.id, edition.c.withdrawn_at)
                             .where(edition.c.name_code == package.nameCode, edition.c.is_current)).one_or_none()
        current = prior.id if prior else None
        if prior and current == revision:
            if prior.withdrawn_at is not None:
                raise ReleaseConflict("This edition was withdrawn. Publish a new reviewed edition")
            return False
        if current != expected_current:
            raise ReleaseConflict(f"Expected current edition {expected_current}, found {current}")
        if conn.scalar(select(edition.c.id).where(edition.c.id == revision)) is not None:
            raise ReleaseConflict("This edition is archived. Create a new reviewed edition to republish it")

        conn.execute(update(edition).where(edition.c.id == current).values(is_current=False))
        conn.execute(insert(edition).values(
            id=revision, name_code=package.nameCode, source_edition=package.sourceEdition,
            arabic=package.arabic, translation=package.translation, definition=package.definition,
            editorial_status=package.review.status, approval_reference=package.review.reference, is_current=True,
        ))
        conn.execute(insert(section), [
            dict(revision_id=revision, code=item.code, ordinal=index, title=item.title, body=item.text)
            for index, item in enumerate(package.sections, start=1)
        ])
        if package.passages:
            paragraphs = package.paragraphs()
            conn.execute(insert(passage), [
                dict(revision_id=revision, anchor=item.anchor, section_code=item.sectionCode,
                     paragraph_index=item.paragraphIndex, body=paragraphs[item.sectionCode][item.paragraphIndex],
                     source_key=item.sourceKey, source_title=item.sourceTitle, source_url=str(item.sourceUrl),
                     review_status=package.review.status)
                for item in package.passages
            ])
    return True


def withdraw_release(engine: Engine, code: str, revision: UUID) -> bool:
    """Close access to the named revision while keeping saved passages and study history."""
    with engine.begin() as conn:
        lock_adult_name(conn, code, editorial=True)
        target = (edition.c.name_code == code, edition.c.id == revision)
        row = conn.execute(select(edition.c.withdrawn_at).where(*target)).one_or_none()
        if row is None:
            raise ReleaseConflict(f"Edition {revision} does not belong to {code}")
        if row.withdrawn_at is not None:
            return False
        conn.execute(update(edition).where(*target).values(withdrawn_at=func.clock_timestamp()))
        return True
