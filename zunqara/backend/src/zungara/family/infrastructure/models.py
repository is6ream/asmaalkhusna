from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, MetaData, String, UniqueConstraint, Uuid, false, func, true
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    metadata = MetaData(schema="zungara")


class Family(Base):
    __tablename__ = "family"
    __table_args__ = (
        CheckConstraint("btrim(time_zone) <> ''", name="ck_family_time_zone_nonempty"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    time_zone: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Learner(Base):
    """A child in a family or an adult's personal learning profile."""

    __tablename__ = "learner"
    __table_args__ = (
        CheckConstraint("btrim(display_name) <> ''", name="ck_learner_display_name_nonempty"),
        CheckConstraint("names_theme IN ('paper', 'garden')", name="ck_learner_names_theme"),
        CheckConstraint("age_band IN ('3-5', '6-8', '9-11')", name="ck_learner_age_band"),
        CheckConstraint("avatar_key ~ '^[a-z][a-z0-9._-]{0,63}$'", name="ck_learner_avatar_key"),
        CheckConstraint(
            "(adult_account_id IS NULL AND age_band IS NOT NULL AND (family_id IS NOT NULL OR child_account_id IS NOT NULL)) OR "
            "(family_id IS NULL AND adult_account_id IS NOT NULL AND age_band IS NULL AND child_account_id IS NULL AND share_id IS NULL)",
            name="ck_learner_scope",
        ),
        UniqueConstraint("family_id", "id", name="uq_learner_family_id"),
        Index("ix_learner_family_id", "family_id"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    family_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("zungara.family.id", name="fk_learner_family", ondelete="RESTRICT")
    )
    adult_account_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("zungara.account.id", name="fk_learner_adult_account"), unique=True
    )
    child_account_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("zungara.account.id", name="fk_learner_child_account"), unique=True
    )
    share_id: Mapped[UUID | None] = mapped_column(Uuid, unique=True)
    display_name: Mapped[str] = mapped_column(String(60))
    names_theme: Mapped[str | None] = mapped_column(String(6))
    names_people_allowed: Mapped[bool] = mapped_column(server_default=true())
    book_of_names_allowed: Mapped[bool] = mapped_column(server_default=false())
    age_band: Mapped[str | None] = mapped_column(String(4))
    avatar_key: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
