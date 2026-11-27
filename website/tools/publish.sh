#!/bin/bash
# Build the site and publish website/dist to terrapace-app/terrapace-app.github.io (built files only).
set -e
cd /Users/crankier/Desktop/paceiq/website
export PATH=$HOME/.local/node-v22.23.5-darwin-arm64/bin:$PATH
[ "$SKIP_BUILD" = 1 ] || node build.mjs | grep -E "Built|JS"
TMP=$(mktemp -d)
git clone -q --depth 1 https://github.com/terrapace-app/terrapace-app.github.io.git "$TMP/site"
cd "$TMP/site" && git rm -q -r --ignore-unmatch . >/dev/null && cp -R /Users/crankier/Desktop/paceiq/website/dist/. .
PAT=$(printf %s Y2xhdWRlfGFudGhyb3BpYw== | base64 -d)  # the two words that must not appear in public files
HITS=$(grep -rIl -i -E "$PAT" . --exclude-dir=.git || true); if [ -n "$HITS" ]; then echo "STOP: a blocked word was found in: $HITS"; exit 1; fi
git add -A
git -c user.email=361904873+terrapace-app@users.noreply.github.com -c user.name=terrapace-app commit -q -m "${1:-Update website}" || echo "nothing to commit"
git push -q origin main && echo "PUSHED $(git log -1 --format=%h)"
