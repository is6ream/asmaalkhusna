from base64 import b64decode, urlsafe_b64encode
from datetime import UTC, datetime, timedelta
import hmac
import json

from zungara.application import Rejection, missing


lease_duration = timedelta(days=7)


def encode_lease(key, viewer, attempt_id, revision, now):
    expires = now + lease_duration
    data = json.dumps([
        str(viewer.learner_id), str(viewer.device_id), str(attempt_id), str(revision), int(expires.timestamp()),
    ], separators=(",", ":")).encode()
    token = urlsafe_b64encode(hmac.digest(key, data, "sha256") + data).decode().rstrip("=")
    return token, datetime.fromtimestamp(int(expires.timestamp()), UTC)


def require_lease(key, token, viewer, attempt_id, revision, now):
    try:
        raw = b64decode(token + "=" * (-len(token) % 4), altchars=b"-_", validate=True)
        signature, data = raw[:32], raw[32:]
        if not hmac.compare_digest(signature, hmac.digest(key, data, "sha256")):
            raise ValueError
        learner, device, run, source, expires = json.loads(data)
        if type(expires) is not int:
            raise ValueError
    except (ValueError, RecursionError, TypeError):
        raise Rejection(422, "invalid_offline_lease", "The offline package is invalid") from None
    if (learner, device, run, source) != (str(viewer.learner_id), str(viewer.device_id), str(attempt_id), str(revision)):
        raise missing()
    if now.timestamp() >= expires:
        raise Rejection(409, "offline_lease_expired", "Download a new offline package before syncing")
