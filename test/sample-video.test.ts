import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

await test("failed sample renders leave no partial video for the next request", (t) => {
  const root = mkdtempSync(join(tmpdir(), "ffmpeg-sample-"));
  t.after(() => {
    rmSync(root, { force: true, recursive: true });
  });
  mkdirSync(join(root, "scripts"));
  mkdirSync(join(root, "src"));
  cpSync(
    new URL("../scripts/sample-video.js", import.meta.url),
    join(root, "scripts/sample-video.js"),
  );
  writeFileSync(
    join(root, "src/index.js"),
    `import { writeFileSync } from "node:fs";
     export async function runFfmpeg(args) {
       writeFileSync(args.at(-1), "partial");
       return { exitCode: 1, stderrText: "render interrupted" };
     }`,
  );
  const result = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `import assert from "node:assert/strict";
     import { generateSampleVideo } from "./scripts/sample-video.js";
     await assert.rejects(generateSampleVideo("cache/sample.webm", { format: "webm" }), /render interrupted/);`,
    ],
    { cwd: root, encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readdirSync(join(root, "cache")), []);
});
