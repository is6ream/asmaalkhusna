from uuid import UUID

from pydantic import Field, StrictBool

from zungara.interfaces.http.islands import Claim, Consent
from zungara.interfaces.http.schemas import StrictBody


class SocialPermission(StrictBody):
    enabled: StrictBool
    nickname: str = Field(pattern=r"^[a-zA-Zа-яА-ЯёЁ-]{2,30}$")
    sharedCourses: StrictBool = False


def attach_friends(router, auth, key, game):
    @router.put("/children/{childId}/social", operation_id="socialPermission")
    def permission(childId: UUID, body: SocialPermission, user=auth, command: UUID = key):
        return game.run(user, "adult", "socialPermission", childId=childId, key=command, **body.model_dump())

    @router.post("/me/friend-invitations", operation_id="inviteFriend")
    def invite(user=auth):
        return game.run(user, "child", "friendInvite")

    @router.post("/me/friend-requests", operation_id="requestFriend")
    def request(body: Claim, user=auth):
        return game.run(user, "child", "friendClaim", code=body.code)

    @router.put("/me/friend-requests/{invitationId}", operation_id="acceptFriend")
    def decide(invitationId: UUID, body: Consent, user=auth):
        return game.run(user, "child", "friendDecide", invitationId=invitationId, accept=body.accept)

    @router.get("/me/friends", operation_id="friendList")
    def friends(user=auth):
        return game.run(user, "child", "friends")

    @router.get("/me/friends/feed", operation_id="friendFeed")
    def feed(user=auth):
        return game.run(user, "child", "feed")

    @router.get("/friends/{publicId}/profile", operation_id="friendProfile")
    def profile(publicId: UUID, user=auth):
        return game.run(user, "child", "friendProfile", publicId=publicId)

    @router.delete("/me/friends/{publicId}", operation_id="removeFriend")
    def remove(publicId: UUID, block: bool = False, user=auth):
        return game.run(user, "child", "friendDetach", publicId=publicId, block=block)

    @router.get("/me/names/leaderboard", operation_id="islandRanking")
    def ranking(user=auth):
        return game.run(user, "child", "leaderboard")
