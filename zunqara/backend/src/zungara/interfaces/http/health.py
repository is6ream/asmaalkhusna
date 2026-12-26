from collections.abc import Callable

from fastapi import APIRouter
from fastapi.responses import JSONResponse


def health_routes(is_ready: Callable[[], bool]) -> APIRouter:
    router = APIRouter(prefix="/health", tags=["health"])

    @router.get("/live")
    def live() -> dict[str, str]:
        return {"status": "alive"}

    @router.get("/ready", responses={503: {"description": "Database or schema unavailable"}})
    def ready() -> JSONResponse:
        if is_ready():
            return JSONResponse({"status": "ready"}, headers={"Cache-Control": "no-store"})
        return JSONResponse(
            {"status": "not_ready"}, status_code=503, headers={"Cache-Control": "no-store"}
        )

    return router
