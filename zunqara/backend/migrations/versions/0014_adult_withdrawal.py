"""Record editorial withdrawal independently of edition history."""

from alembic import op
import sqlalchemy as sa


revision = "0014_adult_withdrawal"
down_revision = "0013_child_course_choice"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "adult_edition", sa.Column("withdrawn_at", sa.DateTime(timezone=True)), schema="zungara",
    )


def downgrade():
    op.execute(
        "DO $$ BEGIN IF EXISTS (SELECT 1 FROM zungara.adult_edition WHERE withdrawn_at IS NOT NULL) THEN "
        "RAISE EXCEPTION 'Cannot remove withdrawal state while withdrawn editions exist'; END IF; END $$"
    )
    op.drop_column("adult_edition", "withdrawn_at", schema="zungara")
