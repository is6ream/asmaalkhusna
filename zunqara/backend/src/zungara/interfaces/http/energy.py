from uuid import UUID

from pydantic import Field, StrictBool

from zungara.interfaces.http.lesson_schemas import ExpectedVersion
from zungara.interfaces.http.schemas import StrictBody
from zungara.interfaces.http.voyages import Gesture


class OfflineGesture(Gesture):
    elapsed: int = Field(strict=True, ge=0, le=604800)


class Batch(StrictBody):
    ticket: UUID
    actions: list[OfflineGesture] = Field(max_length=100)
    finish: StrictBool


def attach_energy(router, auth, key, game):
    path = "/me/voyages/{voyageId}"

    @router.get("/me/energy", operation_id="islandEnergy")
    def energy(user=auth):
        return game.run(user, "child", "energy")

    @router.get("/me/collection", operation_id="islandCollection")
    def collection(user=auth):
        return game.run(user, "child", "collection")

    @router.post(path + "/complete", operation_id="finishVoyage")
    def complete(voyageId: UUID, body: ExpectedVersion, user=auth, command: UUID = key):
        return game.run(user, "child", "complete", key=command, voyageId=voyageId, **body.model_dump())

    @router.post(path + "/offline", operation_id="reserveVoyage")
    def reserve(voyageId: UUID, user=auth):
        return game.run(user, "child", "reserve", voyageId=voyageId)

    @router.delete(path + "/offline", operation_id="releaseVoyage")
    def release(voyageId: UUID, user=auth):
        return game.run(user, "child", "release", voyageId=voyageId)

    @router.post(path + "/sync", operation_id="syncVoyage")
    def sync(voyageId: UUID, body: Batch, user=auth, command: UUID = key):
        return game.run(user, "child", "sync", key=command, voyageId=voyageId, **body.model_dump())
