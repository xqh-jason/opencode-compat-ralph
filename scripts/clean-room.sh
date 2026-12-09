#!/bin/sh
# M3 dry-run: pack, install into a clean directory, run one scripted session,
# and prove the plugin loaded by its own side effect (a second assistant turn),
# not by a phrase the model was told to print.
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

out=$(cd "$WORK/project" && opencode run --standalone --archived --format json -m "${MODEL:-opencode-go/deepseek-v4.1-flash}" "RALPH max=2 promise=ZZ_DONE_9F3 Reply with exactly: CLEAN_OK" 2>&1)
echo "$out" | tail -n 3

sid=$(printf '%s' "$out" | grep -o 'ses_[A-Za-z0-9]*' | head -n 1)
[ -n "$sid" ] || { echo "FAIL: no session id"; exit 1; }
export=$(cd "$WORK/project" && opencode session export "$sid" 2>/dev/null)
printf '%s' "$export" > "$WORK/session.json"
assistants=$(python3 -c 'import json,sys;d=json.load(open(sys.argv[1]));print(sum(1 for m in d["messages"] if m.get("type")=="assistant"))' "$WORK/session.json")
echo "assistant turns: $assistants"
[ "$assistants" -ge 2 ] || { echo "FAIL: the loop did not send a second turn (plugin likely not loaded)"; exit 1; }
printf '%s' "$out" | grep -q "unsupported host version" && { echo "FAIL: version gate"; exit 1; }
echo "PASS clean-room"
