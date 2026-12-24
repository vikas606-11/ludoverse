#!/usr/bin/env bash
# Push an immutable release. The first ECR-only apply must already have completed.
source "$(dirname "$0")/_common.sh"; need docker; need aws
REPO_URL="$(aws ecr describe-repositories --repository-names "${ECR_REPOSITORY:-ludoverse}" --region "$AWS_REGION" --query "repositories[0].repositoryUri" --output text)"
TAG="${1:-$(date -u +%Y%m%d%H%M%S)}"
[[ "$TAG" =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$ && "$TAG" != latest ]] || { echo "Invalid immutable tag" >&2; exit 1; }
aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "${REPO_URL%%/*}"
docker build --platform linux/amd64 -t "$REPO_URL:$TAG" "$ROOT"
CID="$(docker run -d -p 127.0.0.1::3001 "$REPO_URL:$TAG")"
trap 'docker rm -f "$CID" >/dev/null 2>&1 || true' EXIT
PORT="$(docker port "$CID" 3001/tcp | head -1 | awk -F: '{print $NF}')"
healthy=false
for i in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:$PORT/health"; then healthy=true; break; fi
  sleep 1
done
$healthy || { docker logs "$CID"; exit 1; }
docker push "$REPO_URL:$TAG"
echo "Pushed $REPO_URL:$TAG"
