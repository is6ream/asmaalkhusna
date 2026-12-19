"""A closed graph. Social IDs are unrelated to login, student IDs and family QR codes."""

from hashlib import sha256
from secrets import token_urlsafe
from uuid import uuid4

from zungara.application import missing
from zungara.infrastructure.transactions import owned_child
from zungara.islands.db import must, one, query, rows
from zungara.islands.economy import levels


def permission(conn, viewer, childId, enabled, nickname, sharedCourses):
    owned_child(conn, viewer.account_id, childId)
    query(
        conn,
        """INSERT INTO zungara.social_identity
        (learner_id,public_id,authorized_by,nickname,enabled,shared_courses)
        VALUES(:child,:id,:adult,:nickname,:enabled,:courses) ON CONFLICT(learner_id)
        DO UPDATE SET enabled=:enabled,nickname=:nickname,authorized_by=:adult,shared_courses=:courses""",
        child=childId,
        id=uuid4(),
        adult=viewer.account_id,
        nickname=nickname,
        enabled=enabled,
        courses=enabled and sharedCourses,
    )
    if not enabled:
        query(conn, "DELETE FROM zungara.friendship WHERE a=:child OR b=:child", child=childId)
        query(
            conn,
            """UPDATE zungara.friend_invite SET state='closed'
            WHERE (sender=:child OR requester=:child) AND state<>'closed'""",
            child=childId,
        )
    return {"enabled": enabled, "nickname": nickname, "sharedCourses": enabled and sharedCourses}


def identity(conn, who):
    return must(
        conn,
        """SELECT s.* FROM zungara.social_identity s JOIN zungara.learner l ON l.id=s.learner_id
        JOIN zungara.membership m ON m.family_id=l.family_id AND m.account_id=s.authorized_by
        WHERE s.learner_id=:id AND s.enabled AND m.revoked_at IS NULL""",
        id=who,
    )


def can_meet(conn, left, right):
    if left == right or one(
        conn,
        """SELECT 1 FROM zungara.friend_block
        WHERE (owner_id=:a AND blocked_id=:b) OR (owner_id=:b AND blocked_id=:a) LIMIT 1""",
        a=left,
        b=right,
    ):
        raise missing()
    return sorted((left, right))


def invite(conn, viewer):
    sender = identity(conn, viewer.learner_id)
    code = token_urlsafe(24)
    query(
        conn,
        """UPDATE zungara.friend_invite SET state='closed' WHERE sender=:who AND state='issued'""",
        who=sender.learner_id,
    )
    invite = must(
        conn,
        """INSERT INTO zungara.friend_invite(id,sender,digest,expires_at,state)
             VALUES(:id,:who,:digest,now()+interval '24 hours','issued') RETURNING id,expires_at""",
        id=uuid4(),
        who=sender.learner_id,
        digest=sha256(code.encode()).hexdigest(),
    )
    return {"code": code, "id": invite.id, "expiresAt": invite.expires_at}


def claim(conn, viewer, code):
    identity(conn, viewer.learner_id)
    row = must(
        conn,
        """UPDATE zungara.friend_invite SET requester=:who,state='requested'
        WHERE digest=:digest AND state='issued' AND expires_at>now() AND sender<>:who
        RETURNING sender,id""",
        who=viewer.learner_id,
        digest=sha256(code.encode()).hexdigest(),
    )
    identity(conn, row.sender)
    a, b = can_meet(conn, row.sender, viewer.learner_id)
    if one(conn, "SELECT 1 FROM zungara.friendship WHERE a=:a AND b=:b", a=a, b=b):
        raise missing()
    return {"id": row.id, "state": "requested"}


def decide(conn, viewer, invitationId, accept):
    who = viewer.learner_id
    identity(conn, who)
    row = must(
        conn,
        """UPDATE zungara.friend_invite SET state='closed'
        WHERE id=:id AND sender=:who AND state='requested' AND expires_at>now()
        RETURNING requester""",
        id=invitationId,
        who=who,
    )
    if accept:
        a, b = can_meet(conn, who, row.requester)
        identity(conn, row.requester)
        query(conn, "INSERT INTO zungara.friendship(a,b) VALUES(:a,:b) ON CONFLICT DO NOTHING", a=a, b=b)
    return {"accepted": accept}


def detach(conn, viewer, publicId, block):
    who = viewer.learner_id
    peer = friend(conn, who, publicId)
    a, b = sorted((who, peer.learner_id))
    query(
        conn,
        """UPDATE zungara.friend_invite SET state='closed' WHERE state='requested'
        AND ((sender=:a AND requester=:b) OR (sender=:b AND requester=:a))""",
        a=a,
        b=b,
    )
    query(conn, "DELETE FROM zungara.friendship WHERE a=:a AND b=:b", a=a, b=b)
    if block:
        query(
            conn, "INSERT INTO zungara.friend_block VALUES(:a,:b) ON CONFLICT DO NOTHING", a=who, b=peer.learner_id
        )
    return {"removed": True, "blocked": block}


