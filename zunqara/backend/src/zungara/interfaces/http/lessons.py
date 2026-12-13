from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from zungara.identity.application import Principal
from zungara.interfaces.http.lesson_schemas import (
    Action, ActionReply, AssignmentReply, AssignmentsPage, AssignmentStatus,
    AssignLesson, AttemptReply, Completed, ExpectedVersion, OfflineLesson, StartAttempt, SyncedAttempt, SyncOfflineAttempt,
)
from zungara.interfaces.http.schemas import CourseProgress, LessonReply, PlanReply
from zungara.learning.application import LessonLearning


class NextLesson(BaseModel):
    kind: Literal["lesson"]
    lesson: LessonReply


class AssignedLesson(BaseModel):
    kind: Literal["assignment"]
    assignmentId: UUID
    lesson: LessonReply


class ResumeLesson(BaseModel):
    kind: Literal["resume"]
    attemptId: UUID
    lesson: LessonReply


NextAction = Annotated[NextLesson | AssignedLesson | ResumeLesson, Field(discriminator="kind")]


class ChildEntry(BaseModel):
    plan: PlanReply
    nextAction: NextAction | None
    progress: CourseProgress | None
    assignments: list[AssignmentReply]
    assignmentHistory: list[AssignmentReply]


def attach_lesson_routes(router: APIRouter, auth, command_key, learning: LessonLearning):
    @router.get("/me/learning-entry", response_model=ChildEntry, operation_id="childLearningEntry")
    def entry(viewer: Principal = auth):
        return learning.entry(viewer)

    @router.post("/children/{childId}/assignments", status_code=201, response_model=AssignmentReply,
                 operation_id="assignLesson")
    def assign(childId: UUID, body: AssignLesson, viewer: Principal = auth, key: UUID = command_key):
        return learning.assign(viewer, childId, body.model_dump(mode="json"), key)

    @router.get("/children/{childId}/assignments", response_model=AssignmentsPage, operation_id="listAssignments")
    def assignments(childId: UUID, viewer: Principal = auth, status: AssignmentStatus | None = None,
                    cursor: UUID | None = None, limit: Annotated[int, Query(ge=1, le=100)] = 50):
        return learning.assignments(viewer, childId, status, cursor, limit)

    @router.post("/assignments/{assignmentId}/cancel", response_model=AssignmentReply, operation_id="cancelAssignment")
    def cancel(assignmentId: UUID, body: ExpectedVersion, viewer: Principal = auth, key: UUID = command_key):
        return learning.cancel(viewer, assignmentId, body.expectedVersion, key)

    @router.post("/me/attempts", response_model=AttemptReply, operation_id="startAttempt")
    def start(body: StartAttempt, viewer: Principal = auth, key: UUID = command_key):
        return learning.start(viewer, body.model_dump(mode="json"), key)

    @router.get("/me/attempts/{attemptId}", response_model=AttemptReply, operation_id="readAttempt")
    def read(attemptId: UUID, viewer: Principal = auth):
        return learning.read(viewer, attemptId)

    @router.post("/me/attempts/{attemptId}/actions", response_model=ActionReply, operation_id="recordAction")
    def record(attemptId: UUID, body: Action, viewer: Principal = auth, key: UUID = command_key):
        return learning.record(viewer, attemptId, body.model_dump(mode="json"), key)

    @router.post("/me/attempts/{attemptId}/complete", response_model=Completed, operation_id="completeAttempt")
    def complete(attemptId: UUID, body: ExpectedVersion, viewer: Principal = auth, key: UUID = command_key):
        return learning.complete(viewer, attemptId, body.expectedVersion, key)

    @router.get("/me/attempts/{attemptId}/offline", response_model=OfflineLesson, operation_id="downloadOfflineLesson")
    def offline(attemptId: UUID, viewer: Principal = auth):
        return learning.offline(viewer, attemptId)

    @router.post("/me/attempts/{attemptId}/sync", response_model=SyncedAttempt, operation_id="syncOfflineLesson")
    def sync(attemptId: UUID, body: SyncOfflineAttempt, viewer: Principal = auth, key: UUID = command_key):
        return learning.sync_offline(viewer, attemptId, body.model_dump(mode="json"), key)

    @router.get("/children/{childId}/courses/{courseId}/progress", response_model=CourseProgress,
                operation_id="courseProgress")
    def progress(childId: UUID, courseId: UUID, viewer: Principal = auth):
        return learning.progress(viewer, childId, courseId)
