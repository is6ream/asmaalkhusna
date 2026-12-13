from uuid import UUID, uuid4

from sqlalchemy import func, insert, select, update
from sqlalchemy.dialects.postgresql import insert as upsert

from zungara.application import Rejection, check_mode, missing
from zungara.family.infrastructure.learning_models import course, release_lesson, selection
from zungara.family.infrastructure.models import Family, Learner
from zungara.identity.infrastructure.models import membership
from zungara.infrastructure.transactions import command, lock_learner, owned_child, require_family, require_live_session


def course_payload(row):
    return dict(courseId=str(row.id), code=row.code, title=row.title, releaseId=str(row.release_id),
                track="child", unitCount=row.unit_count, firstLessonTitle=row.first_lesson_title)


def course_rows():
    lessons = release_lesson.c.release_id == course.c.release_id
    count = select(func.count()).where(lessons).scalar_subquery()
    first = (
        select(release_lesson.c.title).where(lessons).order_by(release_lesson.c.ordinal).limit(1).scalar_subquery()
    )
    return select(course, count.label("unit_count"), first.label("first_lesson_title"))


def lesson_rows(conn, release_id):
    return [dict(activityId=str(r.activity_id), revisionId=str(r.revision_id),
                 code=r.code, title=r.title, ordinal=r.ordinal)
            for r in conn.execute(select(release_lesson).where(release_lesson.c.release_id == release_id)
                                  .order_by(release_lesson.c.ordinal))]


def plan(conn, learner_id, *, names_only=False):
    record = None
    if not names_only:
        record = conn.execute(select(selection.c.course_id, selection.c.version, selection.c.chosen_by_child)
                              .where(selection.c.learner_id == learner_id)).one_or_none()
    criterion = course.c.id == record.course_id if record else course.c.code == "names"
    active = conn.execute(course_rows().where(criterion)).one_or_none()
    source = "default"
    if record:
        source = "child" if record.chosen_by_child else "parent"
    return dict(
        learnerId=str(learner_id), version=record.version if record else 0,
        selection=source if active else "none",
        activeCourse=course_payload(active) if active else None,
    )


def child_plan(conn, principal):
    current = plan(conn, principal.learner_id)
    active = current["activeCourse"]
    if not principal.names_only or (active and active["code"] == "names"):
        return current
    if current["selection"] == "parent" and not conn.scalar(
        select(Learner.book_of_names_allowed).where(Learner.id == principal.learner_id)
    ):
        return {**current, "activeCourse": None}
    return plan(conn, principal.learner_id, names_only=True)


def change_plan(conn, learner_id, account_id, course_id, version, *, by_child):
    current = plan(conn, learner_id)
    if by_child and current["selection"] == "parent":
        raise Rejection(409, "parent_course_selected", "A parent selected this learner's course")
    if version != current["version"]:
        raise Rejection(409, "version_conflict", "Learning plan changed", current_version=current["version"])
    if conn.scalar(select(course.c.id).where(course.c.id == course_id)) is None:
        raise missing()
    values = dict(course_id=course_id, changed_by=account_id, version=version + 1,
                  changed_at=func.now(), chosen_by_child=by_child)
    conn.execute(upsert(selection).values(learner_id=learner_id, **values)
                 .on_conflict_do_update(index_elements=[selection.c.learner_id], set_=values))
    return plan(conn, learner_id)


