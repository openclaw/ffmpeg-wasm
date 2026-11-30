import assert from "node:assert/strict";
import type { ChildProcess } from "node:child_process";
import { test } from "node:test";
import { createMockDist, idleModule } from "./mock-dist.js";
import { execFfmpeg, execFfprobe, runFfmpeg, runFfprobe } from "../src/index.js";

for (const run of [runFfmpeg, runFfprobe, execFfmpeg, execFfprobe]) {
  // oxlint-disable-next-line no-await-in-loop -- Each regression owns its child and pending stdin write.
  await test(`${run.name} preserves the timeout error while stdin is pending`, async (t) => {
    let child: ChildProcess | undefined;
    let closed: Promise<void> | undefined;
    try {
      const distDir = createMockDist(t, idleModule);
      await assert.rejects(
        run([], {
          distDir,
          stdin: Buffer.alloc(10 * 1024 * 1024),
          timeoutMs: 500,
          onSpawn(spawned) {
            child = spawned;
            closed = new Promise((resolveClosed) => {
              spawned.once("close", () => {
                resolveClosed();
              });
            });
          },
        }),
        /wasm timed out after 500ms/u,
      );
      await closed;
      assert.notEqual(child?.signalCode, null, "timed out child is still running");
    } finally {
      child?.kill("SIGKILL");
      await closed;
    }
  });
}
