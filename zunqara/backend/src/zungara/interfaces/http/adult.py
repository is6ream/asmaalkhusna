from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Response
from pydantic import BaseModel

from zungara.adult.application import AdultLearning
from zungara.identity.application import Principal
from zungara.interfaces.http.adult_study import AudioState, ReadingPosition


class AdultName(BaseModel):
    nameCode: str
    title: str
    ordinal: int
    status: Literal["locked", "available", "started", "completed"]
    revisionId: UUID | None
    resumeRevisionId: UUID | None
    withdrawn: bool


class AdultCatalog(BaseModel):
    totalCount: int
    completedCount: int
    completedRepeatCount: int
    items: list[AdultName]


class AdultSection(BaseModel):
    id: str
    title: str
    text: str
    read: bool


class Passage(BaseModel):
    anchor: str
    sectionId: str
    paragraphIndex: int
    text: str
    sourceKey: str
    sourceTitle: str
    sourceUrl: str
    editorialStatus: str


class QuoteReplacement(BaseModel):
    revisionId: UUID
    sectionId: str
    paragraphIndex: int
    sourceTitle: str
    sourceEdition: str


class SavedPassage(Passage):
    nameCode: str
    title: str
    revisionId: UUID
    sourceEdition: str
    isCurrent: bool
    sourceAvailable: bool
    savedAt: datetime
    replacement: QuoteReplacement | None


class AdultCompletion(BaseModel):
    nameCode: str
    revisionId: UUID
    completedAt: datetime
    method: Literal["reading", "audio"]


class LessonAudio(BaseModel):
    id: str
    url: str
    mimeType: str
    sha256: str
    alt: str
    durationMs: int
    editorialStatus: str


class AdultLesson(BaseModel):
    nameCode: str
    title: str
    ordinal: int
    revisionId: UUID
    sourceEdition: str
    editorialStatus: str
    isCurrent: bool
    arabic: str
    translation: str
    definition: str
    sections: list[AdultSection]
    passages: list[Passage]
    readCount: int
    sectionCount: int
    readyToComplete: bool
    completion: AdultCompletion | None
    audio: LessonAudio | None
    pronunciation: LessonAudio | None
    definitionAudio: LessonAudio | None
    childMeaningAudio: LessonAudio | None
    childStoryAudio: LessonAudio | None
    audioProgress: AudioState | None
    isFavorite: bool
    practiceCompletedAt: datetime | None
    readingPosition: ReadingPosition | None


def attach_adult_routes(router: APIRouter, auth, adult: AdultLearning) -> None:
    names = "/me/adult/names"
    revision = names + "/{nameCode}/revisions/{revisionId}"
    saved = revision + "/passages/{anchor}/saved"

    @router.get(names, response_model=AdultCatalog, operation_id="adultNameCatalog")
    def catalog(viewer: Principal = auth):
        return adult.catalog(viewer)

    @router.get(names + "/{nameCode}", response_model=AdultLesson, operation_id="adultCurrentLesson")
    def lesson(nameCode: str, viewer: Principal = auth):
        return adult.lesson(viewer, nameCode)

    @router.get(revision, response_model=AdultLesson, operation_id="adultLessonRevision")
    def edition(nameCode: str, revisionId: UUID, viewer: Principal = auth):
        return adult.lesson(viewer, nameCode, revisionId)

    @router.put(revision + "/sections/{sectionId}/read", response_model=AdultLesson, operation_id="markAdultSectionRead")
    def read(nameCode: str, revisionId: UUID, sectionId: str, viewer: Principal = auth):
        return adult.mark_read(viewer, nameCode, revisionId, sectionId)

    @router.put(revision + "/completion", response_model=AdultCompletion, operation_id="completeAdultLesson")
    def complete(nameCode: str, revisionId: UUID, viewer: Principal = auth):
        return adult.complete(viewer, nameCode, revisionId)

    @router.get("/me/adult/quotes", response_model=list[SavedPassage], operation_id="adultQuotes")
    def quotes(viewer: Principal = auth):
        return adult.quotes(viewer)

    @router.put(saved, response_model=SavedPassage, operation_id="saveAdultQuote")
    def quote(nameCode: str, revisionId: UUID, anchor: str, viewer: Principal = auth):
        return adult.save_quote(viewer, nameCode, revisionId, anchor)

    @router.delete(saved, status_code=204, operation_id="removeAdultQuote")
    def remove(nameCode: str, revisionId: UUID, anchor: str, viewer: Principal = auth):
        adult.remove_quote(viewer, nameCode, revisionId, anchor)
        return Response(status_code=204)
