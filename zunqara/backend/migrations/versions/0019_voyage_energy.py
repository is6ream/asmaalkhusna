"""Islands of Light / voyage_energy."""

from alembic import op

revision = "0019_voyage_energy"
down_revision = "0018_voyage"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
    CREATE TABLE zungara.learner_energy (
     learner_id uuid PRIMARY KEY REFERENCES zungara.learner,
     hearts smallint NOT NULL CHECK(hearts BETWEEN 0 AND 5),
     next_refill_at timestamptz, CHECK((hearts=5)=(next_refill_at IS NULL))
    );
    CREATE TABLE zungara.voyage_lease(
     learner_id uuid PRIMARY KEY REFERENCES zungara.learner,
     voyage_id uuid NOT NULL, version integer NOT NULL,
     device_id uuid NOT NULL, ticket uuid UNIQUE NOT NULL,
     issued_at timestamptz NOT NULL, expires_at timestamptz NOT NULL,
     FOREIGN KEY(voyage_id,learner_id) REFERENCES zungara.voyage(id,learner_id)
    );
    GRANT SELECT,INSERT,UPDATE ON zungara.learner_energy,zungara.voyage_lease TO zungara_app;
    GRANT DELETE ON zungara.voyage_lease TO zungara_app;
    """)


def downgrade():
    op.execute("""
    DROP TABLE zungara.voyage_lease, zungara.learner_energy;
    """)
