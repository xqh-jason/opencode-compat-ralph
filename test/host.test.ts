import { describe, expect, test } from "bun:test";
import { acceptsVersion, createHost } from "../src/lib/host.ts";
import plugin from "../src/plugin.ts";
import type { PluginContext } from "../types/host";

describe("host adapter", () => {
  test("only 2.4.x is accepted", () => {
    expect(acceptsVersion("2.4.5")).toBe(true);
    expect(acceptsVersion("2.5.0")).toBe(false);
    expect(acceptsVersion("3.0.0")).toBe(false);
  });

  test("maps the measured context without leaking it", async () => {
    const ctx = {
      app: { name: "desktop", version: "2.4.5", channel: "latest" },
      location: { directory: "/tmp/x" },
      event: { subscribe: () => (async function* () {})() },
      session: { context: async () => [], synthetic: async () => {}, prompt: async () => {}, interrupt: async () => {} },
      storage: { get: async () => undefined, set: async () => {}, remove: async () => {}, scan: async () => ({ entries: [] }) },
      command: { transform: async () => {} },
    } as unknown as PluginContext;
    const host = createHost(ctx);
    expect(host.version).toBe("2.4.5");
    expect(host.cwd).toBe("/tmp/x");
    expect(host.storage).toBeDefined();
  });

  test("a supported version registers both commands and subscribes", async () => {
    const registrations: string[] = [];
    let subscriptions = 0;
    let seenSignal: AbortSignal | undefined;
    const editor = {
      add: (command: { name: string }) => {
        registrations.push(command.name);
      },
    };
    const ctx = {
      app: { name: "desktop", version: "2.4.5", channel: "latest" },
      location: { directory: "/tmp/x" },
      event: {
        subscribe: (options: { signal?: AbortSignal }) => {
          subscriptions += 1;
          seenSignal = options.signal;
          return (async function* () {
            await new Promise<void>((resolve) =>
              options.signal?.addEventListener("abort", () => resolve(), { once: true }),
            );
          })();
        },
      },
      session: { context: async () => [], synthetic: async () => {}, prompt: async () => {}, interrupt: async () => {} },
      storage: { get: async () => undefined, set: async () => {}, remove: async () => {}, scan: async () => ({ entries: [] }) },
      command: { transform: async (fn: (editor: unknown) => unknown) => { fn(editor); } },
    } as unknown as PluginContext;
    const cleanup = await plugin.setup(ctx);
    expect(registrations).toEqual(["ralph", "ralph-cancel"]);
    expect(subscriptions).toBe(1);
    cleanup?.();
    expect(seenSignal?.aborted).toBe(true);
  });
  test("the plugin default export has the measured shape", () => {
    expect(plugin.id).toBe("opencode-compat-ralph");
    expect(typeof plugin.setup).toBe("function");
  });
  test("an unsupported version refuses to start", async () => {
    const notices: string[] = [];
    let registrations = 0;
    const ctx = {
      app: { name: "desktop", version: "2.5.0", channel: "latest" },
      location: { directory: "/tmp/x" },
      event: { subscribe: () => (async function* () {})() },
      session: { context: async () => [], synthetic: async () => {}, prompt: async () => {}, interrupt: async () => {} },
      storage: { get: async () => undefined, set: async () => {}, remove: async () => {}, scan: async () => ({ entries: [] }) },
      command: { transform: async () => { registrations += 1; } },
    } as unknown as PluginContext;
    const original = console.error;
    console.error = (line: string) => notices.push(line);
    try {
      await plugin.setup(ctx);
    } finally {
      console.error = original;
    }
    expect(notices.some((line) => line.includes("unsupported host version"))).toBe(true);
    expect(registrations).toBe(0);
  });
});