class PostgresFamilyLearning:
    def __init__(self, engine):
        self.engine = engine

    def families(self, principal):
        check_mode(principal, "adult")
        with self.engine.connect() as conn:
            return [dict(id=str(row.id), timeZone=row.time_zone) for row in conn.execute(
                select(Family.id, Family.time_zone)
                .join(membership, membership.c.family_id == Family.id)
                .where(membership.c.account_id == principal.account_id, membership.c.revoked_at.is_(None))
                .order_by(Family.created_at, Family.id)
            )]

    def create_family(self, principal, time_zone, key):
        check_mode(principal, "adult")
        with self.engine.begin() as conn:
            def create():
                family_id = uuid4()
                conn.execute(insert(Family).values(id=family_id, time_zone=time_zone))
                conn.execute(insert(membership).values(family_id=family_id, account_id=principal.account_id))
                return dict(id=str(family_id), timeZone=time_zone)
            return command(conn, principal, "family.create", key, {"timeZone": time_zone}, create)

    def children(self, principal, family_id):
        check_mode(principal, "adult")
        with self.engine.connect() as conn:
            require_family(conn, principal.account_id, family_id)
            return [dict(id=str(row.id), familyId=str(family_id), displayName=row.display_name,
                         namesTheme=row.names_theme, namesPeopleAllowed=row.names_people_allowed,
                         bookOfNamesAllowed=row.book_of_names_allowed,
                         ageBand=row.age_band, avatarKey=row.avatar_key, canPair=row.child_account_id is None)
                    for row in conn.execute(select(Learner.id, Learner.display_name, Learner.age_band, Learner.avatar_key,
                                                   Learner.child_account_id, Learner.names_theme,
                                                   Learner.names_people_allowed, Learner.book_of_names_allowed)
                                            .where(Learner.family_id == family_id).order_by(Learner.created_at, Learner.id))]

    def add_child(self, principal, family_id, profile, key):
        check_mode(principal, "adult")
        with self.engine.begin() as conn:
            require_family(conn, principal.account_id, family_id)
            data = dict(familyId=str(family_id), **profile)

            def create():
                learner_id = uuid4()
                conn.execute(insert(Learner).values(id=learner_id, family_id=family_id, share_id=uuid4(),
                    display_name=profile["displayName"], age_band=profile["ageBand"], avatar_key=profile["avatarKey"]))
                return dict(id=str(learner_id), **data)

            return command(conn, principal, "family.child", key, data, create)

    def edit_child(self, principal, child_id, profile, key):
        check_mode(principal, "adult")
        with self.engine.begin() as conn:
            owned_child(conn, principal.account_id, child_id)
            lock_learner(conn, child_id)
            family_id = owned_child(conn, principal.account_id, child_id)

            def edit():
                conn.execute(update(Learner).where(Learner.id == child_id).values(
                    display_name=profile["displayName"], age_band=profile["ageBand"], avatar_key=profile["avatarKey"],
                ))
                independent, theme, people_allowed, book_allowed = conn.execute(select(
                    Learner.child_account_id, Learner.names_theme, Learner.names_people_allowed,
                    Learner.book_of_names_allowed,
                ).where(Learner.id == child_id)).one()
                return dict(id=str(child_id), familyId=str(family_id), canPair=independent is None,
                            namesTheme=theme, namesPeopleAllowed=people_allowed, bookOfNamesAllowed=book_allowed, **profile)

            return command(conn, principal, "family.edit_child", key, dict(childId=str(child_id), **profile), edit)

    def courses(self, principal):
        with self.engine.connect().execution_options(isolation_level="REPEATABLE READ") as conn:
            if principal.mode == "child":
                current = child_plan(conn, principal)
                if principal.names_only or current["selection"] == "parent":
                    return [current["activeCourse"]] if current["activeCourse"] else []
            return [course_payload(row) for row in conn.execute(course_rows().order_by(course.c.code.desc()))]

    def lessons(self, principal, release_id):
        with self.engine.connect().execution_options(isolation_level="REPEATABLE READ") as conn:
            if principal.mode == "child":
                active = child_plan(conn, principal)["activeCourse"]
                if not active or active["releaseId"] != str(release_id):
                    raise missing()
            elif conn.scalar(select(course.c.id).where(course.c.release_id == release_id)) is None:
                raise missing()
            return lesson_rows(conn, release_id)

    def read_plan(self, principal, child_id):
        check_mode(principal, "adult")
        with self.engine.connect().execution_options(isolation_level="REPEATABLE READ") as conn:
            owned_child(conn, principal.account_id, child_id)
            return plan(conn, child_id)

    def select_course(self, principal, child_id, course_id, version, key):
        check_mode(principal, "adult")
        with self.engine.begin() as conn:
            owned_child(conn, principal.account_id, child_id)
            lock_learner(conn, child_id)
            owned_child(conn, principal.account_id, child_id)

            return command(conn, principal, "child.course", key,
                           dict(childId=str(child_id), courseId=str(course_id), expectedVersion=version),
                           lambda: change_plan(conn, child_id, principal.account_id, course_id, version, by_child=False))

    def select_own_course(self, principal, course_id, version, key):
        check_mode(principal, "child")
        if principal.names_only:
            raise Rejection(409, "fixed_course", "The Book of Names has a fixed course")
        learner_id = principal.learner_id
        with self.engine.begin() as conn:
            lock_learner(conn, learner_id)
            require_live_session(conn, principal)
            return command(conn, principal, "child.own_course", key,
                           dict(learnerId=str(learner_id), courseId=str(course_id), expectedVersion=version),
                           lambda: change_plan(conn, learner_id, principal.account_id, course_id, version, by_child=True))
