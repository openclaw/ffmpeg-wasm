import assert from "node:assert/strict";
import type { ChildProcess } from "node:child_process";
import { test, type TestContext } from "node:test";
import { createMockDist, idleModule } from "./mock-dist.js";
import { execFfmpeg, execFfprobe, runFfmpeg, runFfprobe } from "../src/index.js";

const closeStdinModule = `import { closeSync } from "node:fs";
  export default async function() {
    closeSync(0);
    setInterval(() => {}, 1000);
    return {};
  }`;

async function rejectWhileWriting(
  t: TestContext,
  run: typeof runFfmpeg | typeof execFfmpeg,
  source: string,
  timeoutMs: number,
  expected: RegExp | { code: string },
) {
  let child: ChildProcess | undefined;
  let closed: Promise<void> | undefined;
  t.after(async () => {
    child?.kill("SIGKILL");
    await closed;
  });
  const distDir = createMockDist(t, source);
  await assert.rejects(
    run([], {
      distDir,
      stdin: Buffer.alloc(10 * 1024 * 1024),
      timeoutMs,
      onSpawn(spawned) {
        child = spawned;
        closed = new Promise((resolveClosed) => {
          spawned.once("close", () => {
            resolveClosed();
          });
        });
      },
    }),
    expected,
  );
  assert.ok(child && closed);
  return { child, closed };
}

for (const run of [runFfmpeg, runFfprobe, execFfmpeg, execFfprobe]) {
  // oxlint-disable-next-line no-await-in-loop -- Each test owns one child and its cleanup.
  await test(`${run.name} terminates the child when stdin fails`, async (t) => {
    const { child, closed } = await rejectWhileWriting(t, run, closeStdinModule, 5000, {
      code: "EPIPE",
    });
    assert.equal(child.killed, true, "rejected stdin left the child running");
    await closed;
    assert.equal(child.signalCode, "SIGKILL");
  });

  // oxlint-disable-next-line no-await-in-loop -- Each test owns one child and its cleanup.
  await test(`${run.name} preserves the timeout error while stdin is pending`, async (t) => {
    const { child, closed } = await rejectWhileWriting(
      t,
      run,
      idleModule,
      500,
      /wasm timed out after 500ms/u,
    );
    await closed;
    assert.notEqual(child.signalCode, null, "timed out child is still running");
  });
}