NETWORK = """
    SELECT s.learner_id,s.public_id,s.nickname,s.shared_courses,l.avatar_key,f.since,
           (SELECT count(DISTINCT r.code) FROM zungara.course_completion cc
             JOIN zungara.release_lesson r ON r.activity_id=cc.activity_id
             JOIN zungara.course c ON c.release_id=r.release_id
             WHERE cc.learner_id=s.learner_id AND c.code='names') AS completed
    FROM zungara.social_identity s JOIN zungara.learner l ON l.id=s.learner_id
    JOIN zungara.membership m ON m.account_id=s.authorized_by AND m.family_id=l.family_id
    LEFT JOIN zungara.friendship f ON (f.a=:who AND f.b=l.id) OR (f.b=:who AND f.a=l.id)
    WHERE m.revoked_at IS NULL AND s.enabled AND (l.id=:who OR f.a IS NOT NULL)
    AND NOT EXISTS(SELECT 1 FROM zungara.friend_block b WHERE
        (b.owner_id=:who AND b.blocked_id=l.id) OR (b.blocked_id=:who AND b.owner_id=l.id))
"""


def friend(conn, who, public_id):
    identity(conn, who)
    return must(conn, NETWORK + " AND s.public_id=:peer AND l.id<>:who", who=who, peer=public_id)


def summary(row):
    return {
        "id": row.public_id,
        "nickname": row.nickname,
        "avatar": row.avatar_key,
        "completed": row.completed,
        "current": max(1, row.completed),
    }


def leaderboard(conn, viewer):
    who = viewer.learner_id
    identity(conn, who)
    ranked = rows(
        conn,
        """SELECT *,dense_rank() OVER(ORDER BY completed DESC) AS rank
        FROM ("""
        + NETWORK
        + """) circle ORDER BY rank,public_id""",
        who=who,
    )
    return [summary(r) | {"rank": r.rank, "me": r.learner_id == who} for r in ranked]


def markers(conn, viewer, chapter):
    who = viewer.learner_id
    if not one(
        conn,
        """SELECT 1 FROM zungara.social_identity s JOIN zungara.learner l ON l.id=s.learner_id
        JOIN zungara.membership m ON m.account_id=s.authorized_by AND m.family_id=l.family_id
        LEFT JOIN zungara.island_preferences p ON p.learner_id=s.learner_id
        WHERE s.learner_id=:who AND s.enabled AND m.revoked_at IS NULL AND coalesce(p.avatars,true)""",
        who=who,
    ):
        return []
    return [
        summary(r)
        for r in rows(conn, NETWORK + " AND l.id<>:who", who=who)
        if (chapter - 1) * 9 < max(1, r.completed) <= chapter * 9
    ]


def friends(conn, viewer):
    who = viewer.learner_id
    invites = rows(
        conn,
        """SELECT i.id,s.nickname FROM zungara.friend_invite i
        JOIN zungara.social_identity s ON s.learner_id=i.requester
        WHERE i.sender=:who AND i.state='requested' AND i.expires_at>now() AND s.enabled""",
        who=who,
    )
    entries = [r for r in leaderboard(conn, viewer) if not r["me"]]
    return {"items": entries, "invitations": invites}


def profile(conn, viewer, publicId):
    peer = friend(conn, viewer.learner_id, publicId)
    courses = rows(
        conn,
        """SELECT c.code,c.title,count(DISTINCT done.activity_id) AS completed,
        CASE WHEN c.code='names' THEN 99 ELSE count(DISTINCT l.activity_id) END AS total
        FROM zungara.course c JOIN zungara.release_lesson l ON c.release_id=l.release_id
        LEFT JOIN zungara.course_completion done ON done.learner_id=:peer AND done.activity_id=l.activity_id
        WHERE c.code='names' OR (:extended AND EXISTS (SELECT 1 FROM zungara.course_completion cx
          JOIN zungara.release_lesson lx ON lx.activity_id=cx.activity_id
          WHERE cx.learner_id=:peer AND lx.release_id=c.release_id)) GROUP BY c.code,c.title ORDER BY c.code""",
        peer=peer.learner_id,
        extended=peer.shared_courses,
    )
    return summary(peer) | {"courses": courses, "levels": levels(conn, peer.learner_id), "readOnly": True}


def feed(conn, viewer):
    identity(conn, viewer.learner_id)
    return rows(
        conn,
        """SELECT p.public_id AS id,p.nickname,
         CASE WHEN e.reason='lesson' THEN 'lesson' ELSE 'upgrade' END AS event,
         split_part(e.source,'/',1) AS object FROM ("""
        + NETWORK
        + """) p
         JOIN zungara.wallet_entry e ON e.learner_id=p.learner_id AND e.stamp>=p.since
         WHERE p.learner_id<>:who AND e.reason IN ('lesson','manual','auto')
         ORDER BY e.stamp DESC,e.id DESC LIMIT 30""",
        who=viewer.learner_id,
    )


OPERATIONS = {
    "socialPermission": permission,
    "friendInvite": invite,
    "friendClaim": claim,
    "friendDecide": decide,
    "friendDetach": detach,
    "friendProfile": profile,
    "friends": friends,
    "feed": feed,
    "leaderboard": leaderboard,
}
