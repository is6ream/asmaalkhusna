from base64 import b64decode, urlsafe_b64encode
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
import hmac
import json
from typing import Protocol
from uuid import UUID
from zoneinfo import ZoneInfo

from zungara.application import Rejection
from zungara.identity.application import Principal


class WeeklyReporting(Protocol):
    def week(
        self, principal: Principal, child_id: UUID, through_date: date | None, cursor: str | None, limit: int,
    ) -> dict: ...


@dataclass(frozen=True, slots=True)
class WeekWindow:
    from_date: date
    through_date: date
    starts_at: datetime
    ends_at: datetime


def week_window(as_of: datetime, time_zone: str, through_date: date | None) -> WeekWindow:
    zone = ZoneInfo(time_zone)
    through = through_date if through_date is not None else as_of.astimezone(zone).date()
    try:
        first = through - timedelta(days=6)
        start = datetime.combine(first, time.min, tzinfo=zone).astimezone(UTC)
        end = datetime.combine(through + timedelta(days=1), time.min, tzinfo=zone).astimezone(UTC)
    except OverflowError:
        raise Rejection(422, "invalid_report_date", "Invalid end date for a seven-day report") from None
    return WeekWindow(first, through, start, end)


def invalid_cursor() -> Rejection:
    return Rejection(422, "invalid_cursor", "Invalid weekly report cursor")


@dataclass(frozen=True, slots=True)
class WeekCursor:
    learner_id: UUID
    time_zone: str
    through_date: date
    as_of: datetime
    after: UUID
    category: str = "lesson"

    def encode(self, signing_key: bytes) -> str:
        payload = [str(self.learner_id), self.time_zone, self.through_date.isoformat(),
                   self.as_of.astimezone(UTC).isoformat(), str(self.after), self.category]
        data = json.dumps(payload, separators=(",", ":")).encode()
        return urlsafe_b64encode(hmac.digest(signing_key, data, "sha256") + data).decode().rstrip("=")

    @classmethod
    def decode(cls, value: str, signing_key: bytes) -> "WeekCursor":
        try:
            raw = b64decode(value + "=" * (-len(value) % 4), altchars=b"-_", validate=True)
            signature, data = raw[:32], raw[32:]
            if not hmac.compare_digest(signature, hmac.digest(signing_key, data, "sha256")):
                raise ValueError
            payload = json.loads(data)
            if not isinstance(payload, list) or len(payload) not in (5, 6) or not all(isinstance(part, str) for part in payload):
                raise ValueError
            child, zone, through, timestamp, after, *categories = payload
            category = categories[0] if categories else "lesson"
            if category not in ("lesson", "service", "home"):
                raise ValueError
            as_of = datetime.fromisoformat(timestamp)
            if as_of.utcoffset() != timedelta(0):
                raise ValueError
            return cls(UUID(child), zone, date.fromisoformat(through), as_of, UUID(after), category)
        except (ValueError, RecursionError):
            raise invalid_cursor() from None
