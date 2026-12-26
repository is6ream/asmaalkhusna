from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import Query
from pydantic import Field, StrictBool, field_validator

from zungara.interfaces.http.schemas import StrictBody


class Settings(StrictBody):
    expectedVersion: int = Field(strict=True, ge=0)
    people: StrictBool
    downloads: StrictBool
    avatars: StrictBool
    sound: StrictBool
    timeZone: str

    @field_validator("timeZone")
    @classmethod
    def zone(cls, value):
        try:
            ZoneInfo(value)
        except (ValueError, ZoneInfoNotFoundError):
            raise ValueError("Invalid zone")
        return value


class Relation(StrictBody):
    relation: Literal["Мама", "Папа", "Родитель"]


class Claim(StrictBody):
    code: str = Field(min_length=32, max_length=32)


class Consent(StrictBody):
    accept: StrictBool


def attach_islands(router, auth, key, game):
    @router.get("/me/names/map", operation_id="islandMap")
    def chapter(chapter: int = Query(1, ge=1, le=11), user=auth):
        return game.run(user, "child", "map", chapter=chapter)

    @router.get("/me/game-preferences", operation_id="islandSettings")
    def preferences(user=auth):
        return game.run(user, "child", "preferences")

    @router.put("/me/game-preferences", operation_id="saveIslandSettings")
    def settings(body: Settings, user=auth, command: UUID = key):
        return game.run(user, "child", "savePreferences", key=command, body=body.model_dump())

    @router.get("/me/relatives", operation_id="islandRelatives")
    def relatives(user=auth):
        return game.run(user, None, "relatives")

    @router.post("/children/{childId}/guardian-invitations", operation_id="inviteGuardian")
    def invite(childId: UUID, body: Relation, user=auth):
        return game.run(user, "adult", "invite", childId=childId, relation=body.relation)

    @router.post("/me/guardian-invitations", operation_id="claimGuardian")
    def claim(body: Claim, user=auth):
        return game.run(user, "adult", "claim", code=body.code)

    @router.put("/me/guardian-invitations/{invitationId}", operation_id="approveGuardian")
    def approve(invitationId: UUID, body: Consent, user=auth):
        return game.run(user, "child", "decide", invitationId=invitationId, accept=body.accept)

    @router.delete("/children/{childId}/additional-guardian", operation_id="revokeGuardian")
    def revoke(childId: UUID, user=auth):
        return game.run(user, "adult", "revoke", childId=childId)
