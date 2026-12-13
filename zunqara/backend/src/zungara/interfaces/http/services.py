from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query
from pydantic import BaseModel

from zungara.identity.application import Principal
from zungara.interfaces.http.adult import LessonAudio
from zungara.interfaces.http.adult_study import Playback
from zungara.interfaces.http.lesson_schemas import ExpectedVersion
from zungara.interfaces.http.schemas import StrictBody


Kind = Literal["review", "audio", "world", "home"]


class ServiceLesson(StrictBody):
    activityId: UUID
    revisionId: UUID


class AssignService(ServiceLesson):
    kind: Kind
    dueDate: date | None = None


class HomePractice(ServiceLesson):
    assignmentId: UUID | None = None


class StartService(HomePractice):
    kind: Kind


class FinishService(ExpectedVersion):
    attemptId: UUID | None = None


class ServicePlayback(BaseModel):
    positionMs: int
    ranges: list[tuple[int, int]]
    coveredMs: int
    complete: bool


class ServiceRun(BaseModel):
    id: UUID
    learnerId: UUID
    activityId: UUID
    revisionId: UUID
    title: str
    kind: Kind
    status: Literal["pending", "active", "complete", "cancelled"]
    version: int
    assigned: bool
    dueDate: date | None
    completedAt: datetime | None
    createdAt: datetime | None = None
    sourceAttemptId: UUID | None
    homePrompt: str | None
    confirmedByParent: bool
    audio: LessonAudio | None
    playback: ServicePlayback | None


class ServicePage(BaseModel):
    learnerId: UUID
    timeZone: str
    completedCounts: dict[Kind, int]
    items: list[ServiceRun]
    nextOffset: int | None


def attach_family_service_routes(router: APIRouter, auth, command_key, services):
    parent = "/children/{childId}/services"
    child = "/me/services"

    @router.get(parent, response_model=ServicePage, operation_id="childServiceReport")
    def report(childId: UUID, courseId: UUID | None = None, kind: Kind | None = None,
               startDate: date | None = None, through: date | None = None,
               offset: Annotated[int, Query(ge=0, le=50_000)] = 0, limit: Annotated[int, Query(ge=1, le=100)] = 30,
               viewer: Principal = auth):
        return services.parent_page(viewer, childId, courseId, kind, startDate, through, offset, limit)

    @router.post(parent + "/assignments", response_model=ServiceRun, status_code=201, operation_id="assignChildService")
    def assign(childId: UUID, body: AssignService, viewer: Principal = auth, key: UUID = command_key):
        return services.assign(viewer, childId, body.model_dump(), key)

    @router.put(parent + "/assignments/{runId}/cancel", response_model=ServiceRun, operation_id="cancelChildService")
    def cancel(childId: UUID, runId: UUID, body: ExpectedVersion, viewer: Principal = auth, key: UUID = command_key):
        return services.cancel(viewer, childId, runId, body.expectedVersion, key)

    @router.post(parent + "/home-practice", response_model=ServiceRun, operation_id="confirmFamilyPractice")
    def home(childId: UUID, body: HomePractice, viewer: Principal = auth, key: UUID = command_key):
        return services.confirm_home(viewer, childId, body.model_dump(), key)

    @router.get(child, response_model=list[ServiceRun], operation_id="openChildServices")
    def open_services(limit: Annotated[int, Query(ge=1, le=100)] = 100, history: bool = False, viewer: Principal = auth):
        return services.child_page(viewer, limit, history=history)

    @router.post(child + "/sessions", response_model=ServiceRun, operation_id="startChildService")
    def start(body: StartService, viewer: Principal = auth, key: UUID = command_key):
        return services.start(viewer, body.model_dump(), key)

    @router.put(child + "/sessions/{runId}/audio", response_model=ServiceRun, operation_id="recordChildServiceAudio")
    def audio(runId: UUID, body: Playback, viewer: Principal = auth, key: UUID = command_key):
        return services.audio(viewer, runId, body.model_dump(), key)

    @router.put(child + "/sessions/{runId}/complete", response_model=ServiceRun, operation_id="completeChildService")
    def complete(runId: UUID, body: FinishService, viewer: Principal = auth, key: UUID = command_key):
        return services.complete(viewer, runId, body.model_dump(), key)
