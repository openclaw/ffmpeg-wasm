import assert from "node:assert/strict";
import { test } from "node:test";
import { statusForRenderProgress } from "../playground/current-source.js";

await test("stale render progress does not mark the replacement busy", () => {
  const original = new File(["one"], "clip.webm", { type: "video/webm" });
  const replacement = new File(["two"], "other.mov", { type: "video/quicktime" });
  assert.equal(statusForRenderProgress(original, replacement, { phase: "end" }, 4), null);
  assert.equal(
    statusForRenderProgress(replacement, replacement, { phase: "end" }, 4),
    "Rendering 100%",
  );
  assert.equal(
    statusForRenderProgress(replacement, replacement, { outTimeSeconds: 1 }, 4),
    "Rendering 25%",
  );
});
