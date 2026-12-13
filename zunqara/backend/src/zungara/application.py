from typing import Protocol
from uuid import UUID

from zungara.identity.application import Principal


class Rejection(Exception):
    def __init__(self, status: int, code: str, message: str, *, current_version: int | None = None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.current_version = current_version


def missing() -> Rejection:
    return Rejection(404, "not_found", "Resource not found")


def check_mode(principal: Principal, expected: str) -> None:
    if principal.mode != expected:
        raise Rejection(403, "forbidden", "Operation unavailable for this session")


class FamilyLearning(Protocol):
    def families(self, principal: Principal) -> list[dict]: ...
    def create_family(self, principal: Principal, time_zone: str, key: UUID) -> dict: ...
    def children(self, principal: Principal, family_id: UUID) -> list[dict]: ...
    def add_child(self, principal: Principal, family_id: UUID, profile: dict, key: UUID) -> dict: ...
    def edit_child(self, principal: Principal, child_id: UUID, profile: dict, key: UUID) -> dict: ...
    def courses(self, principal: Principal) -> list[dict]: ...
    def lessons(self, principal: Principal, release_id: UUID) -> list[dict]: ...
    def read_plan(self, principal: Principal, child_id: UUID) -> dict: ...
    def select_course(self, principal: Principal, child_id: UUID, course_id: UUID, version: int, key: UUID) -> dict: ...
    def select_own_course(self, principal: Principal, course_id: UUID, version: int, key: UUID) -> dict: ...
