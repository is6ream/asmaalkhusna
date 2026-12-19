from hashlib import sha256
import json
from uuid import UUID

from sqlalchemy import func, select, text, update
from sqlalchemy.dialects.postgresql import insert

from zungara.application import Rejection, missing
from zungara.family.infrastructure.learning_models import receipt
from zungara.family.infrastructure.models import Learner
from zungara.identity.infrastructure.models import account, membership, session


def lock_learner(conn, learner_id: UUID) -> None:
    # Retain the original key namespace for existing child transactions.
    lock_key = int.from_bytes(sha256(b"zungara-child:" + learner_id.bytes).digest()[:8], "big", signed=True)
    conn.execute(text("SELECT pg_advisory_xact_lock(:lock_key)"), {"lock_key": lock_key})


def lock_adult_name(conn, code: str, *, editorial: bool = False) -> None:
    key = func.hashtextextended("zungara:adult:" + code, 0)
    lock = func.pg_advisory_xact_lock if editorial else func.pg_advisory_xact_lock_shared
    conn.execute(select(lock(key)))


def live_sessions(*columns):
    family_member = select(membership.c.account_id).where(
        membership.c.family_id == session.c.family_id, membership.c.account_id == session.c.account_id,
        membership.c.revoked_at.is_(None),
    ).correlate(session).exists()
    independent_child = select(Learner.id).where(
        Learner.id == session.c.learner_id, Learner.child_account_id == session.c.account_id,
    ).correlate(session).exists()
    return select(*columns).select_from(session).join(account, account.c.id == session.c.account_id).where(
        session.c.revoked_at.is_(None), session.c.expires_at > func.clock_timestamp(), account.c.disabled.is_(False),
        (session.c.mode == "adult") | family_member | (session.c.family_id.is_(None) & independent_child),
    )


def require_live_session(conn, principal) -> None:
    if conn.scalar(live_sessions(session.c.digest).where(session.c.digest == principal.token_digest)) is None:
        raise Rejection(401, "unauthorized", "Valid credentials required")


def require_family(conn, account_id: UUID, family_id: UUID) -> None:
    if conn.scalar(select(membership.c.family_id).where(
        membership.c.family_id == family_id, membership.c.account_id == account_id,
        membership.c.revoked_at.is_(None),
    )) is None:
        raise missing()


def owned_child(conn, account_id: UUID, child_id: UUID) -> UUID:
    family_id = conn.scalar(
        select(Learner.family_id).join(membership, membership.c.family_id == Learner.family_id).where(
            Learner.id == child_id, membership.c.account_id == account_id, membership.c.revoked_at.is_(None),
        )
    )
    if family_id is None:
        raise missing()
    return family_id


def learning_guardian(conn, account_id: UUID, child_id: UUID) -> UUID:
    """Extra guardians may study with one child, never administer the household."""
    from zungara.islands.rollout import enabled, enrolled
    if not enabled("family") or not enrolled(child_id):
        return owned_child(conn, account_id, child_id)
    family = conn.scalar(text("""
        SELECT g.family_id FROM zungara.guardian_access g JOIN zungara.membership m
          ON m.family_id=g.family_id AND m.account_id=g.issuer_id
        WHERE g.child_id=:child AND g.adult_id=:adult AND g.state='active' AND m.revoked_at IS NULL
    """), dict(child=child_id, adult=account_id))
    return family or owned_child(conn, account_id, child_id)


def command(conn, principal, operation, key, payload, perform):
    identity = dict(account_id=principal.account_id, device_id=principal.device_id, operation=operation, key=key)
    payload_digest = sha256(json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()
    inserted = conn.scalar(
        insert(receipt).values(**identity, body_digest=payload_digest).on_conflict_do_nothing().returning(receipt.c.key)
    )
    target = [receipt.c[field] == value for field, value in identity.items()]
    if inserted is None:
        previous = conn.execute(select(receipt.c.body_digest, receipt.c.result).where(*target)).one()
        if previous.body_digest != payload_digest:
            raise Rejection(409, "idempotency_mismatch", "Key was already used for a different request")
        return previous.result
    response = perform()
    conn.execute(update(receipt).where(*target).values(result=response))
    return response
