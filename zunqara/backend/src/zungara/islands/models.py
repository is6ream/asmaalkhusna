"""SQLAlchemy metadata for comparison with the immutable PostgreSQL migrations."""

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    SmallInteger,
    String,
    Table,
    Text,
    UniqueConstraint,
    Uuid,
    false,
    func,
    text,
    true,
)
from sqlalchemy.dialects.postgresql import JSONB

from zungara.family.infrastructure.models import Base


def table(name, *columns):
    return Table(name, Base.metadata, *columns)


def col(name, kind=Text, *args, **kwargs):
    return Column(name, kind, *args, nullable=False, **kwargs)


def identifier(name="id", reference=None, *, primary=False, unique=False, optional=False):
    refs = [ForeignKey(reference)] if reference else []
    return Column(name, Uuid, *refs, primary_key=primary, nullable=optional, unique=unique)


def owner(reference="learner.id"):
    return identifier("learner_id", reference, primary=True)


def stamp(name, *, default=False, optional=False):
    return Column(
        name,
        DateTime(timezone=True),
        nullable=optional,
        server_default=func.clock_timestamp() if default else None,
    )


table(
    "island_preferences",
    owner(),
    *(col(name, Boolean, server_default=true()) for name in ("people", "sound", "downloads", "avatars")),
    col("zone", Text, server_default=text("'UTC'")),
    col("version", Integer, server_default=text("1")),
)
table(
    "guardian_access",
    identifier(primary=True),
    identifier("family_id"),
    identifier("child_id"),
    identifier("issuer_id"),
    identifier("adult_id", "account.id", optional=True),
    col("relation"),
    col("digest", Text, unique=True),
    stamp("expires_at"),
    col("state"),
    ForeignKeyConstraint(["family_id", "child_id"], ["learner.family_id", "learner.id"]),
    ForeignKeyConstraint(["family_id", "issuer_id"], ["membership.family_id", "membership.account_id"]),
    CheckConstraint("adult_id IS NULL OR adult_id <> issuer_id"),
    Index("uq_extra_guardian", "child_id", unique=True, postgresql_where=text("state <> 'revoked'")),
)
table(
    "voyage",
    identifier(primary=True),
    identifier("learner_id", "learner.id"),
    identifier("revision_id", "lesson_content.revision_id"),
    col("edition"),
    col("kind"),
    identifier("target_id", optional=True),
    col("version", Integer),
    col("step", Integer),
    col("state", JSONB),
    stamp("started_at", default=True),
    stamp("finished_at", optional=True),
    identifier("attempt_id", "attempt.id", optional=True, unique=True),
    UniqueConstraint("id", "learner_id"),
    Index(
        "uq_voyage_open",
        "learner_id",
        "kind",
        "target_id",
        unique=True,
        postgresql_nulls_not_distinct=True,
        postgresql_where=text("finished_at IS NULL"),
    ),
    Index("ix_voyage_history", "learner_id", "finished_at"),
)
table(
    "voyage_action",
    identifier("voyage_id", "voyage.id", primary=True),
    col("version", Integer, primary_key=True),
    identifier("action_id"),
    col("scene"),
    col("kind"),
    Column("choice", Text),
    col("outcome"),
    stamp("recorded_at", default=True),
    UniqueConstraint("voyage_id", "action_id"),
)
table(
    "learner_energy",
    owner(),
    col("hearts", SmallInteger),
    stamp("next_refill_at", optional=True),
    CheckConstraint("hearts BETWEEN 0 AND 5"),
    CheckConstraint("(hearts=5)=(next_refill_at IS NULL)"),
)
table(
    "voyage_lease",
    owner(),
    identifier("voyage_id"),
    col("version", Integer),
    identifier("device_id"),
    identifier("ticket", unique=True),
    stamp("issued_at"),
    stamp("expires_at"),
    ForeignKeyConstraint(["voyage_id", "learner_id"], ["voyage.id", "voyage.learner_id"]),
)
table(
    "island",
    owner(),
    col("balance", Integer, server_default=text("0")),
    col("version", Integer, server_default=text("0")),
    col("auto_build", Boolean, server_default=false()),
    col("introduced", Boolean, server_default=false()),
    CheckConstraint("balance>=0"),
)
wallet = table(
    "wallet_entry",
    identifier(primary=True),
    identifier("learner_id", "island.learner_id"),
    col("reason"),
    col("source"),
    col("amount", Integer),
    col("balance_after", Integer),
    stamp("stamp", default=True),
    UniqueConstraint("learner_id", "reason", "source"),
)
Index("ix_wallet_time", wallet.c.learner_id, wallet.c.stamp.desc(), wallet.c.id.desc())
table(
    "island_branch",
    owner("island.learner_id"),
    col("branch", Text, primary_key=True),
    col("level", Integer),
    identifier("entry_id", "wallet_entry.id", unique=True),
    CheckConstraint("level BETWEEN 1 AND 5"),
)
letters = table(
    "family_letter",
    identifier(primary=True),
    identifier("child_id", "learner.id"),
    identifier("author_id", "account.id"),
    identifier("service_id", "family_service_run.id", optional=True, unique=True),
    col("kind"),
    Column("message", String(350)),
    stamp("sent_at", default=True),
    stamp("read_at", optional=True),
    stamp("thanked_at", optional=True),
)
Index("ix_letters_inbox", letters.c.child_id, letters.c.sent_at.desc(), letters.c.id.desc())
table(
    "family_praise",
    identifier("letter_id", "family_letter.id", primary=True),
    identifier("sender_id", "account.id"),
    identifier("child_id", "learner.id"),
    col("local_day", Date),
    col("context"),
    UniqueConstraint("sender_id", "child_id", "local_day"),
)
table(
    "social_identity",
    owner(),
    identifier("public_id", unique=True),
    identifier("authorized_by", "account.id"),
    col("nickname", String(30)),
    col("enabled", Boolean, server_default=false()),
    col("shared_courses", Boolean, server_default=false()),
)
table(
    "island_publication",
    col("edition", Text, primary_key=True),
    col("digest"),
    stamp("published_at", default=True),
    stamp("withdrawn_at", optional=True),
)
SOCIAL = "social_identity.learner_id"
table(
    "friend_invite",
    identifier(primary=True),
    identifier("sender", SOCIAL),
    col("digest", Text, unique=True),
    stamp("expires_at"),
    identifier("requester", SOCIAL, optional=True),
    col("state"),
    Index("ix_invite_sender", "sender", "state"),
)
table(
    "friendship",
    identifier("a", SOCIAL, primary=True),
    identifier("b", SOCIAL, primary=True),
    stamp("since", default=True),
    CheckConstraint("a<b"),
    Index("ix_friend_b", "b"),
)
table(
    "friend_block",
    identifier("owner_id", SOCIAL, primary=True),
    identifier("blocked_id", SOCIAL, primary=True),
    CheckConstraint("owner_id<>blocked_id"),
)
