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
  switch (operation) {
    case "clip-mp4": {
      return [
        "-hide_banner",
        "-loglevel",
        "error",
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
        output,
      ];
    }
    case "poster-png": {
      return [
        "-hide_banner",
        "-loglevel",
        "error",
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
        output,
      ];
    }
    case "video-mp4": {
      return [
        "-hide_banner",
        "-loglevel",
        "error",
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
        output,
      ];
    }
    case "audio-mp3": {
      return [
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        input,
        "-vn",
        "-ac",
        controls.channels,
        "-ar",
        controls.sampleRate,
        "-b:a",
        controls.audioBitrate,
        output,
      ];
    }
    case "audio-wav": {
      return [
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        input,
        "-vn",
        "-ac",
        controls.channels,
        "-ar",
        controls.sampleRate,
        "-sample_fmt",
        "s16",
        output,
      ];
    }
    case "hash-raw": {
      return [
        "-hide_banner",
        "-loglevel",
        "error",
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
        output,
      ];
    }
    default: {
      throw new Error("Unsupported operation");
    }
  }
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
