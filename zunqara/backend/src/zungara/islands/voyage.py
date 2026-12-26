from secrets import randbelow
from uuid import uuid4

from psycopg.types.json import Jsonb

from zungara.application import Rejection, missing
from zungara.islands.content import (
    CHOICES,
    CORRECT,
    EDITION,
    PROMPTS,
    QUIZ,
    TRACKS,
    hint,
    material,
)
from zungara.islands.db import check_version, must, one
from zungara.islands.energy import no_lease, snapshot
from zungara.islands.profiles import allowed, lesson, preferences
from zungara.islands.rollout import require


def package(conn, viewer):
    allowed(conn, viewer)
    return material(preferences(conn, viewer)["peopleVisible"])


def load(conn, viewer, voyageId):
    allowed(conn, viewer)
    run = must(
        conn, "SELECT * FROM zungara.voyage WHERE id=:id AND learner_id=:who", id=voyageId, who=viewer.learner_id
    )
    if run.kind == "review":
        require("family")
    if (
        run.kind == "review"
        and not run.finished_at
        and not one(
            conn,
            """SELECT 1 FROM zungara.family_service_run WHERE id=:id AND learner_id=:who
                            AND status='active'""",
            id=run.target_id,
            who=viewer.learner_id,
        )
    ):
        raise Rejection(409, "assignment_closed", "This review is closed")
    if run.edition != EDITION:
        raise Rejection(409, "edition_unavailable", "Refresh lesson materials")
    return run


def describe(conn, viewer, run):
    track = TRACKS[run.kind]
    state = run.state
    scene = track[run.step] if run.step < len(track) else None
    visible = preferences(conn, viewer)["peopleVisible"]
    choices = CHOICES.get(scene, {})
    if scene in ("shells", "sound"):
        choices = {k: "Ракушка" for k in ("left", "right")}
    return {
        "id": run.id,
        "edition": run.edition,
        "version": run.version,
        "kind": run.kind,
        "status": "completed" if run.finished_at else "ready" if not scene else "active",
        "checkpoint": run.step,
        "scene": scene,
        "prompt": PROMPTS.get(scene),
        "peopleVisible": visible,
        "boat": state.get("boat"),
        "path": state.get("path"),
        "selected": state.get("gratitude"),
        "hint": hint(scene, visible) if scene and state.get("help") else None,
        "options": [{"id": k, "text": v} for k, v in choices.items()],
        "question": QUIZ.index(scene) + 1 if scene in QUIZ else None,
        "answered": len(state["proofs"]),
    }


def start(conn, viewer, ordinal, kind="lesson", target=None):
    allowed(conn, viewer)
    if ordinal != 1:
        raise missing()
    row = one(
        conn,
        """SELECT * FROM zungara.voyage WHERE learner_id=:who AND kind=:kind
                   AND target_id IS NOT DISTINCT FROM :target AND finished_at IS NULL""",
        who=viewer.learner_id,
        kind=kind,
        target=target,
    )
    if not row:
        row = must(
            conn,
            """INSERT INTO zungara.voyage
            (id,learner_id,revision_id,edition,kind,target_id,version,step,state)
            VALUES(:id,:who,:rev,:edition,:kind,:target,1,0,:state) RETURNING *""",
            id=uuid4(),
            who=viewer.learner_id,
            rev=lesson(conn).revision_id,
            edition=EDITION,
            kind=kind,
            target=target,
            state=Jsonb(
                {
                    "side": ["left", "right"][randbelow(2)],
                    "finalSide": ["left", "right"][randbelow(2)],
                    "proofs": [],
                }
            ),
        )
    return describe(conn, viewer, load(conn, viewer, row.id))


def resume(conn, viewer, voyageId):
    return describe(conn, viewer, load(conn, viewer, voyageId))


def sound(conn, viewer, voyageId, side):
    run = load(conn, viewer, voyageId)
    if TRACKS[run.kind][run.step : run.step + 1] not in (("shells",), ("sound",)):
        raise Rejection(409, "not_listening", "No shell in this scene")
    return {"cue": "rahman-name" if run.state["side"] == side else "rain-ar"}


def resolve(scene, action, state):
    kind, choice = action["kind"], action.get("choice")
    if scene != action["scene"]:
        raise Rejection(409, "unexpected_scene", "Resume the current scene")
    if kind == "hint" and scene in CORRECT and choice is None:
        state["help"] = True
        return "hint"
    if scene not in CHOICES:
        if kind != "advance" or choice is not None:
            raise Rejection(422, "invalid_gesture", "Continue this scene")
        return "advance"
    options = CHOICES[scene]
    if scene in ("sound", "shells"):
        if choice not in ("left", "right"):
            raise Rejection(422, "invalid_shell", "Select a shell")
        choice = "name" if choice == state["side"] else "rain"
    if kind != "confirm" or choice not in options:
        raise Rejection(422, "invalid_choice", "Confirm a displayed option")
    if scene not in CORRECT:
        state[scene] = choice
        return "advance"
    if CORRECT[scene] != choice:
        state["errors"] = state.get("errors", 0) + 1
        state["help"] = True
        return "retry"
    if scene in QUIZ:
        state["proofs"].append(
            {
                "stepId": scene,
                "label": PROMPTS[scene],
                "choiceLabel": options[choice],
                "assisted": bool(state.get("help")),
                "errors": state.get("errors", 0),
                "hintRequested": bool(state.get("requested")),
            }
        )
    return "correct"


def act(conn, viewer, voyageId, action, at=None):
    run = load(conn, viewer, voyageId)
    check_version(run.version, action["expectedVersion"])
    track = TRACKS[run.kind]
    if run.finished_at or run.step >= len(track):
        raise Rejection(409, "closed_scene", "No pending scene")
    scene = track[run.step]
    if run.kind != "practice" and at is None:
        no_lease(conn, viewer)
    scored = run.kind == "lesson" and scene in QUIZ
    if scored and action["kind"] == "confirm" and not snapshot(conn, viewer, at)["hearts"]:
        raise Rejection(409, "no_energy", "Question saved. Practice or wait for a refill")
    state = dict(run.state)
    outcome = resolve(scene, action, state)
    energy = snapshot(conn, viewer, at, spend=scored and outcome == "retry")
    if outcome == "hint":
        state["requested"] = True
    advance = outcome in ("advance", "correct")
    if advance:
        for field in ("help", "requested", "errors"):
            state.pop(field, None)
        if scene == "shells":
            state["side"] = state["finalSide"]
    event = one(
        conn,
        """INSERT INTO zungara.voyage_action
        (voyage_id,version,action_id,scene,kind,choice,outcome)
        VALUES(:id,:v,:event,:s,:kind,:choice,:outcome) ON CONFLICT DO NOTHING RETURNING version""",
        id=run.id,
        v=run.version,
        event=action["actionId"],
        s=scene,
        kind=action["kind"],
        choice=action.get("choice"),
        outcome=outcome,
    )
    if not event:
        raise Rejection(409, "already_recorded", "Reload the current question")
    row = must(
        conn,
        """UPDATE zungara.voyage SET version=version+1,step=step+:jump,state=:data
                         WHERE id=:id RETURNING *""",
        id=run.id,
        jump=int(advance),
        data=Jsonb(state),
    )
    return {"outcome": outcome, "voyage": describe(conn, viewer, row), "energy": energy}


OPERATIONS = {"package": package, "start": start, "resume": resume, "sound": sound, "act": act}
