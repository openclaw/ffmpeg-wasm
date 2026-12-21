import assert from "node:assert/strict";
import { test } from "node:test";
import { createMockDist } from "./mock-dist.js";
import { runFfmpeg, runFfprobe } from "../src/index.js";

for (const run of [runFfmpeg, runFfprobe]) {
  // oxlint-disable-next-line no-await-in-loop -- Keep large output fixtures sequential.
  await test(`${run.name} preserves stdout and stderr before exit`, async (t) => {
    const line = "x".repeat(4 * 1024 * 1024);
    const distDir = createMockDist(
      t,
      `export default async function(options) {
          const line = "x".repeat(${line.length});
          options.print(line);
          options.printErr(line.toUpperCase());
          options.onExit(7);
          return {};
        }`,
    );
    const result = await run([], { distDir, timeoutMs: 5000 });
    assert.equal(result.exitCode, 7);
    assert.equal(result.stdout.length, line.length + 1, "stdout was truncated");
    assert.equal(result.stderr.length, line.length + 1, "stderr was truncated");
    assert.equal(result.stdoutText, `${line}\n`);
    assert.equal(result.stderrText, `${line.toUpperCase()}\n`);
  });
}

await test("runner preserves large NODERAWFS-style descriptor writes", async (t) => {
  const bytes = Buffer.alloc(4 * 1024 * 1024, 165);
  const distDir = createMockDist(
    t,
    `import { writeSync } from "node:fs";
    export default async function(options) {
      const bytes = Buffer.alloc(${bytes.length}, 165);
      writeSync(1, bytes);
      writeSync(2, bytes.fill(90));
      options.onExit(0);
      return {};
    }`,
    ["ffmpeg"],
  );
  const result = await runFfmpeg([], { distDir, timeoutMs: 5000 });
  assert.equal(result.exitCode, 0);
  assert.ok(result.stdout.equals(bytes), "raw stdout bytes changed");
  assert.ok(result.stderr.equals(Buffer.alloc(bytes.length, 90)), "raw stderr bytes changed");
});

await test("runner preserves diagnostics when the module fails", async (t) => {
  const message = "failure".repeat(1024 * 1024);
  const distDir = createMockDist(
    t,
    `export default async function() { throw "failure".repeat(${1024 * 1024}); }`,
    ["ffmpeg"],
  );
  const result = await runFfmpeg([], { distDir, timeoutMs: 5000 });
  assert.equal(result.exitCode, 1);
  assert.equal(result.stderr.length, message.length + 1, "diagnostic was truncated");
  assert.equal(result.stderrText, `${message}\n`);
});

for (const [name, source] of [
  ["early onExit", "options.onExit(23); await new Promise(() => {});"],
  ["late onExit", "setTimeout(() => options.onExit(23), 20);"],
  ["ExitStatus", 'throw { name: "ExitStatus", status: 23 };'],
  ["text exit", 'throw "Program terminated with exit(23)";'],
] as const) {
  // oxlint-disable-next-line no-await-in-loop -- Each test owns a runner.
  await test(`runner reports ${name} without waiting on the wrong event`, async (t) => {
    const distDir = createMockDist(t, `export default async function(options) { ${source} }`);
    const result = await runFfmpeg([], { distDir, timeoutMs: 5000 });
    assert.equal(result.exitCode, 23, result.stderrText);
    assert.equal(result.stderrText, "");
  });
}
