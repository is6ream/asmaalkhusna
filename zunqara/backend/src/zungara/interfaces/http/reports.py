from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query
from pydantic import BaseModel

from zungara.identity.application import Principal
from zungara.reporting.application import WeeklyReporting


class Proof(BaseModel):
    stepId: str
    label: str
    choiceLabel: str
    assisted: bool


class SessionFact(BaseModel):
    id: UUID
    activityId: UUID
    category: Literal["lesson", "service", "home"]
    title: str
    recordedAt: datetime
    source: Literal["parent_assignment", "self", "guardian_mark"]
    repeat: bool
    serviceKind: Literal["review", "world", "audio", "home"] | None = None
    serviceTitle: str | None = None
    answers: list[Proof]


class Week(BaseModel):
    learnerId: UUID
    fromDate: date
    throughDate: date
    timeZone: str
    newLessonCount: int
    lessonAttemptCount: int
    serviceSessionCount: int
    homePracticeCount: int
    items: list[SessionFact]
    nextCursor: str | None
    asOf: datetime


def attach_report_routes(router: APIRouter, auth, reporting: WeeklyReporting) -> None:
    @router.get("/children/{childId}/reports/week", response_model=Week, operation_id="weeklyReport")
    def week(childId: UUID, viewer: Principal = auth, throughDate: date | None = None,
             cursor: Annotated[str | None, Query(min_length=1, max_length=512)] = None,
             limit: Annotated[int, Query(ge=1, le=100)] = 50):
        return reporting.week(viewer, childId, throughDate, cursor, limit)
