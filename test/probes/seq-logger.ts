import { appendFileSync } from "node:fs";

const LOG = process.env.PROBE_LOG ?? "probe-seq.jsonl";
const note = (kind: string, payload: unknown) =>
  appendFileSync(LOG, JSON.stringify({ ts: new Date().toISOString(), kind, payload }) + "\n");

/**
 * Records every execution event's durable seq and the process id, so two runs
 * (one resumed with `-s <sessionID>`) can be compared. See docs/probes/p7-seq-restart.md.
 */
export default {
  id: "seq-logger",
  async setup(ctx: any) {
    const ctrl = new AbortController();
    void (async () => {
      for await (const ev of ctx.event.subscribe({ signal: ctrl.signal })) {
        const type = String(ev?.type ?? "");
        if (!type.startsWith("session.execution.")) continue;
        note("seq", { type, sid: ev?.data?.sessionID, seq: ev?.durable?.seq ?? null, pid: process.pid });
      }
    })();
    return () => ctrl.abort();
  },
};
