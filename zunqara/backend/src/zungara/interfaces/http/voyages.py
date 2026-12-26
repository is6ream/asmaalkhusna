from typing import Literal
from uuid import UUID

from pydantic import Field

from zungara.interfaces.http.schemas import StrictBody


class Start(StrictBody):
    ordinal: int = Field(strict=True, ge=1, le=99)
    kind: Literal["lesson", "practice"] = "lesson"


class Gesture(StrictBody):
    expectedVersion: int = Field(strict=True, ge=1)
    actionId: UUID
    scene: str = Field(pattern=r"^[a-z]{1,30}$")
    kind: Literal["advance", "confirm", "hint"]
    choice: str | None = Field(default=None, pattern=r"^[a-z]{1,30}$")


def attach_voyages(router, auth, key, game):
    path = "/me/voyages/{voyageId}"

    @router.get("/me/names/ar-rahman/package", operation_id="voyagePackage")
    def package(user=auth):
        return game.run(user, "child", "package")

    @router.post("/me/voyages", operation_id="startVoyage")
    def start(body: Start, user=auth, command: UUID = key):
        return game.run(user, "child", "start", key=command, **body.model_dump())

    @router.get(path, operation_id="resumeVoyage")
    def resume(voyageId: UUID, user=auth):
        return game.run(user, "child", "resume", voyageId=voyageId)

    @router.get(path + "/shells/{side}", operation_id="playShell")
    def sound(voyageId: UUID, side: Literal["left", "right"], user=auth):
        return game.run(user, "child", "sound", voyageId=voyageId, side=side)

    @router.post(path + "/actions", operation_id="voyageGesture")
    def act(voyageId: UUID, body: Gesture, user=auth, command: UUID = key):
        return game.run(user, "child", "act", key=command, voyageId=voyageId, action=body.model_dump())
