"""Persist personal study settings, audio coverage, review dates and quiz results."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


revision = "0007_adult_study"
down_revision = "0006_letters_and_media"
branch_labels = None
depends_on = None
SCHEMA = "zungara"
NEW_TABLES = (
    "adult_audio_progress", "adult_favorite", "adult_preference", "adult_reading_position",
    "adult_practice", "adult_repeat_plan", "adult_quiz_attempt",
)


def create(table, *columns):
    op.create_table(table, *columns, schema=SCHEMA)


def learner(*, primary=True):
    return sa.Column("learner_id", sa.Uuid(), sa.ForeignKey("zungara.learner.id"), primary_key=primary, nullable=False)


def revision_column(*, primary=True):
    return sa.Column("revision_id", sa.Uuid(), sa.ForeignKey("zungara.adult_edition.id"),
                     primary_key=primary, nullable=False)


def name_code():
    return sa.Column("name_code", sa.String(80), sa.ForeignKey("zungara.adult_name.code"), primary_key=True)


def timestamp(column):
    return sa.Column(column, sa.DateTime(timezone=True), nullable=False, server_default=sa.func.clock_timestamp())


def upgrade():
    op.add_column("adult_name_credit", sa.Column("method", sa.String(12), nullable=False, server_default="reading"),
                  schema=SCHEMA)
    op.create_check_constraint("ck_adult_name_credit_method", "adult_name_credit", "method IN ('reading', 'audio')",
                               schema=SCHEMA)
    create("adult_audio_progress", learner(), revision_column(),
           sa.Column("file_digest", sa.String(64), nullable=False),
           sa.Column("position_ms", sa.Integer(), nullable=False), sa.Column("ranges", JSONB, nullable=False),
           sa.Column("version", sa.Integer(), nullable=False),
           sa.CheckConstraint("position_ms >= 0 AND version > 0", name="ck_adult_audio_progress"))
    create("adult_favorite", learner(), name_code(), timestamp("saved_at"))
    create("adult_preference", learner(), sa.Column("time_zone", sa.String(64), nullable=False),
           sa.Column("text_scale", sa.String(12), nullable=False), sa.Column("sound_enabled", sa.Boolean(), nullable=False))
    create("adult_reading_position", learner(), sa.Column("revision_id", sa.Uuid(), primary_key=True),
           sa.Column("section_code", sa.String(80), nullable=False), sa.Column("paragraph_index", sa.Integer(), nullable=False),
           sa.ForeignKeyConstraint(["revision_id", "section_code"],
                                   ["zungara.adult_section.revision_id", "zungara.adult_section.code"]),
           sa.CheckConstraint("paragraph_index >= 0", name="ck_adult_reading_position"))
    create("adult_practice", learner(), revision_column(), timestamp("completed_at"))
    create("adult_repeat_plan", learner(), name_code(), sa.Column("scheduled_date", sa.Date(), primary_key=True),
           sa.Column("completed_at", sa.DateTime(timezone=True)))
    create("adult_quiz_attempt", sa.Column("id", sa.Uuid(), primary_key=True), learner(primary=False),
           revision_column(primary=False), sa.Column("choice_code", sa.String(80), nullable=False),
           sa.Column("correct", sa.Boolean(), nullable=False), timestamp("answered_at"))
    op.create_index("ix_adult_quiz_history", "adult_quiz_attempt", ["learner_id", "answered_at", "id"], schema=SCHEMA)
    op.execute("GRANT UPDATE (display_name) ON zungara.learner TO zungara_app")
    op.execute("GRANT SELECT, INSERT ON zungara.adult_practice, zungara.adult_quiz_attempt TO zungara_app")
    op.execute("GRANT SELECT, INSERT, DELETE ON zungara.adult_favorite TO zungara_app")
    op.execute("GRANT SELECT, INSERT, UPDATE ON zungara.adult_audio_progress, zungara.adult_preference, "
               "zungara.adult_reading_position, zungara.adult_repeat_plan TO zungara_app")


def downgrade():
    for table in NEW_TABLES:
        op.execute(
            f"DO $$ BEGIN IF EXISTS (SELECT 1 FROM zungara.{table}) "
            "THEN RAISE EXCEPTION 'Downgrade would discard adult study history'; END IF; END $$"
        )
    op.execute(
        "DO $$ BEGIN IF EXISTS (SELECT 1 FROM zungara.adult_name_credit WHERE method = 'audio') "
        "THEN RAISE EXCEPTION 'Downgrade would discard audio credit methods'; END IF; END $$"
    )
    for table in reversed(NEW_TABLES):
        op.drop_table(table, schema=SCHEMA)
    op.execute("REVOKE UPDATE (display_name) ON zungara.learner FROM zungara_app")
    op.drop_constraint("ck_adult_name_credit_method", "adult_name_credit", type_="check", schema=SCHEMA)
    op.drop_column("adult_name_credit", "method", schema=SCHEMA)
