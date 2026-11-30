import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import type { Tool } from "../src/index.js";

export const idleModule =
  "export default async function() { setInterval(() => {}, 1000); return {}; }";

export function createMockDist(
  t: TestContext,
  source: string,
  tools: readonly Tool[] = ["ffmpeg", "ffprobe"],
): string {
  const dir = mkdtempSync(join(tmpdir(), "ffmpeg-wasm-test-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  for (const tool of tools) {
    writeFileSync(join(dir, `${tool}.js`), source);
    writeFileSync(join(dir, `${tool}_g.wasm`), "");
  }
  return dir;
}
