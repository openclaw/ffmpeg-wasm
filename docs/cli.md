---
title: CLI
description: "Use ffmpeg-wasm and ffprobe-wasm like local FFmpeg entrypoints."
---

# CLI

The package declares two binaries:

- `ffmpeg-wasm`
- `ffprobe-wasm`

During local development, call the compiled entrypoints directly after `pnpm build`.

Run either entrypoint with `--help` for usage or `--version` for the underlying FFmpeg version. The native `-version` spelling also works.

The CLIs reject blank filenames and selections such as `-map "$streams"` or `-show_entries "$fields"` when the shell variable is empty. Omit `-protocol_blacklist` to leave protocols unrestricted. A blank deny list is rejected because it would allow every protocol. Use lowercase, comma-separated protocol names without spaces. Prefix paths starting with a dash with `./` when passing them as option values. File-backed selections and filenames require readable regular files so the CLI can check their contents. For pipe-only input, use `-protocol_whitelist pipe`. FFmpeg 9.1 matches positive entries literally. Use `-protocol_blacklist file` to explicitly forbid files. Conflicting entries such as `-file,file` are rejected. Supply a device name with `-sources` and `-sinks`. Display values for `-dump_separator` and `-print_filename` may contain only whitespace or be empty. FFprobe's `-select_streams ""` matches all streams, and FFmpeg's `-dump_attachment:t ""` takes the filename from attachment metadata. An empty output bitstream filter list (`-bsf:v ""`) clears a previous filter. Give each `-read_intervals` entry at least one bound, such as `%+20`, or omit the option to probe the whole file. Use `-map 0` to select all streams from input zero. Explicit selectors such as `-map '#0x2dc'` use the first input by default. Use an explicit input number for exclusions that look like options, such as `-map -0:t` instead of `-map -t`. After a colon, give a stream selector such as `-map 0:a?`. Choose `-reference_stream auto` for automatic segment selection.

Use `-loglevel -level` or `-v -level` to remove the log prefix. If an output without a standard media extension immediately follows this toggle, prefix the path with `./` so it cannot be mistaken for an encoder level.

## Probe Duration

```sh
node lib/src/ffprobe-cli.js \
  -v error \
  -show_entries format=duration \
  -of default=noprint_wrappers=1:nokey=1 \
  input.mp4
```

## Probe Stream Metadata

FFprobe 9.1 can omit the empty `programs` and `stream_groups` arrays when you request only stream fields. If your parser needs those sections, request them explicitly. This command also works with FFprobe 9.0.2.

```sh
node lib/src/ffprobe-cli.js \
  -v error \
  -show_entries stream=codec_name,width,height:program:stream_group \
  -of json \
  input.mp4
```

## Extract Speech WAV

```sh
node lib/src/cli.js \
  -hide_banner \
  -loglevel error \
  -i input.mp4 \
  -vn \
  -ac 1 \
  -ar 16000 \
  audio.wav
```

## Make a Fast MP4 Clip

```sh
node lib/src/cli.js \
  -hide_banner \
  -loglevel error \
  -ss 0 \
  -i input.mp4 \
  -t 5 \
  -map 0:v:0 \
  -map "0:a?" \
  -c copy \
  -movflags +faststart \
  clip.mp4
```

This is a stream-copy clip, not H.264 re-encoding. It stays small and LGPL-friendly by avoiding GPL encoders.
