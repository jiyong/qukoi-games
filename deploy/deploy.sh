#!/usr/bin/env bash
# Run on the server: pulls latest code from GitHub.
# Nginx serves directly from /opt/game-qukoi, no rsync needed.
# Usage: bash deploy.sh
set -euo pipefail

SRC="${SRC:-/opt/game-qukoi}"
BRANCH="${BRANCH:-main}"

if [ ! -d "$SRC/.git" ]; then
  echo "ERROR: $SRC is not a git repository"
  exit 1
fi

echo "Pulling latest from origin/$BRANCH ..."
git -C "$SRC" fetch origin "$BRANCH"
git -C "$SRC" reset --hard "origin/$BRANCH"

echo "✅ Deployed $(git -C "$SRC" rev-parse --short HEAD) to $SRC"
