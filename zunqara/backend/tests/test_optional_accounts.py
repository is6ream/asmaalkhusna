from uuid import uuid4

from test_learning_entry import call, login, pytestmark
from test_lesson_attempts import device, parallel, respond, start


PASSWORD = "a temporary password for the browser test"
ACCOUNT = "/me/account"
INBOX = "/me/family-link-requests"


def guest(mode):
    session = call("POST", "/sessions/guest", {"mode": mode, "deviceId": str(uuid4())}, expected=201)
    return session["accessToken"], session["learnerId"]


def credentials():
    return {"login": f"account-{uuid4().hex}@example.com", "password": PASSWORD}


def child_login(details, expected=200):
    return call("POST", "/sessions/child/account", details | {"deviceId": str(uuid4())}, expected=expected)


def family(parent):
    return call("POST", "/families", {"timeZone": "UTC"}, parent, uuid4(), 201)["id"]


def sender(family_id):
    return f"/families/{family_id}/link-requests"


def request(parent, family_id, public_id, sender_name="Мама"):
    return call("POST", sender(family_id), {"publicId": public_id, "senderName": sender_name}, parent, expected=202)


def test_guest_adult_can_read_and_register_in_place():
    adult, learner = guest("adult")
    another, _ = guest("adult")
    assert call("GET", ACCOUNT, token=adult)["registered"] is False
    names = "/me/adult/names/ar-rahman"
    first = call("GET", names, token=adult)
    revision = names + "/revisions/" + first["revisionId"]
    call("PUT", revision + "/sections/lesson/read", token=adult)
    details = credentials()
    registered = call("PUT", ACCOUNT, details, adult)
    assert registered["learnerId"] == learner and registered["registered"]
    assert call("PUT", ACCOUNT, details, adult) == registered
    assert call("PUT", ACCOUNT, details, another, expected=409)["code"] == "email_in_use"
    assert call("PUT", ACCOUNT, credentials(), adult, expected=409)["code"] == "already_registered"
    assert child_login(details, expected=401)["code"] == "unauthorized"
    signed_in = login(details["login"].upper(), details["password"])
    assert signed_in["learnerId"] == learner
    assert call("GET", revision, token=signed_in["accessToken"])["readCount"] == 1


def test_link_needs_child_consent_and_preserves_progress():
    parent, _ = guest("adult")
    other_parent, _ = guest("adult")
    child, learner = guest("child")
    sibling, _ = guest("child")
    main_family = family(parent)
    other_family = family(other_parent)
    report = f"/children/{learner}/reports/week"
    assert request(parent, main_family, str(uuid4())) is None
    assert call("GET", sender(main_family), token=parent) == []
    assert call("GET", sender(main_family), token=other_parent, expected=404)["code"] == "not_found"

    profile = call("PUT", "/me/child-profile", {"displayName": "Алия", "ageBand": "3-5", "avatarKey": "flower"}, child)
    assert profile["publicId"] != learner and not profile["registered"] and not profile["linked"]
    course = next(item for item in call("GET", "/catalog/courses", token=child) if item["code"] == "names")
    lesson, = call("GET", f"/catalog/releases/{course['releaseId']}/lessons", token=child)
    run = start(child, lesson)
    for choice in ("rain", "apple", "hug", "cat", "bed", "sun"):
        run = respond(child, run, choice)["attempt"]
    assert call("POST", f"/me/attempts/{run['id']}/complete", {"expectedVersion": run["version"]},
                child, uuid4())["firstCredit"]

    assert request(parent, main_family, profile["publicId"]) is None
    request(parent, main_family, profile["publicId"])
    request(other_parent, other_family, profile["publicId"], "Папа")
    outgoing, = call("GET", sender(main_family), token=parent)
    assert set(outgoing) == {"id", "publicId", "status", "expiresAt"} and outgoing["status"] == "pending"
    assert call("GET", f"/families/{main_family}/children", token=parent) == []
    assert call("GET", report, token=parent, expected=404)["code"] == "not_found"
    assert call("GET", INBOX, token=sibling) == []
    assert call("PUT", INBOX + "/" + outgoing["id"], {"accept": True}, sibling, expected=404)["code"] == "not_found"
    incoming = {item["senderName"]: item for item in call("GET", INBOX, token=child)}
    assert incoming["Мама"]["id"] == outgoing["id"]
    decisions = parallel(*[lambda: call("PUT", INBOX + "/" + outgoing["id"], {"accept": True}, child, expected=204)] * 2)
    assert decisions == [None, None]
    assert call("PUT", INBOX + "/" + incoming["Папа"]["id"], {"accept": True}, child, expected=409)["code"] == "link_closed"
    assert call("GET", INBOX, token=child) == []
    assert call("GET", ACCOUNT, token=child)["linked"]
    assert call("GET", report, token=other_parent, expected=404)["code"] == "not_found"
    [connected] = call("GET", f"/families/{main_family}/children", token=parent)
    assert connected["id"] == learner and not connected["canPair"]
    assert call("POST", f"/children/{learner}/pairings", token=parent, expected=409)["code"] == "independent_child"
    row, = call("GET", report, token=parent)["items"]
    assert row["source"] == "self" and len(row["answers"]) == 6
    assert call("GET", sender(main_family), token=parent)[0]["status"] == "accepted"
    saved = credentials()
    assert call("PUT", ACCOUNT, saved, child)["learnerId"] == learner
    assert login(saved["login"], saved["password"], expected=401)["code"] == "unauthorized"
    fresh = child_login(saved)
    assert fresh["learnerId"] == learner
    assert call("GET", "/me/learning-entry", token=fresh["accessToken"])["progress"]["completedCount"] == 1


