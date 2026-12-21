export const outputs = {
  "audio-mp3": { fileName: "audio.mp3", mimeType: "audio/mpeg" },
  "audio-wav": { fileName: "audio.wav", mimeType: "audio/wav" },
  "clip-mp4": { fileName: "clip.mp4", mimeType: "video/mp4" },
  "hash-raw": { fileName: "frame-gray.raw", mimeType: "application/octet-stream" },
  "poster-png": { fileName: "poster.png", mimeType: "image/png" },
  "video-mp4": { fileName: "smaller.mp4", mimeType: "video/mp4" },
} as const;

export type Operation = keyof typeof outputs;

interface CommandControls {
  start: string;
  duration: string;
  frameTime: string;
  width: string;
  quality: string;
  channels: string;
  sampleRate: string;
  audioBitrate: string;
}

export function buildCommand(
  operation: Operation,
  input: string,
  output: string,
  controls: CommandControls,
): string[] {
  const args = ["-hide_banner", "-loglevel", "error"];
  switch (operation) {
    case "clip-mp4": {
      args.push(
        "-ss",
        controls.start,
        "-i",
        input,
        "-t",
        controls.duration,
        "-map",
        "0:v:0",
        "-map",
        "0:a?",
        "-c",
        "copy",
        "-movflags",
        "+faststart",
      );
      break;
    }
    case "poster-png": {
      args.push(
        "-ss",
        controls.frameTime,
        "-i",
        input,
        "-frames:v",
        "1",
        "-vf",
        `scale=${controls.width}:-2`,
        "-update",
        "1",
      );
      break;
    }
    case "video-mp4": {
      args.push(
        "-ss",
        controls.start,
        "-i",
        input,
        "-t",
        controls.duration,
        "-vf",
        `scale=${controls.width}:-2,format=yuv420p`,
        "-c:v",
        "mpeg4",
        "-q:v",
        videoQuality(controls.quality),
        "-an",
        "-movflags",
        "+faststart",
      );
      break;
    }
    case "audio-mp3":
    case "audio-wav": {
      args.push("-i", input, "-vn", "-ac", controls.channels, "-ar", controls.sampleRate);
      if (operation === "audio-mp3") {
        args.push("-b:a", controls.audioBitrate);
      } else {
        args.push("-sample_fmt", "s16");
      }
      break;
    }
    case "hash-raw": {
      args.push(
        "-ss",
        controls.frameTime,
        "-i",
        input,
        "-frames:v",
        "1",
        "-vf",
        "scale=32:32,format=gray",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "gray",
      );
      break;
    }
    default: {
      throw new Error("Unsupported operation");
    }
  }
  args.push(output);
  return args;
}

function videoQuality(quality: string) {
  if (quality === "high") {
    return "2";
  }
  if (quality === "small") {
    return "9";
  }
  return "5";
}

export function formatSeconds(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}
