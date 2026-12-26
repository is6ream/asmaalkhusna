"""A random, database-scoped, revocable ticket. The server replays every action."""

from datetime import timedelta
from uuid import uuid4

from zungara.application import Rejection
from zungara.islands.content import CORRECT, hint
from zungara.islands.db import check_version, must, one, query
from zungara.islands.energy import snapshot
from zungara.islands.finish import complete
from zungara.islands.voyage import act, describe, load, package


def reserve(conn, viewer, voyageId):
    run = load(conn, viewer, voyageId)
    if run.finished_at or run.kind == "practice":
        raise Rejection(409, "unavailable", "This run cannot reserve energy")
    query(
        conn,
        """DELETE FROM zungara.voyage_lease q USING zungara.voyage v,zungara.family_service_run s
        WHERE q.learner_id=:who AND v.id=q.voyage_id AND s.id=v.target_id AND s.status='cancelled'""",
        who=viewer.learner_id,
    )
    active = one(
        conn,
        """SELECT * FROM zungara.voyage_lease WHERE learner_id=:who AND expires_at>now()""",
        who=viewer.learner_id,
    )
    if active and (active.device_id != viewer.device_id or active.voyage_id != run.id):
        raise Rejection(409, "offline_reserved", "Another run holds the offline reservation")
    if not active:
        query(conn, "DELETE FROM zungara.voyage_lease WHERE learner_id=:who", who=viewer.learner_id)
        active = must(
            conn,
            """INSERT INTO zungara.voyage_lease
             VALUES(:who,:id,:v,:dev,:ticket,now(),now()+interval '7 days') RETURNING *""",
            who=viewer.learner_id,
            id=run.id,
            v=run.version,
            dev=viewer.device_id,
            ticket=uuid4(),
        )
    bundle = package(conn, viewer)
    return {
        "ticket": active.ticket,
        "expiresAt": active.expires_at,
        "issuedAt": active.issued_at,
        "energy": snapshot(conn, viewer, active.issued_at),
        "content": bundle,
        "hints": {s: hint(s, bundle["peopleVisible"]) for s in CORRECT},
        "voyage": describe(conn, viewer, run),
        "rules": CORRECT,
        "shell": run.state["side"],
        "finalShell": run.state["finalSide"],
    }


def release(conn, viewer, voyageId):
    must(
        conn, "SELECT id FROM zungara.voyage WHERE id=:id AND learner_id=:who", id=voyageId, who=viewer.learner_id
    )
    query(
        conn,
        "DELETE FROM zungara.voyage_lease WHERE learner_id=:who AND voyage_id=:id",
        who=viewer.learner_id,
        id=voyageId,
    )
    return {"released": True}


def sync(conn, viewer, voyageId, ticket, actions, finish):
    run = load(conn, viewer, voyageId)
    lease = one(
        conn,
        """DELETE FROM zungara.voyage_lease WHERE learner_id=:who AND voyage_id=:id
        AND device_id=:dev AND ticket=:ticket AND expires_at>clock_timestamp() RETURNING *""",
        who=viewer.learner_id,
        id=voyageId,
        dev=viewer.device_id,
        ticket=ticket,
    )
    if not lease:
        raise Rejection(409, "lease_invalid", "Resume from the server checkpoint")
    check_version(run.version, lease.version)
    last = lease.issued_at
    now = query(conn, "SELECT clock_timestamp()").scalar_one()
    for entry in actions:
        moment = lease.issued_at + timedelta(seconds=entry["elapsed"])
        if moment < last or moment > now + timedelta(seconds=2):
            raise Rejection(409, "invalid_elapsed", "Relative action time is outside the reservation")
        last = moment
        act(conn, viewer, voyageId, entry, at=min(moment, now))
    run = load(conn, viewer, voyageId)
    receipt = complete(conn, viewer, voyageId, run.version) if finish else None
    return {
        "voyage": describe(conn, viewer, load(conn, viewer, voyageId)),
        "receipt": receipt,
        "energy": snapshot(conn, viewer),
    }


OPERATIONS = {"energy": snapshot, "reserve": reserve, "release": release, "sync": sync}
