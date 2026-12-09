"""Extend the child alphabet release and pin locally bundled demo audio."""

import json
from pathlib import Path
from uuid import NAMESPACE_URL, UUID, uuid5

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


revision = "0006_letters_and_media"
down_revision = "0005_adult_publications"
branch_labels = None
depends_on = None
SCHEMA = "zungara"
release_id = uuid5(NAMESPACE_URL, "https://zungara.local/catalog/letters/child/v1")
lesson = sa.table(
    "release_lesson", sa.column("release_id", sa.Uuid), sa.column("activity_id", sa.Uuid),
    sa.column("revision_id", sa.Uuid), sa.column("code"), sa.column("title"), sa.column("ordinal"), schema=SCHEMA,
)
body = sa.table("lesson_content", sa.column("revision_id", sa.Uuid), sa.column("definition", JSONB), schema=SCHEMA)


def source():
    return json.loads(Path(__file__).with_suffix(".json").read_text(encoding="utf-8"))


def attach_media(conn, attachments, *, add):
    for code, media in attachments.items():
        scope, definition = conn.execute(sa.select(lesson.c.revision_id, body.c.definition)
                                      .join(body, body.c.revision_id == lesson.c.revision_id)
                                      .where(lesson.c.code == code)).one()
        for card, tracks in zip(definition["cards"], media["cards"], strict=True):
            card["media"] = tracks if add else []
        for step in definition["steps"]:
            if step["id"] in media["steps"]:
                if add:
                    step["media"] = media["steps"][step["id"]]
                else:
                    step.pop("media", None)
        conn.execute(body.update().where(body.c.revision_id == scope).values(definition=definition))


def upgrade():
    conn = op.get_bind()
    package = source()
    for item in package["units"]:
        revision_id = UUID(item["revisionId"])
        conn.execute(lesson.insert().values(
            release_id=release_id, activity_id=UUID(item["activityId"]), revision_id=revision_id,
            code=item["code"], title=item["title"], ordinal=item["ordinal"],
        ))
        conn.execute(body.insert().values(revision_id=revision_id, definition=item["definition"]))
    attach_media(conn, package["attachments"], add=True)


def downgrade():
    conn = op.get_bind()
    package = source()
    new_revisions = [UUID(item["revisionId"]) for item in package["units"]]
    attempt = sa.table("attempt", sa.column("revision_id", sa.Uuid), schema=SCHEMA)
    assignment = sa.table("assignment", sa.column("revision_id", sa.Uuid), schema=SCHEMA)
    if conn.scalar(sa.select(sa.exists().where(attempt.c.revision_id.in_(new_revisions)))) or conn.scalar(
        sa.select(sa.exists().where(assignment.c.revision_id.in_(new_revisions)))
    ):
        raise RuntimeError("The added alphabet lessons have assignment or attempt history")
    attach_media(conn, package["attachments"], add=False)
    conn.execute(body.delete().where(body.c.revision_id.in_(new_revisions)))
    conn.execute(lesson.delete().where(lesson.c.revision_id.in_(new_revisions)))
