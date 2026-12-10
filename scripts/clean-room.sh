#!/bin/sh
# M3 dry-run: pack, install into a clean directory, run one scripted session,
# and prove the plugin loaded by its own side effect: a second assistant turn
# that answers the loop's synthetic prompt. A model phrase alone is not proof.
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
cp "$WORK/package/src/lib/judge.ts" "$WORK/judge.ts"

out=$(cd "$WORK/project" && opencode run --standalone --archived --format json -m "${MODEL:-opencode-go/deepseek-v4.1-flash}" "RALPH max=2 promise=ZZ_DONE_9F3 Reply with exactly: CLEAN_OK" 2>&1)
echo "$out" | tail -n 3

sid=$(printf '%s' "$out" | grep -o 'ses_[A-Za-z0-9]*' | head -n 1)
[ -n "$sid" ] || { echo "FAIL: no session id"; exit 1; }
(cd "$WORK/project" && opencode session export "$sid" 2>/dev/null) > "$WORK/session.json"

cat > "$WORK/count.ts" <<'TS'
import { promiseHit } from "./judge.ts";

const data = await Bun.file(process.argv[2]!).json();
const assistants = data.messages.filter((m: { type?: string }) => m.type === "assistant");
const text = (m: { content?: { type?: string; text?: string }[] }) =>
  (m.content ?? []).filter((part) => part.type === "text").map((part) => String(part.text ?? "")).join("\n");
const last = assistants.length > 0 ? text(assistants[assistants.length - 1]!) : "";
const first = assistants.length > 0 ? text(assistants[0]!) : "";
const firstOk = promiseHit(first, "CLEAN_OK") && !promiseHit(first, "ZZ_DONE_9F3") ? 1 : 0;
const lastHasPromise = promiseHit(last, "ZZ_DONE_9F3") ? 1 : 0;
console.log(assistants.length, firstOk, lastHasPromise);
TS
counts=$(cd "$WORK" && bun count.ts "$WORK/session.json")
assistants=$(printf '%s' "$counts" | awk '{print $1}')
firstok=$(printf '%s' "$counts" | awk '{print $2}')
promise=$(printf '%s' "$counts" | awk '{print $3}')
echo "assistant turns: $assistants, entry answer ok: $firstok, last turn printed the loop promise: $promise"
[ "$assistants" -ge 2 ] && [ "$firstok" -eq 1 ] && [ "$promise" -eq 1 ] || { echo "FAIL: the loop did not send a second turn (plugin likely not loaded)"; exit 1; }
printf '%s' "$out" | grep -q "unsupported host version" && { echo "FAIL: version gate"; exit 1; }
echo "PASS clean-room"