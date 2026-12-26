"""Check, enable for an isolated pilot, or withdraw the bundled children's voyage."""

import argparse
import json
import os
from pathlib import Path

from zungara.infrastructure.postgres import DatabaseRole, database
from zungara.islands.content import EDITION
from zungara.islands.db import query
from zungara.islands.publication import require_publication, validate


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("check", "publish-pilot", "withdraw"))
    parser.add_argument("--expect-digest")
    args = parser.parse_args()
    if args.command != "withdraw":
        manifest = validate(Path(os.getenv("ZUNGARA_MEDIA_DIR", "/lesson-media")))
        if args.command == "check":
            print(json.dumps(manifest))
            return
        if args.expect_digest != manifest["digest"]:
            parser.error("Review the checked package and provide its digest")
    if not args.expect_digest:
        parser.error("Provide the edition digest")
    engine = database(DatabaseRole.MIGRATOR)
    try:
        with engine.begin() as conn:
            if args.command == "withdraw":
                result = query(
                    conn,
                    """UPDATE zungara.island_publication SET withdrawn_at=coalesce(withdrawn_at,now())
                    WHERE edition=:id AND digest=:digest""",
                    id=EDITION,
                    digest=args.expect_digest,
                )
                if result.rowcount != 1:
                    parser.error("Unknown edition or digest")
            else:
                query(
                    conn,
                    """INSERT INTO zungara.island_publication(edition,digest)
                      VALUES(:id,:digest) ON CONFLICT DO NOTHING""",
                    id=EDITION,
                    digest=args.expect_digest,
                )
                require_publication(conn)
        print(json.dumps({"edition": EDITION, "command": args.command}))
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
