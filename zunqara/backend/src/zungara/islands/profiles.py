from dataclasses import replace
from hashlib import sha256
from secrets import token_urlsafe
from uuid import uuid4

from zungara.application import Rejection
from zungara.family.infrastructure.learning_store import child_plan
from zungara.infrastructure.transactions import owned_child
from zungara.islands.db import check_version, must, one, query, rows
from zungara.islands.publication import available
from zungara.islands.rollout import enabled

CHAPTERS = (
    "Сады в облаках",
    "Хрустальные горы",
    "Тёплые пески",
    "Цветущая долина",
    "Тихие воды",
    "Звёздная пристань",
    "Лес чудес",
    "Золотой берег",
    "Северное сияние",
    None,
    "Вершины света",
)


def allowed(conn, viewer):
    course = child_plan(conn, replace(viewer, names_only=True))["activeCourse"]
    if not course or course["code"] != "names":
        raise Rejection(403, "book_unavailable", "Book of Names is not available")


def lesson(conn):
    return must(
        conn,
        """SELECT l.* FROM zungara.release_lesson l
        JOIN zungara.course c ON c.release_id=l.release_id
        WHERE c.code='names' AND l.code='ar-rahman' AND l.ordinal=1""",
    )


def progress(conn, learner):
    return {
        r.ordinal
        for r in rows(
            conn,
            """SELECT l.ordinal FROM zungara.course_completion cc
        JOIN zungara.release_lesson l ON l.activity_id=cc.activity_id
        JOIN zungara.course c ON c.release_id=l.release_id
        WHERE cc.learner_id=:who AND c.code='names'""",
            who=learner,
        )
    }


def map_view(conn, viewer, chapter):
    allowed(conn, viewer)
    current = lesson(conn)
    published = available(conn)
    done = progress(conn, viewer.learner_id)
    nodes = []
    for n in range(9 * (chapter - 1) + 1, 9 * chapter + 1):
        node = {"ordinal": n, "status": "locked", "reason": "unpublished"}
        if n == 1 and (published or 1 in done):
            node = {
                "ordinal": n,
                "status": "completed" if n in done else "available",
                "nameCode": current.code,
                "title": current.title,
                "activityId": current.activity_id,
                "playable": published,
            }
        nodes.append(node)
    from zungara.islands.energy import snapshot
    from zungara.islands.social import markers

    return {
        "markers": markers(conn, viewer, chapter) if enabled("friends") else [],
        "energy": snapshot(conn, viewer),
        "total": 99,
        "completed": len(done),
        "chapter": chapter,
        "current": 1,
        "available": int(published),
        "nodes": nodes,
        "chapters": [
            {
                "number": i,
                "title": title or f"Глава {i}",
                "first": 9 * i - 8,
                "last": 9 * i,
                "completed": sum(9 * i - 8 <= k <= 9 * i for k in done),
            }
            for i, title in enumerate(CHAPTERS, 1)
        ],
    }


def preferences(conn, viewer):
    return learner_preferences(conn, viewer.learner_id)


def learner_preferences(conn, learner_id):
    row = must(
        conn,
        """SELECT p.*, l.names_people_allowed AS permitted FROM zungara.learner l
        LEFT JOIN zungara.island_preferences p ON p.learner_id=l.id WHERE l.id=:who""",
        who=learner_id,
    )
    return {
        "version": row.version or 0,
        "people": row.people is not False,
        "peopleVisible": row.permitted and row.people is not False,
        "sound": row.sound is not False,
        "downloads": row.downloads is not False,
        "avatars": row.avatars is not False,
        "timeZone": row.zone or "UTC",
        "theme": "islands",
    }


def save_preferences(conn, viewer, body):
    before = preferences(conn, viewer)
    check_version(before["version"], body["expectedVersion"])
    query(
        conn,
        """INSERT INTO zungara.island_preferences(learner_id,people,sound,downloads,avatars,zone)
        VALUES(:who,:people,:sound,:downloads,:avatars,:timeZone)
        ON CONFLICT(learner_id) DO UPDATE SET people=:people,sound=:sound,downloads=:downloads,
        avatars=:avatars,zone=:timeZone,version=island_preferences.version+1""",
        **(before | body),
        who=viewer.learner_id,
    )
    return preferences(conn, viewer)


