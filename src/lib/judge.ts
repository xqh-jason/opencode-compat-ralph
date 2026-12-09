import { spawn, type ChildProcess } from "node:child_process";
import type { SessionMessage } from "../../types/host";

export const VERIFY_TIMEOUT_MS = 120_000;
export const VERIFY_TIMEOUT_MAX_MS = 600_000;
const OUTPUT_TAIL_BYTES = 4096;

export interface VerifyResult {
  code: number | null;
  timedOut: boolean;
  output: string;
}

export interface RunOptions {
  cwd: string;
  timeoutMs: number;
  sessionID: string;
}

export type Runner = (command: string, options: RunOptions) => Promise<VerifyResult>;

const children = new Map<string, Set<ChildProcess>>();

export function killVerify(sessionID: string): void {
  const group = children.get(sessionID);
  if (!group) return;
  children.delete(sessionID);
  for (const child of group) {
    try {
      if (child.pid) process.kill(-child.pid, "SIGKILL");
      else child.kill("SIGKILL");
    } catch {
      try {
        child.kill("SIGKILL");
      } catch {}
    }
  }
}

export function isVerifying(sessionID: string): boolean {
  return (children.get(sessionID)?.size ?? 0) > 0;
}

export function killAllVerify(): void {
  for (const sessionID of [...children.keys()]) killVerify(sessionID);
}

export function textOf(message: SessionMessage | undefined): string {
  if (!message) return "";
  if (Array.isArray(message.content)) {
    return message.content
      .filter((part) => part.type === "text" && typeof part.text === "string")
      .map((part) => part.text)
      .join("\n");
  }
  return typeof message.text === "string" ? message.text : "";
}

export function promiseHit(text: string, promise: string): boolean {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  return lines.slice(-3).includes(promise);
}

export function lastAssistant(messages: readonly SessionMessage[]): SessionMessage | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.type === "assistant") return messages[index];
  }
  return undefined;
}

export const runProcess: Runner = (command, options) =>
  new Promise((resolve) => {
    const child = spawn("sh", ["-c", command], {
      cwd: options.cwd,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const group = children.get(options.sessionID) ?? new Set<ChildProcess>();
    group.add(child);
    children.set(options.sessionID, group);
    let chunks: Buffer[] = [];
    let bytes = 0;
    let settled = false;
    const append = (chunk: Buffer) => {
      chunks.push(chunk);
      bytes += chunk.length;
      while (bytes > OUTPUT_TAIL_BYTES && chunks.length > 0) {
        const first = chunks[0]!;
        if (bytes - first.length >= OUTPUT_TAIL_BYTES) {
          chunks.shift();
          bytes -= first.length;
        } else {
          const keep = first.subarray(first.length - (bytes - OUTPUT_TAIL_BYTES));
          chunks[0] = keep;
          bytes = OUTPUT_TAIL_BYTES;
        }
      }
    };
    const finish = (code: number | null, timedOut: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const current = children.get(options.sessionID);
      current?.delete(child);
      if (current && current.size === 0) children.delete(options.sessionID);
      resolve({ code, timedOut, output: Buffer.concat(chunks).toString("utf8") });
    };
    child.stdout?.on("data", append);
    child.stderr?.on("data", append);
    const timer = setTimeout(() => {
      killVerify(options.sessionID);
      finish(null, true);
    }, Math.min(options.timeoutMs, VERIFY_TIMEOUT_MAX_MS));
    child.on("close", (code) => finish(code, false));
    child.on("error", () => finish(null, false));
  });

export interface JudgeInput {
  text: string;
  promise: string;
  verify?: string;
  cwd: string;
  sessionID: string;
  runner: Runner;
}

export interface JudgeResult {
  done: boolean;
  reason: string;
  verify?: VerifyResult;
}

export async function judge(input: JudgeInput): Promise<JudgeResult> {
  if (!promiseHit(input.text, input.promise)) return { done: false, reason: "promise-absent" };
  if (!input.verify) return { done: true, reason: "promise" };
  const result = await input.runner(input.verify, {
    cwd: input.cwd,
    timeoutMs: VERIFY_TIMEOUT_MS,
    sessionID: input.sessionID,
  });
  if (result.timedOut) return { done: false, reason: "verify-timeout", verify: result };
  if (result.code === 0) return { done: true, reason: "verify", verify: result };
  return { done: false, reason: "verify-exit-" + String(result.code), verify: result };
}