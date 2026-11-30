import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createMockDist } from "./mock-dist.js";

const runner = fileURLToPath(new URL("../src/run-generated.js", import.meta.url));

for (const [stream, method] of [
  ["stdout", "print"],
  ["stderr", "printErr"],
] as const) {
  // oxlint-disable-next-line no-await-in-loop -- Each test owns a runner and its output pipe.
  await test(`run-generated preserves the module exit code when ${stream} is closed`, async (t) => {
    const distDir = createMockDist(
      t,
      `export default async function(options) {
      for await (const _ of process.stdin) {}
      options.${method}("after the reader closed");
      options.onExit(23);
      return {};
    }`,
      ["ffmpeg"],
    );
    const child = spawn(process.execPath, [runner, "ffmpeg", distDir], { timeout: 10_000 });
    const exited = once(child, "close");
    const pipe = child[stream];
    const closed = once(pipe, "close");
    pipe.destroy();
    await closed;
    // EOF releases the fixture only after the read end has closed.
    child.stdin.end();
    await exited;
    assert.equal(child.exitCode, 23);
  });
}
