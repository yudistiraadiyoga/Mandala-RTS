#!/bin/sh
# Build MANDALA: copies game/ into launcher/game/ (git-ignored), then cross-compiles Mandala.exe (Windows)
# and a Linux test binary into dist/. Run from anywhere: sh scripts/build.sh
set -e
cd "$(dirname "$0")/.."
rm -rf launcher/game && mkdir -p launcher/game
cp -r game/index.html game/styles game/src game/assets launcher/game/
cd launcher
[ -f go.mod ] || go mod init mandala >/dev/null 2>&1
mkdir -p ../dist
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-H windowsgui -s -w" -o ../dist/Mandala.exe .
CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o ../dist/mandala-linux .
ls -la ../dist
