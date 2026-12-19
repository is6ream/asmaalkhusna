from dataclasses import replace
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from zungara.adult.application import AdultLearning
from zungara.application import FamilyLearning, Rejection
from zungara.interfaces.http.islands import attach_islands
from zungara.interfaces.http.voyages import attach_voyages
from zungara.interfaces.http.energy import attach_energy
from zungara.interfaces.http.economy import attach_economy
from zungara.interfaces.http.letters import attach_letters
from zungara.interfaces.http.praise import attach_praise
from zungara.interfaces.http.friends import attach_friends
from zungara.identity.application import Identity, IssuedSession, Principal
from zungara.interfaces.http.accounts import attach_account_routes
from zungara.interfaces.http.adult import attach_adult_routes
from zungara.interfaces.http.adult_study import attach_adult_study_routes
from zungara.interfaces.http.lessons import attach_lesson_routes
from zungara.interfaces.http.notifications import attach_inbox_routes
from zungara.interfaces.http.reports import attach_report_routes
from zungara.interfaces.http.services import attach_family_service_routes
from zungara.interfaces.http.schemas import (
    ChildDeviceReply, ChildReply, CourseReply, Exchange, FamilyReply, LessonReply, Login,
    NewChild, NewFamily, PairReply, PlanReply, Selection, SessionReply,
)
from zungara.learning.application import LessonLearning
from zungara.reporting.application import WeeklyReporting


def session_response(issued: IssuedSession):
    return SessionReply(accessToken=issued.access_token, tokenType="Bearer", expiresAt=issued.expires_at,
                        mode=issued.mode, deviceId=issued.device_id, learnerId=issued.learner_id)


def learning_routes(
    identity: Identity, family: FamilyLearning, learning: LessonLearning, reporting: WeeklyReporting,
    adult: AdultLearning, adult_study, services, inbox, linking, islands,
) -> APIRouter:
    router = APIRouter(prefix="/api/v1")
    bearer = HTTPBearer(auto_error=False)

    def principal(request: Request, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]) -> Principal:
        if credentials is None or not 32 <= len(credentials.credentials) <= 128:
            raise Rejection(401, "unauthorized", "Valid credentials required")
        viewer = identity.authenticate(credentials.credentials)
        if viewer.mode == "child" and request.headers.get("X-Zungara-App") == "book-of-names":
            return replace(viewer, names_only=True)
        return viewer

    auth = Depends(principal)
    command_key = Header(alias="Idempotency-Key")

    @router.post("/sessions/adult", response_model=SessionReply, operation_id="adultLogin")
    def adult_login(body: Login, request: Request):
        peer = request.client.host if request.client else "local"
        return session_response(identity.login(body.login.casefold(), body.password.get_secret_value(), body.deviceId, peer))

    @router.post("/sessions/child", response_model=SessionReply, operation_id="redeemPairing")
    def exchange(body: Exchange, request: Request):
        peer = request.client.host if request.client else "local"
        return session_response(identity.redeem(body.code.get_secret_value(), body.deviceId, peer))

    @router.delete("/sessions/current", status_code=204, operation_id="endSession")
    def end(viewer: Principal = auth):
        identity.end(viewer)
        return Response(status_code=204)

    @router.get("/families", response_model=list[FamilyReply], operation_id="myFamilies")
    def families(viewer: Principal = auth):
        return family.families(viewer)

    @router.post("/families", status_code=201, response_model=FamilyReply, operation_id="createFamily")
    def create_family(body: NewFamily, viewer: Principal = auth, key: UUID = command_key):
        return family.create_family(viewer, body.timeZone, key)

    @router.get("/families/{familyId}/children", response_model=list[ChildReply], operation_id="listChildren")
    def children(familyId: UUID, viewer: Principal = auth):
        return family.children(viewer, familyId)

    @router.post("/families/{familyId}/children", status_code=201, response_model=ChildReply, operation_id="addChild")
    def add_child(familyId: UUID, body: NewChild, viewer: Principal = auth, key: UUID = command_key):
        return family.add_child(viewer, familyId, body.model_dump(), key)

    @router.put("/children/{childId}/profile", response_model=ChildReply, operation_id="updateChildProfile")
    def update_child(childId: UUID, body: NewChild, viewer: Principal = auth, key: UUID = command_key):
        return family.edit_child(viewer, childId, body.model_dump(), key)

    @router.get("/children/{childId}/devices", response_model=list[ChildDeviceReply], operation_id="listChildDevices")
    def devices(childId: UUID, viewer: Principal = auth):
        return identity.child_devices(viewer, childId)

    @router.post("/children/{childId}/pairings", status_code=201, response_model=PairReply, operation_id="issuePairing")
    def pair(childId: UUID, viewer: Principal = auth):
        code, expires = identity.pair(viewer, childId)
        return PairReply(code=code, expiresAt=expires)

    @router.delete("/children/{childId}/devices/{deviceId}", status_code=204, operation_id="revokeChildDevice")
    def revoke(childId: UUID, deviceId: UUID, viewer: Principal = auth):
        identity.revoke_device(viewer, childId, deviceId)
        return Response(status_code=204)

    @router.get("/catalog/courses", response_model=list[CourseReply], operation_id="catalogCourses")
    def courses(viewer: Principal = auth):
        return family.courses(viewer)

    @router.get("/catalog/releases/{releaseId}/lessons", response_model=list[LessonReply], operation_id="catalogLessons")
    def lessons(releaseId: UUID, viewer: Principal = auth):
        return family.lessons(viewer, releaseId)

    @router.get("/children/{childId}/learning-plan", response_model=PlanReply, operation_id="readChildLearningPlan")
    def read_plan(childId: UUID, viewer: Principal = auth):
        return family.read_plan(viewer, childId)

    @router.put("/children/{childId}/learning-plan", response_model=PlanReply, operation_id="selectChildCourse")
    def choose(childId: UUID, body: Selection, viewer: Principal = auth, key: UUID = command_key):
        return family.select_course(viewer, childId, body.courseId, body.expectedVersion, key)

    @router.put("/me/learning-plan", response_model=PlanReply, operation_id="selectOwnCourse")
    def select_own_course(body: Selection, viewer: Principal = auth, key: UUID = command_key):
        return family.select_own_course(viewer, body.courseId, body.expectedVersion, key)

    attach_lesson_routes(router, auth, command_key, learning)
    attach_report_routes(router, auth, reporting)
    attach_adult_routes(router, auth, adult)
    attach_adult_study_routes(router, auth, command_key, adult_study)
    attach_family_service_routes(router, auth, command_key, services)
    attach_inbox_routes(router, auth, inbox)
    attach_account_routes(router, auth, identity, linking, session_response)

    attach_islands(router, auth, command_key, islands)
    attach_voyages(router, auth, command_key, islands)
    attach_energy(router, auth, command_key, islands)
    attach_economy(router, auth, command_key, islands)
    attach_letters(router, auth, command_key, islands)
    attach_praise(router, auth, command_key, islands)
    attach_friends(router, auth, command_key, islands)
    return router
