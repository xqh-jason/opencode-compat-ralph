/**
 * Vendored host contract for OpenCode 2.4.5.
 *
 * Authored 2026-12-09 from docs/probes/*.md and the recorded event trace; see
 * docs/requirements.md sections 1, 2 and 8. Add a member only together with a
 * probe artifact. Never import @opencode-ai/plugin for this context (ADR-0007):
 * the published package is a different generation from the runtime.
 */

export type Awaitable<T> = T | Promise<T>;

export interface HostEvent<Data = Record<string, unknown>> {
  readonly id: string;
  /** Epoch milliseconds. */
  readonly created: number;
  readonly type: string;
  /** Absent on usage.updated, text.delta, reasoning.delta and tool.progress (P1). */
  readonly durable?: {
    readonly aggregateID: string;
    readonly seq: number;
    readonly version: number;
  };
  readonly location?: { readonly directory?: string };
  readonly data: Data & { readonly sessionID?: string };
}

export type ContentPart =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "reasoning"; readonly text: string }
  | { readonly type: string; readonly text?: string };

export interface SessionMessage {
  readonly id: string;
  readonly time?: unknown;
  /** The list can also contain an `idle` entry (P6); filter by type. */
  readonly type: "user" | "assistant" | "idle";
  readonly text?: string;
  readonly content?: readonly ContentPart[];
}

/** Event constants measured in the 2.4.5 binary and observed in P1. */
export type ExecutionEventType =
  | "session.execution.started"
  | "session.execution.succeeded"
  | "session.execution.failed"
  | "session.execution.interrupted";

/** Payload shapes measured in P1. */
export type ExecutionEventPayload =
  | { readonly sessionID: string }
  | { readonly sessionID: string; readonly reason: "user" }
  | {
      readonly sessionID: string;
      readonly error: { readonly type: string; readonly message: string };
    };

export interface UsageEventPayload {
  readonly sessionID: string;
  readonly cost: number;
  readonly tokens: {
    readonly input: number;
    readonly output: number;
    readonly reasoning: number;
    readonly cache: { readonly read: number; readonly write: number };
  };
}

export interface EventApi {
  subscribe(options: { readonly signal?: AbortSignal }): AsyncIterable<HostEvent>;
}

export interface SessionCommandInput {
  readonly sessionID: string;
  readonly prompt: { readonly text: string };
  readonly delivery: string;
}

export interface SessionApi {
  context(input: { readonly sessionID: string }): Awaitable<readonly SessionMessage[]>;
  synthetic(input: {
    readonly sessionID: string;
    readonly text: string;
    readonly delivery?: string;
  }): Awaitable<unknown>;
  /** Observed: the text appears in context as a user message with its own id (P8). */
  prompt(input: {
    readonly sessionID: string;
    readonly text: string;
    readonly delivery?: string;
  }): Awaitable<unknown>;
  /** Observed: returns { interrupted: true } and emits session.execution.interrupted. */
  interrupt(input: { readonly sessionID: string }): Awaitable<{ readonly interrupted: boolean }>;
  /** Observed: requires `name` and `text`; `command`/`arguments` raise SchemaError. */
  command(input: {
    readonly sessionID: string;
    readonly name: string;
    readonly text: string;
  }): Awaitable<unknown>;
}

export interface StorageEntry {
  readonly key: string;
  readonly value: unknown;
}

export interface StorageApi {
  get<T = unknown>(key: string): Awaitable<T | undefined>;
  set(key: string, value: unknown): Awaitable<void>;
  remove(key: string): Awaitable<void>;
  /** Observed: requires an object; a string argument silently returns an empty list. */
  scan(input: { readonly prefix: string }): Awaitable<{ readonly entries: readonly StorageEntry[] }>;
}

export interface CommandEditor {
  add(command: {
    readonly name: string;
    readonly description?: string;
    /** Receives the shape recorded in P3: { sessionID, prompt: { text }, delivery }. */
    readonly execute: (input: SessionCommandInput) => Awaitable<unknown>;
  }): void;
}

export interface CommandApi {
  transform(editor: (editor: CommandEditor) => unknown): Awaitable<unknown>;
}

/** Measured in P6: the version gate reads `app.version`. */
export interface AppApi {
  readonly name: string;
  readonly version: string;
  readonly channel: string;
}

/** Measured in P6: the session directory is the verify working directory. */
export interface LocationApi {
  readonly directory?: string;
  readonly workspaceID?: string;
  readonly project?: unknown;
}

/** Only the members the loop is allowed to touch. */
export interface PluginContext {
  readonly app: AppApi;
  readonly location?: LocationApi;
  readonly event: EventApi;
  readonly session: SessionApi;
  readonly storage: StorageApi;
  readonly command: CommandApi;
}

export interface Plugin {
  readonly id: string;
  setup(context: PluginContext): Awaitable<(() => void) | void>;
}