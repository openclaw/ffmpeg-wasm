# Changelog

## Unreleased

- Wait seven days before Dependabot proposes routine GitHub Actions updates.

## 0.2.1 - 2026-12-22

**Highlights:** FFmpeg and FFprobe now reject blank arguments that could select every stream or write to a whitespace-only filename. Both CLIs also accept `--version` on its own.

- Reject blank CLI arguments that could select every stream or write to a whitespace filename. Use regular files for file-backed selections and filenames, and prefix dash-leading paths with `./`. Keep native empty stream specifiers and attachment names, require a device for source and sink listings, and accept standalone `--version` on both CLIs.
- Update the development cleanup tool to rimraf 6.1.6.

## 0.2.0 - 2026-12-21

**Highlights:** FFprobe 9.1 can omit empty `programs` and `stream_groups` arrays from stream-only JSON. Concurrent playground requests now share a complete WebM sample, and the development tools include security fixes for ws, minimatch and semver.

- Build with FFmpeg 9.1, Emscripten 6.0.13 and Node 24.24.0. FFprobe can now omit empty grouping arrays from stream-only JSON. [Request the sections explicitly](docs/cli.md#probe-stream-metadata) for consistent output across versions. Update the local Pages and development tools to pick up patched ws, minimatch and semver dependencies.
- Keep incomplete playground samples out of the cache so concurrent requests wait for a complete WebM and failed renders can retry.

## 0.1.3 - 2026-12-11

**Highlights:** The browser workbench keeps the selected file and its output in sync during downloads and saves, and skips the lossless MP4 clipping option for VP8 input.

- Clear the playground worker timers when a browser tool request fails to start.
- Keep a newly selected file active when an earlier playground sample download finishes or fails.
- Run the Emscripten 6.0.11 compiler with the pinned Node.js 24.22.1 runtime in CI, Pages, and release builds.
- Update the local Pages toolchain to Wrangler 4.153.0, which brings in patched sharp and Undici versions while retaining the workerd TLS distrust policy.
- Update the development cleanup command to rimraf 6.1.4, which uses patched versions of glob and minimatch.
- Pin the shared source-release workflow to a reviewed commit with complete release listing and exact-byte draft retry checks.
- Batch main CodeQL analysis weekly while preserving PR and manual scans.
- Keep the workbench Save dialog tied to the selected render so a newer output cannot be written under an older filename.
- Disable lossless MP4 clipping in the playground when the selected video's codec is VP8.
- Include conversion outputs and browser screenshots in the CI verification artifact.

## 0.1.2 - 2026-10-23

**Highlights:** Preserve successful partial-stdin media output and keep workbench results tied to the selected source.

- Resolve FFmpeg/FFprobe calls that exit successfully after reading only part of a `stdin` payload, such as probing piped media or `-t`/`-frames` limits, instead of rejecting with `EPIPE` and discarding the output. Thanks @parth-garg01.
- Ignore probe results, render output, progress, and render-save status from a replaced source, keeping the newly selected file's state intact in both workbench backends. Thanks @SebTardif.
- Refresh Emscripten to 6.0.11, pnpm, Node types, formatting, lint, and deployment tooling while retaining Node 24+, the 48-hour dependency cooldown, and disabled dependency build scripts.
- Use the hardened Node 24.22.1 runtime for release checks. Thanks @joshavant.

## 0.1.1 - 2026-09-24

**Highlights:** Reliable large outputs and subprocess cleanup, lower memory retention in the workbench, and refreshed FFmpeg and Emscripten patch releases with the same Node 24+ runtime requirement.

- Keep runner output pipes blocking and complete writes before exit, preserving large FFprobe JSON, binary output, and failure diagnostics in APIs and CLIs.
- Preserve timeout errors when terminating FFmpeg/FFprobe interrupts a pending stdin write, instead of reporting a secondary broken-pipe error.
- Terminate FFmpeg/FFprobe children when stdin setup or writes fail, preserving the original error without leaving a process running after rejection.
- Release the previous rendered media Blob URL when loading a new source in the workbench, avoiding retained output buffers during repeated editing.
- Update the wasm build to FFmpeg 9.0.2 and Emscripten 6.0.10 for upstream media parsing and compiler fixes.

## 0.1.0 - 2026-09-05

**Highlights:** Lightweight FFmpeg and FFprobe WebAssembly for Node 24+, with CLI and TypeScript APIs plus the browser-only media workbench at `ffmpeg.sh`.

- Inspect media, extract WAV or MP3 audio, resize MP4 video, create PNG thumbnails, stream raw video, and segment audio without a native FFmpeg installation.
- Edit and preview media locally in the `ffmpeg.sh` workbench: sample loading, editable FFmpeg commands, size and quality presets, MP3 output, poster-frame selection, render progress, and browser save/download support.
- Run uploads, probing, and MP4/MP3 rendering in a dedicated browser ffmpac worker, with no server backend required for the static workbench.
- Use CLI-compatible `ffmpeg-wasm` and `ffprobe-wasm` entrypoints, binary-safe buffered APIs (`runFfmpeg`, `runFfprobe`), and streaming APIs (`execFfmpeg`, `execFfprobe`).
- Configure asset directories, working directories, environment, stdin, and timeouts; support stdin/stdout pipes and automatic FFmpeg `-nostdin` without breaking explicit pipe input.
- Keep host signal handling under application control when using the library, with exception-safe `onSpawn` setup and conventional child signal exit codes; preserve SIGHUP/SIGINT/SIGTERM forwarding and forced termination in both CLIs. Thanks @SebTardif.
- Handle closed stdin, stdout, and stderr pipes without unhandled EPIPE crashes, including output piped to short-lived consumers. Thanks @SebTardif.
- Validate browser-issued media URLs and keep unexpected playground server error details in server logs. Thanks @vincentkoc.
- Build narrow FFmpeg `n9.0.1` and libvpx `v1.17.0` assets with pinned LAME and Emscripten `6.0.1`, supporting MPEG-4, MP3, VP8/Opus WebM, and lossless MP4/MOV stream-copy clips with faststart metadata.
- Keep wrapper code MIT licensed and generated FFmpeg assets LGPL-2.1-or-later, copy generated license files alongside wasm assets, and avoid GPL/nonfree build options.
- Provide build, CLI, API, licensing, and downstream integration documentation, a local playground, and static workbench/docs deployment with the cross-origin isolation headers required by browser wasm.
- Verify generated media entirely through wasm, including API/CLI conversions, codec and dimension assertions, pipes, PNG frames, raw byte equality, segmentation, failures, real OS signals, and Chrome-driven server/static browser rendering; publish CI proof artifacts and audit distributions for native executables.
- Refresh TypeScript, pnpm, Node types, formatting, deployment tooling, and pinned GitHub Actions while retaining the Node 24 runtime floor, 48-hour package release delay, and disabled dependency build scripts. Thanks @vincentkoc.
