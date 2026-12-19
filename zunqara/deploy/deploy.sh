#!/usr/bin/env bash
set -euo pipefail

deploy() {
    local repo branch target commit frontend release stage
    repo="$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)"
    branch="$(git -C "$repo" branch --show-current)"
    if [[ -z "$branch" || -n "$(git -C "$repo" status --porcelain --untracked-files=no)" ]]; then
        printf '%s\n' 'The deployment checkout must be clean and on its deployment branch.' >&2
        return 1
    fi

    install -d -m 755 /srv/zungara/releases
    exec 9>/srv/zungara/.deploy.lock
    flock -n 9
    git -C "$repo" fetch origin "$branch"
    target="$(git -C "$repo" rev-parse FETCH_HEAD)"
    if [[ -n "${1:-}" && "$target" != "$1" ]]; then
        printf '%s\n' 'The requested revision differs from the current GitHub branch head.' >&2
        return 1
    fi
    git -C "$repo" merge --ff-only "$target"
    commit="$(git -C "$repo" rev-parse HEAD)"

    frontend="$repo/zunqara/frontend/book-of-names"
    release="/srv/zungara/releases/$commit"
    if [[ ! -d "$release" ]]; then
        (
            cd "$frontend"
            pnpm install --frozen-lockfile
            pnpm build:islands
            pnpm build:platform
        )
        stage="$(mktemp -d "/srv/zungara/releases/.$commit.XXXXXXXX")"
        chmod 755 "$stage"
        cp -a "$frontend/dist" "$stage/book"
        cp -a "$frontend/dist-platform" "$stage/platform"
        mv -T "$stage" "$release"
    fi

    local backend="$repo/zunqara/backend"
    local -a compose=(docker compose --project-name zungara
        -f "$backend/compose.yaml" -f "$repo/zunqara/deploy/compose.production.yaml")
    export ZUNGARA_SECRETS_DIR=/etc/zungara/secrets
    export ZUNGARA_PORT=8087
    export ZUNGARA_STORAGE_SUBNET=10.243.84.0/28 ZUNGARA_EDGE_SUBNET=10.243.84.16/28
    python3 "$backend/tools/init_secrets.py" --directory "$ZUNGARA_SECRETS_DIR"
    # Never publish a different bundle, or reactivate a withdrawn edition.
    local expected="40dc51ba00e8d1c45a15d6effa755cccd0d37a677a511e39461fe8a4428a2b5a"
    local -a publisher=("${compose[@]}" run --rm --no-deps -T migrate python -m zungara.bootstrap.publish_islands)
    "${compose[@]}" build migrate api
    "${publisher[@]}" check | python3 -c '
import json, sys
bundle = json.load(sys.stdin)
if bundle["edition"] != "ar-rahman.islands.1" or bundle["digest"] != sys.argv[1]:
    sys.exit("Unexpected lesson package. Verify the new edition before deploying.")
' "$expected"
    caddy validate --config "$repo/zunqara/deploy/Caddyfile" --adapter caddyfile
    "${compose[@]}" stop migrate
    "${compose[@]}" up -d --no-build --wait --wait-timeout 240 api
    "${publisher[@]}" publish-pilot --expect-digest "$expected"
    curl -fsS --max-time 10 http://127.0.0.1:8087/health/ready >/dev/null

    ln -sfn "$release" /srv/zungara/.next
    mv -Tf /srv/zungara/.next /srv/zungara/current
    if ! cmp -s "$repo/zunqara/deploy/Caddyfile" /etc/caddy/Caddyfile; then
        install -m 644 "$repo/zunqara/deploy/Caddyfile" /etc/caddy/Caddyfile
    fi
    systemctl enable --now caddy
    systemctl reload caddy
    printf 'Deployed %s\n' "$commit"
}

deploy "$@"
