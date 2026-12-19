import json
import re
from urllib.request import urlopen
from uuid import uuid4

import pytest

from test_learning_entry import BASE, call, pytestmark
from test_lesson_attempts import device, make_platform, new_child


ADULT = """
adultNameCatalog adultCurrentLesson adultLessonRevision markAdultSectionRead completeAdultLesson adultQuotes
saveAdultQuote removeAdultQuote assignLesson listAssignments cancelAssignment courseProgress myFamilies createFamily
listChildren addChild updateChildProfile setChildBookAccess setChildNamesIllustrations listChildDevices issuePairing revokeChildDevice readChildLearningPlan
selectChildCourse weeklyReport familyNotifications familyNotificationSettings changeFamilyNotificationSettings
readFamilyNotification adultProfile updateAdultProfile adultFavorites addAdultFavorite removeAdultFavorite
saveAdultReadingPosition markAdultPractice recordAdultAudio adultSelfCheck submitAdultAnswer adultQuizHistory
adultCalendar scheduleAdultReview childServiceReport assignChildService cancelChildService confirmFamilyPractice
sendFamilyLink sentFamilyLinks cancelFamilyLink
""".split()
CHILD = """
childLearningEntry startAttempt readAttempt recordAction completeAttempt downloadOfflineLesson syncOfflineLesson
openChildServices startChildService recordChildServiceAudio completeChildService
setNamesTheme editOwnChildProfile receivedFamilyLinks decideFamilyLink selectOwnCourse
""".split()
BOTH = ["endSession", "catalogCourses", "catalogLessons", "myAccount", "registerGuestAccount"]
PUBLIC = ["adultLogin", "redeemPairing", "startGuest", "childLogin"]
CHILD += ["islandMap","islandSettings","saveIslandSettings","approveGuardian"]
ADULT += ["inviteGuardian","claimGuardian","revokeGuardian"]
BOTH += ["islandRelatives"]
CHILD += ["voyagePackage","startVoyage","resumeVoyage","playShell","voyageGesture"]
CHILD += ["islandEnergy","islandCollection","finishVoyage","reserveVoyage","releaseVoyage","syncVoyage"]
BOTH += ["myIsland","buyUpgrade","coinHistory"]
ADULT += ["autoBuild"]
ADULT += ["sendShortReview","childDiary","letterResult","cancelShortReview"]
CHILD += ["childLetters","readLetter","beginShortReview"]
BOTH += ["familyVisit","coinsToday"]
CHILD += ["thankGuardian"]
ADULT += ["dailyPraise","sendPraise","pairCards"]
ADULT += ["socialPermission"]
CHILD += ["inviteFriend","requestFriend","acceptFriend","friendList","friendFeed","friendProfile","removeFriend","islandRanking"]
OPERATIONS = ADULT + CHILD + BOTH


