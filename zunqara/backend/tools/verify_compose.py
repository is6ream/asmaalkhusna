"""Verify the migration and family API on a disposable PostgreSQL volume."""

import json
import os
from pathlib import Path
import secrets
import subprocess
from tempfile import TemporaryDirectory
from time import monotonic, sleep
from urllib.error import HTTPError, URLError
from urllib.request import urlopen
from uuid import uuid4

from init_secrets import ROOT, init_secrets


def verify(directory: Path) -> None:
    project = "zungara-b0-test-" + uuid4().hex[:12]
    init_secrets(directory)
    env = os.environ | {
        "ZUNGARA_SECRETS_DIR": str(directory.resolve()),
        "ZUNGARA_PORT": "0",
        "ZUNGARA_STORAGE_SUBNET": os.getenv("ZUNGARA_TEST_STORAGE_SUBNET", "10.243.84.32/28"),
        "ZUNGARA_EDGE_SUBNET": os.getenv("ZUNGARA_TEST_EDGE_SUBNET", "10.243.84.48/28"),
        "B1_TEST_PASSWORD": secrets.token_urlsafe(27),
    }

    def compose(*args, capture=False, check=True, input_text=None, timeout=360):
        result = subprocess.run(
            ["docker", "compose", "-p", project, "-f", str(ROOT / "compose.yaml"), *args],
            cwd=ROOT, env=env, text=True, capture_output=capture, check=check, input=input_text, timeout=timeout,
        )
        return result.stdout.strip() if capture else None

    def endpoint():
        address = compose("port", "api", "8080", capture=True)
        if not address.startswith("127.0.0.1:"):
            raise RuntimeError(f"Unexpected API binding: {address}")
        return f"http://{address}"

    def check_health(base_url, route, expected_code, expected_status):
        deadline = monotonic() + 30
        last = None
        while monotonic() < deadline:
            try:
                try:
                    response = urlopen(f"{base_url}/health/{route}", timeout=5)
                except HTTPError as error:
                    response = error
                with response:
                    last = response.code, json.load(response)
                if last == (expected_code, {"status": expected_status}):
                    return
            except (URLError, TimeoutError, ValueError) as error:
                last = type(error).__name__
            sleep(0.5)
        raise RuntimeError(f"Health {route}: expected {expected_code}/{expected_status}, got {last}")

    def boot(build=False):
        compose("up", "--wait", "--wait-timeout", "180", *(["--build"] if build else []), "api", timeout=900)
        base_url = endpoint()
        check_health(base_url, "live", 200, "alive")
        check_health(base_url, "ready", 200, "ready")
        return base_url

    synthetic_ids = str(uuid4()), str(uuid4())
    print(f"Acceptance project: {project}", flush=True)
    try:
        url = boot(build=True)
        first_db = compose("ps", "-q", "postgres", capture=True)
        first_api = compose("ps", "-q", "api", capture=True)
        assert first_db and first_api
        print("PASS: cold Compose start, HTTP liveness and readiness from host", flush=True)
        compose("build", "tests", timeout=900)

        # The isolated project still has an empty database. Exercise the missing
        # revision and migration in both directions before inserting the marker.
        compose("run", "--rm", "--no-deps", "migrate", "alembic", "downgrade", "base")
        check_health(url, "live", 200, "alive")
        check_health(url, "ready", 503, "not_ready")
        compose("run", "--rm", "--no-deps", "migrate", "alembic", "upgrade", "0001_family")
        compose("run", "--rm", "--no-deps", "tests", "python",
                "tests/persistence_probe.py", "seed", *synthetic_ids)
        check_health(url, "ready", 503, "not_ready")
        compose("run", "--rm", "--no-deps", "migrate", "alembic", "upgrade", "0002_learning_entry")
        check_health(url, "ready", 503, "not_ready")
        for suffix in ("a", "b"):
            compose("run", "--rm", "--no-deps", "-T", "migrate", "python", "-m", "zungara.bootstrap.provision",
                    "--login", f"zungara-parent-{suffix}@example.com", "--password-stdin",
                    input_text=env["B1_TEST_PASSWORD"] + "\n")
        compose("run", "--rm", "--no-deps", "tests", "python",
                "tests/persistence_probe.py", "seed-learning", *synthetic_ids)
        compose("run", "--rm", "--no-deps", "migrate", "alembic", "upgrade", "0003_lesson_attempts")
        check_health(url, "ready", 503, "not_ready")
        compose("run", "--rm", "--no-deps", "tests", "python",
                "tests/persistence_probe.py", "seed-attempt", *synthetic_ids)
        compose("run", "--rm", "--no-deps", "migrate")
        check_health(url, "ready", 200, "ready")
        compose("run", "--rm", "--no-deps", "migrate", "alembic", "check")
        compose("run", "--rm", "--no-deps", "tests", "python",
                "tests/persistence_probe.py", "check", *synthetic_ids)
        print("PASS: family and course history survived upgrade; readiness and schema agree", flush=True)

        compose("stop", "postgres")
        check_health(url, "live", 200, "alive")
        check_health(url, "ready", 503, "not_ready")
        compose("up", "--wait", "--wait-timeout", "60", "postgres")
        check_health(url, "ready", 200, "ready")
        print("PASS: temporary PostgreSQL outage and API recovery", flush=True)

        compose("down")
        boot()
        assert first_db != compose("ps", "-q", "postgres", capture=True)
        assert first_api != compose("ps", "-q", "api", capture=True)
        compose("run", "--rm", "--no-deps", "tests", "python",
                "tests/persistence_probe.py", "check", *synthetic_ids)

        for login in (
            "zungara-release-reader@example.com", "zungara-release-fresh@example.com", "zungara-study-audio@example.com",
        ):
            compose("run", "--rm", "--no-deps", "-T", "migrate", "python", "-m", "zungara.bootstrap.provision",
                    "--login", login, "--password-stdin",
                    input_text=env["B1_TEST_PASSWORD"] + "\n")
        compose("run", "--rm", "--no-deps", "-e", "B1_TEST_PASSWORD", "tests",
                "python", "-m", "pytest")

        probe = ("run", "--rm", "--no-deps", "-e", "B1_TEST_PASSWORD", "tests", "python", "tests/publication_probe.py")
        draft = json.loads(compose(*probe, "before", capture=True))
        payload = json.dumps(draft["package"])
        editor = ("run", "--rm", "--no-deps", "-T", "migrate", "python", "-m", "zungara.bootstrap.publish_adult_lesson")
        checked = json.loads(compose(*editor, "check", capture=True, input_text=payload))
        publish = (*editor, "publish", "--expect-current", draft["current"])
        published = json.loads(compose(*publish, capture=True, input_text=payload))
        assert published == (checked | {"status": "published"})
        repeated = json.loads(compose(*publish, capture=True, input_text=payload))
        assert repeated == (checked | {"status": "unchanged"})
        compose(*probe, "after", draft["current"], published["revisionId"])

        for revision in (draft["current"], published["revisionId"]):
            withdraw = (*editor, "withdraw", "--name-code", "ar-rahman", "--revision", revision)
            withdrawn = json.loads(compose(*withdraw, capture=True))
            assert withdrawn == {"nameCode": "ar-rahman", "revisionId": revision, "status": "withdrawn"}
            assert json.loads(compose(*withdraw, capture=True)) == withdrawn | {"status": "unchanged"}
        compose(*probe, "after-withdrawal", draft["current"], published["revisionId"], *draft["oldAudio"])
        replacement = draft["package"] | {"sourceEdition": "acceptance-replacement"}
        restored = json.loads(compose(*editor, "publish", "--expect-current", published["revisionId"],
                                      capture=True, input_text=json.dumps(replacement)))
        assert restored["status"] == "published" and restored["revisionId"] != published["revisionId"]
        compose(*probe, "after-replacement", restored["revisionId"])

        restore = compose("exec", "-T", "postgres", "sh", "-ec", """
            export PGPASSWORD="$(cat "$POSTGRES_PASSWORD_FILE")"
            pg_dump -h 127.0.0.1 -U zungara_bootstrap -d zungara -Fc -f /tmp/zungara-test.dump
            createdb -h 127.0.0.1 -U zungara_bootstrap zungara_acceptance_restore
            pg_restore -h 127.0.0.1 -U zungara_bootstrap -d zungara_acceptance_restore --exit-on-error /tmp/zungara-test.dump
            psql -h 127.0.0.1 -U zungara_bootstrap -d zungara_acceptance_restore -At -v ON_ERROR_STOP=1 <<'SQL'
SELECT version_num FROM zungara_migrations.alembic_version;
SELECT count(*) FROM zungara.course_completion;
SELECT count(*) FROM zungara.adult_saved_passage;
SQL
        """, capture=True)
        schema, completions, quotes = restore.splitlines()
        assert schema == "0015_names_illustrations" and int(completions) > 0 and int(quotes) > 0
        print("PASS: restore an independent backup of the acceptance database", flush=True)
    except Exception:
        compose("ps", "--all", check=False)
        compose("logs", "--tail", "30", "api", "migrate", "postgres", check=False)
        raise
    finally:
        # Only the randomly named project and its synthetic test data are removed.
        compose("down", "--volumes", "--remove-orphans")


if __name__ == "__main__":
    with TemporaryDirectory(prefix="zungara-b0-") as work:
        verify(Path(work) / "secrets")
