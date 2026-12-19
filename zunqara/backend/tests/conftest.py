import os

import pytest
from sqlalchemy import update

from zungara.identity.infrastructure.models import throttle
from zungara.infrastructure.postgres import DatabaseRole, database


@pytest.fixture(scope="module", autouse=True)
def isolate_auth_quota_between_integration_modules(request):
    """Keep independent test families from sharing the runner IP's minute quota."""
    if not os.getenv("B1_TEST_PASSWORD") or not any(
        test.get_closest_marker("integration") for test in request.session.items if test.module == request.module
    ):
        return
    engine = database(DatabaseRole.APP)
    try:
        with engine.begin() as conn:
            conn.execute(update(throttle).values(window_id=0))
    finally:
        engine.dispose()
