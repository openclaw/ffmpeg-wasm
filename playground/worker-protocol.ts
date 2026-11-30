export interface BrowserToolRequest {
  args: string[];
  id: number;
  inputBuffer: ArrayBuffer;
  inputPath: string;
  outputPath?: string;
  tool: "ffmpeg" | "ffprobe";
}

export interface BrowserToolResult {
  exitCode: number;
  outputFile?: ArrayBuffer;
  stderrText: string;
  stdoutText: string;
}

export interface BrowserToolProgress {
  frame?: number;
  outTimeSeconds?: number;
  phase: "continue" | "end";
  speed?: string;
}

export interface BrowserWorkerSuccess extends BrowserToolResult {
  id: number;
  ok: true;
}

interface BrowserWorkerFailure {
  error: string;
  id: number;
  ok: false;
  stderrText?: string;
}

export interface BrowserWorkerProgress {
  id: number;
  progress: BrowserToolProgress;
  type: "progress";
}

export type BrowserWorkerResponse =
  | BrowserWorkerFailure
  | BrowserWorkerProgress
  | BrowserWorkerSuccess;
