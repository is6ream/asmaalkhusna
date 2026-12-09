from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Query, Response
from pydantic import BaseModel, Field, StringConstraints, field_validator

from zungara.identity.application import Principal
from zungara.interfaces.http.schemas import StrictBody


class AdultProfile(StrictBody):
    displayName: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    timeZone: str = Field(min_length=1, max_length=64)
    textScale: Literal["standard", "large", "extra-large"]
    soundEnabled: bool = Field(strict=True)

    @field_validator("displayName")
    @classmethod
    def valid_display_name(cls, value):
        if any(ord(char) < 32 or ord(char) == 127 for char in value):
            raise ValueError("Invalid display name")
        return value

    @field_validator("timeZone")
    @classmethod
    def known_zone(cls, value):
        try:
            ZoneInfo(value)
        except (ValueError, ZoneInfoNotFoundError) as error:
            raise ValueError("Invalid IANA time zone") from error
        return value


class ReadingPosition(StrictBody):
    sectionId: Literal["lesson", "root", "practice"]
    paragraphIndex: int = Field(strict=True, ge=0, le=50_000)


class Interval(StrictBody):
    startMs: int = Field(strict=True, ge=0, le=86_400_000)
    endMs: int = Field(strict=True, ge=0, le=86_400_000)


class Playback(StrictBody):
    sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    expectedVersion: int = Field(strict=True, ge=0, lt=2147483647)
    positionMs: int = Field(strict=True, ge=0, le=86_400_000)
    played: Interval | None = None


class AudioState(BaseModel):
    durationMs: int
    positionMs: int
    coveredMs: int
    version: int
    ranges: list[tuple[int, int]]
    complete: bool


class Favorite(BaseModel):
    nameCode: str
    title: str
    savedAt: datetime


class PracticeReply(BaseModel):
    completedAt: datetime


class QuizChoice(BaseModel):
    id: str
    label: str


class Quiz(BaseModel):
    prompt: str
    choices: list[QuizChoice]


class QuizAnswer(StrictBody):
    choiceId: str = Field(pattern=r"^[a-z]{1,30}$")
    reviewDate: date | None = None


class QuizResult(BaseModel):
    id: UUID
    choiceId: str
    correct: bool
    answeredAt: datetime


class QuizFeedback(QuizResult):
    explanation: str


class QuizHistoryItem(QuizResult):
    nameCode: str
    revisionId: UUID


class CalendarEvent(BaseModel):
    kind: Literal["learned", "repeat"]
    date: date
    nameCode: str
    completedAt: datetime | None


class Calendar(BaseModel):
    timeZone: str
    year: int
    month: int
    items: list[CalendarEvent]


def attach_adult_study_routes(router: APIRouter, auth, command_key, study) -> None:
    adult = "/me/adult"
    name = adult + "/names/{nameCode}"
    revision = name + "/revisions/{revisionId}"

    @router.get(adult + "/profile", response_model=AdultProfile, operation_id="adultProfile")
    def profile(viewer: Principal = auth):
        return study.profile(viewer)

    @router.put(adult + "/profile", response_model=AdultProfile, operation_id="updateAdultProfile")
    def update_profile(body: AdultProfile, viewer: Principal = auth):
        return study.set_profile(viewer, body.model_dump())

    @router.get(adult + "/favorites", response_model=list[Favorite], operation_id="adultFavorites")
    def favorites(viewer: Principal = auth):
        return study.favorites(viewer)

    @router.put(name + "/favorite", status_code=204, operation_id="addAdultFavorite")
    def add_favorite(nameCode: str, viewer: Principal = auth):
        study.set_favorite(viewer, nameCode, True)
        return Response(status_code=204)

    @router.delete(name + "/favorite", status_code=204, operation_id="removeAdultFavorite")
    def remove_favorite(nameCode: str, viewer: Principal = auth):
        study.set_favorite(viewer, nameCode, False)
        return Response(status_code=204)

    @router.put(revision + "/position", response_model=ReadingPosition, operation_id="saveAdultReadingPosition")
    def position(nameCode: str, revisionId: UUID, body: ReadingPosition, viewer: Principal = auth):
        return study.set_position(viewer, nameCode, revisionId, body.model_dump())

    @router.put(revision + "/practice", response_model=PracticeReply, operation_id="markAdultPractice")
    def practice(nameCode: str, revisionId: UUID, viewer: Principal = auth):
        return {"completedAt": study.set_practice(viewer, nameCode, revisionId)}

    @router.put(revision + "/audio-progress", response_model=AudioState, operation_id="recordAdultAudio")
    def audio(nameCode: str, revisionId: UUID, body: Playback, viewer: Principal = auth, key: UUID = command_key):
        return study.record_audio(viewer, nameCode, revisionId, body.model_dump(), key)

    @router.get(revision + "/quiz", response_model=Quiz, operation_id="adultSelfCheck")
    def quiz(nameCode: str, revisionId: UUID, viewer: Principal = auth):
        return study.quiz(viewer, nameCode, revisionId)

    @router.post(revision + "/quiz/answers", response_model=QuizFeedback, operation_id="submitAdultAnswer")
    def answer(nameCode: str, revisionId: UUID, body: QuizAnswer, viewer: Principal = auth, key: UUID = command_key):
        return study.answer(viewer, nameCode, revisionId, body.choiceId, body.reviewDate, key)

    @router.get(adult + "/quiz-attempts", response_model=list[QuizHistoryItem], operation_id="adultQuizHistory")
    def history(viewer: Principal = auth):
        return study.history(viewer)

    @router.get(adult + "/calendar", response_model=Calendar, operation_id="adultCalendar")
    def calendar(year: Annotated[int, Query(ge=2000, le=9998)], month: Annotated[int, Query(ge=1, le=12)],
                 viewer: Principal = auth):
        return study.calendar(viewer, year, month)

    @router.put(adult + "/calendar/{day}/repeat/{nameCode}", response_model=CalendarEvent, operation_id="scheduleAdultReview")
    def schedule(day: date, nameCode: str, viewer: Principal = auth):
        return study.schedule(viewer, nameCode, day)
