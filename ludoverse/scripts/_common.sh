#!/usr/bin/env bash
# Shared helpers. Source this file; do not run it.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export AWS_REGION="${AWS_REGION:-ap-south-1}"
PROD_DIR="$ROOT/terraform/environments/prod"
BOOT_DIR="$ROOT/terraform/bootstrap"
tfout() { terraform -chdir="$PROD_DIR" output -raw "$1"; }
need() { command -v "$1" >/dev/null || { echo "missing tool: $1" >&2; exit 1; }; }
