#!/usr/bin/env bash
set -euo pipefail

cli="$PWD/apps/mediapeek/node_modules/cf/bin/cf"
previous() {
  local response errors
  errors=$(mktemp)
  if ! response=$("$cli" workers deployments list --worker "$1" 2>"$errors"); then
    if jq -es 'length == 1 and (.[0].error | .kind == "api" and .status == 404 and [.errors[].code] == [10007])' "$errors" >/dev/null; then
      return 0
    fi
    cat "$errors" >&2
    echo "::error::Cannot read deployments for $1" >&2
    return 1
  fi
  jq -cers '
    select(length == 1) | .[0] | select(.success? != false) |
    (.result? // .) | (.deployments? // .) | select(type == "array") |
    if length == 0 then ""
    else .[0].versions | select(type == "array" and length > 0) |
      map({version_id, percentage}) |
      select(all((.version_id | type == "string" and length > 0) and
        (.percentage | type == "number" and . >= 0 and . <= 100)) and
        (map(.percentage) | add) == 100)
    end' <<<"$response"
}

analyzer=$(previous mediapeek-analyzer)
web=$(previous mediapeek)
web_started=false

rollback() {
  trap - EXIT
  set +e
  if "$web_started" && [[ -n "$web" ]]; then
    "$cli" workers deployments create --worker mediapeek --strategy percentage --versions "$web" ||
      echo "::error::Web rollback failed"
  fi
  if [[ -n "$analyzer" ]]; then
    "$cli" workers deployments create --worker mediapeek-analyzer --strategy percentage --versions "$analyzer" ||
      echo "::error::Analyzer rollback failed"
  fi
  exit 1
}

trap rollback EXIT
(cd apps/mediapeek-analyzer && "$cli" deploy --prebuilt)
web_started=true
(cd apps/mediapeek && "$cli" deploy --prebuilt)

for attempt in {1..12}; do
  if curl -fsS --connect-timeout 10 --max-time 20 https://mediapeek.dg02002.workers.dev/healthz |
    jq -e '.ok and .commit == env.GITHUB_SHA and .version == env.GITHUB_REF_NAME'; then
    trap - EXIT
    exit 0
  fi
  echo "Release identity check $attempt failed"
  sleep 5
done
rollback
