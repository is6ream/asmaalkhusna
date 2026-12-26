from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr, StringConstraints, field_validator


class StrictBody(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Login(StrictBody):
    login: EmailStr = Field(max_length=254)
    password: SecretStr = Field(min_length=1, max_length=256)
    deviceId: UUID


class Exchange(StrictBody):
    code: SecretStr = Field(min_length=32, max_length=256)
    deviceId: UUID


class NewFamily(StrictBody):
    timeZone: str = Field(min_length=1, max_length=64)

    @field_validator("timeZone")
    @classmethod
    def validate_time_zone(cls, key):
        try:
            ZoneInfo(key)
        except (ValueError, ZoneInfoNotFoundError) as error:
            raise ValueError("Invalid IANA time zone") from error
        return key


class NewChild(StrictBody):
    displayName: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    ageBand: Literal["3-5", "6-8", "9-11"]
    avatarKey: str = Field(pattern=r"^[a-z][a-z0-9._-]{0,63}$")

    @field_validator("displayName")
    @classmethod
    def reject_control_characters(cls, name):
        if any(ord(ch) < 32 or ord(ch) == 127 for ch in name):
            raise ValueError("Invalid display name")
        return name


class Selection(StrictBody):
    courseId: UUID
    expectedVersion: int = Field(strict=True, ge=0, lt=2147483647)


class SessionReply(BaseModel):
    accessToken: str
    tokenType: Literal["Bearer"]
    expiresAt: datetime
    mode: Literal["adult", "child"]
    deviceId: UUID
    learnerId: UUID


class PairReply(BaseModel):
    code: str
    expiresAt: datetime


class FamilyReply(BaseModel):
    id: UUID
    timeZone: str


class ChildReply(NewChild):
    bookOfNamesAllowed: bool = False
    namesPeopleAllowed: bool = True
    namesTheme: Literal["paper", "garden"] | None = None
    id: UUID
    familyId: UUID
    canPair: bool = True


class ChildDeviceReply(BaseModel):
    deviceId: UUID
    expiresAt: datetime


class CourseReply(BaseModel):
    courseId: UUID
    code: str
    title: str
    releaseId: UUID
    unitCount: int
    firstLessonTitle: str | None = None
    track: Literal["child"]


class LessonReply(BaseModel):
    activityId: UUID
    revisionId: UUID
    code: str
    title: str
    ordinal: int


class PlanReply(BaseModel):
    learnerId: UUID
    activeCourse: CourseReply | None
    version: int
    selection: Literal["default", "child", "parent", "none"]


class CollectionProgress(BaseModel):
    found: int
    total: int


class UnitStatus(BaseModel):
    lesson: LessonReply
    status: Literal["available", "started", "completed"]
    collection: CollectionProgress | None = None


class CourseProgress(BaseModel):
    learnerId: UUID
    course: CourseReply
    completedCount: int
    availableCount: int
    units: list[UnitStatus]
    asOf: datetime

