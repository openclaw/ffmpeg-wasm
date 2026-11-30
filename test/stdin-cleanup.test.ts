import assert from "node:assert/strict";
import type { ChildProcess } from "node:child_process";
import { test } from "node:test";
import { createMockDist } from "./mock-dist.js";
import { execFfmpeg, execFfprobe, runFfmpeg, runFfprobe } from "../src/index.js";

for (const run of [runFfmpeg, runFfprobe, execFfmpeg, execFfprobe]) {
  // oxlint-disable-next-line no-await-in-loop -- Each test owns one child and its cleanup.
  await test(`${run.name} terminates the child when stdin fails`, async (t) => {
    let child: ChildProcess | undefined;
    let closed: Promise<void> | undefined;
    try {
      const distDir = createMockDist(
        t,
        `import { closeSync } from "node:fs";
          export default async function() {
            closeSync(0);
            setInterval(() => {}, 1000);
            return {};
          }`,
      );
      await assert.rejects(
        run([], {
          distDir,
          stdin: Buffer.alloc(10 * 1024 * 1024),
          timeoutMs: 5000,
          onSpawn(spawned) {
            child = spawned;
            closed = new Promise((resolveClosed) => {
              spawned.once("close", () => {
                resolveClosed();
              });
            });
          },
        }),
        { code: "EPIPE" },
      );
      assert.equal(child?.killed, true, "rejected stdin left the child running");
      await closed;
      assert.equal(child?.signalCode, "SIGKILL");
    } finally {
      child?.kill("SIGKILL");
      await closed;
    }
  });
}
