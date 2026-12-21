import assert from "node:assert/strict";
import { test } from "node:test";
import { renderProgress } from "../playground/current-source.js";

await test("only current media updates progress and only end reaches 100 percent", () => {
  const original = new File(["one"], "clip.webm");
  const current = new File(["two"], "clip.webm");
  assert.equal(renderProgress(original, current, { phase: "end" }, 4), null);
  assert.deepEqual(renderProgress(current, current, {}, 4), { percent: null });
  assert.deepEqual(renderProgress(current, current, { outTimeSeconds: 1 }, 4), { percent: 25 });
  assert.deepEqual(renderProgress(current, current, { outTimeSeconds: 5 }, 4), { percent: 99 });
  assert.deepEqual(renderProgress(current, current, { phase: "end" }, null), { percent: 100 });
});
