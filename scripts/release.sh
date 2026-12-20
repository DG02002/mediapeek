#!/usr/bin/env bash
set -euo pipefail

cli="$PWD/apps/mediapeek/node_modules/cf/bin/cf"
previous() {
  "$cli" workers deployments list --worker "$1" |
    jq -ce '(.result? // .) | (.deployments? // .) | .[0].versions |
      map({version_id, percentage}) |
      select(length > 0 and all(.version_id != null) and (map(.percentage) | add) == 100)'
}

analyzer=$(previous mediapeek-analyzer)
web=$(previous mediapeek)
web_started=false

rollback() {
  trap - EXIT
  set +e
  if "$web_started"; then
    "$cli" workers deployments create --worker mediapeek --strategy percentage --versions "$web" ||
      echo "::error::Web rollback failed"
  fi
  "$cli" workers deployments create --worker mediapeek-analyzer --strategy percentage --versions "$analyzer" ||
    echo "::error::Analyzer rollback failed"
  exit 1
}

trap rollback EXIT
(cd apps/mediapeek-analyzer && "$cli" deploy --prebuilt)
web_started=true
(cd apps/mediapeek && "$cli" deploy --prebuilt)

for attempt in {1..12}; do
  if curl -fsS --connect-timeout 10 --max-time 20 https://mediapeek.plnk.workers.dev/healthz |
    jq -e '.ok and .commit == env.GITHUB_SHA and .version == env.GITHUB_REF_NAME'; then
    trap - EXIT
    exit 0
  fi
  echo "Release identity check $attempt failed"
  sleep 5
done
exit 1
