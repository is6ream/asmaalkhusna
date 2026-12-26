"""Independent rollback switches. Empty configuration keeps existing clients active."""

import os

from zungara.application import missing

FEATURES = {"route", "economy", "family", "friends"}


def enabled(feature):
    return feature in os.getenv("ZUNGARA_ISLANDS", "").split(",")


def enrolled(learner_id):
    pilots = os.getenv("ZUNGARA_ISLANDS_PROFILES", "").strip()
    return not pilots or str(learner_id) in {entry.strip() for entry in pilots.split(",")}


def require(feature):
    if not enabled(feature):
        raise missing()
