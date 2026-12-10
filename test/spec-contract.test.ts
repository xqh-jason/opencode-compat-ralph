import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const exists = (path: string) => existsSync(join(root, path));

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(join(root, dir))) {
    if (entry === "node_modules" || entry === ".git" || entry === "reviews") continue;
    const rel = dir === "." ? entry : `${dir}/${entry}`;
    const abs = join(root, rel);
    if (statSync(abs).isDirectory()) walk(rel, out);
    else if (rel.endsWith(".md")) out.push(rel);
  }
  return out;
}

const RELATIVE_IMPORT = /^\.{1,2}\//;
const JUDGE_IMPORTS = new Set(["node:child_process"]);

function scanSource(rel: string, body: string): string[] {
  const offenders: string[] = [];
  const usesCtx = /\bctx\.[a-z]/i.test(body) || /=\s*ctx\b/.test(body) || /\bfrom\s+ctx\b/.test(body);
  if (usesCtx && rel !== "src/lib/host.ts") offenders.push(rel + ":ctx");
  for (const match of body.matchAll(/^\s*import\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/gm)) {
    const spec = match[1] ?? "";
    if (RELATIVE_IMPORT.test(spec)) continue;
    if (rel === "src/lib/judge.ts" && JUDGE_IMPORTS.has(spec)) continue;
    offenders.push(`${rel}:external-import:${spec}`);
  }
  if (/\bimport\s*\(/.test(body)) offenders.push(rel + ":dynamic-import");
  if (/\b(?:fetch|Bun\.(?:fetch|connect|spawn|write|serve)|WebSocket)\s*\(/.test(body)) offenders.push(rel + ":network");
  if (/\brequire\s*\(/.test(body)) offenders.push(rel + ":require");
  return offenders;
}

describe("source scan", () => {
  test("flags network globals written with whitespace", () => {
    expect(scanSource("src/lib/engine.ts", 'await fetch ("http://example.test");')).toContain("src/lib/engine.ts:network");
    expect(scanSource("src/lib/engine.ts", 'Bun.connect("example.test")')).toContain("src/lib/engine.ts:network");
  });

  test("flags dynamic imports written with whitespace", () => {
    expect(scanSource("src/lib/engine.ts", 'await import ("node:http");')).toContain("src/lib/engine.ts:dynamic-import");
  });

  test("flags any external import outside the allowlist", () => {
    expect(scanSource("src/lib/engine.ts", 'import { get } from "node:http";')).toContain("src/lib/engine.ts:external-import:node:http");
    expect(scanSource("src/lib/engine.ts", 'const mod = require("node:net");')).toContain("src/lib/engine.ts:require");
    expect(scanSource("src/lib/judge.ts", 'import { spawn } from "node:child_process";')).toEqual([]);
    expect(scanSource("src/lib/engine.ts", 'import { Loop } from "./lib/engine.ts";')).toEqual([]);
  });
});

describe("specification contract", () => {
  test("documents are English-first", () => {
    const exempt = new Set(["README.zh-CN.md", "docs/requirements.md"]);
    const cjk = /[\u4e00-\u9fff]/;
    const offenders = walk(".").filter((path) => !exempt.has(path) && cjk.test(read(path)));
    expect(offenders).toEqual([]);
  });

  test("AGENTS.md hard rules fit the declared cap", () => {
    const rules = read("AGENTS.md").split("\n").filter((line) => line.startsWith("- [ ]"));
    expect(rules.length).toBeLessThanOrEqual(15);
    expect(rules.length).toBeGreaterThan(0);
  });

  test("AGENTS.md pointer targets exist", () => {
    const missing: string[] = [];
    for (const match of read("AGENTS.md").matchAll(/\]\((\.[^)]+)\)/g)) {
      const target = match[1] ?? "";
      if (!exists(target)) missing.push(target);
    }
    expect(missing).toEqual([]);
  });

  test("every Locked acceptance row points at a path that exists", () => {
    const rows = read("docs/acceptance.md").split("\n").filter((line) => line.startsWith("|")).slice(2);
    const missing: string[] = [];
    for (const row of rows) {
      const cells = row.split("|").map((cell) => cell.trim());
      if ((cells[4] ?? "") !== "Locked") continue;
      for (const match of (cells[3] ?? "").matchAll(/`([^`]+)`/g)) {
        const target = match[1] ?? "";
        if (!/[/]|\.(md|json|jsonl|ts|sh)$/.test(target)) continue;
        if (!exists(target)) missing.push(`${cells[1] ?? ""} -> ${target}`);
      }
    }
    expect(missing).toEqual([]);
  });

  test("superseded ADRs point at an existing record", () => {
    const dir = "docs/decisions";
    const files = readdirSync(join(root, dir)).filter((file) => file.startsWith("ADR-"));
    const broken: string[] = [];
    for (const file of files) {
      for (const match of read(`${dir}/${file}`).matchAll(/Superseded by (ADR-\d{4})/g)) {
        const target = match[1] ?? "";
        if (!files.some((other) => other.startsWith(target))) broken.push(`${file} -> ${target}`);
      }
    }
    expect(broken).toEqual([]);
  });

  test("subsystem pages keep the six sections", () => {
    const sections = [
      "## Responsibilities and boundaries",
      "## Source of truth",
      "## Runtime path",
      "## State transitions",
      "## Constraints and failures",
      "## Verification"
    ];
    const pages = readdirSync(join(root, "docs/subsystems")).filter(
      (file) => file.endsWith(".md") && !["README.md", "_template.md"].includes(file)
    );
    for (const page of pages) {
      const body = read(`docs/subsystems/${page}`);
      for (const section of sections) expect(`${page}:${section}:${body.includes(section)}`).toBe(`${page}:${section}:true`);
    }
  });

  test("task briefs keep three non-empty, placeholder-free sections", () => {
    const briefs = readdirSync(join(root, "docs/task-brief")).filter(
      (file) => file.endsWith(".md") && file !== "_template.md"
    );
    for (const brief of briefs) {
      const body = read(`docs/task-brief/${brief}`);
      for (const section of ["## Scope", "## Acceptance", "## Do not touch"]) expect(body).toContain(section);
      for (const block of body.split(/^## /m).slice(1)) {
        const title = block.split("\n")[0] ?? "";
        if (!["Scope", "Acceptance", "Do not touch"].includes(title)) continue;
        const lines = block.split("\n").slice(1);
        const bullets = lines.filter((line) => line.trim().startsWith("-"));
        expect(`${brief}:${title}:${bullets.length > 0}`).toBe(`${brief}:${title}:true`);
        const placeholder = /<\s*(task|todo|tbd|your|placeholder|fill|subsystem|criterion)\b[^>]*>/i.test(lines.join("\n"));
        expect(`${brief}:${title}:placeholder=${placeholder}`).toBe(`${brief}:${title}:placeholder=false`);
      }
    }
  });

  test("acceptance IDs exist in the requirements", () => {
    const requirements = read("docs/requirements.md");
    const rows = read("docs/acceptance.md").split("\n").filter((line) => line.startsWith("|")).slice(2);
    const unknown: string[] = [];
    for (const row of rows) {
      const id = row.split("|")[1]?.trim() ?? "";
      const prefix = id.match(/^(E|R|I|P)\d+|^(M\d)/)?.[0];
      if (!prefix) continue;
      if (!requirements.includes(prefix)) unknown.push(id);
    }
    expect(unknown).toEqual([]);
  });

  test("open questions use only the allowed status values", () => {
    const rows = read("open-questions.md").split("\n").filter((line) => line.startsWith("|") && !line.includes("Question |"));
    const bad: string[] = [];
    for (const row of rows) {
      const cells = row.split("|").map((cell) => cell.trim());
      if (/^:?-+:?$/.test(cells[1] ?? "")) continue;
      const status = cells[4] ?? "";
      if (!["Open", "Decided"].includes(status)) bad.push(`${cells[1] ?? ""}: ${status}`);
    }
    expect(bad).toEqual([]);
  });

  test("only the host adapter dereferences the plugin context", () => {
    if (!exists("src")) return;
    const offenders: string[] = [];
    const scan = (dir: string) => {
      for (const entry of readdirSync(join(root, dir))) {
        const rel = `${dir}/${entry}`;
        const abs = join(root, rel);
        if (statSync(abs).isDirectory()) scan(rel);
        else if (rel.endsWith(".ts") && rel !== "src/lib/host.ts" && /\bctx\./.test(readFileSync(abs, "utf8"))) offenders.push(rel);
      }
    };
    scan("src");
    expect(offenders).toEqual([]);
  });
  test("only the host adapter names ctx, only the verify runner spawns, and the loop writes nothing", () => {
    if (!exists("src")) return;
    const offenders: string[] = [];
    const scan = (dir: string) => {
      for (const entry of readdirSync(join(root, dir))) {
        const rel = `${dir}/${entry}`;
        const abs = join(root, rel);
        if (statSync(abs).isDirectory()) scan(rel);
        else if (rel.endsWith(".ts")) offenders.push(...scanSource(rel, readFileSync(abs, "utf8")));
      }
    };
    scan("src");
    expect(offenders).toEqual([]);
  });
  test("the M2 evaluation set keeps its floor, both providers and unique ids", () => {
    const cases = JSON.parse(read("test/eval/cases.json")) as { id: string; provider: string; intent: string }[];
    expect(cases.length).toBeGreaterThanOrEqual(30);
    expect(new Set(cases.map((item) => item.provider)).size).toBeGreaterThanOrEqual(2);
    expect(new Set(cases.map((item) => item.id)).size).toBe(cases.length);
    for (const item of cases) expect(["done", "continue"]).toContain(item.intent);
  });
});
