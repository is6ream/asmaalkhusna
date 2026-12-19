"""Store each child's family preference for illustrations in the names course."""

from alembic import op
import sqlalchemy as sa


revision = "0015_names_illustrations"
down_revision = "0014_adult_withdrawal"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "learner",
        sa.Column("names_people_allowed", sa.Boolean(), server_default=sa.true(), nullable=False),
        schema="zungara",
    )
    op.execute("GRANT UPDATE (names_people_allowed) ON zungara.learner TO zungara_app")


def downgrade():
    op.execute("REVOKE UPDATE (names_people_allowed) ON zungara.learner FROM zungara_app")
    op.drop_column("learner", "names_people_allowed", schema="zungara")
