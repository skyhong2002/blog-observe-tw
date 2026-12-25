#!/usr/bin/env bash
# (Re)start the fixture gateway (18491) and one built version on 18492; `stop` ends both. Clock fixed for relative dates.
#   docs/design-review/tools/fixture-serve.sh <name>|stop
set -euo pipefail
tools=$(dirname "$(realpath "$0")")
home=${REVIEW_HOME:-$HOME/.cache/weblog-ui-hill-climb}
for name in gateway web; do
  pid=$(cat "$home/fixture-$name.pid" 2>/dev/null || true)
  if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then kill "$pid"; while kill -0 "$pid" 2>/dev/null; do sleep 0.2; done; fi
  rm -f "$home/fixture-$name.pid"
done
[ "$1" = stop ] && exit 0
setsid nohup node "$tools/fixture-gateway.mjs" --port 18491 > "$home/fixture-gateway.log" 2>&1 < /dev/null &
echo $! > "$home/fixture-gateway.pid"
cd "$home/builds/$1/web"
NODE_OPTIONS="--max-old-space-size=512 --import $tools/fixed-clock.mjs" REVIEW_NOW=2026-12-20T10:20:00+08:00 BLOG_TECH_PUBLIC_ENABLED=true \
  BLOG_GATEWAY_INTERNAL_URL=http://127.0.0.1:18491 setsid nohup nice -n 10 node ./node_modules/next/dist/bin/next start -p 18492 -H 127.0.0.1 > "$home/fixture-web.log" 2>&1 < /dev/null &
echo $! > "$home/fixture-web.pid"
for _ in $(seq 40); do curl -sf -o /dev/null http://127.0.0.1:18492/about/ && { echo "serving $1 on 18492"; exit 0; }; sleep 0.5; done
echo "server did not come up" >&2; tail "$home/fixture-web.log" >&2; exit 1
