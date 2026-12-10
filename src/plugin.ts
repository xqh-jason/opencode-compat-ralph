import { Loop } from "./lib/engine.ts";
import { acceptsVersion, createHost } from "./lib/host.ts";
import { killAllVerify, runProcess } from "./lib/judge.ts";
import { encodeLine } from "./lib/log.ts";
import type { PluginContext } from "../types/host";

export default {
  id: "opencode-compat-ralph",
  async setup(ctx: PluginContext) {
    const host = createHost(ctx);
    if (!acceptsVersion(host.version)) {
      host.notice("opencode-compat-ralph: unsupported host version " + host.version + "; 2.4.x is required");
      return () => {};
    }
    const loop = new Loop(host, {
      runner: runProcess,
      owner: Math.random().toString(36).slice(2),
      log: (line) => console.log(encodeLine(line)),
    });

    await host.register("ralph", "Run one task in a ralph loop", async (input) => {
      await loop.start(input.sessionID, input.prompt.text, "command");
    });
    await host.register("ralph-cancel", "Stop the ralph loop in this session", async (input) => {
      await loop.cancel(input.sessionID);
    });

    void loop.sweep().catch(() => {});
    const controller = new AbortController();
    let attempts = 0;
    void (async () => {
      // A dropped stream must not leave the plugin deaf; retry a bounded number
      // of times, then fail loudly so a reload is visible.
      while (attempts < 5 && !controller.signal.aborted) {
        attempts += 1;
        try {
          for await (const event of host.subscribe(controller.signal)) {
            attempts = 0;
            try {
              await loop.onEvent(event);
            } catch (error) {
              host.notice("opencode-compat-ralph: event failed: " + String(error));
            }
          }
        } catch (error) {
          if (controller.signal.aborted) return;
          host.notice("opencode-compat-ralph: subscription failed (" + attempts + "/5): " + String(error));
          await new Promise((resolve) => setTimeout(resolve, 1000 * attempts));
        }
      }
      if (!controller.signal.aborted) {
        host.notice("opencode-compat-ralph: event stream kept failing; reload the plugin");
      }
    })();

    return () => {
      killAllVerify();
      controller.abort();
    };
  },
};
