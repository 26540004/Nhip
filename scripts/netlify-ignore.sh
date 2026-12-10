#!/bin/sh
# Netlify "ignore" step: exit 0 = skip this build, exit 1 = build.
# On Netlify's free plan every production deploy costs credits (about 20 a month), so a
# commit that doesn't change the web app (README, tests, workflows, Edge Functions,
# migrations, scripts) is not deployed. Deploy Previews (pull requests) are free: always built.
[ "$CONTEXT" != "production" ] && exit 1
# First deploy, or the previous commit isn't available: build.
[ -z "$CACHED_COMMIT_REF" ] || [ "$CACHED_COMMIT_REF" = "$COMMIT_REF" ] && exit 1
git cat-file -e "$CACHED_COMMIT_REF^{commit}" 2>/dev/null || exit 1
# What ends up in the web bundle (the app also imports supabase/functions/_shared).
if git diff --quiet "$CACHED_COMMIT_REF" "$COMMIT_REF" -- \
  app src public assets app.config.ts package.json package-lock.json tsconfig.json netlify.toml \
  supabase/functions/_shared \
  ':(exclude)src/__tests__'; then
  echo "No web app changes since the last deploy: skipping (saves Netlify credits)."
  exit 0
fi
exit 1
