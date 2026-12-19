"""Add a personal adult reading route and revision-pinned quotes."""

import json
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

from alembic import op
import sqlalchemy as sa


revision = "0004_adult_reading"
down_revision = "0003_lesson_attempts"
branch_labels = None
depends_on = None
SCHEMA = "zungara"


def create(table, *columns):
    return op.create_table(table, *columns, schema=SCHEMA)


def code(field, *, primary=False):
    return sa.Column(field, sa.String(80), primary_key=primary, nullable=False)


def learner():
    return sa.Column("learner_id", sa.Uuid(), sa.ForeignKey("zungara.learner.id"), primary_key=True)


def timestamp(field):
    return sa.Column(field, sa.DateTime(timezone=True), nullable=False, server_default=sa.func.clock_timestamp())


def upgrade():
    names = create("adult_name", code("code", primary=True), sa.Column("title", sa.String(200), nullable=False),
                   sa.Column("ordinal", sa.Integer(), unique=True, nullable=False),
                   sa.CheckConstraint("ordinal > 0", name="ck_adult_name_ordinal"))
    editions = create(
        "adult_edition", sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("name_code", sa.String(80), sa.ForeignKey("zungara.adult_name.code"), nullable=False),
        code("source_edition"), sa.Column("editorial_status", sa.String(40), nullable=False),
        sa.Column("arabic", sa.String(200), nullable=False), sa.Column("translation", sa.String(200), nullable=False),
        sa.Column("definition", sa.Text(), nullable=False), sa.Column("is_current", sa.Boolean(), nullable=False),
        sa.UniqueConstraint("id", "name_code", name="uq_adult_edition_name"),
    )
    op.create_index("uq_adult_current_edition", "adult_edition", ["name_code"], schema=SCHEMA,
                    unique=True, postgresql_where=sa.text("is_current"))
    sections = create(
        "adult_section", sa.Column("revision_id", sa.Uuid(), sa.ForeignKey("zungara.adult_edition.id"), primary_key=True),
        code("code", primary=True), sa.Column("ordinal", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(200), nullable=False), sa.Column("body", sa.Text(), nullable=False),
        sa.UniqueConstraint("revision_id", "ordinal", name="uq_adult_section_order"),
    )
    passages = create(
        "adult_passage", sa.Column("revision_id", sa.Uuid(), primary_key=True), code("anchor", primary=True),
        code("section_code"), sa.Column("paragraph_index", sa.Integer(), nullable=False),
        sa.Column("body", sa.Text(), nullable=False), code("source_key"),
        sa.Column("source_title", sa.String(300), nullable=False), sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("review_status", sa.String(40), nullable=False),
        sa.CheckConstraint("paragraph_index >= 0", name="ck_adult_passage_paragraph"),
        sa.ForeignKeyConstraint(["revision_id", "section_code"], ["zungara.adult_section.revision_id", "zungara.adult_section.code"]),
    )
    create(
        "adult_read_section", learner(), sa.Column("revision_id", sa.Uuid(), primary_key=True),
        code("section_code", primary=True),
        sa.ForeignKeyConstraint(["revision_id", "section_code"], ["zungara.adult_section.revision_id", "zungara.adult_section.code"]),
    )
    create(
        "adult_name_credit", learner(), code("name_code", primary=True), sa.Column("revision_id", sa.Uuid(), nullable=False),
        timestamp("completed_at"),
        sa.ForeignKeyConstraint(["revision_id", "name_code"], ["zungara.adult_edition.id", "zungara.adult_edition.name_code"]),
    )
    create(
        "adult_saved_passage", learner(), sa.Column("revision_id", sa.Uuid(), primary_key=True),
        code("anchor", primary=True), timestamp("saved_at"),
        sa.ForeignKeyConstraint(["revision_id", "anchor"], ["zungara.adult_passage.revision_id", "zungara.adult_passage.anchor"]),
    )
    seed(names, editions, sections, passages)
    op.execute("GRANT SELECT ON zungara.adult_name, zungara.adult_edition, zungara.adult_section, "
               "zungara.adult_passage TO zungara_app")
    op.execute("GRANT SELECT, INSERT ON zungara.adult_read_section, zungara.adult_name_credit TO zungara_app")
    op.execute("GRANT SELECT, INSERT, DELETE ON zungara.adult_saved_passage TO zungara_app")


def seed(names, editions, sections, passages):
    source = json.loads(Path(__file__).with_suffix(".json").read_text(encoding="utf-8"))
    lesson = source["lesson"]
    revision_id = uuid5(NAMESPACE_URL, "https://zungara.local/catalog/names/adult/ar-rahman/ru-draft-01")
    op.bulk_insert(names, source["names"])
    op.bulk_insert(editions, [{
        "id": revision_id, "name_code": lesson["code"], "source_edition": lesson["sourceEdition"],
        "editorial_status": lesson["editorialStatus"], "arabic": lesson["arabic"],
        "translation": lesson["translation"], "definition": lesson["definition"], "is_current": True,
    }])
    op.bulk_insert(sections, [dict(item, revision_id=revision_id) for item in lesson["sections"]])
    op.bulk_insert(passages, [dict(item, revision_id=revision_id) for item in lesson["passages"]])


def downgrade():
    op.execute(
        "DO $$ BEGIN IF EXISTS (SELECT 1 FROM zungara.adult_read_section) OR "
        "EXISTS (SELECT 1 FROM zungara.adult_name_credit) OR EXISTS (SELECT 1 FROM zungara.adult_saved_passage) "
        "THEN RAISE EXCEPTION 'Downgrade requires an empty adult learning store'; END IF; END $$"
    )
    for table in ("adult_saved_passage", "adult_name_credit", "adult_read_section",
                  "adult_passage", "adult_section", "adult_edition", "adult_name"):
        op.drop_table(table, schema=SCHEMA)
