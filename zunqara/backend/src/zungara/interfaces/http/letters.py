from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import Query
from pydantic import StringConstraints, field_validator

from zungara.interfaces.http.lesson_schemas import ExpectedVersion
from zungara.interfaces.http.schemas import NewChild, StrictBody


class Message(StrictBody):
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=350)] | None = None

    @field_validator("message")
    @classmethod
    def clean(cls, value):
        return NewChild.reject_control_characters(value) if value is not None else None


class Review(Message):
    dueDate: date | None = None


def attach_letters(router, auth, key, game):
    parent = "/children/{childId}"
    inbox = "/me/letters"

    @router.post(parent + "/reviews", operation_id="sendShortReview")
    def assign(childId: UUID, body: Review, user=auth, command: UUID = key):
        return game.run(user, "adult", "letterAssign", childId=childId, key=command, **body.model_dump())

    @router.get(inbox, operation_id="childLetters")
    def letters(cursor: UUID | None = None, limit: int = Query(30, ge=1, le=100), user=auth):
        return game.run(user, "child", "letters", cursor=cursor, limit=limit)

    @router.put(inbox + "/{letterId}/read", operation_id="readLetter")
    def mark(letterId: UUID, user=auth):
        return game.run(user, "child", "mark", letterId=letterId)

    @router.post(inbox + "/{letterId}/review", operation_id="beginShortReview")
    def start(letterId: UUID, user=auth):
        return game.run(user, "child", "openReview", letterId=letterId)

    @router.get(parent + "/diary", operation_id="childDiary")
    def diary(childId: UUID, cursor: UUID | None = None, limit: int = Query(30, ge=1, le=100), user=auth):
        return game.run(user, "adult", "diary", childId=childId, cursor=cursor, limit=limit)

    @router.get(parent + "/results/{letterId}", operation_id="letterResult")
    def result(childId: UUID, letterId: UUID, user=auth):
        return game.run(user, "adult", "letterResult", childId=childId, letterId=letterId)

    @router.put(parent + "/reviews/{letterId}/cancel", operation_id="cancelShortReview")
    def cancel(childId: UUID, letterId: UUID, body: ExpectedVersion, user=auth, command: UUID = key):
        return game.run(
            user,
            "adult",
            "cancelLetter",
            childId=childId,
            letterId=letterId,
            key=command,
            expectedVersion=body.expectedVersion,
        )
