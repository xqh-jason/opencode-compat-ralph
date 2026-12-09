import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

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

  test("every Locked acceptance row points at a path that exists", () => {
    const rows = read("docs/acceptance.md")
      .split("\n")
      .filter((line) => line.startsWith("|"))
      .slice(2);
    const missing: string[] = [];
    for (const row of rows) {
      const cells = row.split("|").map((cell) => cell.trim());
      const status = cells[4] ?? "";
      if (status !== "Locked") continue;
      const evidence = cells[3] ?? "";
      for (const match of evidence.matchAll(/`([^`]+)`/g)) {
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
      const body = read(`${dir}/${file}`);
      for (const match of body.matchAll(/Superseded by (ADR-\d{4})/g)) {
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
    const pages = readdirSync(join(root, "docs/subsystems"))
      .filter((file) => file.endsWith(".md") && !["README.md", "_template.md", "_example.md"].includes(file));
    for (const page of pages) {
      const body = read(`docs/subsystems/${page}`);
      for (const section of sections) expect(`${page}:${section}`).toBe(body.includes(section) ? `${page}:${section}` : `${page}:missing ${section}`);
    }
  });

  test("task briefs keep the three sections", () => {
    const briefs = readdirSync(join(root, "docs/task-brief"))
      .filter((file) => file.endsWith(".md") && file !== "_template.md");
    for (const brief of briefs) {
      const body = read(`docs/task-brief/${brief}`);
      for (const section of ["## Scope", "## Acceptance", "## Do not touch"]) expect(body).toContain(section);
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

  test("only the host adapter names the plugin context", () => {
    if (!exists("src")) return;
    const offenders: string[] = [];
    const scan = (dir: string) => {
      for (const entry of readdirSync(join(root, dir))) {
        const rel = `${dir}/${entry}`;
        const abs = join(root, rel);
        if (statSync(abs).isDirectory()) scan(rel);
        else if (rel.endsWith(".ts") && rel !== "src/host.ts" && /\bctx\./.test(readFileSync(abs, "utf8"))) offenders.push(rel);
      }
    };
    scan("src");
    expect(offenders).toEqual([]);
  });
  test("AGENTS.md pointer targets exist", () => {
    const missing: string[] = [];
    for (const match of read("AGENTS.md").matchAll(/\]\((\.{1,2}\/[^)]+)\)/g)) {
      const target = match[1] ?? "";
      if (!exists(target)) missing.push(target);
    }
    expect(missing).toEqual([]);
  });

  test("open questions use only the allowed status values", () => {
    const rows = read("open-questions.md")
      .split("\n")
      .filter((line) => line.startsWith("|") && !line.includes("Question |"));
    const bad: string[] = [];
    for (const row of rows) {
      const cells = row.split("|").map((cell) => cell.trim());
      if (/^:?-+:?$/.test(cells[1] ?? "")) continue;
      const status = cells[4] ?? "";
      if (!["Open", "Decided"].includes(status)) bad.push(`${cells[1] ?? ""}: ${status}`);
    }
    expect(bad).toEqual([]);
  });
});
