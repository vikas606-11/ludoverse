#!/usr/bin/env bash
# One-time: create the remote-state bucket (and optional GitHub OIDC role).
#   GITHUB_REPO=owner/repo ./scripts/bootstrap.sh      (GITHUB_REPO is optional)
source "$(dirname "$0")/_common.sh"; need terraform; need aws
terraform -chdir="$BOOT_DIR" init -input=false
terraform -chdir="$BOOT_DIR" apply -input=false -var "region=$AWS_REGION" -var "github_repo=${GITHUB_REPO:-}"
echo; echo "State bucket: $(terraform -chdir="$BOOT_DIR" output -raw state_bucket)"
