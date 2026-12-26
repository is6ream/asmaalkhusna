from typing import Literal
from uuid import UUID

from fastapi import Query
from pydantic import Field, StrictBool

from zungara.interfaces.http.schemas import StrictBody


class Upgrade(StrictBody):
    expectedVersion: int = Field(strict=True, ge=0)
    priceVersion: int = Field(strict=True, ge=1)
    branch: Literal["aircraft", "house", "pool", "island", "landscape"]
    level: int = Field(strict=True, ge=1, le=5)


class Automation(StrictBody):
    expectedVersion: int = Field(strict=True, ge=0)
    autoBuild: StrictBool
    acknowledge: StrictBool = False


def attach_economy(router, auth, key, game):
    @router.get("/me/island", operation_id="myIsland")
    def island(user=auth):
        return game.run(user, None, "island")

    @router.put("/me/island/settings", operation_id="autoBuild")
    def automation(body: Automation, user=auth, command: UUID = key):
        return game.run(user, "adult", "settings", key=command, **body.model_dump())

    @router.post("/me/island/upgrades", operation_id="buyUpgrade")
    def upgrade(body: Upgrade, user=auth, command: UUID = key):
        return game.run(user, None, "upgrade", key=command, **body.model_dump())

    @router.get("/me/wallet", operation_id="coinHistory")
    def wallet(cursor: UUID | None = None, limit: int = Query(30, ge=1, le=100), user=auth):
        return game.run(user, None, "ledger", cursor=cursor, limit=limit)
