import ast
from pathlib import Path

from alembic.config import Config
from alembic.script import ScriptDirectory

from zungara.infrastructure.postgres import SCHEMA_REVISION


ROOT = Path(__file__).resolve().parents[1]


def imports(path):
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            yield from (name.name for name in node.names)
        elif isinstance(node, ast.ImportFrom):
            yield node.module or ""


def test_http_layer_does_not_import_storage():
    for path in (ROOT / "src/zungara/interfaces/http").rglob("*.py"):
        assert not any(
            name.startswith(("sqlalchemy", "psycopg", "alembic")) or ".infrastructure" in name
            for name in imports(path)
        ), path


def test_runtime_never_creates_schema():
    for path in (ROOT / "src").rglob("*.py"):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        assert not any(
            isinstance(node, ast.Attribute) and node.attr in {"create_all", "drop_all"}
            for node in ast.walk(tree)
        ), path


def test_health_revision_matches_migration_head():
    script = ScriptDirectory.from_config(Config(str(ROOT / "alembic.ini")))
    assert script.get_heads() == [SCHEMA_REVISION]
