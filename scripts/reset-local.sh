#!/usr/bin/env zsh
# Recreate the local D1 database and load the fictional sample data.
# Usage: zsh scripts/reset-local.sh [extra-tree.json ...]
set -euo pipefail
cd "${0:A:h}/.."
rm -rf apps/admin/.wrangler/state/v3/d1
(cd apps/admin && npx wrangler d1 migrations apply archives-lite --local >/dev/null)
node scripts/import-tree.mjs fixtures/sample.json --local --published
for f in "$@"; do node scripts/import-tree.mjs "$f" --local; done
