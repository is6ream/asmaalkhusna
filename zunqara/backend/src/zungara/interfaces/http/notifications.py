from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query, Response
from pydantic import BaseModel, Field

from zungara.identity.application import Principal
from zungara.interfaces.http.schemas import StrictBody


InboxCategory = Literal["lesson", "service"]


class InboxSettings(StrictBody):
    lessons: bool = Field(strict=True)
    services: bool = Field(strict=True)


class Notification(BaseModel):
    id: UUID
    learnerId: UUID
    title: str
    category: InboxCategory
    recordedAt: datetime
    read: bool


def attach_inbox_routes(router: APIRouter, auth, inbox):
    endpoint = "/families/{familyId}/notifications"

    @router.get(endpoint, response_model=list[Notification], operation_id="familyNotifications")
    def list_notifications(familyId: UUID, unreadOnly: bool = False,
                           limit: Annotated[int, Query(ge=1, le=100)] = 50, viewer: Principal = auth):
        return inbox.list(viewer, familyId, limit, unreadOnly)

    @router.get(endpoint + "/settings", response_model=InboxSettings, operation_id="familyNotificationSettings")
    def settings(familyId: UUID, viewer: Principal = auth):
        return inbox.settings(viewer, familyId)

    @router.put(endpoint + "/settings", response_model=InboxSettings, operation_id="changeFamilyNotificationSettings")
    def set_settings(familyId: UUID, body: InboxSettings, viewer: Principal = auth):
        return inbox.settings(viewer, familyId, body.model_dump())

    @router.put(endpoint + "/{category}/{eventId}/read", status_code=204, operation_id="readFamilyNotification")
    def mark(familyId: UUID, category: InboxCategory, eventId: UUID, viewer: Principal = auth):
        inbox.mark_read(viewer, familyId, category, eventId)
        return Response(status_code=204)
