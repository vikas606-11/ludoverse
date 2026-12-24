#!/usr/bin/env bash
# Build the Docker image and push it to ECR (tags: latest + git sha).
source "$(dirname "$0")/_common.sh"; need docker; need aws
REPO_URL="$(tfout ecr_repository_url)"
TAG="$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || date +%s)"
aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "${REPO_URL%%/*}"
docker build -t "$REPO_URL:latest" -t "$REPO_URL:$TAG" "$ROOT"
docker push "$REPO_URL:latest"; docker push "$REPO_URL:$TAG"
echo "pushed $REPO_URL:latest and :$TAG"
