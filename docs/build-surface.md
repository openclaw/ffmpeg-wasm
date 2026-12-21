---
title: Build Surface
description: "Enabled FFmpeg codecs, muxers, demuxers, protocols, and filters."
---

# Build Surface

The build starts with `--disable-all`. The lists below include components that FFmpeg 9.1 enables automatically to support the selected codecs, formats and filters. A demuxer can read a container or stream even when the build lacks a decoder for its audio or video.

## Programs

- `ffmpeg`
- `ffprobe`

## Input Devices

- `lavfi` for wasm-only fixture and sample generation

## Protocols

- `data`
- `fd`
- `file`
- `pipe`

## Demuxers

- `aac`
- `ac3`
- `eac3`
- `flac`
- `hls`
- `image2`
- `matroska`
- `mov`
- `mp3`
- `mpegts`
- `ogg`
- `wav`

## Muxers

- `image2`
- `mov`
- `mp4`
- `mp3`
- `null`
- `rawvideo`
- `segment`
- `wav`
- `webm`

## Decoders

- `aac`
- `flac`
- `h263`
- `h264`
- `hevc`
- `mpeg4`
- `mjpeg`
- `mp3`
- `opus`
- `pcm_s16le`
- `png`
- `vorbis`
- `vp8`
- `vp9`
- `wrapped_avframe`

## Encoders

- `libmp3lame`
- `libvpx` (VP8)
- `h263`
- `mpeg4`
- `opus`
- `pcm_s16le`
- `png`
- `rawvideo`
- `wrapped_avframe`

## Parsers

- `aac`, `ac3`, `flac`, `mpegaudio`, `opus`, `vorbis`
- `h264`, `hevc`, `mjpeg`, `mpeg4video`, `png`, `vp8`, `vp9`

## Filters

- `aformat`, `anull`, `aresample`, `atrim`, `sine`
- `alphamerge`, `crop`, `format`, `hflip`, `metadata`, `null`, `rotate`, `scale`, `select`, `showinfo`, `signalstats`, `testsrc2`, `transpose`, `trim`, `vflip`

## Bitstream Filters

- `aac_adtstoasc`
- `vp9_superframe`
- `vp9_superframe_split`

## External Libraries

- `libmp3lame`
- `libvpx`
- `zlib`

## Size Rule

Only add a codec, muxer, demuxer, filter, or protocol when a real caller needs it. Every build-surface expansion should add a matching proof in `scripts/verify.ts`.
