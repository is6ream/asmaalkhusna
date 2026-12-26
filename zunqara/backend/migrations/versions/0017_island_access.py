"""Islands of Light / island_access."""

from alembic import op

revision = "0017_island_access"
down_revision = "0016_child_book_access"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
    ALTER TABLE zungara.learner DROP CONSTRAINT ck_learner_age_band;
    ALTER TABLE zungara.learner ALTER COLUMN age_band TYPE varchar(4);
    ALTER TABLE zungara.learner ADD CONSTRAINT ck_learner_age_band CHECK(age_band IN ('3-5','6-8','9-11'));
    CREATE TABLE zungara.island_preferences (
     learner_id uuid PRIMARY KEY REFERENCES zungara.learner,
     people boolean NOT NULL DEFAULT true, sound boolean NOT NULL DEFAULT true,
     downloads boolean NOT NULL DEFAULT true, avatars boolean NOT NULL DEFAULT true,
     zone text NOT NULL DEFAULT 'UTC', version integer NOT NULL DEFAULT 1
    );
    CREATE TABLE zungara.guardian_access (
     id uuid PRIMARY KEY, family_id uuid NOT NULL, child_id uuid NOT NULL,
     issuer_id uuid NOT NULL, adult_id uuid REFERENCES zungara.account,
     relation text NOT NULL CHECK (relation IN ('Мама','Папа','Родитель')),
     digest text NOT NULL UNIQUE, expires_at timestamptz NOT NULL,
     state text NOT NULL CHECK(state IN ('issued','requested','active','revoked')),
     FOREIGN KEY(family_id,child_id) REFERENCES zungara.learner(family_id,id),
     FOREIGN KEY(family_id,issuer_id) REFERENCES zungara.membership(family_id,account_id),
     CHECK(adult_id IS NULL OR adult_id <> issuer_id)
    );
    CREATE UNIQUE INDEX uq_extra_guardian ON zungara.guardian_access(child_id) WHERE state <> 'revoked';
    GRANT SELECT, INSERT, UPDATE ON zungara.guardian_access, zungara.island_preferences TO zungara_app;
    """)


def downgrade():
    op.execute("""
    DROP TABLE zungara.guardian_access, zungara.island_preferences;
    ALTER TABLE zungara.learner DROP CONSTRAINT ck_learner_age_band;
    ALTER TABLE zungara.learner ALTER COLUMN age_band TYPE varchar(3);
    ALTER TABLE zungara.learner ADD CONSTRAINT ck_learner_age_band CHECK(age_band IN ('3-5','6-8'));
    """)
