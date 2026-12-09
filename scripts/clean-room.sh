#!/bin/sh
# M3 dry-run: pack, install into a clean directory, run one scripted session.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
tarball=$(cd "$ROOT" && npm pack --silent --pack-destination "$WORK" | tail -n 1)
mkdir -p "$WORK/project/.opencode/plugins"
tar -xzf "$WORK/$tarball" -C "$WORK"
rm -f "$WORK/$tarball"
cp "$WORK/package/src/plugin.ts" "$WORK/project/.opencode/plugins/ralph.ts"
cp -R "$WORK/package/src/lib" "$WORK/project/.opencode/plugins/lib"
out=$(cd "$WORK/project" && opencode run --standalone --archived -m "${MODEL:-opencode-go/deepseek-v4.1-flash}" "RALPH max=1 Reply with exactly: CLEAN_OK" 2>&1)
echo "$out" | tail -n 3
echo "$out" | grep -q "CLEAN_OK" || { echo "FAIL: no reply"; exit 1; }
echo "$out" | grep -q "unsupported host version" && { echo "FAIL: version gate"; exit 1; }
echo "PASS clean-room"
