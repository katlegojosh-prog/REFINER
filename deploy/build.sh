#!/usr/bin/env bash
#
# Build the web app with the real Firebase web config baked in, then stage the
# result in deploy/public for the Sites deployer.
#
# Vite inlines VITE_* values at build time, so a bundle built without them is a
# local-demo bundle: it looks fine and silently keeps every document in
# localStorage. This script refuses to stage that.
#
# Usage:
#   npm run build:deploy                     # values from the environment
#   npm run build:deploy                     # or from apps/web/.env.local
set -euo pipefail

cd "$(dirname "$0")/.."

ENV_FILE=apps/web/.env.local
if [ -f "$ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  . "$ENV_FILE"
  set +a
fi

required=(
  VITE_FIREBASE_API_KEY
  VITE_FIREBASE_AUTH_DOMAIN
  VITE_FIREBASE_PROJECT_ID
  VITE_FIREBASE_APP_ID
)

missing=()
for name in "${required[@]}"; do
  if [ -z "${!name:-}" ]; then
    missing+=("$name")
  fi
done

if [ ${#missing[@]} -gt 0 ]; then
  echo "Refusing to build: the Firebase web config is incomplete." >&2
  printf '  missing: %s\n' "${missing[@]}" >&2
  cat >&2 <<'EOF'

Set all four as project secrets (Freebuff -> Settings -> Project settings ->
Secrets), or export them for this shell, or put them in apps/web/.env.local:

  VITE_FIREBASE_API_KEY=<apiKey>
  VITE_FIREBASE_AUTH_DOMAIN=<projectId>.firebaseapp.com
  VITE_FIREBASE_PROJECT_ID=<projectId>
  VITE_FIREBASE_APP_ID=<appId>

They are public client values (firestore.rules is the security boundary), so
they are safe to inline. Never put a service account or FIREBASE_TOKEN here.
EOF
  exit 1
fi

if [ "${VITE_FIREBASE_EMULATORS:-false}" = "true" ]; then
  echo "Refusing to build: VITE_FIREBASE_EMULATORS=true points the bundle at localhost." >&2
  exit 1
fi

npm run build

# A build can lose its env (a cleared shell, a cached workspace) and still
# typecheck and emit files. Prove the project id reached the shipped JavaScript
# before staging anything.
if ! grep -rqF -- "$VITE_FIREBASE_PROJECT_ID" apps/web/dist/assets; then
  echo "Refusing to stage: '$VITE_FIREBASE_PROJECT_ID' is not in apps/web/dist/assets." >&2
  echo "The build did not inline the Firebase config; do not deploy this bundle." >&2
  exit 1
fi

rm -rf deploy/public
mkdir -p deploy/public
cp -r apps/web/dist/. deploy/public/

echo "Staged deploy/public from apps/web/dist (project: $VITE_FIREBASE_PROJECT_ID)"
find deploy/public -type f -exec sha256sum {} \; | sort -k2
