import type { HostEvent, PluginContext, SessionCommandInput, SessionMessage } from "../../types/host";
import type { Store } from "./state.ts";

export interface Host {
  readonly version: string;
  readonly cwd: string;
  subscribe(signal: AbortSignal): AsyncIterable<HostEvent>;
  context(sessionID: string): Promise<readonly SessionMessage[]>;
  synthetic(sessionID: string, text: string): Promise<void>;
  prompt(sessionID: string, text: string): Promise<void>;
  interrupt(sessionID: string): Promise<void>;
  storage: Store;
  register(name: string, description: string, execute: (input: SessionCommandInput) => Promise<void>): Promise<void>;
  now(): number;
  notice(line: string): void;
}

export function acceptsVersion(version: string): boolean {
  return /^2\.4\./.test(version);
}

export function createHost(ctx: PluginContext): Host {
  return {
    version: ctx.app.version,
    cwd: ctx.location?.directory ?? process.cwd(),
    subscribe: (signal) => ctx.event.subscribe({ signal }),
    context: async (sessionID) => ctx.session.context({ sessionID }),
    synthetic: async (sessionID, text) => {
      await ctx.session.synthetic({ sessionID, text, delivery: "queue" });
    },
    prompt: async (sessionID, text) => {
      await ctx.session.prompt({ sessionID, text, delivery: "queue" });
    },
    interrupt: async (sessionID) => {
      await ctx.session.interrupt({ sessionID });
    },
    storage: {
      get: async <T,>(key: string) => (await ctx.storage.get<T>(key)) as T | undefined,
      set: async (key, value) => {
        await ctx.storage.set(key, value);
      },
      remove: async (key) => {
        await ctx.storage.remove(key);
      },
      scan: async (input) => {
        const result = await ctx.storage.scan({ prefix: input.prefix });
        return { entries: result.entries.map((entry) => ({ key: entry.key, value: entry.value })) };
      },
    },
    register: async (name, description, execute) => {
      await ctx.command.transform((editor) =>
        editor.add({ name, description, execute }),
      );
    },
    now: () => Date.now(),
    notice: (line) => console.error(line),
  };
}
