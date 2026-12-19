"""Islands of Light / voyage."""

from alembic import op

revision = "0018_voyage"
down_revision = "0017_island_access"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
    CREATE TABLE zungara.voyage (
     id uuid PRIMARY KEY, learner_id uuid NOT NULL REFERENCES zungara.learner,
     revision_id uuid NOT NULL REFERENCES zungara.lesson_content,
     edition text NOT NULL, kind text NOT NULL CHECK(kind IN ('lesson','review','practice')),
     target_id uuid, version integer NOT NULL CHECK(version>0), step integer NOT NULL CHECK(step>=0),
     state jsonb NOT NULL, started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
     finished_at timestamptz, attempt_id uuid UNIQUE REFERENCES zungara.attempt,
     UNIQUE(id,learner_id)
    );
    CREATE UNIQUE INDEX uq_voyage_open ON zungara.voyage(learner_id,kind,target_id)
     NULLS NOT DISTINCT WHERE finished_at IS NULL;
    CREATE INDEX ix_voyage_history ON zungara.voyage(learner_id,finished_at);
    CREATE TABLE zungara.voyage_action (
     voyage_id uuid REFERENCES zungara.voyage, version integer NOT NULL,
     action_id uuid NOT NULL, scene text NOT NULL, kind text NOT NULL, choice text,
     outcome text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
     PRIMARY KEY(voyage_id, version), UNIQUE(voyage_id,action_id)
    );
    GRANT SELECT, INSERT, UPDATE ON zungara.voyage TO zungara_app;
    GRANT SELECT, INSERT ON zungara.voyage_action TO zungara_app;
    """)


def downgrade():
    op.execute("""
    DROP TABLE zungara.voyage_action, zungara.voyage;
    """)
