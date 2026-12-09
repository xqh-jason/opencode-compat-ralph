#!/usr/bin/env bun
/**
 * M2 evaluation runner.
 *
 * The cases are recorded model outputs from two providers. Each case carries
 * the promise and the verdict the loop must reach, so this replays the judge
 * deterministically instead of depending on a live model at run time.
 * Regenerate a corpus with the prompt and model recorded in the case.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { judge } from "../src/lib/judge.ts";

interface Case {
  id: string;
  provider: string;
  prompt: string;
  answer: string;
  promise: string;
  intent: "done" | "continue";
  verify?: string;
}

const root = join(import.meta.dir, "..");
const cases = JSON.parse(readFileSync(join(root, "test/eval/cases.json"), "utf8")) as Case[];
const never = async () => ({ code: 0, timedOut: false, output: "" });

let failed = 0;
const perProvider = new Map<string, { total: number; hit: number }>();

for (const item of cases) {
  if (item.verify) throw new Error("eval cases must not set verify: " + item.id);
  const verdict = await judge({
    text: item.answer,
    promise: item.promise,
    cwd: root,
    sessionID: item.id,
    runner: never,
  });
  const got = verdict.done ? "done" : "continue";
  const ok = got === item.intent;
  if (!ok) failed += 1;
  const stats = perProvider.get(item.provider) ?? { total: 0, hit: 0 };
  stats.total += 1;
  if (ok) stats.hit += 1;
  perProvider.set(item.provider, stats);
  console.log(`${ok ? "PASS" : "FAIL"} ${item.provider} ${item.id} want=${item.intent} got=${got}`);
}

for (const [provider, stats] of perProvider) {
  console.log(`SCORE ${provider} ${stats.hit}/${stats.total}`);
}
console.log(`SUMMARY cases=${cases.length} failed=${failed}`);
process.exit(failed === 0 ? 0 : 1);
