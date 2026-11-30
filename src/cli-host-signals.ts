import type { ChildProcess } from "node:child_process";
import { execTool, type Tool } from "./index.js";

const forwardedSignals = [
  ["SIGHUP", 1],
  ["SIGINT", 2],
  ["SIGTERM", 15],
] as const;

export interface ForwardCliSignalsOptions {
  exit?: (code: number) => void;
  stuckMs?: number;
}

export function forwardCliProcessSignals(
  child: Pick<ChildProcess, "kill">,
  options: ForwardCliSignalsOptions = {},
): () => void {
  const exit = options.exit ?? ((code) => process.exit(code));
  const stuckMs = options.stuckMs ?? 5000;
  const listeners = forwardedSignals.map(([signal, signalNumber]) => {
    let forceExit: ReturnType<typeof setTimeout> | undefined;
    const listener = () => {
      child.kill(signal);
      forceExit ??= setTimeout(() => {
        child.kill("SIGKILL");
        exit(128 + signalNumber);
      }, stuckMs);
    };
    process.once(signal, listener);
    return () => {
      if (forceExit) {
        clearTimeout(forceExit);
      }
      process.off(signal, listener);
    };
  });
  return () => {
    for (const cleanup of listeners) {
      cleanup();
    }
  };
}

export async function runCli(tool: Tool): Promise<void> {
  let cleanup = () => {};
  try {
    process.exitCode = await execTool(tool, process.argv.slice(2), {
      onSpawn(child) {
        cleanup = forwardCliProcessSignals(child);
      },
    });
  } finally {
    cleanup();
  }
}
