"""Islands of Light / family_letters."""

from alembic import op

revision = "0021_family_letters"
down_revision = "0020_island_wallet"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
    CREATE TABLE zungara.family_letter (
     id uuid PRIMARY KEY, child_id uuid NOT NULL REFERENCES zungara.learner,
     author_id uuid NOT NULL REFERENCES zungara.account,
     service_id uuid UNIQUE REFERENCES zungara.family_service_run,
     kind text NOT NULL CHECK(kind IN ('review','praise')),
     message varchar(350), sent_at timestamptz NOT NULL DEFAULT clock_timestamp(),
     read_at timestamptz, thanked_at timestamptz,
     CHECK((kind='review')=(service_id IS NOT NULL)),
     CHECK(kind='praise' OR thanked_at IS NULL)
    );
    CREATE INDEX ix_letters_inbox ON zungara.family_letter(child_id,sent_at DESC,id DESC);
    GRANT SELECT,INSERT,UPDATE(read_at,thanked_at) ON zungara.family_letter TO zungara_app;
    """)


def downgrade():
    op.execute("""
    DROP TABLE zungara.family_letter;
    """)
