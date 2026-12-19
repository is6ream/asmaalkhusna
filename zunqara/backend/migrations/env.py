from alembic import context
from zungara.islands import models as island_models  # Register game tables for drift checks.

from zungara.adult.infrastructure import models as adult_models  # Registers adult learning tables.

from zungara.family.infrastructure import notification_models  # Registers inbox tables.
from zungara.family.infrastructure import service_models  # noqa: F401
from zungara.family.infrastructure import learning_models  # Registers the catalog and learning plan tables.
from zungara.family.infrastructure.models import Base
from zungara.identity.infrastructure import models as identity_models  # Registers identity tables.
from zungara.infrastructure.postgres import DatabaseRole, database
from zungara.learning.infrastructure import models as lesson_models  # Registers lesson history tables.


def include_name(name, object_type, _parent_names):
    return object_type != "schema" or name == "zungara"


options = {
    "target_metadata": Base.metadata,
    "include_schemas": True,
    "include_name": include_name,
    "version_table_schema": "zungara_migrations",
    "compare_type": True,
    "compare_server_default": True,
}

if context.is_offline_mode():
    context.configure(dialect_name="postgresql", **options)
    with context.begin_transaction():
        context.run_migrations()
else:
    engine = database(DatabaseRole.MIGRATOR)
    try:
        with engine.connect() as connection:
            context.configure(connection=connection, **options)
            with context.begin_transaction():
                context.run_migrations()
    finally:
        engine.dispose()
