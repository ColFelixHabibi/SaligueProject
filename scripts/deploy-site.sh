#!/usr/bin/env bash
# Publishes the website without a gap: builds it in a separate copy of the project, then switches the live folder
# (/var/www/saligue-site/current, which the server reads through SALIGUE_STATIC) to the finished build in one step.
# Building the app (scripts/build-app.mjs) rewrites out/ in the project and no longer touches what visitors see.
#   scripts/deploy-site.sh            build and switch; the last three builds are kept for a quick way back
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORK=/var/www/.saligue-webbuild
SITE=/var/www/saligue-site
rsync -a --delete --exclude node_modules --exclude android --exclude ios --exclude data --exclude out --exclude dist \
  --exclude .git --exclude .next --exclude .claude "$ROOT/" "$WORK/"
ln -sfn "$ROOT/node_modules" "$WORK/node_modules"
(cd "$WORK" && npx next build > "$WORK/build.log" 2>&1) || { tail -30 "$WORK/build.log"; exit 1; }
[ -f "$WORK/out/index.html" ] || { echo "The build made no index.html; the live site is unchanged." >&2; exit 1; }
stamp=$(date -u +%Y%m%d-%H%M%S)
mkdir -p "$SITE"
mv "$WORK/out" "$SITE/$stamp"
ln -sfn "$SITE/$stamp" "$SITE/current.new" && mv -T "$SITE/current.new" "$SITE/current"
ls -1d "$SITE"/2* | sort | head -n -3 | xargs -r rm -rf
echo "Live: $SITE/$stamp"
