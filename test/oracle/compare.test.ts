import { describe, expect, test } from "bun:test";
import { promiseHit } from "../../src/lib/judge.ts";
import { originalDone } from "./original.ts";

const cases: { text: string; promise: string; ours: boolean; original: boolean }[] = [
  { text: "RALPH_DONE", promise: "RALPH_DONE", ours: true, original: true },
  { text: "work\nRALPH_DONE", promise: "RALPH_DONE", ours: true, original: false },
  { text: "done <promise>RALPH_DONE</promise>", promise: "RALPH_DONE", ours: false, original: true },
  { text: "work\n<promise>RALPH_DONE</promise>", promise: "RALPH_DONE", ours: false, original: true },
  { text: "RALPH_DONE\n<promise>RALPH_DONE</promise>", promise: "RALPH_DONE", ours: true, original: true },
  { text: "prose RALPH_DONE here", promise: "RALPH_DONE", ours: false, original: false },
  { text: "<promise>ALL DONE</promise>\nmore", promise: "ALL DONE", ours: false, original: true },
  { text: "<promise>  ALL   DONE  </promise>", promise: "ALL DONE", ours: false, original: true },
  { text: "RALPH_DONE", promise: "ralph_done", ours: false, original: false },
  { text: "<promise>A</promise> <promise>B</promise>", promise: "B", ours: false, original: false },
  { text: "a\nb\n<c>RALPH_DONE</c>\nd", promise: "RALPH_DONE", ours: false, original: false },
  { text: "  work  \n  RALPH_DONE  ", promise: "RALPH_DONE", ours: true, original: false },
];

describe("differential oracle against the original ralph-loop", () => {
  for (const item of cases) {
    test(JSON.stringify(item.text).slice(0, 40), () => {
      expect(promiseHit(item.text, item.promise)).toBe(item.ours);
      expect(originalDone(item.text, item.promise)).toBe(item.original);
    });
  }

  test("the exact divergence set is frozen", () => {
    const divergent = cases.filter((item) => item.ours !== item.original).map((item) => item.text);
    expect(divergent).toEqual([
      "work\nRALPH_DONE",
      "done <promise>RALPH_DONE</promise>",
      "work\n<promise>RALPH_DONE</promise>",
      "<promise>ALL DONE</promise>\nmore",
      "<promise>  ALL   DONE  </promise>",
      "  work  \n  RALPH_DONE  ",
    ]);
  });
});
