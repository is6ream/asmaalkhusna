"""Record editorial approval and publication time for released adult lessons."""

from alembic import op
import sqlalchemy as sa


revision = "0005_adult_publications"
down_revision = "0004_adult_reading"
branch_labels = None
depends_on = None
SCHEMA = "zungara"
TABLE = "adult_edition"


def upgrade():
    op.add_column(TABLE, sa.Column("approval_reference", sa.String(200)), schema=SCHEMA)
    op.add_column(TABLE, sa.Column("published_at", sa.DateTime(timezone=True),
                                  server_default=sa.func.clock_timestamp()), schema=SCHEMA)
    # The demo edition predates publication metadata.
    op.execute("UPDATE zungara.adult_edition SET published_at = NULL")
    op.create_check_constraint(
        "ck_adult_edition_approval", TABLE,
        "editorial_status <> 'approved' OR (approval_reference IS NOT NULL AND published_at IS NOT NULL)",
        schema=SCHEMA,
    )


def downgrade():
    op.execute(
        "DO $$ BEGIN IF EXISTS (SELECT 1 FROM zungara.adult_edition WHERE approval_reference IS NOT NULL) "
        "THEN RAISE EXCEPTION 'Downgrade would discard adult lesson approval records'; END IF; END $$"
    )
    op.drop_constraint("ck_adult_edition_approval", TABLE, schema=SCHEMA)
    op.drop_column(TABLE, "published_at", schema=SCHEMA)
    op.drop_column(TABLE, "approval_reference", schema=SCHEMA)
