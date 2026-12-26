#!/bin/bash
set -e
cd "$(dirname "$0")"
if ! command -v npm >/dev/null 2>&1 && [ -s "$HOME/.nvm/nvm.sh" ]; then
  . "$HOME/.nvm/nvm.sh"
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "Install Node.js and npm as described in docs/owner.md."
  exit 1
fi
if [ ! -x node_modules/.bin/wrangler ]; then
  npm ci
fi
export WRANGLER_SEND_METRICS=false
export WRANGLER_HIDE_BANNER=true
npm run setup:local
echo "Test   http://127.0.0.1:8787/"
echo "Play   http://127.0.0.1:8787/playground?via=owner"
echo "Admin  http://127.0.0.1:8787/admin"
echo "Use the ADMIN_TOKEN value from .dev.vars. Stop with Ctrl+C."
npm run dev
