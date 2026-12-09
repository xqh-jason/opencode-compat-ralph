/**
 * Port of the original ralph-loop Stop hook promise detection.
 *
 * Source: anthropics/claude-plugins-official, plugins/ralph-loop/hooks/stop-hook.sh
 * (MIT). The hook extracts the last <promise>...</promise> tag, trims it and
 * collapses internal whitespace before comparing with the configured promise.
 * It does not look at line position, so it accepts a tag anywhere in the text.
 */
export function originalDone(text: string, promise: string): boolean {
  const match = text.match(/<promise>([\s\S]*?)<\/promise>/);
  if (!match) return false;
  const found = (match[1] ?? "").replace(/^\s+|\s+$/g, "").replace(/\s+/g, " ");
  return found === promise;
}
