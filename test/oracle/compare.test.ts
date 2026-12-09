import { describe, expect, test } from "bun:test";
import { promiseHit } from "../../src/lib/judge.ts";
import { originalDone } from "./original.ts";

/**
 * The two implementations intentionally differ: ours requires the promise as a
 * whole line among the last three non-empty lines; the original accepts a tag
 * anywhere. These cases pin both the divergence and the overlap, so a change to
 * either side is visible.
 */
const cases: { text: string; promise: string; ours: boolean; original: boolean }[] = [
  { text: "work\nRALPH_DONE", promise: "RALPH_DONE", ours: true, original: false },
  { text: "done <promise>RALPH_DONE</promise>", promise: "RALPH_DONE", ours: false, original: true },
  { text: "work\n<promise>RALPH_DONE</promise>", promise: "RALPH_DONE", ours: false, original: true },
  { text: "RALPH_DONE\n<promise>RALPH_DONE</promise>", promise: "RALPH_DONE", ours: true, original: true },
  { text: "prose RALPH_DONE here", promise: "RALPH_DONE", ours: false, original: false },
  { text: "<promise>ALL DONE</promise>\nmore", promise: "ALL DONE", ours: false, original: true },
  { text: "<promise>  ALL   DONE  </promise>", promise: "ALL DONE", ours: false, original: true },
  { text: "RALPH_DONE", promise: "ralph_done", ours: false, original: false },
];

describe("differential oracle against the original ralph-loop", () => {
  for (const item of cases) {
    test(JSON.stringify(item.text).slice(0, 40), () => {
      expect(promiseHit(item.text, item.promise)).toBe(item.ours);
      expect(originalDone(item.text, item.promise)).toBe(item.original);
    });
  }

  test("ours is strictly narrower on the shared corpus", () => {
    const ours = cases.filter((item) => promiseHit(item.text, item.promise));
    expect(ours.every((item) => item.text.includes(item.promise))).toBe(true);
  });
});
