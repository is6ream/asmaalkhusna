from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field

from zungara.interfaces.http.schemas import LessonReply, StrictBody


Code = Annotated[str, Field(pattern=r"^[a-z][a-z0-9._-]{0,79}$")]
AssignmentStatus = Literal["pending", "in_progress", "fulfilled", "cancelled"]


class AssignLesson(StrictBody):
    activityId: UUID
    revisionId: UUID
    dueDate: date | None


class ExpectedVersion(StrictBody):
    expectedVersion: int = Field(strict=True, ge=1, lt=2147483647)


class StartAttempt(StrictBody):
    activityId: UUID
    revisionId: UUID
    assignmentId: UUID | None


class Hint(ExpectedVersion):
    kind: Literal["reveal_hint"]
    stepId: Code


class Answer(ExpectedVersion):
    kind: Literal["answer"]
    stepId: Code
    choiceId: Code


Action = Annotated[Answer | Hint, Field(discriminator="kind")]


class AssignmentReply(BaseModel):
    id: UUID
    learnerId: UUID
    activityId: UUID
    revisionId: UUID
    title: str
    status: AssignmentStatus
    version: int
    dueDate: date | None
    fulfilledAt: datetime | None = None
    fulfilledByAttemptId: UUID | None
    createdAt: datetime | None = None
    resumeAttemptId: UUID | None = None


class AssignmentsPage(BaseModel):
    items: list[AssignmentReply]
    nextCursor: UUID | None


class Choice(BaseModel):
    id: Code
    label: str


class Media(BaseModel):
    url: str
    mimeType: str
    sha256: str
    alt: str
    credit: str | None = None
    sourceUrl: str | None = None
    licenseUrl: str | None = None


class Card(BaseModel):
    title: str
    text: str
    media: list[Media]


class Step(BaseModel):
    id: Code
    prompt: str
    choices: list[Choice]
    media: list[Media]
    hintAvailable: bool
    selectedChoiceIds: list[Code]


class AttemptReply(BaseModel):
    id: UUID
    learnerId: UUID
    activityId: UUID
    revisionId: UUID
    assignmentId: UUID | None
    version: int
    state: Literal["active", "ready", "completed"]
    cards: list[Card]
    currentStep: Step | None
    stepIndex: int
    stepCount: int
    shownHint: str | None


class ActionReply(BaseModel):
    outcome: Literal["correct", "retry", "hint", "recorded"]
    message: str
    attempt: AttemptReply


class Completed(BaseModel):
    attemptId: UUID
    learnerId: UUID
    completedAt: datetime
    firstCredit: bool
    assignmentFulfilled: bool
    awardKey: Code | None
    courseComplete: bool
    nextLesson: LessonReply | None


class OfflineStep(BaseModel):
    id: Code
    prompt: str
    choices: list[Choice]
    media: list[Media] = Field(default_factory=list)
    rule: Literal["collect", "choose", "correct"]
    correct: Code | None = None
    hint: str | None = None


class OfflineLesson(BaseModel):
    attempt: AttemptReply
    steps: list[OfflineStep]
    lease: str
    expiresAt: datetime


class SyncOfflineAttempt(StrictBody):
    lease: str = Field(min_length=1, max_length=512)
    actions: list[Action] = Field(max_length=100)
    completeVersion: int | None = Field(default=None, strict=True, ge=1, lt=2147483647)


class SyncedAttempt(BaseModel):
    attempt: AttemptReply
    outcomes: list[Literal["correct", "retry", "hint", "recorded"]]
    completion: Completed | None
