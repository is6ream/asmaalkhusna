"""Generate credentials for a local Compose instance without replacing existing files."""

import argparse
import os
from pathlib import Path
import secrets


ROOT = Path(__file__).resolve().parents[1]
FILES = ("zungara_bootstrap_password", "zungara_migrator_password", "zungara_app_password", "zungara_report_cursor_key")


def init_secrets(directory: Path) -> None:
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    if os.name == "posix" and directory.stat().st_mode & 0o077:
        raise ValueError(f"Local secrets directory must be private: {directory}")
    for name in FILES:
        target = directory / name
        try:
            with target.open("x", encoding="ascii", newline="\n") as output:
                # The containing directory protects the files on the host. Compose
                # mounts individual files so the unprivileged services can read them.
                output.write(secrets.token_hex(32) + "\n")
        except FileExistsError:
            existing = target.read_bytes()
            if len(existing) != 65 or not existing.endswith(b"\n") or any(
                char not in b"0123456789abcdef" for char in existing[:64]
            ):
                raise ValueError(f"Local secret must be 64 hexadecimal characters followed by LF: {target}")
            continue
        if os.name == "posix":
            target.chmod(0o644)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, default=ROOT / ".runtime")
    args = parser.parse_args()
    init_secrets(args.directory)
    print(f"Local secrets available in {args.directory.resolve()}")
