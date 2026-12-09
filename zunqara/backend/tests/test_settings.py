import pytest

from zungara.infrastructure.postgres import DatabaseRole, load_role_secret


@pytest.mark.parametrize("role", list(DatabaseRole))
def test_loads_role_secret(tmp_path, role):
    value = "a" * 64
    (tmp_path / f"{role}_password").write_bytes(value.encode() + b"\r\n")
    assert load_role_secret(role, tmp_path) == value


@pytest.mark.parametrize("value", [b"", b"z" * 64, b"a" * 64 + b"\n\n", b"a" * 200])
def test_bad_secret_does_not_leak(tmp_path, value):
    (tmp_path / "zungara_app_password").write_bytes(value)
    with pytest.raises(ValueError) as error:
        load_role_secret(DatabaseRole.APP, tmp_path)
    assert str(error.value) == "Invalid PostgreSQL secret for zungara_app"


def test_rejects_missing_secret(tmp_path):
    with pytest.raises(ValueError, match="Unable to read PostgreSQL secret for zungara_app"):
        load_role_secret(DatabaseRole.APP, tmp_path)
