"""Run both production builds against an isolated Compose database and real browsers."""
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
from tempfile import TemporaryDirectory
from time import monotonic, sleep
from urllib.error import URLError
from urllib.request import urlopen
from uuid import uuid4

APP = Path(__file__).resolve().parents[1]
BACKEND = APP.parents[1] / "backend"
RESULTS = APP / ".test-results"
sys.path.insert(0, str(BACKEND / "tools"))
from init_secrets import init_secrets


def wait(url, process=None):
    until = monotonic() + 40
    while monotonic() < until:
        if process and process.poll() is not None:
            raise RuntimeError(f"Preview exited before {url} was ready")
        try:
            with urlopen(url, timeout=1) as response:
                if response.status == 200:
                    return
        except (URLError, TimeoutError):
            sleep(0.35)
    raise RuntimeError(f"Timed out waiting for {url}")


def free_port():
    with socket.socket() as reserved:
        reserved.bind(("127.0.0.1", 0))
        return reserved.getsockname()[1]


def verify(secrets_path):
    init_secrets(secrets_path)
    project = "zungara-frontend-test-" + uuid4().hex[:12]
    env = os.environ | {
        "ZUNGARA_SECRETS_DIR": str(secrets_path),
        "ZUNGARA_PORT": "0",
        "ZUNGARA_STORAGE_SUBNET": os.getenv("ZUNGARA_FRONT_TEST_STORAGE", "10.243.84.176/28"),
        "ZUNGARA_EDGE_SUBNET": os.getenv("ZUNGARA_FRONT_TEST_EDGE", "10.243.84.192/28"),
    }
    args = ["docker", "compose", "-p", project, "-f", str(BACKEND / "compose.yaml")]
    if os.getenv("ZUNGARA_TEST_IMAGE"):
        override = secrets_path / "reuse-images.json"
        image = os.environ["ZUNGARA_TEST_IMAGE"]
        override.write_text(json.dumps({"services": {
            "api": {"image": image + "-api:latest", "volumes": ["./src:/app/src:ro"]},
            "migrate": {"image": image + "-migrate:latest", "volumes": [
                "./src:/app/src:ro", "./migrations:/app/migrations:ro",
            ]},
        }}), encoding="utf-8")
        args += ["-f", str(override)]

    def compose(*cmd, **kwargs):
        return subprocess.run([*args, *cmd], cwd=BACKEND, env=env, text=True, check=True, **kwargs)

    plans = {
        "book-family.cjs": ("book", 1),
        "book-play.cjs": ("book", 0),
        "book-child-offline.cjs": ("book", 1),
        "book-adult.cjs": ("book", 2),
        "book-adult-offline.cjs": ("book", 2),
        "platform-courses.cjs": ("platform", 2),
        "platform-family.cjs": ("platform", 2),
        "book-guest.cjs": ("book", 1),
        "platform-guest.cjs": ("platform", 1),
        "platform-library-child.cjs": ("platform", 1),
        "platform-library-adult.cjs": ("platform", 2),
        "platform-library-audio.cjs": ("platform", 1),
        "platform-editions.cjs": ("platform", 2),
    }
    filter_script = os.getenv("ZUNGARA_E2E_SCRIPT")
    if filter_script:
        selected = set(filter_script.split(","))
        plans = {script: item for script, item in plans.items() if script in selected}
        if not plans:
            raise RuntimeError(f"Unknown scenario: {filter_script}")
    fixtures = {
        script: [(f"fixture-{uuid4().hex[:12]}@example.com", secrets.token_urlsafe(27)) for _ in range(accounts)]
        for script, (_, accounts) in plans.items()
    }
    payload = [account for accounts in fixtures.values() for account in accounts]
    provision = """
import io
import json
import sys
from zungara.bootstrap.provision import main
for address, password in json.load(sys.stdin):
    sys.argv = ['provision', '--login', address, '--password-stdin']
    sys.stdin = io.StringIO(password + '\\n')
    main()
"""
    servers = []
    RESULTS.mkdir(exist_ok=True)
    try:
        boot = "--no-build" if os.getenv("ZUNGARA_TEST_IMAGE") else "--build"
        compose("up", boot, "--wait", "--wait-timeout", "120", "api")
        endpoint = "http://" + compose("port", "api", "8080", capture_output=True).stdout.strip()
        wait(endpoint + "/health/ready")
        compose("run", "--rm", "--no-deps", "-T", "migrate", "python", "-c", provision, input=json.dumps(payload))
        origins = {}
        for mode in set(mode for mode, _ in plans.values()):
            port = free_port()
            origin = f"http://127.0.0.1:{port}"
            command = ["node", str(APP / "node_modules/vite/bin/vite.js"), "preview", "--host", "127.0.0.1", "--port", str(port)]
            if mode == "platform":
                command += ["--mode", "platform"]
            with (RESULTS / f"{mode}-preview.log").open("w", encoding="utf-8") as log:
                process = subprocess.Popen(command, cwd=APP, env=env | {"ZUNGARA_API": endpoint}, stdout=log, stderr=subprocess.STDOUT)
            servers.append(process)
            wait(origin, process)
            origins[mode] = origin
        failures = []
        for script, (mode, _) in plans.items():
            output = RESULTS / Path(script).stem
            output.mkdir(exist_ok=True)
            test_env = env | {
                "BOOK_TEST_URL": origins[mode], "BOOK_TEST_OUTPUT": str(output),
            }
            if fixtures[script]:
                test_env.update(BOOK_TEST_LOGIN=fixtures[script][0][0], BOOK_TEST_PASSWORD=fixtures[script][0][1])
            if "book" in origins:
                test_env["BOOK_TEST_BOOK_URL"] = origins["book"]
            if len(fixtures[script]) > 1:
                test_env["BOOK_TEST_SECOND_LOGIN"], test_env["BOOK_TEST_SECOND_PASSWORD"] = fixtures[script][1]
            if script == "platform-editions.cjs":
                test_env["ZUNGARA_EDITOR_COMMAND"] = json.dumps([
                    *args, "run", "--rm", "--no-deps", "-T", "migrate",
                    "python", "-m", "zungara.bootstrap.publish_adult_lesson",
                ])
            print(f"Running {script}", flush=True)
            result = subprocess.run(["node", str(APP / "tests" / script)], env=test_env, cwd=APP, check=False)
            if result.returncode:
                failures.append(script)
        if failures:
            raise RuntimeError("Browser scenarios failed: " + ", ".join(failures))
    finally:
        for process in servers:
            process.terminate()
            process.wait(timeout=10)
        compose("down", "--volumes", "--remove-orphans")


if __name__ == "__main__":
    if not os.getenv("ZUNGARA_E2E_PREBUILT"):
        pnpm = shutil.which("pnpm")
        if not pnpm:
            raise RuntimeError("pnpm is required")
        for task in ("build", "build:platform"):
            subprocess.run([pnpm, task], cwd=APP, check=True)
    with TemporaryDirectory(prefix="zungara-frontend-test-") as directory:
        verify(Path(directory))
