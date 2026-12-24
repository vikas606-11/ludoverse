#!/usr/bin/env bash
# Full first deploy in the right order: ECR first, then the image, then everything else.
source "$(dirname "$0")/_common.sh"; need terraform; need docker; need aws
BUCKET="$(terraform -chdir="$BOOT_DIR" output -raw state_bucket)"
terraform -chdir="$PROD_DIR" init -input=false -backend-config="bucket=$BUCKET" -backend-config="region=$AWS_REGION"
terraform -chdir="$PROD_DIR" apply -input=false -target=module.ecr -var "region=$AWS_REGION" "$@"
"$ROOT/scripts/build-push.sh"
terraform -chdir="$PROD_DIR" apply -input=false -var "region=$AWS_REGION" "$@"
echo; echo "URL: $(tfout alb_url)   (targets turn healthy in ~3-5 minutes)"
