#!/usr/bin/env bash
# Generate CPU load to trigger scale-out. Needs `hey` (https://github.com/rakyll/hey) or falls back to curl.
#   ./scripts/load-test.sh [seconds] [concurrency]
source "$(dirname "$0")/_common.sh"
URL="$(tfout alb_url)/"; DUR="${1:-300}"; CONC="${2:-200}"
if command -v hey >/dev/null; then hey -z "${DUR}s" -c "$CONC" "$URL"
else
  echo "hey not found, using curl fallback"
  end=$(( $(date +%s) + DUR ))
  while [ "$(date +%s)" -lt "$end" ]; do seq 1 "$CONC" | xargs -P "$CONC" -I{} curl -s -o /dev/null "$URL"; done
fi
