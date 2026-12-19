from typing import Literal
from uuid import UUID

from pydantic import model_validator

from zungara.interfaces.http.letters import Message


class Praise(Message):
    template: Literal["effort", "together"] | None = None
    context: Literal["diary", "visit", "pair"]

    @model_validator(mode="after")
    def select_one(self):
        if bool(self.message) == bool(self.template):
            raise ValueError("Choose a template or enter a message")
        return self


def attach_praise(router, auth, key, game):
    path = "/children/{childId}/praises"

    @router.get(path, operation_id="dailyPraise")
    def status(childId: UUID, user=auth):
        return game.run(user, "adult", "praiseStatus", childId=childId)

    @router.post(path, operation_id="sendPraise")
    def praise(childId: UUID, body: Praise, user=auth, command: UUID = key):
        return game.run(user, "adult", "praise", childId=childId, key=command, **body.model_dump())

    @router.put("/me/letters/{letterId}/thanks", operation_id="thankGuardian")
    def thanks(letterId: UUID, user=auth):
        return game.run(user, "child", "thanks", letterId=letterId)

    @router.get("/islands/{ownerId}/visit", operation_id="familyVisit")
    def visit(ownerId: UUID, user=auth):
        return game.run(user, None, "visit", ownerId=ownerId)

    @router.get("/children/{childId}/pair-play/cards", operation_id="pairCards")
    def pair(childId: UUID, first: Literal["adult", "child"] = "child", user=auth):
        return game.run(user, "adult", "pair", childId=childId, first=first)

    @router.get("/me/wallet/today", operation_id="coinsToday")
    def summary(user=auth):
        return game.run(user, None, "today")
