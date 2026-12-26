from datetime import UTC, date, datetime, timedelta, timezone
from uuid import uuid4

import pytest

from zungara.application import Rejection
from zungara.reporting.application import WeekCursor, week_window


def test_week_uses_seven_local_dates_across_dst():
    now = datetime(2026, 3, 10, 4, tzinfo=UTC)
    window = week_window(now, "America/New_York", None)
    assert (window.from_date, window.through_date) == (date(2026, 3, 4), date(2026, 3, 10))
    assert window.starts_at == datetime(2026, 3, 4, 5, tzinfo=UTC)
    assert window.ends_at == datetime(2026, 3, 11, 4, tzinfo=UTC)
    assert window.ends_at - window.starts_at == timedelta(days=7, hours=-1)


@pytest.mark.parametrize("through", [date.min, date.max])
def test_unrepresentable_week_returns_client_error(through):
    with pytest.raises(Rejection) as rejected:
        week_window(datetime(2026, 12, 7, tzinfo=UTC), "Asia/Yekaterinburg", through)
    assert rejected.value.status == 422 and rejected.value.code == "invalid_report_date"


def test_cursor_round_trip_and_malformed_input():
    key = b"weekly-test-key"
    cursor = WeekCursor(uuid4(), "Asia/Yekaterinburg", date(2026, 12, 7),
                        datetime(2026, 12, 7, 9, 0, 0, 307, tzinfo=timezone(timedelta(hours=5))), uuid4())
    signed = cursor.encode(key)
    assert WeekCursor.decode(signed, key) == cursor
    assert WeekCursor.decode(signed, key).as_of.tzinfo == UTC
    wrong_signature = ("A" if signed[0] != "A" else "B") + signed[1:]
    for candidate in ("%malformed!", wrong_signature, cursor.encode(b"different-key")):
        with pytest.raises(Rejection) as rejected:
            WeekCursor.decode(candidate, key)
        assert rejected.value.code == "invalid_cursor"
