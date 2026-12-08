from datetime import UTC, datetime, timedelta
from uuid import uuid4

from sqlalchemy import case, func, select, update
from sqlalchemy.dialects.postgresql import insert

from zungara.application import Rejection, check_mode, missing
from zungara.family.infrastructure.models import Learner
from zungara.identity.infrastructure.models import account, family_link, membership
from zungara.infrastructure.transactions import lock_learner, require_family, require_live_session


link = family_link.c
status = case((link.status == "pending", case((link.expires_at <= func.now(), "expired"), else_="pending")),
              else_=link.status).label("status")


class PostgresFamilyLinking:
    def __init__(self, engine, limit):
        self.engine = engine
        self.limit = limit

    def request(self, principal, family_id, public_id, sender_name, peer):
        check_mode(principal, "adult")
        self.limit("invite", str(principal.account_id), 12)
        self.limit("invite_peer", peer, 36)
        with self.engine.begin() as conn:
            require_family(conn, principal.account_id, family_id)
            child_id = conn.scalar(select(Learner.id).where(
                Learner.share_id == public_id, Learner.child_account_id.is_not(None), Learner.family_id.is_(None),
            ))
            if child_id is None:
                return
            lock_learner(conn, child_id)
            if conn.scalar(select(Learner.family_id).where(Learner.id == child_id)) is not None:
                return
            now = datetime.now(UTC)
            same_family = (link.learner_id == child_id, link.family_id == family_id)
            conn.execute(update(family_link).where(*same_family, link.status == "pending", link.expires_at <= now)
                         .values(status="expired"))
            if conn.scalar(select(link.id).where(*same_family, link.status.in_(("pending", "declined")),
                                                 link.expires_at > now).limit(1)) is None:
                conn.execute(insert(family_link).values(
                    id=uuid4(), learner_id=child_id, family_id=family_id, requester_id=principal.account_id,
                    sender_name=sender_name, status="pending", expires_at=now + timedelta(days=7),
                ))

    def sent(self, principal, family_id):
        check_mode(principal, "adult")
        with self.engine.connect() as conn:
            require_family(conn, principal.account_id, family_id)
            rows = conn.execute(select(link.id, Learner.share_id, status, link.expires_at)
                .join(Learner, Learner.id == link.learner_id)
                .where(link.family_id == family_id, link.requester_id == principal.account_id)
                .order_by(link.created_at.desc(), link.id).limit(50))
            return [dict(id=row.id, publicId=row.share_id, status=row.status, expiresAt=row.expires_at) for row in rows]

    def received(self, principal):
        check_mode(principal, "child")
        with self.engine.connect() as conn:
            rows = conn.execute(select(link.id, link.sender_name, link.expires_at)
                .join(membership, (membership.c.family_id == link.family_id) & (membership.c.account_id == link.requester_id))
                .join(account, account.c.id == link.requester_id)
                .where(link.learner_id == principal.learner_id, link.status == "pending", link.expires_at > func.now(),
                       membership.c.revoked_at.is_(None), account.c.disabled.is_(False))
                .order_by(link.created_at.desc(), link.id).limit(50))
            return [dict(id=row.id, senderName=row.sender_name, expiresAt=row.expires_at) for row in rows]

    def decide(self, principal, request_id, accept):
        check_mode(principal, "child")
        desired = "accepted" if accept else "declined"
        with self.engine.begin() as conn:
            lock_learner(conn, principal.learner_id)
            require_live_session(conn, principal)
            record = conn.execute(select(family_link).where(link.id == request_id, link.learner_id == principal.learner_id)).one_or_none()
            if record is None:
                raise missing()
            if record.status == desired:
                return
            if record.status != "pending" or record.expires_at <= datetime.now(UTC):
                raise Rejection(409, "link_closed", "This request is no longer available")
            require_family(conn, record.requester_id, record.family_id)
            if conn.scalar(select(account.c.disabled).where(account.c.id == record.requester_id)):
                raise missing()
            if accept:
                moved = conn.scalar(update(Learner).where(
                    Learner.id == principal.learner_id, Learner.family_id.is_(None),
                    Learner.child_account_id == principal.account_id,
                ).values(family_id=record.family_id).returning(Learner.id))
                if moved is None:
                    raise Rejection(409, "link_closed", "This learner is already linked")
            conn.execute(update(family_link).where(link.id == request_id).values(status=desired))
            if accept:
                conn.execute(update(family_link).where(
                    link.learner_id == principal.learner_id, link.status == "pending",
                ).values(status="cancelled"))

    def cancel(self, principal, family_id, request_id):
        check_mode(principal, "adult")
        with self.engine.begin() as conn:
            require_family(conn, principal.account_id, family_id)
            exact = (link.id == request_id, link.family_id == family_id, link.requester_id == principal.account_id)
            child_id = conn.scalar(select(link.learner_id).where(*exact))
            if child_id is None:
                raise missing()
            lock_learner(conn, child_id)
            conn.execute(update(family_link).where(*exact, link.status == "pending").values(status="cancelled"))
