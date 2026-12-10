import type { Host } from "../src/lib/host.ts";
import type { Store } from "../src/lib/state.ts";
import type { HostEvent, SessionCommandInput, SessionMessage } from "../types/host";

export class FakeHost implements Host {
  version = "2.4.5";
  cwd = "/tmp/work";
  clock = 1_000_000;
  storageMap = new Map<string, unknown>();
  messages: SessionMessage[] = [];
  sends: string[] = [];
  failSynthetic = false;
  failPrompt = false;
  promptAppearsAsUser = false;
  notices: string[] = [];
  interrupts = 0;
  handlers = new Map<string, (input: SessionCommandInput) => Promise<void>>();

  readonly storage: Store = {
    get: async <T,>(key: string) => {
      const value = this.storageMap.get(key);
      return value === undefined ? undefined : (structuredClone(value) as T);
    },
    set: async (key, value) => {
      this.storageMap.set(key, structuredClone(value));
    },
    remove: async (key) => {
      this.storageMap.delete(key);
    },
    scan: async (input: { prefix: string }) => ({
      entries: [...this.storageMap.entries()]
        .filter(([key]) => key.startsWith(input.prefix))
        .map(([key, value]) => ({ key, value })),
    }),
  };

  subscribe(): AsyncIterable<HostEvent> {
    return (async function* () {})();
  }

  async context(): Promise<readonly SessionMessage[]> {
    return this.messages;
  }

  async synthetic(_sessionID: string, text: string): Promise<void> {
    if (this.failSynthetic) throw new Error("synthetic failed");
    this.sends.push(text);
  }

  async prompt(_sessionID: string, text: string): Promise<void> {
    if (this.failPrompt) throw new Error("prompt failed");
    this.sends.push(text);
    if (this.promptAppearsAsUser) this.messages = [...this.messages, { id: "prompt-" + this.sends.length, type: "user", text }];
  }

  async interrupt(): Promise<void> {
    this.interrupts += 1;
  }

  async register(name: string, _description: string, execute: (input: SessionCommandInput) => Promise<void>): Promise<void> {
    this.handlers.set(name, execute);
  }

  now(): number {
    return this.clock;
  }

  notice(line: string): void {
    this.notices.push(line);
  }
}