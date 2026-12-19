from pathlib import Path
import re


SECRETS_DIR = Path("/run/secrets")
REPORT_CURSOR_SECRET = "zungara_report_cursor_key"


def load_hex_secret(path: Path, description: str) -> str:
    try:
        with path.open("rb") as source:
            raw = source.read(67)
    except OSError:
        raise ValueError(f"Unable to read {description}") from None
    if not re.fullmatch(rb"[0-9a-f]{64}(?:\r?\n)?", raw):
        raise ValueError(f"Invalid {description}")
    return raw.rstrip(b"\r\n").decode("ascii")
