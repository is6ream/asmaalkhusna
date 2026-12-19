"""Support independent learners and consent-based family linking."""

from alembic import op
import sqlalchemy as sa


revision = "0010_optional_accounts"
down_revision = "0009_guardian_inbox"
branch_labels = None
depends_on = None
SCHEMA = "zungara"
OLD_LEARNER_SCOPE = (
    "(family_id IS NOT NULL AND adult_account_id IS NULL AND age_band IS NOT NULL) OR "
    "(family_id IS NULL AND adult_account_id IS NOT NULL AND age_band IS NULL)"
)
OLD_SESSION_SCOPE = "(mode = 'adult' AND family_id IS NULL) OR (mode = 'child' AND family_id IS NOT NULL)"


def upgrade():
    op.alter_column("account", "login", nullable=True, schema=SCHEMA)
    op.alter_column("account", "password_hash", nullable=True, schema=SCHEMA)
    op.create_check_constraint("ck_account_credentials", "account",
                               "(login IS NULL) = (password_hash IS NULL)", schema=SCHEMA)
    op.add_column("learner", sa.Column("child_account_id", sa.Uuid()), schema=SCHEMA)
    op.add_column("learner", sa.Column("share_id", sa.Uuid()), schema=SCHEMA)
    op.create_foreign_key("fk_learner_child_account", "learner", "account", ["child_account_id"], ["id"],
                          source_schema=SCHEMA, referent_schema=SCHEMA)
    for column in ("child_account_id", "share_id"):
        op.create_unique_constraint(f"learner_{column}_key", "learner", [column], schema=SCHEMA)
    op.execute("UPDATE zungara.learner SET share_id = gen_random_uuid() WHERE age_band IS NOT NULL")
    op.drop_constraint("ck_learner_scope", "learner", type_="check", schema=SCHEMA)
    op.create_check_constraint(
        "ck_learner_scope", "learner",
        "(adult_account_id IS NULL AND age_band IS NOT NULL AND (family_id IS NOT NULL OR child_account_id IS NOT NULL)) OR "
        "(family_id IS NULL AND adult_account_id IS NOT NULL AND age_band IS NULL AND child_account_id IS NULL AND share_id IS NULL)",
        schema=SCHEMA,
    )
    op.drop_constraint("ck_session_scope", "session", type_="check", schema=SCHEMA)
    op.create_check_constraint("ck_session_scope", "session",
                               "(mode = 'adult' AND family_id IS NULL) OR mode = 'child'", schema=SCHEMA)
    op.create_table(
        "family_link_request",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("learner_id", sa.Uuid(), sa.ForeignKey("zungara.learner.id"), nullable=False),
        sa.Column("family_id", sa.Uuid(), nullable=False),
        sa.Column("requester_id", sa.Uuid(), nullable=False),
        sa.Column("sender_name", sa.String(60), nullable=False),
        sa.Column("status", sa.String(9), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["family_id", "requester_id"], ["zungara.membership.family_id", "zungara.membership.account_id"]),
        sa.CheckConstraint("status IN ('pending', 'accepted', 'declined', 'cancelled', 'expired')", name="ck_family_link_status"),
        schema=SCHEMA,
    )
    op.create_index("ix_family_link_inbox", "family_link_request", ["learner_id", "status"], schema=SCHEMA)
    op.create_index("ix_family_link_sender", "family_link_request", ["family_id", "requester_id"], schema=SCHEMA)
    op.create_index("uq_family_link_pending", "family_link_request", ["learner_id", "family_id"],
                    unique=True, postgresql_where=sa.text("status = 'pending'"), schema=SCHEMA)
    op.execute("GRANT INSERT (id) ON zungara.account TO zungara_app")
    op.execute("GRANT UPDATE (child_account_id, family_id) ON zungara.learner TO zungara_app")
    op.execute("GRANT SELECT, INSERT, UPDATE (status) ON zungara.family_link_request TO zungara_app")
    op.execute("""
        CREATE FUNCTION zungara.register_guest(target uuid, address text, credential text) RETURNS boolean
        LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
            WITH promoted AS (
                UPDATE zungara.account SET login = address, password_hash = credential
                WHERE id = target AND login IS NULL AND NOT disabled RETURNING id
            )
            SELECT EXISTS (SELECT 1 FROM promoted);
        $$
    """)
    op.execute("REVOKE ALL ON FUNCTION zungara.register_guest(uuid, text, text) FROM PUBLIC")
    op.execute("GRANT EXECUTE ON FUNCTION zungara.register_guest(uuid, text, text) TO zungara_app")


def downgrade():
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM zungara.account WHERE login IS NULL)
                OR EXISTS (SELECT 1 FROM zungara.learner WHERE child_account_id IS NOT NULL)
                OR EXISTS (SELECT 1 FROM zungara.family_link_request)
            THEN RAISE EXCEPTION 'Downgrade would discard independent learner or family link state'; END IF;
        END $$
    """)
    op.execute("DROP FUNCTION zungara.register_guest(uuid, text, text)")
    op.execute("REVOKE INSERT (id) ON zungara.account FROM zungara_app")
    op.execute("REVOKE UPDATE (child_account_id, family_id) ON zungara.learner FROM zungara_app")
    op.drop_table("family_link_request", schema=SCHEMA)
    op.drop_constraint("ck_session_scope", "session", type_="check", schema=SCHEMA)
    op.create_check_constraint("ck_session_scope", "session", OLD_SESSION_SCOPE, schema=SCHEMA)
    op.drop_constraint("ck_learner_scope", "learner", type_="check", schema=SCHEMA)
    op.create_check_constraint("ck_learner_scope", "learner", OLD_LEARNER_SCOPE, schema=SCHEMA)
    op.drop_column("learner", "share_id", schema=SCHEMA)
    op.drop_column("learner", "child_account_id", schema=SCHEMA)
    op.drop_constraint("ck_account_credentials", "account", type_="check", schema=SCHEMA)
    op.alter_column("account", "login", nullable=False, schema=SCHEMA)
    op.alter_column("account", "password_hash", nullable=False, schema=SCHEMA)
