#!/usr/bin/env bash
# Tear everything down, then list leftovers. Screenshot your evidence BEFORE running this.
source "$(dirname "$0")/_common.sh"; need terraform
read -r -p "Destroy the prod stack? Type 'destroy' to continue: " ans; [ "$ans" = "destroy" ] || exit 1
terraform -chdir="$PROD_DIR" destroy -input=false -var "region=$AWS_REGION"
"$ROOT/scripts/destroy-check.sh"
