"""Check a fresh database and retain a marker across real container recreation."""

import argparse
from datetime import UTC, datetime
from uuid import UUID, uuid5

from sqlalchemy import func, insert, select, text

from zungara.family.infrastructure.learning_models import course, release_lesson, selection
from zungara.learning.infrastructure.models import attempt, completion
from zungara.family.infrastructure.models import Family, Learner
from zungara.identity.infrastructure.models import account, membership
from zungara.infrastructure.postgres import DatabaseRole, database


def probe(phase, family_id, learner_id):
    attempt_id = uuid5(learner_id, "previous-schema-attempt")
    engine = database(DatabaseRole.APP)
    try:
        with engine.begin() as conn:
            if phase == "seed":
                assert conn.scalar(select(func.count()).select_from(Family)) == 0
                assert conn.scalar(select(func.count()).select_from(Learner)) == 0
                conn.execute(insert(Family).values(id=family_id, time_zone="Asia/Yekaterinburg"))
                conn.execute(
                    insert(Learner).values(
                        id=learner_id, family_id=family_id, display_name="Zungara persistence probe",
                        age_band="6-8", avatar_key="bird",
                    )
                )
                print("PASS: empty database; committed one family and one child")
            elif phase == "seed-learning":
                adult_id = conn.scalar(select(account.c.id).where(account.c.login == "zungara-parent-a@example.com"))
                course_id = conn.scalar(select(course.c.id).where(course.c.code == "letters"))
                conn.execute(insert(membership).values(family_id=family_id, account_id=adult_id))
                conn.execute(insert(selection).values(learner_id=learner_id, course_id=course_id,
                                                     changed_by=adult_id, version=1))
                print("PASS: committed B1 membership and selected course")
            elif phase == "seed-attempt":
                lesson = conn.execute(select(release_lesson.c.activity_id, release_lesson.c.revision_id)
                                      .where(release_lesson.c.code == "alif-ba")).one()
                finished_at = datetime(2026, 1, 1, tzinfo=UTC)
                conn.execute(insert(attempt).values(
                    id=attempt_id, learner_id=learner_id, activity_id=lesson.activity_id, revision_id=lesson.revision_id,
                    device_id=learner_id, state="completed", version=5, step_index=3,
                    started_at=finished_at, updated_at=finished_at, finished_at=finished_at,
                ))
                conn.execute(insert(completion).values(learner_id=learner_id, activity_id=lesson.activity_id,
                             attempt_id=attempt_id, award_key="letters.alif-ba", completed_at=finished_at))
                print("PASS: committed a lesson completion on the previous schema")
            elif phase == "seed-islands":
                first = conn.execute(select(release_lesson.c.activity_id, release_lesson.c.revision_id)
                                     .where(release_lesson.c.code == "ar-rahman")).one()
                previous_id = uuid5(learner_id, "legacy-rahman")
                conn.execute(insert(attempt).values(
                    id=previous_id, learner_id=learner_id, activity_id=first.activity_id, revision_id=first.revision_id,
                    device_id=learner_id, state="completed", version=8, step_index=6, finished_at=func.now()))
                conn.execute(insert(completion).values(learner_id=learner_id, activity_id=first.activity_id,
                             attempt_id=previous_id, award_key="names.ar-rahman.card", completed_at=func.now()))
                conn.execute(insert(attempt).values(
                    id=uuid5(learner_id, "open-legacy"), learner_id=learner_id, activity_id=first.activity_id,
                    revision_id=first.revision_id, device_id=learner_id, state="active", version=2, step_index=1))
            else:
                actual = conn.execute(
                    select(Family.time_zone, Learner.display_name, Learner.age_band, Learner.avatar_key)
                    .join(Learner)
                    .where(Family.id == family_id, Learner.id == learner_id)
                ).one()
                assert actual == ("Asia/Yekaterinburg", "Zungara persistence probe", "6-8", "bird")
                if phase == "check":
                    assert conn.scalar(select(func.count()).select_from(Family)) == 1
                    assert conn.scalar(select(func.count()).select_from(Learner).where(Learner.family_id.is_not(None))) == 1
                chosen = conn.execute(select(course.c.code, selection.c.version, account.c.login)
                    .join(selection, selection.c.course_id == course.c.id)
                    .join(account, account.c.id == selection.c.changed_by)
                    .join(membership, membership.c.account_id == account.c.id)
                    .where(selection.c.learner_id == learner_id, membership.c.family_id == family_id)).one()
                assert chosen == ("letters", 1, "zungara-parent-a@example.com")
                previous = conn.execute(select(attempt.c.state, completion.c.award_key, completion.c.completed_at)
                    .join(completion, completion.c.attempt_id == attempt.c.id)
                    .where(attempt.c.id == attempt_id, attempt.c.learner_id == learner_id)).one()
                assert previous == ("completed", "letters.alif-ba", datetime(2026, 1, 1, tzinfo=UTC))
                if phase == "check":
                    active = conn.execute(select(attempt.c.state, attempt.c.version, attempt.c.step_index)
                                          .where(attempt.c.id == uuid5(learner_id, "open-legacy"))).one()
                    assert active == ("active", 2, 1)
                    assert conn.execute(text("""SELECT i.balance, e.amount, e.source FROM zungara.island i
                        JOIN zungara.wallet_entry e USING (learner_id) WHERE learner_id=:child"""),
                        {"child": learner_id}).one() == (10, 10, "ar-rahman")
                print("PASS: same family, child, course and lesson completion")
    finally:
        engine.dispose()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("phase", choices=["seed", "seed-learning", "seed-attempt", "seed-islands", "check", "check-history"])
    parser.add_argument("family_id", type=UUID)
    parser.add_argument("learner_id", type=UUID)
    args = parser.parse_args()
    probe(args.phase, args.family_id, args.learner_id)
