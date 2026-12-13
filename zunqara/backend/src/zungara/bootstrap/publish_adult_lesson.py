"""Validate, publish, and withdraw adult lesson editions."""

import argparse
import json
import sys
from uuid import UUID

from pydantic import ValidationError
from sqlalchemy.exc import SQLAlchemyError

from zungara.adult.infrastructure.publish import ReleaseConflict, publish_release, withdraw_release
from zungara.adult.release import AdultRelease
from zungara.infrastructure.postgres import DatabaseRole, database


MAX_PACKAGE_BYTES = 1_048_576


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    command = parser.add_subparsers(dest="action", required=True)
    command.add_parser("check", help="Validate the package without connecting to PostgreSQL")
    publish = command.add_parser("publish", help="Publish the checked package atomically")
    publish.add_argument("--expect-current", required=True, type=UUID, metavar="REVISION_ID")
    withdraw = command.add_parser("withdraw", help="Withdraw an exact edition and retain saved quotations")
    withdraw.add_argument("--name-code", required=True, choices=["ar-rahman"])
    withdraw.add_argument("--revision", required=True, type=UUID, metavar="REVISION_ID")
    args = parser.parse_args()

    if args.action == "withdraw":
        changed = apply_editorial_change(parser, lambda engine: withdraw_release(engine, args.name_code, args.revision))
        print(json.dumps({"nameCode": args.name_code, "revisionId": str(args.revision),
                          "status": "withdrawn" if changed else "unchanged"}))
        return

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
        changed = apply_editorial_change(parser, lambda engine: publish_release(engine, package, args.expect_current))
        status = "published" if changed else "unchanged"
    print(json.dumps({"nameCode": package.nameCode, "revisionId": str(package.revision_id), "status": status}))


def apply_editorial_change(parser, apply):
    engine = database(DatabaseRole.MIGRATOR)
    try:
        return apply(engine)
    except ReleaseConflict as error:
        parser.exit(3, f"{error}\n")
    except SQLAlchemyError:
        parser.exit(1, "Editorial change failed. Check database connectivity and the Alembic revision.\n")
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
