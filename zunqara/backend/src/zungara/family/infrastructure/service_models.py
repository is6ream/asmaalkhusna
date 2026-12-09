from sqlalchemy import (
    CheckConstraint, Column, Date, DateTime, ForeignKey, ForeignKeyConstraint, Index, Integer, String, Table, Uuid, func, text,
)
from sqlalchemy.dialects.postgresql import JSONB

from zungara.family.infrastructure.models import Base


service_run = Table(
    "family_service_run", Base.metadata,
    Column("id", Uuid, primary_key=True),
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), nullable=False),
    Column("activity_id", Uuid, nullable=False),
    Column("revision_id", Uuid, nullable=False),
    Column("kind", String(12), nullable=False),
    Column("status", String(12), nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.clock_timestamp()),
    Column("started_at", DateTime(timezone=True)),
    Column("completed_at", DateTime(timezone=True)),
    Column("assigned_by", Uuid, ForeignKey("zungara.account.id")),
    Column("confirmed_by", Uuid, ForeignKey("zungara.account.id")),
    Column("due_date", Date),
    Column("version", Integer, nullable=False),
    Column("source_attempt_id", Uuid, ForeignKey("zungara.attempt.id"), unique=True),
    Column("playback", JSONB),
    ForeignKeyConstraint(["revision_id", "activity_id"],
                         ["zungara.release_lesson.revision_id", "zungara.release_lesson.activity_id"]),
    CheckConstraint("kind IN ('review', 'audio', 'world', 'home') AND version > 0", name="ck_service_kind_version"),
    CheckConstraint(
        "status IN ('pending', 'active', 'complete', 'cancelled') "
        "AND ((status = 'complete') = (completed_at IS NOT NULL)) "
        "AND (status != 'active' OR started_at IS NOT NULL) "
        "AND (status != 'pending' OR assigned_by IS NOT NULL) "
        "AND (due_date IS NULL OR assigned_by IS NOT NULL) "
        "AND ((source_attempt_id IS NOT NULL) = (kind = 'review' AND status = 'complete')) "
        "AND ((confirmed_by IS NOT NULL) = (kind = 'home' AND status = 'complete'))",
        name="ck_service_state",
    ),
)
Index("uq_service_open_activity", service_run.c.learner_id, service_run.c.activity_id, service_run.c.kind,
      unique=True, postgresql_where=text("status IN ('pending', 'active')"))
Index("ix_service_learner_time", service_run.c.learner_id, service_run.c.created_at, service_run.c.id)
