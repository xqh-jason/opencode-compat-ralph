import { describe, expect, test } from "bun:test";
import { parseEntry } from "../src/lib/entry.ts";

describe("entry grammar", () => {
  test("prefix form requires RALPH and max", () => {
    expect(parseEntry("RALPH max=3 fix it", "prefix")).toMatchObject({ max: 3, task: "fix it" });
    expect(parseEntry("max=3 fix it", "prefix")).toHaveProperty("error");
    expect(parseEntry("RALPH fix it", "prefix")).toHaveProperty("error");
  });

  test("command form accepts the same options without the prefix", () => {
    expect(parseEntry("max=2 promise=DONE fix it", "command")).toMatchObject({ max: 2, promise: "DONE", task: "fix it" });
  });

  test("defaults and quoted values", () => {
    expect(parseEntry("max=1 x", "command")).toMatchObject({ promise: "RALPH_DONE", tokens: 0, wallMs: 1_800_000 });
    expect(parseEntry('max=1 promise="ALL DONE" x', "command")).toMatchObject({ promise: "ALL DONE" });
    expect(parseEntry("max=1 wall=90s x", "command")).toMatchObject({ wallMs: 90_000 });
  });

  test("rejects bad values", () => {
    for (const input of ["max=0 x", "max=abc x", "max=1 tokens=-1 x", "max=1 wall=soon x", "max=1"]) {
      expect(parseEntry(input, "command")).toHaveProperty("error");
    }
  });

  test("a control word inside the task is not a second entry", () => {
    expect(parseEntry("RALPH max=2 fix RALPH later", "prefix")).toMatchObject({ task: "fix RALPH later" });
  });
});
