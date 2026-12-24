#!/usr/bin/env bash
# Export a commit next to hard-linked dependencies and build web/ for fixture screenshots, one build at a time.
#   docs/design-review/tools/fixture-build.sh <commit> <name>
# Waits for other builds, screenshot browsers and MIN_FREE_MB of memory; the build itself is capped at 4 GB, so a
# shortage ends this build and nothing else on the host.
set -euo pipefail
repo=$(git rev-parse --show-toplevel)
home=${REVIEW_HOME:-$HOME/.cache/weblog-ui-hill-climb}
min=${MIN_FREE_MB:-4500}
busy() {
  ps -eo etimes=,args= | awk '$1<3600 && !/--type=/ && !/awk/ && (/next build|next-build|vite build|vitest|electron-builder/ || /chrome-headless-shell --|headless_shell --/)' | wc -l
}
while :; do
  free=$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)
  others=$(busy)
  [ "$others" -eq 0 ] && [ "$free" -ge "$min" ] && break
  echo "$(date +%T) waiting: other work=$others available=${free}MB"
  sleep 20
done
dest=$("$repo/docs/design-review/tools/prepare-candidate.sh" "$1" "$2")
cd "$dest/web"
echo "$(date +%T) building $1 in $dest"
BLOG_GATEWAY_INTERNAL_URL=http://127.0.0.1:18491 CIRCLE_NODE_TOTAL=1 RAYON_NUM_THREADS=2 UV_THREADPOOL_SIZE=2 NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=2048 \
  systemd-run --user --scope --quiet -p MemoryMax=4G nice -n 19 ionice -c3 ./node_modules/.bin/next build
echo "$(date +%T) done"