IDENTIFIER = str(uuid4())
LESSON = {"activityId": IDENTIFIER, "revisionId": IDENTIFIER}
ASSIGN = LESSON | {"dueDate": None}
PROFILE = {"displayName": "Test", "ageBand": "6-8", "avatarKey": "leaf"}
EXPECT = {"expectedVersion": 1}
PLAY = EXPECT | {"sha256": "0" * 64, "positionMs": 0}
HOME = LESSON | {"assignmentId": None}
PAYLOAD = {
    "socialPermission": dict(enabled=False, nickname="Алия"), "requestFriend": {"code":"X"*32},
    "acceptFriend": {"accept":True},
    "sendPraise": dict(template="effort", context="pair"),
    "sendShortReview": {}, "cancelShortReview": EXPECT,
    "autoBuild": dict(expectedVersion=0, autoBuild=False),
    "buyUpgrade": dict(expectedVersion=0, priceVersion=1, branch="house", level=1),
    "finishVoyage": EXPECT, "syncVoyage": dict(ticket=IDENTIFIER, actions=[], finish=False),
    "startVoyage": {"ordinal": 1},
    "voyageGesture": dict(actionId=IDENTIFIER, scene="intro", kind="advance", expectedVersion=1),
    "saveIslandSettings": dict(expectedVersion=0, people=True, sound=True, downloads=True, avatars=True, timeZone="UTC"),
    "inviteGuardian": {"relation": "Папа"}, "claimGuardian": {"code": "X"*32}, "approveGuardian": {"accept": True},
    "assignLesson": ASSIGN, "cancelAssignment": EXPECT, "startAttempt": HOME,
    "recordAction": EXPECT | {"kind": "answer", "stepId": "step", "choiceId": "choice"},
    "completeAttempt": EXPECT, "syncOfflineLesson": {"lease": "sample", "actions": []},
    "createFamily": {"timeZone": "UTC"}, "addChild": PROFILE, "updateChildProfile": PROFILE,
    "setChildBookAccess": {"bookOfNamesAllowed": True},
    "setChildNamesIllustrations": {"namesPeopleAllowed": False},
    "selectChildCourse": EXPECT | {"courseId": IDENTIFIER}, "selectOwnCourse": EXPECT | {"courseId": IDENTIFIER},
    "changeFamilyNotificationSettings": {"lessons": True, "services": False},
    "updateAdultProfile": {"displayName": "Test", "timeZone": "UTC", "textScale": "standard", "soundEnabled": True},
    "saveAdultReadingPosition": {"sectionId": "lesson", "paragraphIndex": 0}, "recordAdultAudio": PLAY,
    "submitAdultAnswer": {"choiceId": "merciful"}, "assignChildService": ASSIGN | {"kind": "review"},
    "cancelChildService": EXPECT, "confirmFamilyPractice": HOME, "startChildService": HOME | {"kind": "review"},
    "recordChildServiceAudio": PLAY, "completeChildService": EXPECT,
    "setNamesTheme": {"theme": "garden"}, "editOwnChildProfile": PROFILE, "registerGuestAccount": {"login": "fixture@example.com", "password": "test-password-fake"},
    "sendFamilyLink": {"publicId": IDENTIFIER, "senderName": "Родитель"}, "decideFamilyLink": {"accept": False},
}


@pytest.fixture(scope="module")
def api():
    with urlopen(BASE.removesuffix("/api/v1") + "/openapi.json", timeout=10) as response:
        schema = json.load(response)
    return {
        op["operationId"]: (method.upper(), path.removeprefix("/api/v1"), op)
        for path, methods in schema["paths"].items() if path.startswith("/api/v1/")
        for method, op in methods.items()
    }


@pytest.fixture(scope="module")
def principals():
    platform = make_platform("zungara-release-reader@example.com")
    return platform[0], device(platform[0], new_child(platform, "Проверка ролей"))


def path_for(operation, route):
    variables = {"side": "left", "nameCode": "ar-rahman", "sectionId": "lesson", "anchor": "ar-rahman.distinction.1",
                 "day": "2035-09-11", "category": "lesson"}
    path = re.sub(r"\{([^}]+)}", lambda match: variables.get(match[1], IDENTIFIER), route)
    return path + "?year=2035&month=9" if operation == "adultCalendar" else path


def test_every_api_operation_has_a_reviewed_access_rule(api):
    assert set(api) == set(OPERATIONS + PUBLIC)
    assert all(api[item][2].get("security") for item in OPERATIONS)
    assert all(not api[item][2].get("security") for item in PUBLIC)
    assert {item for item in OPERATIONS if "requestBody" in api[item][2]} == set(PAYLOAD)


@pytest.mark.parametrize("operation", OPERATIONS)
def test_route_rejects_anonymous_and_wrong_mode(api, principals, operation):
    method, route, _ = api[operation]
    path = path_for(operation, route)
    payload = PAYLOAD.get(operation)
    assert call(method, path, payload, key=uuid4(), expected=401)["code"] == "unauthorized"
    if operation not in BOTH:
        wrong_mode = principals[1] if operation in ADULT else principals[0]
        assert call(method, path, payload, wrong_mode, uuid4(), 403)["code"] == "forbidden"


def test_logout_invalidates_only_the_current_session(api, principals):
    platform = make_platform("zungara-release-fresh@example.com")
    token = device(platform[0], new_child(platform, "Выход"))
    assert call("DELETE", "/sessions/current", token=token, expected=204) is None
    assert call("GET", "/me/learning-entry", token=token, expected=401)["code"] == "unauthorized"
    assert call("GET", "/me/learning-entry", token=principals[1])["plan"]["activeCourse"]
