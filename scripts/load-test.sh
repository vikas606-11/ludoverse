#!/usr/bin/env bash
# Bounded game-action load test, not a static page benchmark. Only use on your own demo.
source "$(dirname "$0")/_common.sh"; need npm
read -r -p "Run on your own paid demo deployment? Type load: " ans
[[ "$ans" == load ]] || exit 1
cd "$ROOT"
I_OWN_TARGET=1 npm run load:games -- "$(tfout alb_url)" "${1:-5}" "${2:-20}"
