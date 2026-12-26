"""Allow an independent course choice until a parent sets the child's course."""

from alembic import op
import sqlalchemy as sa


revision = "0013_child_course_choice"
down_revision = "0012_names_theme_write"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "learner_course_selection",
        sa.Column("chosen_by_child", sa.Boolean(), server_default=sa.false(), nullable=False),
        schema="zungara",
    )


def downgrade():
    op.drop_column("learner_course_selection", "chosen_by_child", schema="zungara")