def test_child_can_choose_a_course_until_a_parent_sets_their_learning_plan():
    parent, _ = guest("adult")
    child, learner = guest("child")
    sibling, _ = guest("child")
    courses = {item["code"]: item for item in call("GET", "/catalog/courses", token=child)}
    assert set(courses) == {"names", "letters"}
    assert courses["names"]["firstLessonTitle"] == "Ар-Рахман"
    assert courses["letters"]["firstLessonTitle"] == "Алиф и ба"
    assert call("GET", "/me/learning-entry", token=child)["plan"]["selection"] == "default"
    path = "/me/learning-plan"
    choice = {"courseId": courses["letters"]["courseId"], "expectedVersion": 0}
    assert call("PUT", path, choice | {"courseId": str(uuid4())}, child, uuid4(), 404)["code"] == "not_found"
    key = uuid4()
    selected = call("PUT", path, choice, child, key)
    assert selected["selection"] == "child" and selected["activeCourse"] == courses["letters"]
    assert call("PUT", path, choice, child, key) == selected
    assert call("PUT", path, choice, child, uuid4(), 409)["currentVersion"] == 1
    assert call("GET", "/me/learning-entry", token=child)["nextAction"]["lesson"]["title"] == "Алиф и ба"
    assert call("GET", "/me/learning-entry", token=sibling)["plan"]["activeCourse"] == courses["names"]

    family_id = family(parent)
    public_id = call("GET", ACCOUNT, token=child)["publicId"]
    request(parent, family_id, public_id)
    incoming, = call("GET", INBOX, token=child)
    call("PUT", f"{INBOX}/{incoming['id']}", {"accept": True}, child, expected=204)
    parent_path = f"/children/{learner}/learning-plan"
    assert call("GET", parent_path, token=parent) == selected
    chosen = call("PUT", parent_path, {"courseId": courses["names"]["courseId"], "expectedVersion": 1},
                  parent, uuid4())
    assert chosen["selection"] == "parent" and chosen["version"] == 2
    assert call("GET", "/catalog/courses", token=child) == [courses["names"]]
    assert call("PUT", path, choice | {"expectedVersion": 2}, child, uuid4(),
                409)["code"] == "parent_course_selected"
    assert call("GET", "/me/learning-entry", token=child)["plan"] == chosen


def test_names_theme_follows_child_across_devices_and_into_their_family():
    child, learner = guest("child")
    parent, _ = guest("adult")
    sibling, _ = guest("child")
    family_id = family(parent)
    path = "/me/names-theme"
    assert call("GET", ACCOUNT, token=child)["namesTheme"] is None
    call("PUT", path, {"theme": "unknown"}, child, expected=422)
    call("PUT", path, {"theme": "garden"}, parent, expected=403)
    assert call("PUT", path, {"theme": "garden"}, child)["namesTheme"] == "garden"
    registered = credentials()
    profile = call("PUT", ACCOUNT, registered, child)
    request(parent, family_id, profile["publicId"])
    invitation, = call("GET", INBOX, token=child)
    call("PUT", f"{INBOX}/{invitation['id']}", {"accept": True}, child, expected=204)
    member, = call("GET", f"/families/{family_id}/children", token=parent)
    assert (member["id"], member["namesTheme"]) == (learner, "garden")
    new_device = child_login(registered)["accessToken"]
    assert call("GET", ACCOUNT, token=new_device)["namesTheme"] == "garden"
    call("PUT", path, {"theme": "paper"}, new_device)
    assert call("GET", ACCOUNT, token=child)["namesTheme"] == "paper"
    assert call("GET", ACCOUNT, token=sibling)["namesTheme"] is None



