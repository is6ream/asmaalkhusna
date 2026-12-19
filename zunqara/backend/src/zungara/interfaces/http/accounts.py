from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, EmailStr, Field, SecretStr, field_validator

from zungara.identity.application import Principal
from zungara.interfaces.http.schemas import Login, NewChild, SessionReply, StrictBody


class Guest(StrictBody):
    mode: Literal["adult", "child"]
    deviceId: UUID


class Registration(StrictBody):
    login: EmailStr = Field(max_length=254)
    password: SecretStr = Field(min_length=12, max_length=256)


class NamesTheme(StrictBody):
    theme: Literal["paper", "garden"]


class ChildBookAccess(StrictBody):
    bookOfNamesAllowed: bool = Field(strict=True)


class NamesIllustrations(StrictBody):
    namesPeopleAllowed: bool = Field(strict=True)


class Profile(BaseModel):
    namesPeopleAllowed: bool
    namesTheme: Literal["paper", "garden"] | None = None
    learnerId: UUID
    mode: Literal["adult", "child"]
    displayName: str
    ageBand: Literal["3-5", "6-8", "9-11"] | None
    avatarKey: str
    publicId: UUID | None
    linked: bool
    registered: bool
    email: str | None


class LinkAddress(StrictBody):
    publicId: UUID
    senderName: str = Field(min_length=1, max_length=60)

    @field_validator("senderName")
    @classmethod
    def sender(cls, value):
        name = NewChild.reject_control_characters(value.strip())
        if not name:
            raise ValueError("Provide the sender's name")
        return name


class LinkDecision(StrictBody):
    accept: bool = Field(strict=True)


class IncomingLink(BaseModel):
    id: UUID
    senderName: str
    expiresAt: datetime


class OutgoingLink(BaseModel):
    id: UUID
    publicId: UUID
    status: Literal["pending", "accepted", "declined", "cancelled", "expired"]
    expiresAt: datetime


def peer(request):
    return request.client.host if request.client else "local"


def attach_account_routes(router: APIRouter, auth, identity, linking, session_response):
    @router.post("/sessions/guest", status_code=201, response_model=SessionReply, operation_id="startGuest")
    def guest(body: Guest, request: Request):
        return session_response(identity.guest(body.mode, body.deviceId, peer(request)))

    @router.post("/sessions/child/account", response_model=SessionReply, operation_id="childLogin")
    def child_login(body: Login, request: Request):
        return session_response(identity.login(body.login.casefold(), body.password.get_secret_value(),
                                               body.deviceId, peer(request), mode="child"))

    @router.get("/me/account", response_model=Profile, operation_id="myAccount")
    def profile(viewer: Principal = auth):
        return identity.profile(viewer)

    @router.put("/me/account", response_model=Profile, operation_id="registerGuestAccount")
    def register(body: Registration, request: Request, viewer: Principal = auth):
        return identity.register(viewer, body.login.casefold(), body.password.get_secret_value(), peer(request))

    @router.put("/me/names-theme", response_model=Profile, operation_id="setNamesTheme")
    def set_names_theme(body: NamesTheme, viewer: Principal = auth):
        return identity.set_names_theme(viewer, body.theme)

    @router.put("/children/{childId}/book-of-names-access", response_model=ChildBookAccess,
                operation_id="setChildBookAccess")
    def set_child_book_access(childId: UUID, body: ChildBookAccess, viewer: Principal = auth):
        return ChildBookAccess(bookOfNamesAllowed=identity.set_child_book_access(
            viewer, childId, body.bookOfNamesAllowed,
        ))

    @router.put("/children/{childId}/names-illustrations", response_model=NamesIllustrations,
                operation_id="setChildNamesIllustrations")
    def set_child_names_illustrations(childId: UUID, body: NamesIllustrations, viewer: Principal = auth):
        return NamesIllustrations(namesPeopleAllowed=identity.set_child_names_illustrations(
            viewer, childId, body.namesPeopleAllowed,
        ))

    @router.put("/me/child-profile", response_model=Profile, operation_id="editOwnChildProfile")
    def edit_child(body: NewChild, viewer: Principal = auth):
        return identity.edit_own_child(viewer, body.model_dump())

    @router.post("/families/{familyId}/link-requests", status_code=202, operation_id="sendFamilyLink")
    def send(familyId: UUID, body: LinkAddress, request: Request, viewer: Principal = auth):
        linking.request(viewer, familyId, body.publicId, body.senderName, peer(request))
        return Response(status_code=202)

    @router.get("/families/{familyId}/link-requests", response_model=list[OutgoingLink], operation_id="sentFamilyLinks")
    def sent(familyId: UUID, viewer: Principal = auth):
        return linking.sent(viewer, familyId)

    @router.delete("/families/{familyId}/link-requests/{requestId}", status_code=204, operation_id="cancelFamilyLink")
    def cancel(familyId: UUID, requestId: UUID, viewer: Principal = auth):
        linking.cancel(viewer, familyId, requestId)
        return Response(status_code=204)

    @router.get("/me/family-link-requests", response_model=list[IncomingLink], operation_id="receivedFamilyLinks")
    def received(viewer: Principal = auth):
        return linking.received(viewer)

    @router.put("/me/family-link-requests/{requestId}", status_code=204, operation_id="decideFamilyLink")
    def decide(requestId: UUID, body: LinkDecision, viewer: Principal = auth):
        linking.decide(viewer, requestId, body.accept)
        return Response(status_code=204)
