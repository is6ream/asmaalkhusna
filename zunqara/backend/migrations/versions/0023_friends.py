"""Islands of Light / friends."""

from alembic import op

revision = "0023_friends"
down_revision = "0022_family_praise"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
    CREATE TABLE zungara.social_identity (
     learner_id uuid PRIMARY KEY REFERENCES zungara.learner,
     public_id uuid NOT NULL UNIQUE,
     authorized_by uuid NOT NULL REFERENCES zungara.account,
     nickname varchar(30) NOT NULL,
     enabled boolean NOT NULL DEFAULT false, shared_courses boolean NOT NULL DEFAULT false
    );
    CREATE TABLE zungara.friend_invite (
     id uuid PRIMARY KEY, sender uuid NOT NULL REFERENCES zungara.social_identity,
     digest text UNIQUE NOT NULL, expires_at timestamptz NOT NULL,
     requester uuid REFERENCES zungara.social_identity, CHECK(sender<>requester),
     state text NOT NULL CHECK(state IN ('issued','requested','closed'))
    );
    CREATE INDEX ix_invite_sender ON zungara.friend_invite(sender,state);
    CREATE TABLE zungara.friendship (
     a uuid NOT NULL REFERENCES zungara.social_identity, b uuid NOT NULL REFERENCES zungara.social_identity,
     PRIMARY KEY(a,b), CHECK(a<b), since timestamptz NOT NULL DEFAULT clock_timestamp()
    );
    CREATE INDEX ix_friend_b ON zungara.friendship(b);
    CREATE TABLE zungara.friend_block (
     owner_id uuid NOT NULL REFERENCES zungara.social_identity,
     blocked_id uuid NOT NULL REFERENCES zungara.social_identity,
     PRIMARY KEY(owner_id,blocked_id), CHECK(owner_id<>blocked_id)
    );
    GRANT SELECT, INSERT, UPDATE ON zungara.social_identity, zungara.friend_invite TO zungara_app;
    GRANT SELECT, INSERT, DELETE ON zungara.friendship,zungara.friend_block TO zungara_app;
    """)


def downgrade():
    op.execute("""
    DROP TABLE zungara.friend_block,zungara.friendship,zungara.friend_invite,zungara.social_identity;
    """)
