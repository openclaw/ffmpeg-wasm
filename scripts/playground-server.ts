#!/usr/bin/env node
import { randomBytes } from "node:crypto";
import {
  createReadStream,
  createWriteStream,
  readFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, extname, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { runFfmpeg, runFfprobe } from "../src/index.js";
import { buildCommand, outputs, type Operation } from "../playground/command.js";
import { generateSampleVideo } from "./sample-video.js";

const root = resolve(import.meta.dirname, "..", "..");
const compiledPlaygroundDir = resolve(root, "lib", "playground");
const playgroundDir = resolve(root, "playground");
const scratchRoot = resolve(root, ".tmp", "playground");
const sampleVideoPath = resolve(scratchRoot, "sample-wasm.webm");
const port = parsePort(process.env.FFMPEG_WASM_PLAYGROUND_PORT ?? process.env.PORT);
const maxUploadBytes = 2 * 1024 * 1024 * 1024;
const requestToken = randomBytes(24).toString("base64url");
let sampleGeneration: Promise<void> | undefined;

interface OutputPlan {
  args: string[];
  fileName: string;
  mimeType: string;
  outputPath: string;
}

mkdirSync(scratchRoot, { recursive: true });

const server = createServer((request, response) => {
  // oxlint-disable-next-line promise/prefer-await-to-callbacks, promise/prefer-await-to-then -- Node HTTP request handlers are callback based.
  handleRequest(request, response).catch((error: unknown) => {
    sendError(response, error);
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`ffmpeg-wasm playground: http://127.0.0.1:${port}`);
});

async function handleRequest(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "127.0.0.1"}`);
  assertLoopbackHost(request);
  if (request.method === "GET" && url.pathname === "/") {
    sendIndex(response);
    return;
  }
  if (request.method === "GET" && (url.pathname === "/docs" || url.pathname === "/docs/")) {
    response.writeHead(302, { Location: "https://ffmpeg.sh/docs/" });
    response.end();
    return;
  }
  if (
    request.method === "GET" &&
    /^\/(?:app|command|current-source)\.js(?:\.map)?$/u.test(url.pathname)
  ) {
    const contentType = url.pathname.endsWith(".map") ? "application/json" : "text/javascript";
    await sendFile(response, resolve(compiledPlaygroundDir, url.pathname.slice(1)), {
      "Content-Type": `${contentType}; charset=utf-8`,
    });
    return;
  }
  if (request.method === "GET" && url.pathname === "/styles.css") {
    await sendFile(response, resolve(playgroundDir, "styles.css"), {
      "Content-Type": "text/css; charset=utf-8",
    });
    return;
  }
  if (request.method === "GET" && url.pathname === "/api/sample") {
    assertPlaygroundApiRequest(request);
    await ensureSampleVideo();
    await sendFile(response, sampleVideoPath, {
      "Content-Disposition": `inline; filename="${basename(sampleVideoPath)}"`,
      "Content-Type": "video/webm",
    });
    return;
  }
  if (request.method === "POST" && url.pathname === "/api/probe") {
    assertPlaygroundApiRequest(request);
    await handleProbe(request, response);
    return;
  }
  if (request.method === "POST" && url.pathname === "/api/render") {
    assertPlaygroundApiRequest(request);
    await handleRender(request, response, url);
    return;
  }
  response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  response.end("Not found");
}

async function handleProbe(request: IncomingMessage, response: ServerResponse) {
  await withInputFile(request, async (inputPath) => {
    const result = await runFfprobe(
      ["-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", inputPath],
      { timeoutMs: 30_000 },
    );
    if (result.exitCode !== 0) {
      throw new Error(result.stderrText || "ffprobe failed");
    }
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    response.end(result.stdoutText);
  });
}

async function handleRender(request: IncomingMessage, response: ServerResponse, url: URL) {
  await withInputFile(request, async (inputPath, jobDir) => {
    const operation = parseOperation(url.searchParams.get("op"));
    const plan = buildOutputPlan(operation, inputPath, jobDir, url.searchParams);
    const result = await runFfmpeg(plan.args, { timeoutMs: 120_000 });
    if (result.exitCode !== 0) {
      throw new Error(result.stderrText || "ffmpeg failed");
    }
    const outputBytes = statSync(plan.outputPath).size;
    await sendFile(response, plan.outputPath, {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${plan.fileName}"`,
      "Content-Type": plan.mimeType,
      "X-Ffmpeg-Args": JSON.stringify(plan.args),
      "X-Output-Bytes": String(outputBytes),
      "X-Output-Name": plan.fileName,
    });
  });
}

function buildOutputPlan(
  operation: Operation,
  inputPath: string,
  jobDir: string,
  params: URLSearchParams,
): OutputPlan {
  const { fileName, mimeType } = outputs[operation];
  const outputPath = join(jobDir, fileName);
  const wav = operation === "audio-wav";
  const args = buildCommand(operation, inputPath, outputPath, {
    start: formatSeconds(numberParam(params, "start", 0, 0, 86_400)),
    duration: formatSeconds(numberParam(params, "duration", 5, 0.2, 86_400)),
    frameTime: formatSeconds(numberParam(params, "frameTime", 1, 0, 86_400)),
    width: String(integerParam(params, "width", 1280, 128, 3840)),
    quality: choiceParam(params, "quality", ["small", "balanced", "high"], "balanced"),
    audioBitrate: choiceParam(params, "audioBitrate", ["48k", "96k", "128k", "192k"], "128k"),
    sampleRate: choiceParam(
      params,
      "sampleRate",
      ["16000", "24000", "44100", "48000"],
      wav ? "16000" : "44100",
    ),
    channels: choiceParam(params, "channels", ["1", "2"], wav ? "1" : "2"),
  });
  return { args, fileName, mimeType, outputPath };
}

