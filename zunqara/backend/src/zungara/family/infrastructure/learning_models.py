from sqlalchemy import Boolean, CheckConstraint, Column, DateTime, ForeignKey, Integer, String, Table, UniqueConstraint, Uuid, false, func
from sqlalchemy.dialects.postgresql import JSONB

from zungara.family.infrastructure.models import Base


course = Table(
    "course", Base.metadata,
    Column("id", Uuid, primary_key=True),
    Column("code", String(80), nullable=False, unique=True),
    Column("title", String(200), nullable=False),
    Column("release_id", Uuid, nullable=False, unique=True),
)
release_lesson = Table(
    "release_lesson", Base.metadata,
    Column("release_id", Uuid, ForeignKey("zungara.course.release_id"), primary_key=True),
    Column("activity_id", Uuid, primary_key=True),
    Column("revision_id", Uuid, nullable=False, unique=True),
    Column("code", String(80), nullable=False),
    Column("title", String(200), nullable=False),
    Column("ordinal", Integer, nullable=False),
    UniqueConstraint("revision_id", "activity_id", name="uq_release_lesson_revision_activity"),
    UniqueConstraint("release_id", "ordinal", name="uq_release_lesson_ordinal"),
    UniqueConstraint("release_id", "code", name="uq_release_lesson_code"),
)
selection = Table(
    "learner_course_selection", Base.metadata,
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), primary_key=True),
    Column("course_id", Uuid, ForeignKey("zungara.course.id"), nullable=False),
    Column("changed_by", Uuid, ForeignKey("zungara.account.id"), nullable=False),
    Column("changed_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("version", Integer, nullable=False),
    Column("chosen_by_child", Boolean, nullable=False, server_default=false()),
    CheckConstraint("version > 0", name="ck_course_selection_version"),
)
receipt = Table(
    "command_receipt", Base.metadata,
    Column("account_id", Uuid, ForeignKey("zungara.account.id"), primary_key=True),
    Column("device_id", Uuid, primary_key=True),
    Column("operation", String(32), primary_key=True),
    Column("key", Uuid, primary_key=True),
    Column("body_digest", String(64), nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("result", JSONB),
)
