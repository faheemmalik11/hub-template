#!/usr/bin/env bash
set -euo pipefail

hub_path="${1:?Usage: scripts/client/check-hub.sh <hub-worktree-path> [database-url]}"
database_url="${2:-}"

cd "$hub_path"
echo "== Checking $(basename "$PWD") on branch $(git rev-parse --abbrev-ref HEAD)"

echo "== Typecheck"
npx tsc --noEmit

echo "== Lint"
npx eslint src --quiet

echo "== Tests"
npm run test

if [ -n "$database_url" ]; then
  echo "== Switch state"
  node scripts/codebase/feature-state.mjs "$database_url"
fi

echo "== All checks passed. Safe to keep the merge."
