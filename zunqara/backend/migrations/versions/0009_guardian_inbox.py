"""Persist caregiver settings and read status for confirmed in-app activity."""

from alembic import op
import sqlalchemy as sa


revision = "0009_guardian_inbox"
down_revision = "0008_family_services"
branch_labels = None
depends_on = None
SCHEMA = "zungara"


def table(name, *columns):
    op.create_table(
        name, sa.Column("family_id", sa.Uuid(), primary_key=True), sa.Column("account_id", sa.Uuid(), primary_key=True),
        *columns, sa.ForeignKeyConstraint(["family_id", "account_id"],
                                          ["zungara.membership.family_id", "zungara.membership.account_id"]),
        schema=SCHEMA,
    )


def upgrade():
    table("guardian_inbox_settings", sa.Column("lessons", sa.Boolean(), nullable=False),
          sa.Column("services", sa.Boolean(), nullable=False))
    table("guardian_inbox_seen", sa.Column("category", sa.String(12), primary_key=True),
          sa.Column("event_id", sa.Uuid(), primary_key=True),
          sa.CheckConstraint("category IN ('lesson', 'service')", name="ck_guardian_inbox_category"))
    op.execute("GRANT SELECT, INSERT ON zungara.guardian_inbox_seen TO zungara_app")
    op.execute("GRANT SELECT, INSERT, UPDATE ON zungara.guardian_inbox_settings TO zungara_app")


def downgrade():
    op.execute("DO $$ BEGIN IF EXISTS (SELECT 1 FROM zungara.guardian_inbox_seen) OR "
               "EXISTS (SELECT 1 FROM zungara.guardian_inbox_settings) "
               "THEN RAISE EXCEPTION 'Downgrade would discard inbox state'; END IF; END $$")
    op.drop_table("guardian_inbox_seen", schema=SCHEMA)
    op.drop_table("guardian_inbox_settings", schema=SCHEMA)
