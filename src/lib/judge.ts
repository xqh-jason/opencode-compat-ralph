import { spawn } from "node:child_process";
import type { SessionMessage } from "../../types/host";

export const VERIFY_TIMEOUT_MS = 120_000;
export const VERIFY_TIMEOUT_MAX_MS = 600_000;
const OUTPUT_TAIL = 4096;

export interface VerifyResult {
  code: number | null;
  timedOut: boolean;
  output: string;
}

export type Runner = (command: string, options: { cwd: string; timeoutMs: number }) => Promise<VerifyResult>;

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
  const tail = lines.slice(-3);
  return tail.includes(promise);
}

export function lastAssistant(messages: readonly SessionMessage[]): SessionMessage | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.type === "assistant") return message;
  }
  return undefined;
}

export const runProcess: Runner = (command, options) =>
  new Promise((resolve) => {
    const child = spawn("sh", ["-c", command], { cwd: options.cwd, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    let settled = false;
    const append = (chunk: Buffer) => {
      output = (output + chunk.toString()).slice(-OUTPUT_TAIL);
    };
    const finish = (code: number | null, timedOut: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, timedOut, output });
    };
    child.stdout?.on("data", append);
    child.stderr?.on("data", append);
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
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
  runner: Runner;
}

export interface JudgeResult {
  done: boolean;
  reason: string;
}

export async function judge(input: JudgeInput): Promise<JudgeResult> {
  if (!promiseHit(input.text, input.promise)) return { done: false, reason: "promise-absent" };
  if (!input.verify) return { done: true, reason: "promise" };
  const result = await input.runner(input.verify, { cwd: input.cwd, timeoutMs: VERIFY_TIMEOUT_MS });
  if (result.timedOut) return { done: false, reason: "verify-timeout" };
  if (result.code === 0) return { done: true, reason: "verify" };
  return { done: false, reason: "verify-exit-" + String(result.code) };
}
