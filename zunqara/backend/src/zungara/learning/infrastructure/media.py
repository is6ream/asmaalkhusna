import json
from pathlib import Path

MANIFEST = json.loads(Path(__file__).with_name("lesson_media.json").read_text(encoding="utf-8"))
MEDIA_BY_ID = {item["id"]: item for item in MANIFEST}


def audio_reply(media_id: str) -> dict:
    item = MEDIA_BY_ID[media_id]
    return {
        "id": item["id"], "url": f"/media/lessons/{item['sha256']}", "mimeType": item["mimeType"],
        "sha256": item["sha256"], "alt": item["alt"], "durationMs": item.get("durationMs"),
        "editorialStatus": item["editorialStatus"], "credit": item.get("credit"),
        "sourceUrl": item.get("sourceUrl"), "licenseUrl": item.get("licenseUrl"),
    }

