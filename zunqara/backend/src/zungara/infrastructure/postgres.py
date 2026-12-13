from enum import StrEnum
from pathlib import Path

from sqlalchemy import URL, create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError

from zungara.infrastructure.secrets import SECRETS_DIR, load_hex_secret


class DatabaseRole(StrEnum):
    APP = "zungara_app"
    MIGRATOR = "zungara_migrator"


SCHEMA_REVISION = "0015_names_illustrations"


def load_role_secret(role: DatabaseRole, directory: Path) -> str:
    return load_hex_secret(directory / f"{role}_password", f"PostgreSQL secret for {role}")


def database(role: DatabaseRole) -> Engine:
    secret = load_role_secret(role, SECRETS_DIR)
    url = URL.create(
        "postgresql+psycopg",
        username=role.value,
        password=secret,
        host="postgres",
        port=5432,
        database="zungara",
    )
    limits = (
        "-c statement_timeout=30000 -c lock_timeout=5000"
        if role is DatabaseRole.MIGRATOR
        else "-c statement_timeout=1500 -c lock_timeout=1000"
    )
    return create_engine(
        url,
        pool_size=4,
        max_overflow=0,
        pool_timeout=2,
        pool_pre_ping=True,
        hide_parameters=True,
        connect_args={"connect_timeout": 2, "options": limits},
    )


def schema_is_ready(engine: Engine) -> bool:
    try:
        with engine.connect() as connection:
            revisions = connection.execute(
                text("SELECT version_num FROM zungara_migrations.alembic_version")
            ).scalars().all()
    except SQLAlchemyError:
        return False
    return revisions == [SCHEMA_REVISION]
