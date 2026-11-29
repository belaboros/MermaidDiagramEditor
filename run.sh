#!/usr/bin/env sh
# Start the Mermaid diagram editor dev server (Vite).
# Installs dependencies first if node_modules is missing.
set -e
cd "$(dirname "$0")"

if ! command -v npm >/dev/null 2>&1; then
  echo "npm not found. Install Node.js from https://nodejs.org/ and try again." >&2
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "Installing dependencies..."
  npm install
fi

exec npm run dev -- --open "$@"
