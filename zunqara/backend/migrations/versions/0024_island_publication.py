"""Islands of Light / island_publication."""

from alembic import op

revision = "0024_island_publication"
down_revision = "0023_friends"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
    CREATE TABLE zungara.island_publication (
     edition text PRIMARY KEY, digest text NOT NULL CHECK(length(digest)=64),
     published_at timestamptz NOT NULL DEFAULT clock_timestamp(), withdrawn_at timestamptz
    );
    GRANT SELECT ON zungara.island_publication TO zungara_app;
    """)


def downgrade():
    op.execute("""
    DROP TABLE zungara.island_publication;
    """)
