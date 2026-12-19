from sqlalchemy import Boolean, CheckConstraint, Column, DateTime, ForeignKey, ForeignKeyConstraint, Index, Integer, String, Table, Uuid, false, func, text

from zungara.family.infrastructure.models import Base


account = Table(
    "account", Base.metadata,
    Column("id", Uuid, primary_key=True),
    Column("login", String(254), unique=True),
    Column("password_hash", String(256)),
    Column("disabled", Boolean, nullable=False, server_default=false()),
    CheckConstraint("(login IS NULL) = (password_hash IS NULL)", name="ck_account_credentials"),
)
membership = Table(
    "membership", Base.metadata,
    Column("family_id", Uuid, ForeignKey("zungara.family.id"), primary_key=True),
    Column("account_id", Uuid, ForeignKey("zungara.account.id"), primary_key=True),
    Column("revoked_at", DateTime(timezone=True)),
)
session = Table(
    "session", Base.metadata,
    Column("digest", String(64), primary_key=True),
    Column("mode", String(5), nullable=False),
    Column("account_id", Uuid, ForeignKey("zungara.account.id"), nullable=False),
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), nullable=False),
    Column("family_id", Uuid),
    Column("device_id", Uuid, nullable=False),
    Column("expires_at", DateTime(timezone=True), nullable=False),
    Column("revoked_at", DateTime(timezone=True)),
    ForeignKeyConstraint(["family_id", "account_id"], ["zungara.membership.family_id", "zungara.membership.account_id"]),
    ForeignKeyConstraint(["family_id", "learner_id"], ["zungara.learner.family_id", "zungara.learner.id"]),
    CheckConstraint("(mode = 'adult' AND family_id IS NULL) OR mode = 'child'", name="ck_session_scope"),
    Index("ix_session_child_device", "learner_id", "device_id", postgresql_where=text("revoked_at IS NULL AND mode = 'child'")),
)
device_pairing = Table(
    "device_pairing", Base.metadata,
    Column("digest", String(64), primary_key=True),
    Column("issuer_id", Uuid, nullable=False),
    Column("learner_id", Uuid, nullable=False),
    Column("family_id", Uuid, nullable=False),
    Column("expires_at", DateTime(timezone=True), nullable=False),
    Column("consumed_at", DateTime(timezone=True)),
    ForeignKeyConstraint(["family_id", "issuer_id"], ["zungara.membership.family_id", "zungara.membership.account_id"]),
    ForeignKeyConstraint(["family_id", "learner_id"], ["zungara.learner.family_id", "zungara.learner.id"]),
    Index("uq_device_pairing_open", "learner_id", unique=True, postgresql_where=text("consumed_at IS NULL")),
)
throttle = Table(
    "auth_throttle", Base.metadata,
    Column("scope", String(80), primary_key=True),
    Column("window_id", Integer, nullable=False),
    Column("hits", Integer, nullable=False),
)

family_link = Table(
    "family_link_request", Base.metadata,
    Column("id", Uuid, primary_key=True),
    Column("learner_id", Uuid, ForeignKey("zungara.learner.id"), nullable=False),
    Column("family_id", Uuid, nullable=False),
    Column("requester_id", Uuid, nullable=False),
    Column("sender_name", String(60), nullable=False),
    Column("status", String(9), nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("expires_at", DateTime(timezone=True), nullable=False),
    ForeignKeyConstraint(["family_id", "requester_id"], ["zungara.membership.family_id", "zungara.membership.account_id"]),
    CheckConstraint("status IN ('pending', 'accepted', 'declined', 'cancelled', 'expired')", name="ck_family_link_status"),
    Index("ix_family_link_inbox", "learner_id", "status"),
    Index("ix_family_link_sender", "family_id", "requester_id"),
    Index("uq_family_link_pending", "learner_id", "family_id", unique=True, postgresql_where=text("status = 'pending'")),
)
