import { DEFAULT_PROMISE, DEFAULT_WALL_MS } from "./state.ts";

export interface ParsedEntry {
  max: number;
  promise: string;
  verify?: string;
  tokens: number;
  wallMs: number;
  task: string;
}

export type ParseError = { error: string };

const KEYS = new Set(["max", "promise", "verify", "tokens", "wall"]);

function tokenize(text: string): string[] {
  const out: string[] = [];
  let current = "";
  let quote: string | null = null;
  for (const char of text) {
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
      continue;
    }
    if ((char === '"' || char === "'") && (current === "" || current.endsWith("="))) {
      quote = char;
      continue;
    }
    if (/\s/.test(char)) {
      if (current) out.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  if (current) out.push(current);
  return out;
}

export function parseDuration(raw: string): number | null {
  const match = raw.match(/^(\d+)(ms|s|m|h)$/);
  if (!match) return null;
  const value = Number.parseInt(match[1] ?? "", 10);
  if (!Number.isInteger(value) || value <= 0) return null;
  const unit = match[2];
  if (unit === "ms") return value;
  if (unit === "s") return value * 1000;
  if (unit === "m") return value * 60 * 1000;
  return value * 60 * 60 * 1000;
}

export function parseEntry(input: string, origin: "command" | "prefix"): ParsedEntry | ParseError {
  let text = input.trim();
  if (origin === "prefix") {
    const match = text.match(/^RALPH\b[ \t]*/);
    if (!match) return { error: "missing RALPH prefix" };
    text = text.slice(match[0].length);
  }
  const tokens = tokenize(text);
  const values: Record<string, string> = {};
  let index = 0;
  while (index < tokens.length) {
    const token = tokens[index] ?? "";
    const eq = token.indexOf("=");
    if (eq <= 0) break;
    const key = token.slice(0, eq);
    if (!KEYS.has(key)) break;
    const value = token.slice(eq + 1);
    if (!value) return { error: `empty value for ${key}` };
    values[key] = value;
    index += 1;
  }
  const task = tokens.slice(index).join(" ").trim();
  const integer = (raw: string | undefined): number | null => {
    if (raw === undefined || !/^\d+$/.test(raw)) return null;
    return Number.parseInt(raw, 10);
  };
  if (!("max" in values)) return { error: "max is required" };
  const max = integer(values.max);
  if (max === null || max < 1) return { error: "max must be an integer >= 1" };
  const tokensBudget = values.tokens === undefined ? 0 : integer(values.tokens);
  if (tokensBudget === null || tokensBudget < 0) return { error: "tokens must be an integer >= 0" };
  const wallMs = values.wall === undefined ? DEFAULT_WALL_MS : parseDuration(values.wall);
  if (wallMs === null) return { error: "wall must look like 90s, 30m or 2h" };
  if (!task) return { error: "task body is empty" };
  const parsed: ParsedEntry = {
    max,
    promise: values.promise ?? DEFAULT_PROMISE,
    tokens: tokensBudget,
    wallMs,
    task,
  };
  if (values.verify) parsed.verify = values.verify;
  return parsed;
}

export const loopHint = (iteration: number, max: number, promise: string): string =>
  `[ralph ${iteration}/${max}] Finish by printing ${promise} alone on the last line; do not print it early.`;

export function taskPrompt(task: string, iteration: number, max: number, promise: string): string {
  return `${task}\n\n${loopHint(iteration, max, promise)}`;
}
