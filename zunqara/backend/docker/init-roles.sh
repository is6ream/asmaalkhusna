#!/bin/sh
(
    set -eu
    ZUNGARA_MIGRATOR_PASSWORD=$(cat /run/secrets/zungara_migrator_password)
    ZUNGARA_APP_PASSWORD=$(cat /run/secrets/zungara_app_password)
    for password in "$ZUNGARA_MIGRATOR_PASSWORD" "$ZUNGARA_APP_PASSWORD"; do
        case "$password" in
            ""|*[!0-9a-f]*) echo "Invalid local PostgreSQL role secret" >&2; exit 1 ;;
        esac
        [ "${#password}" -eq 64 ] || exit 1
    done
    PGPASSWORD=$(cat /run/secrets/zungara_bootstrap_password)
    export ZUNGARA_MIGRATOR_PASSWORD ZUNGARA_APP_PASSWORD PGPASSWORD

    psql -X -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv migrator_password ZUNGARA_MIGRATOR_PASSWORD
\getenv app_password ZUNGARA_APP_PASSWORD
BEGIN;
CREATE ROLE zungara_migrator LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'migrator_password';
CREATE ROLE zungara_app LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app_password';
REVOKE ALL ON DATABASE zungara FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE zungara TO zungara_migrator, zungara_app;
CREATE SCHEMA zungara AUTHORIZATION zungara_migrator;
CREATE SCHEMA zungara_migrations AUTHORIZATION zungara_migrator;
GRANT USAGE ON SCHEMA zungara, zungara_migrations TO zungara_app;
COMMIT;
SQL
)
