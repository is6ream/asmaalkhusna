"""Provision a local adult and their personal learner in one database transaction."""

import argparse
from getpass import getpass
import sys
from uuid import uuid4

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import insert
from sqlalchemy.exc import IntegrityError

from zungara.family.infrastructure.models import Learner
from zungara.identity.infrastructure.models import account
from zungara.identity.infrastructure.store import PASSWORDS
from zungara.infrastructure.postgres import DatabaseRole, database


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--login", required=True)
    parser.add_argument("--password-stdin", action="store_true", help="Read one line from stdin for local automation")
    args = parser.parse_args()
    try:
        login = TypeAdapter(EmailStr).validate_python(args.login).casefold()
    except ValidationError:
        parser.error("Provide a valid email address")
    if len(login) > 254:
        parser.error("Email address is too long")
    password = sys.stdin.readline(260).rstrip("\r\n") if args.password_stdin else getpass("Password: ")
    if not 12 <= len(password) <= 256:
        parser.error("Password must contain 12–256 characters")
    password_hash = PASSWORDS.hash(password)
    engine = database(DatabaseRole.MIGRATOR)
    try:
        with engine.begin() as conn:
            account_id = uuid4()
            conn.execute(insert(account).values(id=account_id, login=login, password_hash=password_hash))
            conn.execute(insert(Learner).values(id=uuid4(), adult_account_id=account_id,
                                                display_name="Взрослый", avatar_key="adult"))
    except IntegrityError:
        parser.error("Account already exists")
    finally:
        engine.dispose()
    print("Adult account created")


if __name__ == "__main__":
    main()
