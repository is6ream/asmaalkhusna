"""Runs either side of the migrator withdrawing a bundle. No credentials in argv."""

import sys

from test_islands_energy import complete
from test_islands_voyage import begin, until
from test_learning_entry import call
from test_optional_accounts import guest

if __name__ == "__main__":
    if sys.argv[1] == "before":
        token, _ = guest("child")
        assert complete(token, until(token, begin(token), None))["firstCredit"]
        print(token)
    elif sys.argv[1] == "disabled":
        token = sys.stdin.read().strip()
        for path in ("/me/wallet", "/me/letters", "/me/names/map", "/me/friends"):
            call("GET", path, token=token, expected=404)
        entry = call("GET", "/me/learning-entry", token=token, app="book-of-names")
        assert entry["progress"]["completedCount"] == 1
    else:
        token = sys.stdin.read().strip()
        call("GET", "/me/names/ar-rahman/package", token=token, expected=409)
        lesson = call("GET", "/me/names/map", token=token)["nodes"][0]
        assert not lesson["playable"] and lesson["status"] == "completed"
        assert call("GET", "/me/wallet", token=token)["balance"] == 10
        assert len(call("GET", "/me/collection", token=token)["badges"]) == 1
