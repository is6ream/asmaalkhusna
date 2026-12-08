from sqlalchemy import Boolean, CheckConstraint, Column, ForeignKeyConstraint, String, Table, Uuid

from zungara.family.infrastructure.models import Base


def membership_link():
    return ForeignKeyConstraint(["family_id", "account_id"], ["zungara.membership.family_id", "zungara.membership.account_id"])


settings = Table(
    "guardian_inbox_settings", Base.metadata,
    Column("family_id", Uuid, primary_key=True),
    Column("account_id", Uuid, primary_key=True),
    Column("lessons", Boolean, nullable=False),
    Column("services", Boolean, nullable=False),
    membership_link(),
)
seen = Table(
    "guardian_inbox_seen", Base.metadata,
    Column("family_id", Uuid, primary_key=True),
    Column("account_id", Uuid, primary_key=True),
    Column("category", String(12), primary_key=True),
    Column("event_id", Uuid, primary_key=True),
    membership_link(),
    CheckConstraint("category IN ('lesson', 'service')", name="ck_guardian_inbox_category"),
)
