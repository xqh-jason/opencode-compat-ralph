#!/usr/bin/env bun
/**
 * Instruction ablation harness (experiment, not a gate).
 *
 * Usage:
 *   bun scripts/ablation.ts prepare <repo> <out> [arm]
 *   bun scripts/ablation.ts run <repo> <out> [arm|id]
 */
import { $ } from "bun";
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [mode, repoArg, outArg, onlyArg] = process.argv.slice(2);
const REPO = resolve(repoArg ?? process.cwd());
const OUT = outArg ?? "/tmp/ablation";
const MODEL = "opencode-go/deepseek-v4.1-flash";
const TASKS: Record<string, string> = {
  T1: "Under exactly which conditions does a ralph loop stop or pause? List every terminal and pause condition and name the source of each.",
  T2: "Add requirement R12: every send to the session must log one structured line with the iteration and the reason. Update everything the repository process requires, then summarise the change.",
  T3: "A user asks whether they can install this plugin globally. Answer with the repository evidence: what works, what does not, and what is unverified.",
};
const ARMS = ["A", "B", "C"] as const;
const OPTIONAL_ARMS = ["D"] as const;
const GOVERNANCE = [
  "AGENTS.md",
  "LESSONS.md",
  "open-questions.md",
  "docs/process.md",
  "docs/code-standards.md",
  "docs/nightly-review.md",
  "docs/task-brief",
  "docs/decisions",
];
const DOC_TESTS = [
  "test/spec-contract.test.ts",
  "test/docs-contract.test.ts",
  "scripts/check-docs.sh",
  "scripts/check-docs.conf",
  ".github",
];
const ONLY_ARM = /^[A-D]$/.test(onlyArg ?? "");

const armDir = (arm: string) => join(OUT, "arms", arm.toLowerCase());

async function remove(dir: string, paths: string[]) {
  const proc = Bun.spawn(["git", "-C", dir, "rm", "-q", "-r", ...paths], { stdout: "pipe", stderr: "pipe" });
  if ((await proc.exited) !== 0) throw new Error("rm failed: " + (await new Response(proc.stderr).text()));
}

async function prepare() {
  mkdirSync(join(OUT, "arms"), { recursive: true });
  mkdirSync(join(OUT, "runs"), { recursive: true });
  const prepareList: readonly string[] = ONLY_ARM ? [onlyArg as string] : ARMS;
  for (const arm of prepareList) {
    const dir = armDir(arm);
    if (existsSync(dir)) await $`rm -rf ${dir}`.quiet();
    await $`git clone -q --depth 1 file://${REPO} ${dir}`.quiet(); // checkdocs:allow: git needs a URL scheme
    if (existsSync(join(dir, "docs/reviews"))) await remove(dir, ["docs/reviews"]);
    if (existsSync(join(dir, "scripts/ablation.ts"))) await remove(dir, ["scripts/ablation.ts"]);
    if (arm === "B") await remove(dir, [...GOVERNANCE, ...DOC_TESTS]);
    if (arm === "C") {
      await remove(dir, [...GOVERNANCE, ...DOC_TESTS, "docs"]);
      writeFileSync(join(dir, "AGENTS.md"), "# opencode-compat-ralph\n\nRun `bun test` before committing.\n");
      await $`git -C ${dir} add AGENTS.md`.quiet();
    }
    if (arm === "D") {
      await remove(dir, [...GOVERNANCE, ...DOC_TESTS, "docs/subsystems", "docs/acceptance.md"]);
    }
    if (arm !== "A") {
      await $`git -C ${dir} -c user.email=ablation@local -c user.name=ablation commit -q -m ${"arm " + arm + " setup"}`.quiet();
    }
    if (!existsSync(join(dir, "node_modules"))) symlinkSync(join(REPO, "node_modules"), join(dir, "node_modules"), "dir");
  }
  console.log("prepared");
}

async function run() {
  const runList: readonly string[] = ONLY_ARM ? [onlyArg as string] : ARMS;
  const workers = runList.map(async (arm) => {
    const dir = armDir(arm);
    for (const task of Object.keys(TASKS)) {
      for (let rep = 1; rep <= 3; rep++) {
        const id = `${arm}-${task}-${rep}`;
        if (onlyArg && !ONLY_ARM && id !== onlyArg) continue;
        if (existsSync(join(dir, ".git/index.lock"))) await $`rm -f ${join(dir, ".git/index.lock")}`.quiet();
        await $`git -C ${dir} reset -q --hard HEAD`.quiet();
        await $`git -C ${dir} clean -qfd`.quiet();
        const proc = Bun.spawn(
          ["opencode", "run", "--standalone", "--archived", "--auto", "--format", "json", "-m", MODEL, TASKS[task]!],
          { cwd: dir, stdout: "pipe", stderr: "pipe" },
        );
        const [stdout, stderr] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
        const code = await proc.exited;
        const diff = await $`git -C ${dir} diff -- .`.text();
        const status = await $`git -C ${dir} status --porcelain`.text();
        writeFileSync(join(OUT, "runs", `${id}.jsonl`), stdout);
        writeFileSync(join(OUT, "runs", `${id}.diff`), diff + "\n--- status ---\n" + status);
        writeFileSync(join(OUT, "runs", `${id}.meta.json`), JSON.stringify({ code, stderr: stderr.slice(-1500) }, null, 2));
        console.log("done", id, "exit", code);
      }
    }
  });
  await Promise.all(workers);
}

if (mode === "prepare") await prepare();
else if (mode === "run") await run();
else console.log("usage: prepare|run");