def test_guardian_illustration_setting_requires_consent_and_follows_child_devices():
    parent, _ = guest("adult")
    outsider, _ = guest("adult")
    child, learner = guest("child")
    family_id = family(parent)
    path = f"/children/{learner}/names-illustrations"
    hide = {"namesPeopleAllowed": False}
    allow = {"namesPeopleAllowed": True}
    assert call("GET", ACCOUNT, token=child)["namesPeopleAllowed"] is True

    registered = credentials()
    profile = call("PUT", ACCOUNT, registered, child)
    request(parent, family_id, profile["publicId"])
    invitation, = call("GET", INBOX, token=child)
    call("PUT", path, hide, parent, expected=404)
    call("PUT", f"{INBOX}/{invitation['id']}", {"accept": True}, child, expected=204)

    sibling = call("POST", f"/families/{family_id}/children",
                   {"displayName": "Юсуф", "ageBand": "6-8", "avatarKey": "book"},
                   parent, uuid4(), 201)
    call("PUT", path, hide, outsider, expected=404)
    call("PUT", path, hide, child, expected=403)
    call("PUT", path, {"namesPeopleAllowed": "false"}, parent, expected=422)
    assert call("PUT", path, hide, parent) == hide
    assert call("PUT", path, hide, parent) == hide
    assert call("GET", ACCOUNT, token=child)["namesPeopleAllowed"] is False
    other_device = child_login(registered)["accessToken"]
    assert call("GET", ACCOUNT, token=other_device)["namesPeopleAllowed"] is False
    assert call("PUT", "/me/names-theme", {"theme": "garden"}, child)["namesPeopleAllowed"] is False

    children = {item["id"]: item for item in call("GET", f"/families/{family_id}/children", token=parent)}
    assert children[learner]["namesPeopleAllowed"] is False
    assert children[sibling["id"]]["namesPeopleAllowed"] is True

    assert call("PUT", path, allow, parent) == allow
    restored = call("GET", ACCOUNT, token=other_device)
    assert (restored["namesPeopleAllowed"], restored["namesTheme"]) == (True, "garden")


def test_decline_and_cancel_keep_profiles_separate():
    parent, _ = guest("adult")
    child, _ = guest("child")
    existing_family = family(parent)
    public_id = call("GET", ACCOUNT, token=child)["publicId"]
    request(parent, existing_family, public_id)
    first, = call("GET", INBOX, token=child)
    call("PUT", INBOX + "/" + first["id"], {"accept": False}, child, expected=204)
    request(parent, existing_family, public_id)
    assert call("GET", INBOX, token=child) == []
    declined, = call("GET", sender(existing_family), token=parent)
    assert declined["status"] == "declined"
    second_family = family(parent)
    request(parent, second_family, public_id)
    latest, = call("GET", INBOX, token=child)
    call("DELETE", sender(second_family) + "/" + latest["id"], token=parent, expected=204)
    assert call("GET", INBOX, token=child) == []
    assert call("PUT", INBOX + "/" + latest["id"], {"accept": True}, child, expected=409)["code"] == "link_closed"
    assert not call("GET", ACCOUNT, token=child)["linked"]


def test_legacy_pairing_can_register_an_independent_child_login():
    parent, _ = guest("adult")
    family_id = family(parent)
    child_id = call("POST", f"/families/{family_id}/children",
                    {"displayName": "Юсуф", "ageBand": "6-8", "avatarKey": "bird"}, parent, uuid4(), 201)["id"]
    first_device = device(parent, child_id)
    paired = device(parent, child_id)
    assert call("GET", ACCOUNT, token=paired)["linked"]
    assert not call("GET", ACCOUNT, token=paired)["registered"]
    details = credentials()
    assert call("PUT", ACCOUNT, details, paired)["learnerId"] == child_id
    assert child_login(details)["learnerId"] == child_id
    assert call("GET", ACCOUNT, token=first_device, expected=401)["code"] == "unauthorized"
    assert call("POST", f"/children/{child_id}/pairings", token=parent, expected=409)["code"] == "independent_child"
    assert not call("GET", ACCOUNT, token=parent)["registered"]
