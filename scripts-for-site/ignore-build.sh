#!/usr/bin/env bash
# Vercel "Ignored Build Step" for deploi-site: exit 0 skips the build, exit 1 builds.
# Builds when: the commit was already deployed (a manual production deploy of a previewed commit),
# the previous commit is unknown (shallow clone), or anything outside deploi-app changed
# (plus the two app files the site reads: the agent library and the bot drawings).
P=${VERCEL_GIT_PREVIOUS_SHA:-HEAD^}
[ "$(git rev-parse "$P" 2>/dev/null)" = "$(git rev-parse HEAD)" ] && exit 1
git cat-file -e "$P^{commit}" 2>/dev/null || exit 1
git diff --quiet "$P" HEAD -- . ':(exclude)deploi-app' deploi-app/lib/library/agent-library.json deploi-app/lib/library/bot-svg.ts deploi-app/lib/pricing/catalog.json deploi-app/lib/compliance/industry.ts
