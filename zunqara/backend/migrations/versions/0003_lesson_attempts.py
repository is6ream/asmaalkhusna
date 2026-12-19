"""Add versioned lesson bodies, assignments, action history and first credits."""

import json
from pathlib import Path

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


revision = "0003_lesson_attempts"
down_revision = "0002_learning_entry"
branch_labels = None
depends_on = None
SCHEMA = "zungara"


def create(name, *items):
    return op.create_table(name, *items, schema=SCHEMA)


def uid(name, target=None, *, primary=False, nullable=False):
    reference = (sa.ForeignKey(f"{SCHEMA}.{target}"),) if target else ()
    return sa.Column(name, sa.Uuid(), *reference, primary_key=primary, nullable=nullable)


def stamp(name, nullable=False, default=None):
    return sa.Column(name, sa.DateTime(timezone=True), nullable=nullable, server_default=default)


def lesson_ref(name):
    return sa.ForeignKeyConstraint(["revision_id", "activity_id"],
                                   ["zungara.release_lesson.revision_id", "zungara.release_lesson.activity_id"],
                                   name=name)


def upgrade():
    op.create_unique_constraint("uq_release_lesson_revision_activity", "release_lesson",
                                ["revision_id", "activity_id"], schema=SCHEMA)
    body = create("lesson_content", uid("revision_id", "release_lesson.revision_id", primary=True),
                  sa.Column("definition", JSONB, nullable=False))
    create(
        "assignment",
        uid("id", primary=True), uid("learner_id", "learner.id"), uid("activity_id"),
        uid("revision_id", "lesson_content.revision_id"), uid("creator_id", "account.id"),
        sa.Column("due_date", sa.Date), sa.Column("status", sa.String(16), nullable=False),
        sa.Column("version", sa.Integer, nullable=False), stamp("created_at", default=sa.func.now()),
        uid("fulfilled_by_attempt_id", nullable=True), lesson_ref("fk_assignment_lesson"),
        sa.UniqueConstraint("id", "learner_id", "activity_id", "revision_id", name="uq_assignment_scope"),
        sa.CheckConstraint(
            "status IN ('pending', 'in_progress', 'fulfilled', 'cancelled') AND version > 0 "
            "AND ((status = 'fulfilled') = (fulfilled_by_attempt_id IS NOT NULL))", name="ck_assignment_state",
        ),
    )
    op.create_index("uq_assignment_open_activity", "assignment", ["learner_id", "activity_id"], schema=SCHEMA,
                    unique=True, postgresql_where=sa.text("status IN ('pending', 'in_progress')"))
    op.create_index("ix_assignment_learner_created", "assignment", ["learner_id", "created_at", "id"], schema=SCHEMA)
    create(
        "attempt",
        uid("id", primary=True), uid("learner_id", "learner.id"), uid("activity_id"),
        uid("revision_id", "lesson_content.revision_id"), uid("device_id"), uid("assignment_id", nullable=True),
        sa.Column("state", sa.String(12), nullable=False), sa.Column("version", sa.Integer, nullable=False),
        sa.Column("step_index", sa.Integer, nullable=False), sa.Column("shown_hint", sa.String(200)),
        stamp("started_at", default=sa.func.now()), stamp("updated_at", default=sa.func.now()),
        stamp("finished_at", nullable=True), lesson_ref("fk_attempt_lesson"),
        sa.ForeignKeyConstraint(["assignment_id", "learner_id", "activity_id", "revision_id"],
                               ["zungara.assignment.id", "zungara.assignment.learner_id",
                                "zungara.assignment.activity_id", "zungara.assignment.revision_id"],
                               name="fk_attempt_assignment"),
        sa.UniqueConstraint("id", "assignment_id", name="uq_attempt_assignment"),
        sa.UniqueConstraint("id", "learner_id", "activity_id", name="uq_attempt_credit_scope"),
        sa.CheckConstraint(
            "state IN ('active', 'ready', 'completed') AND version > 0 AND step_index >= 0 "
            "AND ((state = 'completed') = (finished_at IS NOT NULL))", name="ck_attempt_state",
        ),
    )
    op.create_foreign_key("fk_assignment_fulfilled_attempt", "assignment", "attempt",
                          ["fulfilled_by_attempt_id", "id"], ["id", "assignment_id"],
                          source_schema=SCHEMA, referent_schema=SCHEMA)
    op.create_index("uq_attempt_device_context", "attempt", ["learner_id", "revision_id", "device_id", "assignment_id"],
                    schema=SCHEMA, unique=True, postgresql_where=sa.text("state IN ('active', 'ready')"),
                    postgresql_nulls_not_distinct=True)
    op.create_index("ix_attempt_learner_activity", "attempt", ["learner_id", "activity_id"], schema=SCHEMA)
    op.create_index("ix_attempt_learner_finished", "attempt", ["learner_id", "finished_at", "id"], schema=SCHEMA)
    create(
        "attempt_action",
        uid("attempt_id", "attempt.id", primary=True), sa.Column("sequence", sa.Integer, primary_key=True),
        sa.Column("step_id", sa.String(80), nullable=False), sa.Column("kind", sa.String(12), nullable=False),
        sa.Column("choice_id", sa.String(80)), sa.Column("outcome", sa.String(12), nullable=False),
        stamp("created_at", default=sa.func.now()),
        sa.CheckConstraint(
            "(kind = 'reveal_hint' AND choice_id IS NULL AND outcome = 'hint') OR "
            "(kind = 'answer' AND choice_id IS NOT NULL AND outcome IN ('correct', 'retry', 'recorded'))",
            name="ck_attempt_action_shape",
        ),
    )
    create(
        "course_completion",
        uid("learner_id", primary=True), uid("activity_id", primary=True), uid("attempt_id"),
        sa.Column("award_key", sa.String(80), nullable=False), stamp("completed_at"),
        sa.ForeignKeyConstraint(["attempt_id", "learner_id", "activity_id"],
                               ["zungara.attempt.id", "zungara.attempt.learner_id", "zungara.attempt.activity_id"],
                               name="fk_completion_attempt"),
        sa.UniqueConstraint("learner_id", "award_key", name="uq_completion_award"),
    )

    lessons = sa.table("release_lesson", sa.column("revision_id", sa.Uuid), sa.column("code"), schema=SCHEMA)
    definitions = json.loads(Path(__file__).with_suffix(".json").read_text(encoding="utf-8"))
    for code, definition in definitions.items():
        row = sa.select(lessons.c.revision_id, sa.cast(op.inline_literal(json.dumps(definition, ensure_ascii=False)), JSONB))
        op.execute(body.insert().from_select(["revision_id", "definition"], row.where(lessons.c.code == op.inline_literal(code))))
    op.execute("GRANT SELECT ON zungara.lesson_content TO zungara_app")
    op.execute("GRANT SELECT, INSERT ON zungara.attempt_action, zungara.course_completion TO zungara_app")
    op.execute("GRANT SELECT, INSERT, UPDATE ON zungara.assignment, zungara.attempt TO zungara_app")


def downgrade():
    op.execute(
        "DO $$ BEGIN IF EXISTS (SELECT 1 FROM zungara.assignment) OR EXISTS (SELECT 1 FROM zungara.attempt) THEN "
        "RAISE EXCEPTION 'Downgrade requires an empty lesson history'; END IF; END $$"
    )
    op.drop_constraint("fk_assignment_fulfilled_attempt", "assignment", type_="foreignkey", schema=SCHEMA)
    for name in ("course_completion", "attempt_action", "attempt", "assignment", "lesson_content"):
        op.drop_table(name, schema=SCHEMA)
    op.drop_constraint("uq_release_lesson_revision_activity", "release_lesson", type_="unique", schema=SCHEMA)
