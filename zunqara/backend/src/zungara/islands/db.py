from sqlalchemy import text

from zungara.application import Rejection, missing


def query(conn, sql, **params):
    return conn.execute(text(sql), params)


def one(conn, sql, **params):
    return query(conn, sql, **params).mappings().one_or_none()


def must(conn, sql, **params):
    row = one(conn, sql, **params)
    if row is None:
        raise missing()
    return row


def rows(conn, sql, **params):
    return query(conn, sql, **params).mappings().all()


def check_version(current, expected):
    if current != expected:
        raise Rejection(409, "version_conflict", "Refresh before retrying", current_version=current)