async function withInputFile(
  request: IncomingMessage,
  fn: (inputPath: string, jobDir: string) => Promise<void>,
) {
  const jobDir = mkdtempSync(join(tmpdir(), "ffmpeg-wasm-playground-"));
  const inputPath = join(jobDir, `input${inputExtension(request)}`);
  try {
    await writeRequestBody(request, inputPath);
    await fn(inputPath, jobDir);
  } finally {
    rmSync(jobDir, { force: true, recursive: true });
  }
}

async function writeRequestBody(request: IncomingMessage, outputPath: string) {
  await new Promise<void>((resolvePromise, reject) => {
    let settled = false;
    let bytes = 0;
    const output = createWriteStream(outputPath);
    const rejectOnce = (error: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      output.destroy();
      reject(error);
    };
    request.on("data", (chunk: Buffer) => {
      bytes += chunk.byteLength;
      if (bytes > maxUploadBytes) {
        rejectOnce(new Error("Input file is too large for the playground"));
        request.destroy();
      }
    });
    request.on("error", rejectOnce);
    output.on("error", rejectOnce);
    output.on("finish", () => {
      if (settled) {
        return;
      }
      settled = true;
      resolvePromise();
    });
    request.pipe(output);
  });
}

async function sendFile(
  response: ServerResponse,
  filePath: string,
  headers: Record<string, string>,
) {
  const size = statSync(filePath).size;
  response.writeHead(200, { ...headers, "Content-Length": String(size) });
  await pipeline(createReadStream(filePath), response);
}

function sendError(response: ServerResponse, error: unknown) {
  if (!(error instanceof HttpError)) {
    console.error("Playground request failed", error);
  }
  if (response.headersSent) {
    response.end();
    return;
  }
  if (error instanceof HttpError) {
    response.writeHead(error.status, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ error: error.message }, null, 2));
    return;
  }
  response.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
  response.end(
    JSON.stringify({ error: "Playground request failed; see server log for details." }, null, 2),
  );
}

function sendIndex(response: ServerResponse) {
  const html = readFileSync(resolve(playgroundDir, "index.html"), "utf8").replace(
    "__PLAYGROUND_TOKEN__",
    requestToken,
  );
  response.writeHead(200, {
    "Content-Length": String(Buffer.byteLength(html)),
    "Content-Type": "text/html; charset=utf-8",
  });
  response.end(html);
}

function assertLoopbackHost(request: IncomingMessage) {
  const host = request.headers.host;
  if (typeof host === "string" && isAllowedAuthority(host)) {
    return;
  }
  throw new HttpError(403, "Playground only accepts loopback Host headers");
}

function assertPlaygroundApiRequest(request: IncomingMessage) {
  if (request.headers["x-playground-token"] !== requestToken) {
    throw new HttpError(403, "Playground request token is missing or invalid");
  }
  if (!hasTrustedBrowserSource(request)) {
    throw new HttpError(403, "Playground API requests must come from the served page");
  }
}

function hasTrustedBrowserSource(request: IncomingMessage) {
  const origin = singleHeader(request.headers.origin);
  if (origin !== undefined) {
    return isAllowedUrl(origin);
  }
  const referer = singleHeader(request.headers.referer);
  return referer !== undefined && isAllowedUrl(referer);
}

function isAllowedUrl(rawUrl: string) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "http:" && isAllowedAuthority(parsed.host);
  } catch {
    return false;
  }
}

function isAllowedAuthority(authority: string) {
  return (
    authority === `127.0.0.1:${port}` ||
    authority === `localhost:${port}` ||
    authority === `[::1]:${port}`
  );
}

function singleHeader(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

class HttpError extends Error {
  public readonly status: number;

  public constructor(status: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

async function ensureSampleVideo() {
  try {
    statSync(sampleVideoPath);
    return;
  } catch {
    // Generate below.
  }
  sampleGeneration ??= generateSampleVideo(sampleVideoPath, { format: "webm" });
  const pendingGeneration = sampleGeneration;
  try {
    await pendingGeneration;
  } finally {
    if (sampleGeneration === pendingGeneration) {
      sampleGeneration = undefined;
    }
  }
}

function isOperation(raw: string | null): raw is Operation {
  return raw !== null && Object.hasOwn(outputs, raw);
}

function parseOperation(raw: string | null): Operation {
  return isOperation(raw) ? raw : "clip-mp4";
}

function inputExtension(request: IncomingMessage) {
  const rawName = request.headers["x-file-name"];
  const name = typeof rawName === "string" ? rawName : "";
  const extension = extname(name).toLowerCase();
  if (/^\.[a-z0-9]{1,8}$/u.test(extension)) {
    return extension;
  }
  return ".mp4";
}

function numberParam(
  params: URLSearchParams,
  name: string,
  fallback: number,
  min: number,
  max: number,
) {
  const raw = params.get(name);
  if (raw === null) {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function integerParam(
  params: URLSearchParams,
  name: string,
  fallback: number,
  min: number,
  max: number,
) {
  return Math.round(numberParam(params, name, fallback, min, max));
}

function choiceParam<const T extends string>(
  params: URLSearchParams,
  name: string,
  choices: readonly T[],
  fallback: T,
): T {
  const value = params.get(name);
  return choices.find((choice) => choice === value) ?? fallback;
}

function formatSeconds(value: number) {
  return String(Math.round(value * 1000) / 1000);
}

function parsePort(raw: string | undefined) {
  const parsed = Number(raw ?? "4173");
  if (Number.isInteger(parsed) && parsed > 0 && parsed < 65_536) {
    return parsed;
  }
  return 4173;
}
