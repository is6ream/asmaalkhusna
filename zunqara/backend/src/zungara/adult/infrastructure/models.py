from sqlalchemy import (
    Boolean, CheckConstraint, Column, Date, DateTime, ForeignKey, ForeignKeyConstraint, Index,
    Integer, String, Table, Text, UniqueConstraint, Uuid, func, text,
)

from sqlalchemy.dialects.postgresql import JSONB

from zungara.family.infrastructure.models import Base


name = Table(
    "adult_name", Base.metadata,
    Column("code", String(80), primary_key=True),
    Column("title", String(200), nullable=False),
    Column("ordinal", Integer, nullable=False, unique=True),
    CheckConstraint("ordinal > 0", name="ck_adult_name_ordinal"),
)
edition = Table(
    "adult_edition", Base.metadata,
    Column("id", Uuid, primary_key=True),
    Column("name_code", String(80), ForeignKey("zungara.adult_name.code"), nullable=False),
    Column("source_edition", String(80), nullable=False),
    Column("editorial_status", String(40), nullable=False),
    Column("approval_reference", String(200)),
    Column("published_at", DateTime(timezone=True), server_default=func.clock_timestamp()),
    Column("arabic", String(200), nullable=False),
    Column("translation", String(200), nullable=False),
    Column("definition", Text, nullable=False),
    Column("is_current", Boolean, nullable=False),
    Column("withdrawn_at", DateTime(timezone=True)),
    UniqueConstraint("id", "name_code", name="uq_adult_edition_name"),
    CheckConstraint(
        "editorial_status <> 'approved' OR (approval_reference IS NOT NULL AND published_at IS NOT NULL)",
        name="ck_adult_edition_approval",
    ),
    Index("uq_adult_current_edition", "name_code", unique=True, postgresql_where=text("is_current")),
)
section = Table(
    "adult_section", Base.metadata,
    Column("revision_id", Uuid, ForeignKey("zungara.adult_edition.id"), primary_key=True),
    Column("code", String(80), primary_key=True),
    Column("ordinal", Integer, nullable=False),
    Column("title", String(200), nullable=False),
    Column("body", Text, nullable=False),
    UniqueConstraint("revision_id", "ordinal", name="uq_adult_section_order"),
)
passage = Table(
    "adult_passage", Base.metadata,
    Column("revision_id", Uuid, primary_key=True),
    Column("anchor", String(80), primary_key=True),
    Column("section_code", String(80), nullable=False),
    Column("paragraph_index", Integer, nullable=False),
    Column("body", Text, nullable=False),
    Column("source_key", String(80), nullable=False),
    Column("source_title", String(300), nullable=False),
    Column("source_url", Text, nullable=False),
    Column("review_status", String(40), nullable=False),
    CheckConstraint("paragraph_index >= 0", name="ck_adult_passage_paragraph"),
    ForeignKeyConstraint(["revision_id", "section_code"], ["zungara.adult_section.revision_id", "zungara.adult_section.code"]),
)
reading = Table(
    "adult_read_section", Base.metadata,
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), primary_key=True),
    Column("revision_id", Uuid, primary_key=True),
    Column("section_code", String(80), primary_key=True),
    ForeignKeyConstraint(["revision_id", "section_code"], ["zungara.adult_section.revision_id", "zungara.adult_section.code"]),
)
credit = Table(
    "adult_name_credit", Base.metadata,
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), primary_key=True),
    Column("name_code", String(80), primary_key=True),
    Column("revision_id", Uuid, nullable=False),
    Column("completed_at", DateTime(timezone=True), nullable=False, server_default=func.clock_timestamp()),
    Column("method", String(12), nullable=False, server_default="reading"),
    CheckConstraint("method IN ('reading', 'audio')", name="ck_adult_name_credit_method"),
    ForeignKeyConstraint(["revision_id", "name_code"], ["zungara.adult_edition.id", "zungara.adult_edition.name_code"]),
)
saved = Table(
    "adult_saved_passage", Base.metadata,
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), primary_key=True),
    Column("revision_id", Uuid, primary_key=True),
    Column("anchor", String(80), primary_key=True),
    Column("saved_at", DateTime(timezone=True), nullable=False, server_default=func.clock_timestamp()),
    ForeignKeyConstraint(["revision_id", "anchor"], ["zungara.adult_passage.revision_id", "zungara.adult_passage.anchor"]),
)

audio_progress = Table(
    "adult_audio_progress", Base.metadata,
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), primary_key=True),
    Column("revision_id", Uuid, ForeignKey("zungara.adult_edition.id"), primary_key=True),
    Column("file_digest", String(64), nullable=False),
    Column("position_ms", Integer, nullable=False),
    Column("ranges", JSONB, nullable=False),
    Column("version", Integer, nullable=False),
    CheckConstraint("position_ms >= 0 AND version > 0", name="ck_adult_audio_progress"),
)
favorite = Table(
    "adult_favorite", Base.metadata,
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), primary_key=True),
    Column("name_code", String(80), ForeignKey("zungara.adult_name.code"), primary_key=True),
    Column("saved_at", DateTime(timezone=True), nullable=False, server_default=func.clock_timestamp()),
)
preference = Table(
    "adult_preference", Base.metadata,
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), primary_key=True),
    Column("time_zone", String(64), nullable=False),
    Column("text_scale", String(12), nullable=False),
    Column("sound_enabled", Boolean, nullable=False),
)
position = Table(
    "adult_reading_position", Base.metadata,
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), primary_key=True),
    Column("revision_id", Uuid, primary_key=True),
    Column("section_code", String(80), nullable=False),
    Column("paragraph_index", Integer, nullable=False),
    ForeignKeyConstraint(["revision_id", "section_code"], ["zungara.adult_section.revision_id", "zungara.adult_section.code"]),
    CheckConstraint("paragraph_index >= 0", name="ck_adult_reading_position"),
)
practice = Table(
    "adult_practice", Base.metadata,
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), primary_key=True),
    Column("revision_id", Uuid, ForeignKey("zungara.adult_edition.id"), primary_key=True),
    Column("completed_at", DateTime(timezone=True), nullable=False, server_default=func.clock_timestamp()),
)
repeat_plan = Table(
    "adult_repeat_plan", Base.metadata,
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), primary_key=True),
    Column("name_code", String(80), ForeignKey("zungara.adult_name.code"), primary_key=True),
    Column("scheduled_date", Date, primary_key=True),
    Column("completed_at", DateTime(timezone=True)),
)
quiz_attempt = Table(
    "adult_quiz_attempt", Base.metadata,
    Column("id", Uuid, primary_key=True),
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), nullable=False),
    Column("revision_id", Uuid, ForeignKey("zungara.adult_edition.id"), nullable=False),
    Column("choice_code", String(80), nullable=False),
    Column("correct", Boolean, nullable=False),
    Column("answered_at", DateTime(timezone=True), nullable=False, server_default=func.clock_timestamp()),
    Index("ix_adult_quiz_history", "learner_id", "answered_at", "id"),
)
