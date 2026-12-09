// Port of the original ralph-loop Stop hook promise detection.
//
// Source: anthropics/claude-plugins-official, plugins/ralph-loop/hooks/stop-hook.sh,
// Apache-2.0 (the plugin's own LICENSE), commit 97d4867. Upstream perl line:
//
//   perl -0777 -pe 's/.*?<promise>(.*?)<\/promise>.*/$1/s; s/^\s+|\s+$//g; s/\s+/ /g'
//
// No tag: the substitution is a no-op, so the whole output is trimmed and
// collapsed before comparison. A tag: the FIRST tag wins.
function normalize(value: string): string {
  return value.replace(/^\s+|\s+$/g, "").replace(/\s+/g, " ");
}

export function originalDone(text: string, promise: string): boolean {
  const match = text.match(/<promise>([\s\S]*?)<\/promise>/);
  return normalize(match ? (match[1] ?? "") : text) === promise;
}
