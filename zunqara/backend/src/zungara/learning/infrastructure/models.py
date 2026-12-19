from sqlalchemy import (
    CheckConstraint, Column, Date, DateTime, ForeignKey, ForeignKeyConstraint, Index,
    Integer, String, Table, UniqueConstraint, Uuid, func, text,
)
from sqlalchemy.dialects.postgresql import JSONB

from zungara.family.infrastructure.models import Base


OPEN_ASSIGNMENT = text("status IN ('pending', 'in_progress')")
OPEN_ATTEMPT = text("state IN ('active', 'ready')")

content = Table(
    "lesson_content", Base.metadata,
    Column("revision_id", Uuid, ForeignKey("zungara.release_lesson.revision_id"), primary_key=True),
    Column("definition", JSONB, nullable=False),
)
assignment = Table(
    "assignment", Base.metadata,
    Column("id", Uuid, primary_key=True),
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), nullable=False),
    Column("activity_id", Uuid, nullable=False),
    Column("revision_id", Uuid, ForeignKey("zungara.lesson_content.revision_id"), nullable=False),
    Column("creator_id", Uuid, ForeignKey("zungara.account.id"), nullable=False),
    Column("due_date", Date),
    Column("status", String(16), nullable=False),
    Column("version", Integer, nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("fulfilled_by_attempt_id", Uuid),
    ForeignKeyConstraint(["revision_id", "activity_id"],
                         ["zungara.release_lesson.revision_id", "zungara.release_lesson.activity_id"],
                         name="fk_assignment_lesson"),
    ForeignKeyConstraint(["fulfilled_by_attempt_id", "id"], ["zungara.attempt.id", "zungara.attempt.assignment_id"],
                         name="fk_assignment_fulfilled_attempt", use_alter=True),
    UniqueConstraint("id", "learner_id", "activity_id", "revision_id", name="uq_assignment_scope"),
    CheckConstraint(
        "status IN ('pending', 'in_progress', 'fulfilled', 'cancelled') AND version > 0 "
        "AND ((status = 'fulfilled') = (fulfilled_by_attempt_id IS NOT NULL))", name="ck_assignment_state",
    ),
    Index("uq_assignment_open_activity", "learner_id", "activity_id", unique=True, postgresql_where=OPEN_ASSIGNMENT),
    Index("ix_assignment_learner_created", "learner_id", "created_at", "id"),
)
attempt = Table(
    "attempt", Base.metadata,
    Column("id", Uuid, primary_key=True),
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), nullable=False),
    Column("activity_id", Uuid, nullable=False),
    Column("revision_id", Uuid, ForeignKey("zungara.lesson_content.revision_id"), nullable=False),
    Column("device_id", Uuid, nullable=False),
    Column("assignment_id", Uuid),
    Column("state", String(12), nullable=False),
    Column("version", Integer, nullable=False),
    Column("step_index", Integer, nullable=False),
    Column("shown_hint", String(200)),
    Column("started_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("updated_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("finished_at", DateTime(timezone=True)),
    ForeignKeyConstraint(["revision_id", "activity_id"],
                         ["zungara.release_lesson.revision_id", "zungara.release_lesson.activity_id"],
                         name="fk_attempt_lesson"),
    ForeignKeyConstraint(["assignment_id", "learner_id", "activity_id", "revision_id"],
                         ["zungara.assignment.id", "zungara.assignment.learner_id",
                          "zungara.assignment.activity_id", "zungara.assignment.revision_id"],
                         name="fk_attempt_assignment"),
    UniqueConstraint("id", "assignment_id", name="uq_attempt_assignment"),
    UniqueConstraint("id", "learner_id", "activity_id", name="uq_attempt_credit_scope"),
    CheckConstraint(
        "state IN ('active', 'ready', 'completed') AND version > 0 AND step_index >= 0 "
        "AND ((state = 'completed') = (finished_at IS NOT NULL))", name="ck_attempt_state",
    ),
    Index("uq_attempt_device_context", "learner_id", "revision_id", "device_id", "assignment_id",
          unique=True, postgresql_where=OPEN_ATTEMPT, postgresql_nulls_not_distinct=True),
    Index("ix_attempt_learner_activity", "learner_id", "activity_id"),
    Index("ix_attempt_learner_finished", "learner_id", "finished_at", "id"),
)
action = Table(
    "attempt_action", Base.metadata,
    Column("attempt_id", Uuid, ForeignKey("zungara.attempt.id"), primary_key=True),
    Column("sequence", Integer, primary_key=True),
    Column("step_id", String(80), nullable=False),
    Column("kind", String(12), nullable=False),
    Column("choice_id", String(80)),
    Column("outcome", String(12), nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    CheckConstraint(
        "(kind = 'reveal_hint' AND choice_id IS NULL AND outcome = 'hint') OR "
        "(kind = 'answer' AND choice_id IS NOT NULL AND outcome IN ('correct', 'retry', 'recorded'))",
        name="ck_attempt_action_shape",
    ),
)
completion = Table(
    "course_completion", Base.metadata,
    Column("learner_id", Uuid, primary_key=True),
    Column("activity_id", Uuid, primary_key=True),
    Column("attempt_id", Uuid, nullable=False),
    Column("award_key", String(80), nullable=False),
    Column("completed_at", DateTime(timezone=True), nullable=False),
    ForeignKeyConstraint(["attempt_id", "learner_id", "activity_id"],
                         ["zungara.attempt.id", "zungara.attempt.learner_id", "zungara.attempt.activity_id"],
                         name="fk_completion_attempt"),
    UniqueConstraint("learner_id", "award_key", name="uq_completion_award"),
)
