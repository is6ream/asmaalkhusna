"""Keep a child's names-course theme across devices."""

from alembic import op
import sqlalchemy as sa


revision = "0011_names_theme"
down_revision = "0010_optional_accounts"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("learner", sa.Column("names_theme", sa.String(6)), schema="zungara")
    op.create_check_constraint("ck_learner_names_theme", "learner", "names_theme IN ('paper', 'garden')", schema="zungara")


def downgrade():
    op.drop_constraint("ck_learner_names_theme", "learner", schema="zungara")
    op.drop_column("learner", "names_theme", schema="zungara")
