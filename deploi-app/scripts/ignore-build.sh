#!/usr/bin/env bash
# Vercel "Ignored Build Step" for deploi-app (exit 0 = skip the build, exit 1 = build).
#
# Production hold: while PRODUCTION_HOLD exists in this folder, production builds are skipped, so merging to
# main does not replace the live app before its database migrations are applied and the founder says
# "gate ready". Previews still build. Release: delete PRODUCTION_HOLD (that commit then builds production).
if [ "${VERCEL_ENV:-}" = "production" ] && [ -f PRODUCTION_HOLD ]; then
  echo "Production hold: skipping (see deploi-app/PRODUCTION_HOLD)"; exit 0
fi
# otherwise: build when this folder changed since the last deployed commit (or that commit is unknown / the same)
P=${VERCEL_GIT_PREVIOUS_SHA:-HEAD^}
[ "$(git rev-parse "$P" 2>/dev/null)" = "$(git rev-parse HEAD)" ] && exit 1
git cat-file -e "$P^{commit}" 2>/dev/null || exit 1
git diff --quiet "$P" HEAD -- .
