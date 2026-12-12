#!/usr/bin/env bash
# Runs the full e2e suite (Chromium + mobile WebKit) in the official Playwright image, for hosts
# where WebKit's system libraries are unavailable. CI runs `pnpm e2e` natively instead.
#
# The repo is mounted, but node_modules live in named volumes so the container's Linux install
# never touches the host's. Extra arguments go to `playwright test`, e.g. `--project=mobile-webkit`.
set -euo pipefail

IMAGE="mcr.microsoft.com/playwright:v1.66.0-noble"
cd "$(dirname "$0")/.."

# The container runs as root; hand build output back to the invoking user afterwards.
INNER='
set -e
npm install --global --silent pnpm@11.3.0
CI=true pnpm install --frozen-lockfile --ignore-scripts --store-dir /pnpm-store
status=0
pnpm build
CI=true pnpm exec playwright test "$@" || status=$?
chown -R "$HOST_UID:$HOST_GID" dist test-results playwright-report 2>/dev/null || true
exit $status
'

exec docker run --rm --ipc=host \
  -e HOST_UID="$(id -u)" -e HOST_GID="$(id -g)" \
  -v "$PWD":/work -w /work \
  --mount type=volume,src=widgo-chat-pnpm-store,dst=/pnpm-store \
  --mount type=volume,src=widgo-chat-node-modules,dst=/work/node_modules \
  --mount type=volume,src=widgo-chat-example-node-modules,dst=/work/example/node_modules \
  "$IMAGE" bash -c "$INNER" bash "$@"
