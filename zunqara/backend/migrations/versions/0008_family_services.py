"""Persist child service assignments and independent family activity evidence."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


revision = "0008_family_services"
down_revision = "0007_adult_study"
branch_labels = None
depends_on = None
SCHEMA = "zungara"
TABLE = "family_service_run"


def uid(column, target=None, *, nullable=False, primary=False, unique=False):
    refs = (sa.ForeignKey(f"{SCHEMA}.{target}"),) if target else ()
    return sa.Column(column, sa.Uuid(), *refs, nullable=nullable, primary_key=primary, unique=unique)


def upgrade():
    op.create_table(
        TABLE, uid("id", primary=True), uid("learner_id", "learner.id"), uid("activity_id"), uid("revision_id"),
        sa.Column("kind", sa.String(12), nullable=False), sa.Column("status", sa.String(12), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.clock_timestamp()),
        sa.Column("started_at", sa.DateTime(timezone=True)), sa.Column("completed_at", sa.DateTime(timezone=True)),
        uid("assigned_by", "account.id", nullable=True), uid("confirmed_by", "account.id", nullable=True),
        sa.Column("due_date", sa.Date()), sa.Column("version", sa.Integer(), nullable=False),
        uid("source_attempt_id", "attempt.id", nullable=True, unique=True), sa.Column("playback", JSONB),
        sa.ForeignKeyConstraint(["revision_id", "activity_id"],
                                ["zungara.release_lesson.revision_id", "zungara.release_lesson.activity_id"]),
        sa.CheckConstraint("kind IN ('review', 'audio', 'world', 'home') AND version > 0", name="ck_service_kind_version"),
        sa.CheckConstraint(
            "status IN ('pending', 'active', 'complete', 'cancelled') "
            "AND ((status = 'complete') = (completed_at IS NOT NULL)) "
            "AND (status != 'active' OR started_at IS NOT NULL) "
            "AND (status != 'pending' OR assigned_by IS NOT NULL) "
            "AND (due_date IS NULL OR assigned_by IS NOT NULL) "
            "AND ((source_attempt_id IS NOT NULL) = (kind = 'review' AND status = 'complete')) "
            "AND ((confirmed_by IS NOT NULL) = (kind = 'home' AND status = 'complete'))",
            name="ck_service_state",
        ),
        schema=SCHEMA,
    )
    op.create_index("uq_service_open_activity", TABLE, ["learner_id", "activity_id", "kind"], schema=SCHEMA,
                    unique=True, postgresql_where=sa.text("status IN ('pending', 'active')"))
    op.create_index("ix_service_learner_time", TABLE, ["learner_id", "created_at", "id"], schema=SCHEMA)
    op.execute(f"GRANT SELECT, INSERT, UPDATE ON zungara.{TABLE} TO zungara_app")
    op.execute("GRANT UPDATE (age_band, avatar_key) ON zungara.learner TO zungara_app")


def downgrade():
    op.execute("DO $$ BEGIN IF EXISTS (SELECT 1 FROM zungara.family_service_run) "
               "THEN RAISE EXCEPTION 'Downgrade would discard family service history'; END IF; END $$")
    op.execute("REVOKE UPDATE (age_band, avatar_key) ON zungara.learner FROM zungara_app")
    op.drop_table(TABLE, schema=SCHEMA)
