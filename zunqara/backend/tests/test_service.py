import json
from urllib.request import urlopen
from uuid import uuid4

import pytest
from sqlalchemy import insert, select, text
from sqlalchemy.exc import DBAPIError, IntegrityError

from zungara.family.infrastructure.models import Family, Learner
from zungara.infrastructure.postgres import DatabaseRole, SCHEMA_REVISION, database, schema_is_ready


pytestmark = pytest.mark.integration


@pytest.fixture(scope="module")
def engine():
    engine = database(DatabaseRole.APP)
    try:
        yield engine
    finally:
        engine.dispose()


@pytest.mark.parametrize(
    ("route", "status"), [("live", "alive"), ("ready", "ready")]
)
def test_health_from_compose_network(route, status):
    with urlopen(f"http://api:8080/health/{route}", timeout=5) as response:
        assert response.status == 200
        assert json.load(response) == {"status": status}


def test_migration_and_role(engine):
    assert schema_is_ready(engine)
    with engine.connect() as conn:
        assert conn.scalar(text("SELECT current_user")) == "zungara_app"
        assert conn.scalar(text("SELECT version_num FROM zungara_migrations.alembic_version")) == SCHEMA_REVISION
        assert not conn.scalar(text("SELECT has_schema_privilege('zungara', 'CREATE')"))
        assert conn.scalar(text(
            "SELECT to_regclass('zungara.ix_learner_family_id') IS NOT NULL"
        ))


@pytest.mark.parametrize("statement", [
    "CREATE TABLE zungara.permission_probe (id integer)",
    "ALTER TABLE zungara.family ADD COLUMN extra_column text",
    "UPDATE zungara_migrations.alembic_version SET version_num = 'bad'",
    "UPDATE zungara.adult_edition SET definition = 'blocked'",
    "UPDATE zungara.lesson_content SET definition = '{}'::jsonb",
    "UPDATE zungara.membership SET revoked_at = clock_timestamp()",
    "UPDATE zungara.account SET password_hash = 'blocked'",
])
def test_application_cannot_change_schema_or_revision(engine, statement):
    with engine.connect() as conn:
        with pytest.raises(DBAPIError) as error:
            conn.execute(text(statement))
        assert error.value.orig.sqlstate == "42501"


def test_family_and_child_constraints(engine):
    family_id = uuid4()
    with engine.connect() as conn:
        conn.execute(insert(Family).values(id=family_id, time_zone="Asia/Yekaterinburg"))
        conn.execute(
            insert(Learner).values(
                id=uuid4(), family_id=family_id, display_name="Test child",
                age_band="3-5", avatar_key="bird",
            )
        )
        assert conn.scalar(select(Learner.display_name).where(Learner.family_id == family_id)) == "Test child"


@pytest.mark.parametrize(("changes", "state"), [
    ({"family_id": uuid4()}, "23503"),
    ({"display_name": " "}, "23514"),
    ({"age_band": "99"}, "23514"),
    ({"avatar_key": "A bird"}, "23514"),
])
def test_invalid_child_is_rejected(engine, changes, state):
    family_id = uuid4()
    with engine.connect() as conn:
        conn.execute(insert(Family).values(id=family_id, time_zone="UTC"))
        values = {
            "id": uuid4(), "family_id": family_id, "display_name": "Test child",
            "age_band": "6-8", "avatar_key": "leaf",
        }
        with pytest.raises(IntegrityError) as error:
            conn.execute(insert(Learner).values(**(values | changes)))
        assert error.value.orig.sqlstate == state
