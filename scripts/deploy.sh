#!/usr/bin/env bash
# First deploy (or release update). Never auto-approve the cost-bearing plan.
source "$(dirname "$0")/_common.sh"; need terraform; need docker; need aws
[[ -f "$PROD_DIR/terraform.tfvars" ]] || { echo "Copy and edit terraform.tfvars.example first." >&2; exit 1; }
BUCKET="$(terraform -chdir="$BOOT_DIR" output -raw state_bucket)"
TAG="${1:-$(date -u +%Y%m%d%H%M%S)}"
[[ "$TAG" =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$ && "$TAG" != latest ]] || exit 1
terraform -chdir="$PROD_DIR" init -input=false -backend-config="bucket=$BUCKET" -backend-config="region=$AWS_REGION"
# Initial creation only: avoid replacing instances before an image exists.
if ! terraform -chdir="$PROD_DIR" state list | grep -q '^module.ecr.aws_ecr_repository.this$'; then
  terraform -chdir="$PROD_DIR" apply -target=module.ecr -var "region=$AWS_REGION" -var "image_tag=$TAG"
fi
bash "$ROOT/scripts/build-push.sh" "$TAG"
printf 'image_tag = "%s"\n' "$TAG" > "$PROD_DIR/release.auto.tfvars"
terraform -chdir="$PROD_DIR" plan -var "region=$AWS_REGION" -out=release.tfplan
read -r -p "Review the plan. Create/update paid AWS resources? Type apply: " ans
[[ "$ans" == apply ]] || { echo 'Stopped after plan; the ECR image remains.'; exit 1; }
terraform -chdir="$PROD_DIR" apply release.tfplan
rm -f "$PROD_DIR/release.tfplan"
echo "URL: $(tfout alb_url) — verify target health before use."
