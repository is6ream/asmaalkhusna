"""Islands of Light / island_wallet."""

from alembic import op

revision = "0020_island_wallet"
down_revision = "0019_voyage_energy"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
    CREATE TABLE zungara.island (
     learner_id uuid PRIMARY KEY REFERENCES zungara.learner,
     balance integer NOT NULL DEFAULT 0 CHECK(balance>=0),
     version integer NOT NULL DEFAULT 0, auto_build boolean NOT NULL DEFAULT false,
     introduced boolean NOT NULL DEFAULT false
    );
    CREATE TABLE zungara.wallet_entry (
     id uuid PRIMARY KEY, learner_id uuid NOT NULL REFERENCES zungara.island,
     reason text NOT NULL CHECK(reason IN ('lesson','assignment','praise','manual','auto')),
     source text NOT NULL, amount integer NOT NULL CHECK(
     (reason IN ('lesson','assignment','praise') AND amount=10) OR
     (reason IN ('manual','auto') AND amount IN (-10,-20,-30,-50,-80))),
     balance_after integer NOT NULL CHECK(balance_after>=0), stamp timestamptz NOT NULL DEFAULT clock_timestamp(),
     UNIQUE(learner_id,reason,source)
    );
    CREATE INDEX ix_wallet_time ON zungara.wallet_entry(learner_id,stamp DESC,id DESC);
    CREATE TABLE zungara.island_branch (
     learner_id uuid NOT NULL REFERENCES zungara.island, branch text NOT NULL
     CHECK(branch IN ('aircraft','house','pool','island','landscape')),
     level integer NOT NULL CHECK(level BETWEEN 1 AND 5),
     entry_id uuid NOT NULL UNIQUE REFERENCES zungara.wallet_entry,
     PRIMARY KEY(learner_id,branch)
    );
    GRANT SELECT, INSERT, UPDATE ON zungara.island, zungara.island_branch TO zungara_app;
    GRANT SELECT, INSERT ON zungara.wallet_entry TO zungara_app;
    INSERT INTO zungara.island(learner_id,balance,auto_build)
     SELECT who,count(*)*10,bool_or(adult) FROM (
       SELECT learner_id AS who,true AS adult FROM zungara.adult_name_credit
       UNION ALL SELECT learner_id,false FROM zungara.course_completion WHERE award_key='names.ar-rahman.card'
     ) credits GROUP BY who;
    INSERT INTO zungara.wallet_entry(id,learner_id,reason,source,amount,balance_after,stamp)
     SELECT gen_random_uuid(),who,'lesson',code,10,10*row_number() OVER(PARTITION BY who ORDER BY at,code),at
     FROM (SELECT learner_id AS who,name_code AS code,completed_at AS at FROM zungara.adult_name_credit
       UNION ALL SELECT learner_id,'ar-rahman',completed_at FROM zungara.course_completion
       WHERE award_key='names.ar-rahman.card') credits;
    """)


def downgrade():
    op.execute("""
    DROP TABLE zungara.island_branch, zungara.wallet_entry, zungara.island;
    """)
