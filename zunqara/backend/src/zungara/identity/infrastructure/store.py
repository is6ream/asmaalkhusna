from datetime import UTC, datetime, timedelta
from hashlib import sha256
import secrets
from uuid import UUID, uuid4

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from sqlalchemy import case, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError

from zungara.application import Rejection, check_mode
from zungara.family.infrastructure.models import Learner
from zungara.identity.application import IssuedSession, Principal
from zungara.identity.infrastructure.models import account, device_pairing, membership, session, throttle
from zungara.infrastructure.transactions import live_sessions, lock_learner, owned_child, require_live_session


PASSWORDS = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=2)


def digest(value: str) -> str:
    return sha256(value.encode()).hexdigest()


def unauthorized():
    return Rejection(401, "unauthorized", "Valid credentials required")


class PostgresIdentity:
    def __init__(self, engine):
        self.engine = engine
        self.dummy_hash = PASSWORDS.hash(secrets.token_urlsafe(32))

    def limit(self, name, peer, max_hits):
        window = int(datetime.now(UTC).timestamp()) // 60
        with self.engine.begin() as conn:
            current = throttle.c.window_id == window
            hits = conn.scalar(
                insert(throttle).values(scope=f"{name}:{digest(peer)}", window_id=window, hits=1)
                .on_conflict_do_update(
                    index_elements=[throttle.c.scope],
                    set_=dict(window_id=window, hits=case((current, throttle.c.hits + 1), else_=1)),
                    where=(~current | (throttle.c.hits < max_hits)),
                ).returning(throttle.c.hits)
            )
        if hits is None:
            raise Rejection(429, "rate_limited", "Too many requests; try again shortly")

    def login(self, login, password, device_id, peer, mode="adult"):
        self.limit("login", peer, 30)
        owner = Learner.child_account_id if mode == "child" else Learner.adult_account_id
        with self.engine.connect() as conn:
            record = conn.execute(select(account.c.id, account.c.password_hash, Learner.id.label("learner_id"))
                .join(Learner, owner == account.c.id)
                .where(account.c.login == login, account.c.disabled.is_(False))).one_or_none()
        try:
            PASSWORDS.verify(record.password_hash if record else self.dummy_hash, password)
        except VerificationError:
            raise unauthorized() from None
        if not record:
            raise unauthorized()
        with self.engine.begin() as conn:
            return self._issue(conn, record.id, record.learner_id, device_id, datetime.now(UTC), mode, None)

    def _issue(self, conn, account_id, learner_id, device_id, now, mode, family_id, *, guest=False):
        token = secrets.token_urlsafe(32)
        lifetime = timedelta(days=90) if guest else timedelta(minutes=30) if mode == "adult" else timedelta(hours=8)
        expires = now + lifetime
        conn.execute(insert(session).values(
            digest=digest(token), account_id=account_id, learner_id=learner_id, device_id=device_id,
            mode=mode, family_id=family_id, expires_at=expires,
        ))
        return IssuedSession(token, expires, mode, device_id, learner_id)

    def authenticate(self, token: str) -> Principal:
        token_digest = digest(token)
        with self.engine.connect() as conn:
            record = conn.execute(live_sessions(session.c.mode, session.c.account_id, session.c.device_id, session.c.learner_id)
                                  .where(session.c.digest == token_digest)).one_or_none()
        if record is None:
            raise unauthorized()
        return Principal(token_digest, record.account_id, record.device_id, record.learner_id, record.mode)

    def guest(self, mode, device_id, peer):
        self.limit("guest", peer, 40)
        account_id, learner_id = uuid4(), uuid4()
        profile = (dict(child_account_id=account_id, share_id=uuid4(), display_name="Путешественник",
                        age_band="6-8", avatar_key="bird") if mode == "child" else
                   dict(adult_account_id=account_id, display_name="Взрослый", avatar_key="adult"))
        with self.engine.begin() as conn:
            conn.execute(insert(account).values(id=account_id))
            conn.execute(insert(Learner).values(id=learner_id, **profile))
            return self._issue(conn, account_id, learner_id, device_id, datetime.now(UTC), mode, None, guest=True)

    @staticmethod
    def _profile(conn, principal):
        row = conn.execute(select(Learner.display_name, Learner.age_band, Learner.avatar_key, Learner.share_id,
                                  Learner.family_id, Learner.names_theme, Learner.names_people_allowed, account.c.login)
            .outerjoin(account, account.c.id == func.coalesce(Learner.adult_account_id, Learner.child_account_id))
            .where(Learner.id == principal.learner_id)).one()
        return dict(learnerId=principal.learner_id, mode=principal.mode, displayName=row.display_name,
                    namesTheme=row.names_theme, namesPeopleAllowed=row.names_people_allowed,
                    ageBand=row.age_band, avatarKey=row.avatar_key, publicId=row.share_id,
                    linked=row.family_id is not None, registered=row.login is not None, email=row.login)

    def profile(self, principal):
        with self.engine.connect() as conn:
            return self._profile(conn, principal)

    def set_names_theme(self, principal, theme):
        check_mode(principal, "child")
        with self.engine.begin() as conn:
            lock_learner(conn, principal.learner_id)
            require_live_session(conn, principal)
            conn.execute(update(Learner).where(Learner.id == principal.learner_id).values(names_theme=theme))
            return self._profile(conn, principal)

    @staticmethod
    def _lock_child_for_parent(conn, principal, child_id):
        owned_child(conn, principal.account_id, child_id)
        lock_learner(conn, child_id)
        require_live_session(conn, principal)
        owned_child(conn, principal.account_id, child_id)

    def set_child_book_access(self, principal, child_id, allowed):
        check_mode(principal, "adult")
        with self.engine.begin() as conn:
            self._lock_child_for_parent(conn, principal, child_id)
            return conn.execute(
                update(Learner).where(Learner.id == child_id).values(book_of_names_allowed=allowed)
                .returning(Learner.book_of_names_allowed)
            ).scalar_one()

    def set_child_names_illustrations(self, principal, child_id, allowed):
        check_mode(principal, "adult")
        with self.engine.begin() as conn:
            self._lock_child_for_parent(conn, principal, child_id)
            return conn.execute(
                update(Learner).where(Learner.id == child_id).values(names_people_allowed=allowed)
                .returning(Learner.names_people_allowed)
            ).scalar_one()

    def edit_own_child(self, principal, profile):
        check_mode(principal, "child")
        with self.engine.begin() as conn:
            lock_learner(conn, principal.learner_id)
            require_live_session(conn, principal)
            conn.execute(update(Learner).where(Learner.id == principal.learner_id).values(
                display_name=profile["displayName"], age_band=profile["ageBand"], avatar_key=profile["avatarKey"],
            ))
            return self._profile(conn, principal)

    def register(self, principal, login, password, peer):
        self.limit("register", peer, 12)
        credential = PASSWORDS.hash(password)
        try:
            with self.engine.begin() as conn:
                lock_learner(conn, principal.learner_id)
                require_live_session(conn, principal)
                owner = Learner.child_account_id if principal.mode == "child" else Learner.adult_account_id
                account_id = conn.scalar(select(owner).where(Learner.id == principal.learner_id))
                if account_id is None:
                    # Preserve the existing learner and the parent's independent account for paired devices.
                    account_id = uuid4()
                    conn.execute(insert(account).values(id=account_id))
                    conn.execute(update(Learner).where(Learner.id == principal.learner_id).values(child_account_id=account_id))
                    now = datetime.now(UTC)
                    conn.execute(update(session).where(
                        session.c.learner_id == principal.learner_id, session.c.family_id.is_not(None),
                        session.c.digest != principal.token_digest, session.c.revoked_at.is_(None),
                    ).values(revoked_at=now))
                    self._cancel_pairing(conn, principal.learner_id, now)
                if not conn.scalar(select(func.zungara.register_guest(account_id, login, credential))):
                    existing = conn.execute(select(account.c.login, account.c.password_hash).where(account.c.id == account_id)).one()
                    if existing.login != login or not PASSWORDS.verify(existing.password_hash, password):
                        raise Rejection(409, "already_registered", "This learner already has an account")
                return self._profile(conn, principal)
        except VerificationError:
            raise Rejection(409, "already_registered", "This learner already has an account") from None
        except IntegrityError as error:
            if error.orig.sqlstate == "23505" and error.orig.diag.constraint_name == "account_login_key":
                raise Rejection(409, "email_in_use", "This address cannot be registered") from None
            raise

    def pair(self, principal: Principal, child_id: UUID):
        check_mode(principal, "adult")
        self.limit("pair", str(principal.account_id), 20)
        code = secrets.token_urlsafe(32)
        with self.engine.begin() as conn:
            owned_child(conn, principal.account_id, child_id)
            lock_learner(conn, child_id)
            family_id = owned_child(conn, principal.account_id, child_id)
            if conn.scalar(select(Learner.child_account_id).where(Learner.id == child_id)) is not None:
                raise Rejection(409, "independent_child", "The learner signs in independently")
            now = datetime.now(UTC)
            self._cancel_pairing(conn, child_id, now)
            expires = now + timedelta(minutes=5)
            conn.execute(insert(device_pairing).values(
                digest=digest(code), learner_id=child_id, issuer_id=principal.account_id,
                family_id=family_id, expires_at=expires,
            ))
        return code, expires

    def redeem(self, code, device_id, peer):
        self.limit("redeem", peer, 30)
        code_digest = digest(code)
        pairing = device_pairing.c
        with self.engine.begin() as conn:
            child_id = conn.scalar(select(pairing.learner_id).where(pairing.digest == code_digest))
            if child_id is None:
                raise unauthorized()
            lock_learner(conn, child_id)
            if conn.scalar(select(Learner.child_account_id).where(Learner.id == child_id)) is not None:
                raise unauthorized()
            now = datetime.now(UTC)
            permitted = select(membership.c.account_id).join(account, account.c.id == membership.c.account_id).where(
                membership.c.family_id == pairing.family_id, membership.c.account_id == pairing.issuer_id,
                membership.c.revoked_at.is_(None), account.c.disabled.is_(False),
            ).correlate(device_pairing).exists()
            record = conn.execute(update(device_pairing)
                .where(pairing.digest == code_digest, pairing.consumed_at.is_(None), pairing.expires_at > now, permitted)
                .values(consumed_at=now).returning(pairing.issuer_id, pairing.family_id)).one_or_none()
            if record is None:
                raise unauthorized()
            return self._issue(conn, record.issuer_id, child_id, device_id, now, "child", record.family_id)

    def end(self, principal):
        with self.engine.begin() as conn:
            conn.execute(update(session).where(session.c.digest == principal.token_digest)
                         .values(revoked_at=datetime.now(UTC)))

    def child_devices(self, principal, child_id):
        check_mode(principal, "adult")
        with self.engine.connect().execution_options(isolation_level="REPEATABLE READ") as conn:
            owned_child(conn, principal.account_id, child_id)
            expires = func.max(session.c.expires_at).label("expires")
            rows = conn.execute(select(session.c.device_id, expires).join(
                membership, (session.c.family_id == membership.c.family_id) &
                (session.c.account_id == membership.c.account_id),
            ).join(account, account.c.id == session.c.account_id).where(
                session.c.learner_id == child_id, session.c.mode == "child", session.c.revoked_at.is_(None),
                session.c.expires_at > func.clock_timestamp(), membership.c.revoked_at.is_(None),
                account.c.disabled.is_(False),
            ).group_by(session.c.device_id).order_by(expires.desc(), session.c.device_id))
            return [dict(deviceId=row.device_id, expiresAt=row.expires) for row in rows]

    def revoke_device(self, principal, child_id, device_id):
        check_mode(principal, "adult")
        with self.engine.begin() as conn:
            owned_child(conn, principal.account_id, child_id)
            lock_learner(conn, child_id)
            owned_child(conn, principal.account_id, child_id)
            now = datetime.now(UTC)
            conn.execute(update(session).where(
                session.c.mode == "child", session.c.learner_id == child_id,
                session.c.family_id.is_not(None),
                session.c.device_id == device_id, session.c.revoked_at.is_(None),
            ).values(revoked_at=now))
            self._cancel_pairing(conn, child_id, now)

    @staticmethod
    def _cancel_pairing(conn, child_id, now):
        conn.execute(update(device_pairing).where(
            device_pairing.c.learner_id == child_id, device_pairing.c.consumed_at.is_(None)
        ).values(consumed_at=now))
