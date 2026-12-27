#!/bin/bash
# Double-click to play Red Ante on this Mac. Phones on the same Wi-Fi can join with the address it prints.
cd "$(dirname "$0")/ante" || exit 1
clear; echo; echo "  Red Ante"
if ! command -v node >/dev/null || ! node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 13) ? 0 : 1)'; then
  echo; echo "  Red Ante needs a recent Node.js, a free one-time install. Opening the download page."
  echo "  Install it, then double-click this file again."; echo; open "https://nodejs.org/en/download"; exit 1
fi
if [ ! -d node_modules/ws ]; then echo "  Setting up (first time only)…"; npm install --omit=dev --no-fund --no-audit || exit 1; fi
(sleep 2; open "http://localhost:3100") &
npm run --silent start
