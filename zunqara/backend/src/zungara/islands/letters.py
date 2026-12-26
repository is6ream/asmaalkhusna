from uuid import uuid4

from zungara.application import Rejection, missing
from zungara.infrastructure.transactions import learning_guardian
from zungara.islands.db import must, one, query, rows
from zungara.islands.profiles import allowed, lesson, progress
from zungara.islands.voyage import start


def assign(conn, viewer, childId, message, dueDate):
    learning_guardian(conn, viewer.account_id, childId)
    current = lesson(conn)
    if 1 not in progress(conn, childId):
        raise Rejection(409, "lesson_credit_required", "Learn this name before assigning a review")
    sid = uuid4()
    created = one(
        conn,
        """INSERT INTO zungara.family_service_run
        (id,learner_id,activity_id,revision_id,kind,status,due_date,assigned_by,version)
        VALUES(:id,:child,:aid,:rev,'review','pending',:due,:author,1)
        ON CONFLICT DO NOTHING RETURNING id""",
        id=sid,
        child=childId,
        aid=current.activity_id,
        rev=current.revision_id,
        due=dueDate,
        author=viewer.account_id,
    )
    if not created:
        raise Rejection(409, "service_active", "An open review already exists")
    query(
        conn,
        """INSERT INTO zungara.family_letter(id,child_id,author_id,service_id,kind,message)
        VALUES(:id,:child,:author,:id,'review',:message)""",
        id=sid,
        child=childId,
        author=viewer.account_id,
        message=message,
    )
    return {"id": sid, "status": "pending", "version": 1, "reward": 10}


def mailbox(conn, child_id, *, letter=None, cursor=None, limit=30):
    cutoff = ""
    if cursor:
        must(conn, "SELECT id FROM zungara.family_letter WHERE id=:id AND child_id=:who", id=cursor, who=child_id)
        cutoff = " AND (l.sent_at,l.id)<(SELECT sent_at,id FROM zungara.family_letter WHERE id=:cursor)"
    if letter:
        cutoff += " AND l.id=:letter"
    result = rows(
        conn,
        """SELECT l.id,l.kind,l.message,l.sent_at AS "sentAt", l.read_at AS "readAt",
        l.thanked_at AS "thankedAt", s.status,s.version,s.due_date AS "dueDate",
        coalesce((SELECT f.sender_name FROM zungara.family_link_request f WHERE f.learner_id=l.child_id
          AND f.requester_id=l.author_id AND f.status='accepted' LIMIT 1),
          (SELECT g.relation FROM zungara.guardian_access g WHERE g.child_id=l.child_id
          AND g.adult_id=l.author_id AND g.state='active'),a.display_name) AS author,
        coalesce(e.amount,0) AS coins, e.id AS "entryId", v.state->'proofs' AS proofs
        FROM zungara.family_letter l JOIN zungara.learner a ON a.adult_account_id=l.author_id
        LEFT JOIN zungara.family_service_run s ON l.service_id=s.id
        LEFT JOIN zungara.voyage v ON v.attempt_id=s.source_attempt_id
        LEFT JOIN zungara.wallet_entry e ON e.learner_id=l.child_id AND e.source=CAST(l.id AS text)
          AND e.reason=CASE WHEN l.kind='review' THEN 'assignment' ELSE 'praise' END
        WHERE l.child_id=:child"""
        + cutoff
        + " ORDER BY l.sent_at DESC,l.id DESC LIMIT :n",
        child=child_id,
        n=limit + 1,
        cursor=cursor,
        letter=letter,
    )
    return {
        "items": [dict(r) | {"reward": 10, "nameCode": "ar-rahman"} for r in result[:limit]],
        "nextCursor": result[limit - 1].id if len(result) > limit else None,
    }


def letters(conn, viewer, cursor, limit):
    return mailbox(conn, viewer.learner_id, cursor=cursor, limit=limit)


def mark(conn, viewer, letterId):
    return must(
        conn,
        """UPDATE zungara.family_letter SET read_at=coalesce(read_at,clock_timestamp())
        WHERE id=:id AND child_id=:child RETURNING id,read_at AS "readAt" """,
        id=letterId,
        child=viewer.learner_id,
    )


def open_review(conn, viewer, letterId):
    allowed(conn, viewer)
    item = must(
        conn,
        """SELECT * FROM zungara.family_letter WHERE id=:id AND child_id=:who AND kind='review'""",
        id=letterId,
        who=viewer.learner_id,
    )
    learning_guardian(conn, item.author_id, viewer.learner_id)
    live = one(
        conn,
        """UPDATE zungara.family_service_run SET status='active',
          started_at=coalesce(started_at,clock_timestamp()),
          version=version+(CASE WHEN status='pending' THEN 1 ELSE 0 END)
          WHERE id=:id AND learner_id=:child AND status IN ('pending','active') RETURNING id""",
        id=item.service_id,
        child=viewer.learner_id,
    )
    if not live:
        raise Rejection(409, "assignment_closed", "Review is no longer active")
    mark(conn, viewer, letterId)
    return start(conn, viewer, 1, "review", item.service_id)


def diary(conn, viewer, childId, cursor, limit):
    learning_guardian(conn, viewer.account_id, childId)
    last = one(
        conn,
        """SELECT l.title,a.finished_at AS "completedAt",v.state->'proofs' AS proofs
        FROM zungara.attempt a JOIN zungara.release_lesson l ON l.revision_id=a.revision_id
        LEFT JOIN zungara.voyage v ON v.attempt_id=a.id
        WHERE a.learner_id=:who AND a.state='completed' AND l.code='ar-rahman'
        ORDER BY a.finished_at DESC LIMIT 1""",
        who=childId,
    )
    return mailbox(conn, childId, cursor=cursor, limit=limit) | {"lastSession": last, "learnerId": childId}


def result(conn, viewer, childId, letterId):
    learning_guardian(conn, viewer.account_id, childId)
    items = mailbox(conn, childId, letter=letterId)["items"]
    if not items:
        raise missing()
    return items[0]


def cancel(conn, viewer, childId, letterId, expectedVersion):
    learning_guardian(conn, viewer.account_id, childId)
    row = one(
        conn,
        """UPDATE zungara.family_service_run SET status='cancelled',version=version+1
        WHERE id=:id AND learner_id=:who AND assigned_by=:adult AND version=:v
        AND status IN ('pending','active') AND kind='review'
        AND EXISTS(SELECT 1 FROM zungara.family_letter WHERE service_id=:id AND child_id=:who AND author_id=:adult)
        RETURNING status,version""",
        id=letterId,
        who=childId,
        adult=viewer.account_id,
        v=expectedVersion,
    )
    if not row:
        raise Rejection(409, "assignment_closed", "Refresh assignments")
    return row


OPERATIONS = {
    "letterAssign": assign,
    "letters": letters,
    "mark": mark,
    "openReview": open_review,
    "diary": diary,
    "letterResult": result,
    "cancelLetter": cancel,
}
