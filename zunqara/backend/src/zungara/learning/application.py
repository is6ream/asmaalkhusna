from dataclasses import dataclass
from typing import Protocol

from zungara.application import Rejection


class LessonLearning(Protocol):
    def assign(self, principal, child_id, body, key) -> dict: ...
    def assignments(self, principal, child_id, status, cursor, limit) -> dict: ...
    def cancel(self, principal, assignment_id, version, key) -> dict: ...
    def start(self, principal, body, key) -> dict: ...
    def read(self, principal, attempt_id) -> dict: ...
    def record(self, principal, attempt_id, body, key) -> dict: ...
    def complete(self, principal, attempt_id, version, key) -> dict: ...
    def offline(self, principal, attempt_id) -> dict: ...
    def sync_offline(self, principal, attempt_id, body, key) -> dict: ...
    def progress(self, principal, child_id, course_id) -> dict: ...
    def entry(self, principal) -> dict: ...


@dataclass(frozen=True)
class Decision:
    outcome: str
    message: str
    advance: bool = False
    hint: str | None = None


def decide(step: dict, body: dict, selected: set[str]) -> Decision:
    if body["stepId"] != step["id"]:
        raise Rejection(409, "step_mismatch", "The requested step is not current")
    hint = step.get("hint")
    if body["kind"] == "reveal_hint":
        if hint is None:
            raise Rejection(409, "hint_unavailable", "This step has no hint")
        return Decision("hint", hint, hint=hint)

    choices = {choice["id"] for choice in step["choices"]}
    choice = body["choiceId"]
    if choice not in choices:
        raise Rejection(422, "unknown_choice", "Choice is unavailable for this step")
    if step["rule"] == "collect":
        if choice in selected:
            return Decision("retry", "Это благо уже открыто. Выбери другое.", hint=hint)
        if selected | {choice} != choices:
            return Decision("recorded", "Благо открыто. Выбери ещё одно.")
        return Decision("correct", "Ты открыл все блага.", advance=True)
    if step["rule"] == "choose":
        return Decision("correct", "Выбор сохранён.", advance=True)
    if choice == step["correct"]:
        return Decision("correct", "Верно!", advance=True)
    return Decision("retry", hint or "Попробуй ещё раз.", hint=hint)


def require_version(current, expected):
    if current != expected:
        raise Rejection(409, "version_conflict", "Resource version changed", current_version=current)
