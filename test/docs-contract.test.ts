import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("repository contract", () => {
  test("README opens with the positioning statement", () => {
    const head = read("README.md").split("\n").slice(0, 12).join("\n");
    expect(head).toContain("Not a plugin bridge for OpenCode forks");
    expect(head).toContain("Unofficial");
  });

  test("the Chinese README carries the same positioning statement", () => {
    const zh = read("README.zh-CN.md");
    expect(zh).toContain("Unofficial");
    expect(zh).toContain("opencode-compat-ralph");
  });

  test("document entry points exist", () => {
    for (const path of [
      "AGENTS.md",
      "LESSONS.md",
      "docs/requirements.md",
      "docs/process.md",
      "docs/code-standards.md",
      "docs/acceptance.md",
      "docs/subsystems/ralph-loop.md",
      "open-questions.md"
    ]) {
      expect(existsSync(join(root, path))).toBe(true);
    }
  });

  test("the clean-room pass condition uses the pinned promise rule", () => {
    const script = read("scripts/clean-room.sh");
    expect(script).toContain("promiseHit(");
    expect(script).toContain('promiseHit(first, "CLEAN_OK")');
    expect(script).not.toContain('last.includes("ZZ_DONE_9F3")');
  });
  test("the npm tarball ships the notices its README names", () => {
    const pkg = JSON.parse(read("package.json")) as { files: string[] };
    expect(pkg.files).toContain("NOTICE");
    expect(pkg.files).toContain("LICENSE-APACHE");
  });
  test("the host contract is vendored, not imported from the published package", () => {
    const pkg = JSON.parse(read("package.json"));
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    expect(Object.keys(deps).some((name) => name.startsWith("@opencode-ai/"))).toBe(false);
    const types = read("types/host.d.ts");
    expect(types).toContain("PluginContext");
    expect(types).toContain("session.execution");
    expect(types.includes("session.idle")).toBe(false);
  });

  test("CI actions are pinned to commit SHAs", () => {
    const workflow = read(".github/workflows/checks.yml");
    const uses = [...workflow.matchAll(/uses:\s*([^\s]+)/g)].map((match) => match[1] ?? "");
    expect(uses.length).toBeGreaterThan(0);
    for (const spec of uses) expect(spec).toMatch(/^.+@[0-9a-f]{40}$/);
  });
  test("CI runs the gate, and the gate runs the other two checks", () => {
    expect(read(".github/workflows/checks.yml")).toContain("./scripts/check-docs.sh");
    expect(read("scripts/check-docs.conf")).toContain("TEST_CMD=bun test && bun run typecheck && bun run eval");
  });

  test("the two READMEs keep the same structure", () => {
    const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;
    const en = read("README.md");
    const zh = read("README.zh-CN.md");
    expect(count(zh, /^## /gm)).toBe(count(en, /^## /gm));
    expect(count(zh, /^\|/gm)).toBe(count(en, /^\|/gm));
  });

  test("README rules match the pinned promise and interruption rules", () => {
    const en = read("README.md");
    expect(en).toContain("entire content of one of the last three non-empty lines");
    expect(en).toContain("with a new user message id as the fallback");
    const zh = read("README.zh-CN.md");
    expect(zh).toContain("最后三个非空行之一的整行内容");
    expect(zh).toContain("作兜底");
  });

  test("README carries the measured install scope", () => {
    for (const text of [read("README.md"), read("README.zh-CN.md")]) {
      expect(text).toContain(".opencode/plugins");
      expect(text).toContain("clean-room");
    }
    expect(read("README.md")).toContain("configured plugin path must be a directory");
    expect(read("README.md")).toContain("Project scope is the default");
  });
});