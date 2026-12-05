#!/usr/bin/env bash
# BEATLOG 배포: scripts/publish.sh "바뀐 점"   ·   핫픽스: scripts/publish.sh --fix "고친 점"
set -euo pipefail
exec node "$(dirname "$0")/publish.mjs" "$@"
