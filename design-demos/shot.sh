#!/usr/bin/env bash
# Screenshot a design draft with headless Chrome (one isolated profile per call).
# Usage: bash design-demos/shot.sh dir-1.html 1440 900 out.png ["?state=ask"]
set -e
here="$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)"
file="$1"; w="$2"; h="$3"; out="$4"; q="${5:-}"
chrome="/c/Program Files/Google/Chrome/Application/chrome.exe"
profile="$(mktemp -d)"
mkdir -p "$(cd "$(dirname "$0")" && pwd)/shots"
"$chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --user-data-dir="$profile" --window-size="$w,$h" --virtual-time-budget=6000 \
  --screenshot="$here/shots/$out" "file:///$here/$file$q" >/dev/null 2>&1 || true
rm -rf "$profile"
if [ -f "$(cd "$(dirname "$0")" && pwd)/shots/$out" ]; then echo "shots/$out"; else echo "FAILED: $out"; exit 1; fi
