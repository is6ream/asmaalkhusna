from datetime import timedelta
from uuid import uuid4

from zungara.application import Rejection, missing
from zungara.infrastructure.transactions import learning_guardian
from zungara.islands.content import INTRO
from zungara.islands.db import must, one, query, rows
from zungara.islands.economy import levels, reward
from zungara.islands.profiles import learner_preferences, progress, relatives
from zungara.learning.infrastructure.media import audio_reply

TEMPLATES = {
    "effort": "Я вижу твои старания. Горжусь тобой!",
    "together": "Мне так хорошо играть с тобой! Давай ещё раз завтра?",
}


def status(conn, viewer, childId):
    family = learning_guardian(conn, viewer.account_id, childId)
    day = must(
        conn,
        """SELECT (clock_timestamp() AT TIME ZONE time_zone)::date AS day
        FROM zungara.family WHERE id=:family""",
        family=family,
    ).day
    prior = one(
        conn,
        """SELECT p.letter_id,l.thanked_at FROM zungara.family_praise p
        JOIN zungara.family_letter l ON l.id=p.letter_id WHERE p.sender_id=:adult
        AND p.child_id=:child AND p.local_day=:day""",
        child=childId,
        adult=viewer.account_id,
        day=day,
    )
    return {
        "available": not prior,
        "day": day,
        "nextDay": day + timedelta(days=1) if prior else None,
        "letterId": prior.letter_id if prior else None,
        "thankedAt": prior.thanked_at if prior else None,
        "templates": TEMPLATES,
        "reward": 10,
    }


def praise(conn, viewer, childId, message, template, context):
    rule = status(conn, viewer, childId)
    if not rule["available"]:
        raise Rejection(409, "already_praised", "Praise already sent today")
    letter = uuid4()
    query(
        conn,
        """INSERT INTO zungara.family_letter(id,child_id,author_id,kind,message)
        VALUES(:id,:child,:actor,'praise',:message)""",
        id=letter,
        child=childId,
        actor=viewer.account_id,
        message=message or TEMPLATES[template],
    )
    query(
        conn,
        """INSERT INTO zungara.family_praise(letter_id,sender_id,child_id,local_day,context)
        VALUES(:id,:actor,:child,:day,:origin)""",
        id=letter,
        actor=viewer.account_id,
        child=childId,
        day=rule["day"],
        origin=context,
    )
    entry = reward(conn, childId, "praise", letter)
    return {"id": letter, "entryId": entry, "coins": 10, "nextDay": rule["day"] + timedelta(days=1)}


def thanks(conn, viewer, letterId):
    letter = must(
        conn,
        """SELECT author_id FROM zungara.family_letter WHERE id=:id AND child_id=:who
        AND kind='praise'""",
        id=letterId,
        who=viewer.learner_id,
    )
    learning_guardian(conn, letter.author_id, viewer.learner_id)
    return must(
        conn,
        """UPDATE zungara.family_letter SET read_at=coalesce(read_at,now()),
        thanked_at=coalesce(thanked_at,now()) WHERE id=:id RETURNING id,thanked_at AS "thankedAt" """,
        id=letterId,
    )


def visit(conn, viewer, ownerId):
    if viewer.mode == "adult":
        learning_guardian(conn, viewer.account_id, ownerId)
    elif not any(r.id == ownerId and r.state == "active" for r in relatives(conn, viewer)):
        raise missing()
    owner = must(conn, "SELECT display_name FROM zungara.learner WHERE id=:id", id=ownerId)
    return {"name": owner.display_name, "levels": levels(conn, ownerId), "readOnly": True}


def pair(conn, viewer, childId, first):
    learning_guardian(conn, viewer.account_id, childId)
    if 1 not in progress(conn, childId):
        raise Rejection(409, "lesson_credit_required", "Learn this name first")
    return {
        "first": first,
        "peopleVisible": learner_preferences(conn, childId)["peopleVisible"],
        "roles": ["child", "adult"] if first == "child" else ["adult", "child"],
        "cards": [{"name": INTRO, "pronunciation": audio_reply("rahman-name")}],
        "heartsCost": 0,
        "coins": 0,
    }


def today(conn, viewer):
    data = rows(
        conn,
        """SELECT e.reason,sum(e.amount) AS amount FROM zungara.wallet_entry e
        JOIN zungara.learner l ON l.id=e.learner_id LEFT JOIN zungara.family f ON f.id=l.family_id
        LEFT JOIN zungara.island_preferences p ON p.learner_id=l.id
        WHERE l.id=:who AND e.amount>0 AND (e.stamp AT TIME ZONE coalesce(f.time_zone,p.zone,'UTC'))::date
         = (now() AT TIME ZONE coalesce(f.time_zone,p.zone,'UTC'))::date GROUP BY e.reason""",
        who=viewer.learner_id,
    )
    amounts = {r.reason: int(r.amount) for r in data}
    return {"byReason": amounts, "earned": sum(amounts.values())}


OPERATIONS = {
    "praise": praise,
    "praiseStatus": status,
    "thanks": thanks,
    "visit": visit,
    "pair": pair,
    "today": today,
}
