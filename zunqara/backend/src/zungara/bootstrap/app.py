from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
import json
import logging
import os
from pathlib import Path
from time import perf_counter
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DBAPIError, TimeoutError as DatabaseTimeout

from zungara.adult.infrastructure.store import DEMO_AUDIO_IDS, PostgresAdultLearning, demo_audio_available
from zungara.adult.infrastructure.study_tools import PostgresAdultStudy
from zungara.application import Rejection
from zungara.islands.service import Islands
from zungara.family.infrastructure.learning_store import PostgresFamilyLearning
from zungara.family.infrastructure.linking import PostgresFamilyLinking
from zungara.family.infrastructure.services import PostgresFamilyServices
from zungara.family.infrastructure.notifications import PostgresGuardianInbox
from zungara.identity.infrastructure.store import PostgresIdentity
from zungara.infrastructure.postgres import DatabaseRole, database, schema_is_ready
from zungara.infrastructure.secrets import REPORT_CURSOR_SECRET, SECRETS_DIR, load_hex_secret
from zungara.interfaces.http.health import health_routes
from zungara.interfaces.http.learning_entry import learning_routes
from zungara.interfaces.http.lesson_media import media_routes
from zungara.learning.infrastructure.media import MANIFEST
from zungara.learning.infrastructure.reports import PostgresWeeklyReporting
from zungara.learning.infrastructure.store import PostgresLessonLearning


def create_app() -> FastAPI:
    cursor_key = bytes.fromhex(load_hex_secret(SECRETS_DIR / REPORT_CURSOR_SECRET, "report cursor key"))
    engine = database(DatabaseRole.APP)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        try:
            yield
        finally:
            engine.dispose()

    app = FastAPI(title="Zungara Backend", version="0.10.0", lifespan=lifespan)
    media_mirror = os.getenv("ZUNGARA_MEDIA_DIR")
    media_root = Path(media_mirror) if media_mirror else Path(__file__).resolve().parents[4] / "assets" / "family"
    def check_lesson_media(media_id: str) -> bool | None:
        if media_id not in DEMO_AUDIO_IDS:
            return None
        with engine.connect() as conn:
            return demo_audio_available(conn)

    files = {item["sha256"]: (item, media_root / item["file"]) for item in MANIFEST}
    app.include_router(media_routes(files, check_lesson_media))
    app.include_router(health_routes(lambda: schema_is_ready(engine)))
    identity = PostgresIdentity(engine)
    app.include_router(learning_routes(
        identity, PostgresFamilyLearning(engine), PostgresLessonLearning(engine, cursor_key),
        PostgresWeeklyReporting(engine, cursor_key), PostgresAdultLearning(engine), PostgresAdultStudy(engine),
        PostgresFamilyServices(engine), PostgresGuardianInbox(engine), PostgresFamilyLinking(engine, identity.limit),
        Islands(engine),
    ))

    @app.middleware("http")
    async def request_headers(request: Request, call_next):
        request.state.request_id = str(uuid4())
        started = perf_counter()
        response = await call_next(request)
        response.headers["X-Request-ID"] = request.state.request_id
        if request.url.path.startswith("/api/v1/"):
            response.headers["Cache-Control"] = "no-store"
            route = request.scope.get("route")
            logging.getLogger("uvicorn.error").info("%s", json.dumps({
                "requestId": request.state.request_id, "method": request.method,
                "route": getattr(route, "path", "unmatched"), "status": response.status_code,
                "durationMs": round((perf_counter() - started) * 1000, 2),
            }))
        return response

    @app.exception_handler(Rejection)
    async def rejected(request: Request, error: Rejection):
        body = dict(code=error.code, message=str(error), requestId=request.state.request_id)
        if error.current_version is not None:
            body["currentVersion"] = error.current_version
        headers = {"WWW-Authenticate": "Bearer"} if error.status == 401 else None
        return JSONResponse(body, status_code=error.status, headers=headers)

    @app.exception_handler(RequestValidationError)
    async def invalid(request: Request, _error: RequestValidationError):
        return await rejected(request, Rejection(422, "invalid_request", "Invalid request fields"))

    async def database_failure(request: Request, _error):
        return await rejected(request, Rejection(503, "unavailable", "Database temporarily unavailable"))

    app.add_exception_handler(DBAPIError, database_failure)
    app.add_exception_handler(DatabaseTimeout, database_failure)
    return app
