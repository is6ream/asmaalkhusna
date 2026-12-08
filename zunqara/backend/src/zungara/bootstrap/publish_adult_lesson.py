"""Validate and publish an approved adult lesson from UTF-8 JSON on stdin."""

import argparse
import json
import sys
from uuid import UUID

from pydantic import ValidationError
from sqlalchemy.exc import SQLAlchemyError

from zungara.adult.infrastructure.publish import ReleaseConflict, publish_release
from zungara.adult.release import AdultRelease
from zungara.infrastructure.postgres import DatabaseRole, database


MAX_PACKAGE_BYTES = 1_048_576


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    command = parser.add_subparsers(dest="action", required=True)
    command.add_parser("check", help="Validate the package without connecting to PostgreSQL")
    publish = command.add_parser("publish", help="Publish the checked package atomically")
    publish.add_argument("--expect-current", required=True, type=UUID, metavar="REVISION_ID")
    args = parser.parse_args()

    raw = sys.stdin.buffer.read(MAX_PACKAGE_BYTES + 1)
    if len(raw) > MAX_PACKAGE_BYTES:
        parser.error("JSON input exceeds 1 MiB")
    try:
        package = AdultRelease.model_validate_json(raw.decode("utf-8-sig"))
    except UnicodeDecodeError:
        parser.error("Read a UTF-8 JSON package from stdin")
    except ValidationError as error:
        parser.error(error.json(include_input=False, include_context=False, include_url=False))

    status = "validated"
    if args.action == "publish":
        engine = database(DatabaseRole.MIGRATOR)
        try:
            status = "published" if publish_release(engine, package, args.expect_current) else "unchanged"
        except ReleaseConflict as error:
            parser.exit(3, f"{error}\n")
        except SQLAlchemyError:
            parser.exit(1, "Publication failed. Check database connectivity and the Alembic revision.\n")
        finally:
            engine.dispose()
    print(json.dumps({"nameCode": package.nameCode, "revisionId": str(package.revision_id), "status": status}))


if __name__ == "__main__":
    main()
