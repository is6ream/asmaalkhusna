"""Islands of Light / family_praise."""

from alembic import op

revision = "0022_family_praise"
down_revision = "0021_family_letters"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
    CREATE TABLE zungara.family_praise (
     letter_id uuid PRIMARY KEY REFERENCES zungara.family_letter,
     sender_id uuid NOT NULL REFERENCES zungara.account,
     child_id uuid NOT NULL REFERENCES zungara.learner,
     local_day date NOT NULL, context text NOT NULL CHECK(context IN ('visit','diary','pair')),
     UNIQUE(sender_id,child_id,local_day)
    );
    GRANT SELECT,INSERT ON zungara.family_praise TO zungara_app;
    """)


def downgrade():
    op.execute("""
    DROP TABLE zungara.family_praise;
    """)
