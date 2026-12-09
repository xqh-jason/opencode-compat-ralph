export interface LogLine {
  ts: string;
  session: string;
  iteration: number;
  max: number;
  decision: string;
  reason: string;
  tokens: number;
  elapsedMs: number;
}

export function makeLine(input: Omit<LogLine, "ts">, now: number): LogLine {
  return {
    ts: new Date(now).toISOString(),
    session: input.session,
    iteration: input.iteration,
    max: input.max,
    decision: input.decision,
    reason: input.reason,
    tokens: input.tokens,
    elapsedMs: input.elapsedMs,
  };
}

export function encodeLine(line: LogLine): string {
  return JSON.stringify(line);
}