def invite(conn, viewer, childId, relation):
    fid = owned_child(conn, viewer.account_id, childId)
    query(
        conn,
        """UPDATE zungara.guardian_access SET state='revoked' WHERE child_id=:who
        AND state IN ('issued','requested') AND expires_at<=now()""",
        who=childId,
    )
    token = token_urlsafe(24)
    row = one(
        conn,
        """INSERT INTO zungara.guardian_access
        (id, family_id,child_id,issuer_id,relation,digest,expires_at,state)
        VALUES(:id,:fid,:who,:actor,:relation,:digest,now()+interval '1 day','issued')
        ON CONFLICT DO NOTHING RETURNING id,expires_at""",
        id=uuid4(),
        fid=fid,
        who=childId,
        actor=viewer.account_id,
        relation=relation,
        digest=sha256(token.encode()).hexdigest(),
    )
    if not row:
        raise Rejection(409, "guardian_exists", "Another guardian or invitation already exists")
    return {"id": row.id, "code": token, "expiresAt": row.expires_at}


def claim(conn, viewer, code):
    return dict(
        must(
            conn,
            """UPDATE zungara.guardian_access g SET adult_id=:adult,state='requested'
        WHERE digest=:digest AND expires_at>now() AND state='issued' AND issuer_id<>:adult
        AND NOT EXISTS(SELECT 1 FROM zungara.membership m WHERE m.family_id=g.family_id
            AND m.account_id=:adult AND m.revoked_at IS NULL)
        RETURNING id,state""",
            adult=viewer.account_id,
            digest=sha256(code.encode()).hexdigest(),
        )
    )


def decide(conn, viewer, invitationId, accept):
    return dict(
        must(
            conn,
            """UPDATE zungara.guardian_access g SET state=:state
        WHERE id=:id AND child_id=:who AND state='requested' AND expires_at>now()
        AND EXISTS(SELECT 1 FROM zungara.membership m WHERE m.family_id=g.family_id
           AND m.account_id=g.issuer_id AND m.revoked_at IS NULL)
        RETURNING id,state""",
            id=invitationId,
            who=viewer.learner_id,
            state="active" if accept else "revoked",
        )
    )


def revoke(conn, viewer, childId):
    owned_child(conn, viewer.account_id, childId)
    query(
        conn,
        """UPDATE zungara.family_service_run s SET status='cancelled',version=version+1
        FROM zungara.guardian_access g WHERE g.child_id=:id AND s.learner_id=g.child_id
        AND s.assigned_by=g.adult_id AND g.state='active' AND s.status IN ('pending','active')
        AND EXISTS(SELECT 1 FROM zungara.family_letter l WHERE l.service_id=s.id)""",
        id=childId,
    )
    query(
        conn,
        "UPDATE zungara.guardian_access SET state='revoked' WHERE child_id=:id AND state<>'revoked'",
        id=childId,
    )
    return {"revoked": True}


def relatives(conn, viewer):
    if viewer.mode == "adult":
        return rows(
            conn,
            """SELECT l.id,l.display_name AS name FROM zungara.learner l
            JOIN zungara.guardian_access g ON g.child_id=l.id
            JOIN zungara.membership m ON m.family_id=g.family_id AND m.account_id=g.issuer_id
            WHERE g.adult_id=:actor AND g.state='active' AND m.revoked_at IS NULL
            UNION SELECT l.id,l.display_name AS name FROM zungara.learner l
            JOIN zungara.membership m ON m.family_id=l.family_id
            WHERE m.account_id=:actor AND m.revoked_at IS NULL ORDER BY name,id""",
            actor=viewer.account_id,
        )
    return rows(
        conn,
        """SELECT a.id, a.display_name AS name, 'active' AS state,
        coalesce((SELECT f.sender_name FROM zungara.family_link_request f WHERE f.learner_id=l.id
           AND f.requester_id=m.account_id AND f.status='accepted' LIMIT 1),'Родитель') AS relation
        FROM zungara.learner l JOIN zungara.membership m ON m.family_id=l.family_id
        JOIN zungara.learner a ON a.adult_account_id=m.account_id
        WHERE l.id=:who AND m.revoked_at IS NULL
        UNION ALL SELECT CASE WHEN g.state='active' THEN a.id ELSE g.id END, a.display_name,g.state,g.relation
        FROM zungara.guardian_access g JOIN zungara.learner a ON a.adult_account_id=g.adult_id
        JOIN zungara.membership m ON m.family_id=g.family_id AND m.account_id=g.issuer_id
        WHERE g.child_id=:who AND m.revoked_at IS NULL AND (g.state='active'
          OR (g.state='requested' AND g.expires_at>now()))""",
        who=viewer.learner_id,
    )


OPERATIONS = {
    "map": map_view,
    "preferences": preferences,
    "savePreferences": save_preferences,
    "relatives": relatives,
    "invite": invite,
    "claim": claim,
    "decide": decide,
    "revoke": revoke,
}
