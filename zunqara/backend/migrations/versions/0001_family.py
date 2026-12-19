"""Create families and child profiles."""

from alembic import op
import sqlalchemy as sa


revision = "0001_family"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "family",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("time_zone", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("btrim(time_zone) <> ''", name="ck_family_time_zone_nonempty"),
        schema="zungara",
    )
    op.create_table(
        "learner",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("family_id", sa.Uuid(), nullable=False),
        sa.Column("display_name", sa.String(60), nullable=False),
        sa.Column("age_band", sa.String(3), nullable=False),
        sa.Column("avatar_key", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(
            ["family_id"], ["zungara.family.id"], name="fk_learner_family", ondelete="RESTRICT"
        ),
        sa.CheckConstraint("btrim(display_name) <> ''", name="ck_learner_display_name_nonempty"),
        sa.CheckConstraint("age_band IN ('3-5', '6-8')", name="ck_learner_age_band"),
        sa.CheckConstraint("avatar_key ~ '^[a-z][a-z0-9._-]{0,63}$'", name="ck_learner_avatar_key"),
        schema="zungara",
    )
    op.create_index("ix_learner_family_id", "learner", ["family_id"], schema="zungara")
    op.execute("GRANT SELECT, INSERT ON zungara.family, zungara.learner TO zungara_app")
    op.execute("GRANT SELECT ON zungara_migrations.alembic_version TO zungara_app")


def downgrade() -> None:
    op.drop_table("learner", schema="zungara")
    op.drop_table("family", schema="zungara")
    op.execute("REVOKE SELECT ON zungara_migrations.alembic_version FROM zungara_app")
