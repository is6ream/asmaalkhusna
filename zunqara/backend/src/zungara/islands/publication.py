"""One immutable pilot per bundled version, published by the migrator only."""

import hashlib
import json
from functools import lru_cache

from zungara.adult.infrastructure.store import demo_audio_available
from zungara.application import Rejection
from zungara.islands.content import (
    CHOICES,
    CORRECT,
    EDITION,
    PROMPTS,
    QUIZ,
    TRACKS,
    hint,
    material,
)
from zungara.islands.db import one
from zungara.learning.infrastructure.media import MEDIA_BY_ID


@lru_cache(maxsize=1)
def fingerprint():
    bundle = {
        "tracks": TRACKS,
        "choices": CHOICES,
        "answers": CORRECT,
        "variants": [material(v) for v in (False, True)],
        "hints": [[hint(s, v) for s in sorted(CORRECT)] for v in (False, True)],
    }
    return hashlib.sha256(json.dumps(bundle, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def validate(root):
    lesson = TRACKS["lesson"]
    if (
        lesson[-3:] != QUIZ
        or len(lesson) != len(set(lesson))
        or set(lesson) != set(PROMPTS)
        or TRACKS["practice"] != QUIZ
        or TRACKS["review"] != QUIZ[:2]
        or not set(QUIZ) <= CORRECT.keys()
        or not CHOICES.keys() <= set(lesson)
    ):
        raise ValueError("Unreachable scene or invalid quiz")
    for scene, answer in CORRECT.items():
        if answer not in CHOICES[scene] or len(CHOICES[scene]) < 2:
            raise ValueError("Invalid answer key")
    for people in (False, True):
        data = material(people)
        dua = data["dua"]
        if not all(dua[k] for k in ("arabic", "translation", "transcription", "source")):
            raise ValueError("Incomplete dua")
        for scene in data["scenes"]:
            if not scene["prompt"] or not scene["artwork"] or not scene["narration"]:
                raise ValueError("Incomplete scene")
            if not people and scene["artwork"] in ("adam", "hug", "kittens"):
                raise ValueError("Incompatible illustration")
    for key, info in data["recordings"].items():
        file = root / MEDIA_BY_ID[key]["file"]
        with file.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != info["sha256"]:
                raise ValueError("Unexpected media digest: " + key)
    return {
        "edition": EDITION,
        "digest": fingerprint(),
        "recordings": list(data["recordings"]),
        "pending": data["pendingRecordings"],
        "editorialStatus": data["editorialStatus"],
    }


def available(conn):
    publication = one(
        conn,
        """SELECT digest FROM zungara.island_publication
        WHERE edition=:id AND withdrawn_at IS NULL""",
        id=EDITION,
    )
    return bool(publication and publication.digest == fingerprint() and demo_audio_available(conn))


def require_publication(conn):
    if not available(conn):
        raise Rejection(409, "edition_unavailable", "Refresh lesson materials")
