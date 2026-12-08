#!/usr/bin/env bash
# Publishes the TEST copy (test.saligue.com) from this folder, /var/www/saligue-staging (git branch `staging`):
# builds the website with the TEST label and restarts the test server. The live site is never touched.
#   scripts/deploy-test.sh            the website and the test server
#   scripts/deploy-test.sh --app      also the Saligue Test Android app (offered at test.saligue.com/download)
# Shipping to the live site, once tested: merge `staging` into `own-database` in /var/www/SaligueProject, then
# scripts/deploy-site.sh there, restart saligue, and build the real app with the next version.
set -euo pipefail
cd "$(dirname "$0")/.."
[ "$(git rev-parse --abbrev-ref HEAD)" = staging ] || { echo "Run this in the test copy (branch staging)." >&2; exit 1; }
export SALIGUE_SERVER=https://test.saligue.com NEXT_PUBLIC_TEST_SITE=1
if [ "${1:-}" = --app ]; then
  node scripts/build-app.mjs --apk --test
else
  npx next build > /tmp/saligue-test-build.log 2>&1 || { tail -30 /tmp/saligue-test-build.log; exit 1; }
fi
systemctl restart saligue-staging
sleep 4
curl -s -o /dev/null -w "test server: %{http_code}\n" http://127.0.0.1:8090/api/site
