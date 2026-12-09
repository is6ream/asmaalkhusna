"""Allow the application role to save the learner's selected theme."""

from alembic import op


revision = "0012_names_theme_write"
down_revision = "0011_names_theme"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("GRANT UPDATE (names_theme) ON zungara.learner TO zungara_app")


def downgrade():
    op.execute("REVOKE UPDATE (names_theme) ON zungara.learner FROM zungara_app")
