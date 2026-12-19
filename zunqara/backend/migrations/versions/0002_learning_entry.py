"""Add B1 identity, devices and the first published child courses."""

from uuid import NAMESPACE_URL, uuid5

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


revision = "0002_learning_entry"
down_revision = "0001_family"
branch_labels = None
depends_on = None
SCHEMA = "zungara"


def create(name, *items):
    return op.create_table(name, *items, schema=SCHEMA)


def uid(name, target=None, *, primary=False, nullable=False, unique=False):
    references = (sa.ForeignKey("zungara." + target),) if target else ()
    return sa.Column(name, sa.Uuid(), *references, primary_key=primary, nullable=nullable, unique=unique)


def string(name, length, *, primary=False, unique=False):
    return sa.Column(name, sa.String(length), primary_key=primary, unique=unique, nullable=False)


def time(name, nullable=False, default=None):
    return sa.Column(name, sa.DateTime(timezone=True), nullable=nullable, server_default=default)


def child_ref():
    return sa.ForeignKeyConstraint(["family_id", "learner_id"], ["zungara.learner.family_id", "zungara.learner.id"])


def member_ref(account_column):
    return sa.ForeignKeyConstraint(["family_id", account_column], ["zungara.membership.family_id", "zungara.membership.account_id"])


def upgrade():
    create("account", uid("id", primary=True), string("login", 254, unique=True), string("password_hash", 256),
           sa.Column("disabled", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("learner", sa.Column("adult_account_id", sa.Uuid()), schema=SCHEMA)
    op.alter_column("learner", "family_id", nullable=True, schema=SCHEMA)
    op.alter_column("learner", "age_band", nullable=True, schema=SCHEMA)
    op.create_foreign_key("fk_learner_adult_account", "learner", "account", ["adult_account_id"], ["id"],
                          source_schema=SCHEMA, referent_schema=SCHEMA)
    op.create_unique_constraint("learner_adult_account_id_key", "learner", ["adult_account_id"], schema=SCHEMA)
    op.create_unique_constraint("uq_learner_family_id", "learner", ["family_id", "id"], schema=SCHEMA)
    op.create_check_constraint(
        "ck_learner_scope", "learner",
        "(family_id IS NOT NULL AND adult_account_id IS NULL AND age_band IS NOT NULL) OR "
        "(family_id IS NULL AND adult_account_id IS NOT NULL AND age_band IS NULL)",
        schema=SCHEMA,
    )
    create("membership", uid("family_id", "family.id", primary=True), uid("account_id", "account.id", primary=True),
           time("revoked_at", nullable=True))
    create("session", string("digest", 64, primary=True), string("mode", 5), uid("account_id", "account.id"),
           uid("learner_id", "learner.id"), uid("family_id", nullable=True), uid("device_id"), time("expires_at"),
           time("revoked_at", nullable=True), member_ref("account_id"), child_ref(),
           sa.CheckConstraint("(mode = 'adult' AND family_id IS NULL) OR (mode = 'child' AND family_id IS NOT NULL)",
                              name="ck_session_scope"))
    op.create_index("ix_session_child_device", "session", ["learner_id", "device_id"], schema=SCHEMA,
                    postgresql_where=sa.text("revoked_at IS NULL AND mode = 'child'"))
    create("device_pairing", string("digest", 64, primary=True), uid("issuer_id"), uid("learner_id"),
           uid("family_id"), time("expires_at"), time("consumed_at", nullable=True), member_ref("issuer_id"), child_ref())
    op.create_index("uq_device_pairing_open", "device_pairing", ["learner_id"], schema=SCHEMA, unique=True,
                    postgresql_where=sa.text("consumed_at IS NULL"))
    create("auth_throttle", string("scope", 80, primary=True), sa.Column("window_id", sa.Integer(), nullable=False),
           sa.Column("hits", sa.Integer(), nullable=False))
    create("command_receipt", uid("account_id", "account.id", primary=True), uid("device_id", primary=True),
           string("operation", 32, primary=True), uid("key", primary=True), string("body_digest", 64),
           time("created_at", default=sa.func.now()), sa.Column("result", JSONB))
    courses = create("course", uid("id", primary=True), string("code", 80, unique=True), string("title", 200),
                     uid("release_id", unique=True))
    lessons = create("release_lesson", uid("release_id", "course.release_id", primary=True),
                     uid("activity_id", primary=True), uid("revision_id", unique=True), string("code", 80),
                     string("title", 200), sa.Column("ordinal", sa.Integer(), nullable=False),
                     sa.UniqueConstraint("release_id", "ordinal", name="uq_release_lesson_ordinal"),
                     sa.UniqueConstraint("release_id", "code", name="uq_release_lesson_code"))
    create("learner_course_selection", uid("learner_id", "learner.id", primary=True), uid("course_id", "course.id"),
           uid("changed_by", "account.id"), time("changed_at", default=sa.func.now()),
           sa.Column("version", sa.Integer(), nullable=False), sa.CheckConstraint("version > 0", name="ck_course_selection_version"))
    seed(courses, lessons)
    op.execute("GRANT SELECT ON zungara.account, zungara.course, zungara.release_lesson TO zungara_app")
    op.execute("GRANT SELECT, INSERT ON zungara.membership TO zungara_app")
    op.execute("GRANT SELECT, INSERT, UPDATE ON zungara.session, zungara.device_pairing, zungara.auth_throttle, "
               "zungara.command_receipt, zungara.learner_course_selection TO zungara_app")


def identifier(path):
    return uuid5(NAMESPACE_URL, f"https://zungara.local/catalog/{path}")


def seed(courses, lessons):
    for code, title, entries in (
        ("names", "Имена Аллаха", (("ar-rahman", "Ар-Рахман", "ru-draft-01"),)),
        ("letters", "Арабские буквы", (
            ("alif-ba", "Алиф и ба", "bab-1"),
            ("ta-tha", "Та и са", "alphabet-1"),
        )),
    ):
        release = identifier(f"{code}/child/v1")
        op.bulk_insert(courses, [dict(id=identifier(code), code=code, title=title, release_id=release)])
        op.bulk_insert(lessons, [
            dict(release_id=release, activity_id=identifier(f"{code}/{slug}"),
                 revision_id=identifier(f"{code}/{slug}/{edition}"), code=slug, title=label, ordinal=n)
            for n, (slug, label, edition) in enumerate(entries, start=1)
        ])


def downgrade():
    op.execute(
        "DO $$ BEGIN IF EXISTS (SELECT 1 FROM zungara.account) THEN "
        "RAISE EXCEPTION 'Downgrade requires an empty identity store'; END IF; END $$"
    )
    for table in ("learner_course_selection", "release_lesson", "course", "command_receipt",
                  "auth_throttle", "device_pairing", "session", "membership"):
        op.drop_table(table, schema=SCHEMA)
    op.drop_constraint("ck_learner_scope", "learner", type_="check", schema=SCHEMA)
    op.drop_constraint("uq_learner_family_id", "learner", type_="unique", schema=SCHEMA)
    op.drop_constraint("learner_adult_account_id_key", "learner", type_="unique", schema=SCHEMA)
    op.drop_constraint("fk_learner_adult_account", "learner", type_="foreignkey", schema=SCHEMA)
    op.drop_column("learner", "adult_account_id", schema=SCHEMA)
    op.alter_column("learner", "age_band", nullable=False, schema=SCHEMA)
    op.alter_column("learner", "family_id", nullable=False, schema=SCHEMA)
    op.drop_table("account", schema=SCHEMA)
