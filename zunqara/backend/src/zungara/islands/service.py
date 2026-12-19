"""Transaction boundary for the opt-in game API. No client-supplied actor or prices."""

from fastapi.encoders import jsonable_encoder

from zungara.application import check_mode, missing
from zungara.infrastructure.transactions import (
    command,
    learning_guardian,
    lock_learner,
    require_live_session,
)
from zungara.islands import (
    economy,
    family,
    finish,
    letters,
    offline,
    profiles,
    social,
    voyage,
)
from zungara.islands.publication import require_publication
from zungara.islands.rollout import enrolled, require


class Islands:
    modules = (profiles, voyage, finish, offline, economy, letters, family, social)

    def __init__(self, engine):
        self.engine = engine
        self.operations = {name: fn for module in self.modules for name, fn in module.OPERATIONS.items()}

    def run(self, viewer, role, operation, *, key=None, **data):
        if role:
            check_mode(viewer, role)
        if not enrolled(viewer.learner_id) or ("childId" in data and not enrolled(data["childId"])):
            raise missing()
        if operation in ("openReview", "letterAssign"):
            require("route")
        if operation in social.OPERATIONS:
            require("friends")
        elif operation in economy.OPERATIONS or operation == "today":
            require("economy")
        elif (
            operation in letters.OPERATIONS
            or operation in family.OPERATIONS
            or operation in {"relatives", "invite", "claim", "decide", "revoke"}
        ):
            require("family")
        else:
            require("route")
        with self.engine.begin() as conn:
            actor = viewer.learner_id
            for learner in sorted({actor, data.get("childId", actor)}):
                lock_learner(conn, learner)
            require_live_session(conn, viewer)
            if role == "adult" and "childId" in data:
                learning_guardian(conn, viewer.account_id, data["childId"])

            # Check access before replaying a command receipt, including after a plan change.
            if operation in voyage.OPERATIONS or operation in ("sync", "complete", "reserve"):
                profiles.allowed(conn, viewer)
            if operation in voyage.OPERATIONS or operation in (
                "sync",
                "complete",
                "reserve",
                "openReview",
                "letterAssign",
                "pair",
            ):
                require_publication(conn)
            if operation == "socialPermission":
                from zungara.infrastructure.transactions import owned_child

                owned_child(conn, viewer.account_id, data["childId"])

            def execute():
                return jsonable_encoder(self.operations[operation](conn, viewer, **data))

            if key is None:
                return execute()
            return command(
                conn, viewer, "island." + operation, key, jsonable_encoder(dict(actor=actor, **data)), execute
            )
