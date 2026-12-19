"""Allow a parent to grant access to the Book of Names independently of platform course selection."""

from alembic import op
import sqlalchemy as sa


revision = "0016_child_book_access"
down_revision = "0015_names_illustrations"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "learner",
        sa.Column("book_of_names_allowed", sa.Boolean(), server_default=sa.false(), nullable=False),
        schema="zungara",
    )
    op.execute("GRANT UPDATE (book_of_names_allowed) ON zungara.learner TO zungara_app")


def downgrade():
    op.execute("REVOKE UPDATE (book_of_names_allowed) ON zungara.learner FROM zungara_app")
    op.drop_column("learner", "book_of_names_allowed", schema="zungara")
