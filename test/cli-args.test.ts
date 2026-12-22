import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { cliArgumentError } from "../src/cli-host-signals.js";

await test("blank selections and paths cannot silently fall back or write a blank filename", () => {
  for (const value of ["", " ", "\t\n"]) {
    for (const flag of ["-map", "-map_metadata:s:v", "-map_chapters", "-i", "-segment_list"]) {
      assert.ok(cliArgumentError("ffmpeg", [flag, value, "out.mp4"])?.includes(flag) === true);
    }
    for (const flag of ["-show_entries", "-read_intervals", "-o"]) {
      assert.ok(cliArgumentError("ffprobe", [flag, value, "in.mp4"])?.includes(flag) === true);
    }
    assert.ok(cliArgumentError("ffmpeg", ["-i", "in.mp4", "-f", "wav", value]) !== undefined);
  }
});

await test("device enumeration requires a device name", () => {
  for (const tool of ["ffmpeg", "ffprobe"] as const) {
    for (const flag of ["-sources", "-sinks"]) {
      for (const args of [[flag], [flag, ""], [flag, " "], [flag, "-v", "error"]]) {
        assert.ok(cliArgumentError(tool, args)?.includes(flag) === true);
      }
      assert.equal(cliArgumentError(tool, [flag, "lavfi"]), undefined);
    }
  }
});

await test("retain native empty specifiers, attachment names, pipes and option-like filenames", () => {
  assert.equal(
    cliArgumentError("ffprobe", ["-select_streams", "", "-show_entries", "stream=", "-"]),
    undefined,
  );
  assert.equal(
    cliArgumentError("ffmpeg", ["-dump_attachment:t:0", "", "-i", "file.mkv"]),
    undefined,
  );
  assert.equal(cliArgumentError("ffmpeg", ["-map", "-0:a", "-i", "-", "--", "-sinks"]), undefined);
  assert.equal(cliArgumentError("ffprobe", ["-i", "./-sources"]), undefined);
  assert.ok(cliArgumentError("ffprobe", ["-select_streams", " "]) !== undefined);
});

await test("FFmpeg escapes only one filename after --, FFprobe ends option parsing", () => {
  assert.equal(
    cliArgumentError("ffmpeg", ["--", "-out.mkv", "-dump_attachment:t", "", "-i", "input.mkv"]),
    undefined,
  );
  assert.equal(cliArgumentError("ffprobe", ["--", "-sources"]), undefined);
  assert.match(cliArgumentError("ffmpeg", ["--", "-out.mkv", "-sinks"]) ?? "", /device/u);
});

await test("display data may be blank without changing a filename or selection", () => {
  for (const value of ["", "\n  "]) {
    assert.equal(
      cliArgumentError("ffprobe", ["-print_filename", value, "-i", "input.mp4"]),
      undefined,
    );
    for (const tool of ["ffmpeg", "ffprobe"] as const) {
      assert.equal(
        cliArgumentError(tool, ["-dump_separator", value, "-i", "input.mp4"]),
        undefined,
      );
    }
  }
});

await test("an empty bitstream filter list disables a previous filter", () => {
  assert.equal(
    cliArgumentError("ffmpeg", ["-bsf", "vp9_superframe", "-bsf:v", "", "out.mp4"]),
    undefined,
  );
});

await test("blank output paths are rejected after negative values and switches", () => {
  for (const args of [["-map_metadata", "-1"], ["-nostats"]]) {
    assert.notEqual(
      cliArgumentError("ffmpeg", ["-i", "in.wav", "-f", "wav", ...args, "  "]),
      undefined,
    );
  }
});

await test("muxer settings may be empty without masking later blank paths", () => {
  assert.equal(cliArgumentError("ffmpeg", ["-brand", "", "out.mp4"]), undefined);
  assert.notEqual(cliArgumentError("ffmpeg", ["-brand", "", "-nostats", "  "]), undefined);
  assert.notEqual(cliArgumentError("ffmpeg", ["-v", "error", "-map", ""]), undefined);
});

await test("blank auxiliary paths and empty protocol filters cannot widen a command", () => {
  for (const flag of [
    "-segment_header_filename",
    "-graph_file",
    "-/filter:v",
    "-protocol_blacklist",
  ]) {
    for (const value of ["", "   "]) {
      assert.match(cliArgumentError("ffmpeg", [flag, value]) ?? "", /non-blank/u);
    }
  }
});

await test("missing operands cannot use the next switch as a target or restriction", () => {
  for (const flag of ["-protocol_blacklist", "-progress", "-o", "-i", "-segment_list"]) {
    assert.match(
      cliArgumentError("ffprobe", [flag, "-hide_banner", "input.mp4"]) ?? "",
      /argument/u,
    );
  }
  assert.equal(cliArgumentError("ffmpeg", ["-map", "-0:v", "-map_metadata", "-1", "-"]), undefined);
});

await test("empty file-backed scope values are rejected", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ffmpeg-selection-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const selection = join(dir, "selection");
  for (const value of ["", "  "]) {
    writeFileSync(selection, value);
    assert.equal(
      cliArgumentError("ffmpeg", ["-/dump_attachment:t", selection]) === undefined,
      value === "",
    );
    assert.match(cliArgumentError("ffmpeg", ["-/map", selection]) ?? "", /non-blank/u);
  }
  writeFileSync(selection, "0:v");
  assert.equal(cliArgumentError("ffmpeg", ["-/map", selection]), undefined);
});

await test("an option or empty list cannot stand in for a protocol deny list", () => {
  for (const arg of ["--", "-?", "-/filter", "-hide_banner", ",", " , ", "file ", "file, pipe"]) {
    assert.notEqual(
      cliArgumentError("ffprobe", ["-protocol_blacklist", arg, "input.mp4"]),
      undefined,
    );
  }
  assert.equal(
    cliArgumentError("ffprobe", ["-protocol_blacklist", "pipe,data", "input.mp4"]),
    undefined,
  );
});

await test("map values require a readable regular file", () => {
  assert.match(
    cliArgumentError("ffmpeg", ["-/dump_attachment:t", tmpdir()]) ?? "",
    /regular file/u,
  );
  assert.match(cliArgumentError("ffmpeg", ["-/map", tmpdir()]) ?? "", /regular file/u);
});

await test("a missing display operand cannot swallow a restriction", () => {
  for (const flag of [
    "-an",
    "-vn",
    "-map",
    "-protocol_blacklist",
    "-show_streams",
    "-noshow_private_data",
  ]) {
    assert.match(
      cliArgumentError("ffmpeg", ["-dump_separator", flag, "-i", "in.mp4"]) ?? "",
      /Missing/u,
    );
  }
  assert.equal(
    cliArgumentError("ffmpeg", ["-dump_separator", "", "-an", "-i", "in.mp4"]),
    undefined,
  );
});

await test("literal display text, native switches and interval bounds remain distinct", () => {
  assert.equal(
    cliArgumentError("ffprobe", ["-print_filename", "-camera.mp4", "-dump_separator", "---"]),
    undefined,
  );
  assert.match(cliArgumentError("ffmpeg", ["-stats_mux_pre_fmt", "-xerror"]) ?? "", /Missing/u);
  assert.match(cliArgumentError("ffprobe", ["-read_intervals", "%+1,%"]) ?? "", /start or end/u);
  assert.equal(cliArgumentError("ffprobe", ["-read_intervals", "%+20,30%"]), undefined);
});

await test("optional maps require a target, and empty muxer settings remain explicit", () => {
  for (const map of ["?", ":a?", "-?"]) {
    assert.match(cliArgumentError("ffmpeg", ["-map", map]) ?? "", /Expected|Missing/u);
  }
  for (const map of ["0", "0:a?", "[out]", "-0:s?"]) {
    assert.equal(cliArgumentError("ffmpeg", ["-map", map]), undefined);
  }
  assert.match(cliArgumentError("ffmpeg", ["-brand", "-xerror"]) ?? "", /Missing/u);
  assert.equal(
    cliArgumentError("ffmpeg", ["-brand", "", "-xerror", "-flags", "-bitexact"]),
    undefined,
  );
});

await test("local prefixes cannot hide a blank filename", () => {
  for (const name of ["./   ", "file:   ", "file:dir/\t", "/dir/  "]) {
    assert.notEqual(cliArgumentError("ffmpeg", ["-f", "wav", name]), undefined);
    assert.notEqual(cliArgumentError("ffprobe", ["-o", name]), undefined);
    assert.notEqual(cliArgumentError("ffmpeg", ["-segment_header_filename", name]), undefined);
  }
  assert.equal(
    cliArgumentError("ffmpeg", ["-i", "file:my clip.mp4", "-f", "wav", "pipe:1"]),
    undefined,
  );
});

await test("metadata and disposition operands cannot silently change the selected streams", () => {
  assert.match(cliArgumentError("ffmpeg", ["-disposition:s", "-an"]) ?? "", /Missing/u);
  assert.match(cliArgumentError("ffmpeg", ["-map_metadata", ":g"]) ?? "", /index/u);
  assert.equal(
    cliArgumentError("ffmpeg", ["-disposition:a", "-default", "-map_metadata", "-1"]),
    undefined,
  );
});

await test("informational switches take no required value and cannot replace a missing one", () => {
  for (const flag of ["-version", "--help", "-formats", "-filters", "-codecs"]) {
    assert.equal(cliArgumentError("ffprobe", [flag, "-hide_banner"]), undefined);
    assert.match(cliArgumentError("ffprobe", ["-print_filename", flag]) ?? "", /Missing/u);
  }
});

await test("a missing separator cannot turn a discard value into an output filename", () => {
  assert.match(
    cliArgumentError("ffmpeg", ["-dump_separator", "-discard:a", "all", "-i", "in.mp4"]) ?? "",
    /Missing/u,
  );
  assert.equal(cliArgumentError("ffmpeg", ["-discard:a", "all", "-i", "in.mp4"]), undefined);
});

await test("a missing separator cannot turn the requested frame size into an output file", () => {
  assert.match(
    cliArgumentError("ffmpeg", ["-f", "mp4", "-dump_separator", "-s", "320x240", "out.mp4"]) ?? "",
    /Missing/u,
  );
});

await test("a missing display operand cannot consume a codec or format AVOption", () => {
  for (const option of [
    "-threads",
    "-threads:v",
    "-cpu-used",
    "-brand",
    "-probesize",
    "-dec",
    "-vb",
    "-athreads",
    "-sb",
  ]) {
    assert.match(
      cliArgumentError("ffmpeg", ["-dump_separator", option, "4", "out.wav"]) ?? "",
      /Missing/u,
    );
  }
});

await test("native flag removals and directory log prefixes remain valid", () => {
  for (const [option, value] of [
    ["-disposition:a:0", "-original"],
    ["-disposition:s", "-metadata"],
    ["-flags", "-loop"],
    ["-movflags", "-dash"],
    ["-passlogfile", "./logs/"],
  ]) {
    assert.equal(cliArgumentError("ffmpeg", [option, value]), undefined);
  }
  assert.notEqual(cliArgumentError("ffmpeg", ["-passlogfile", " "]), undefined);
});

await test("protocol names are case-sensitive and option files must be local", () => {
  for (const protocol of ["FILE", "File", "ALL"]) {
    assert.match(
      cliArgumentError("ffprobe", ["-protocol_blacklist", protocol]) ?? "",
      /protocol list/u,
    );
  }
  assert.match(
    cliArgumentError("ffprobe", ["-/protocol_blacklist", "data:,"]) ?? "",
    /regular file/u,
  );
});

await test("segment selection, HLS checks and stream maps require explicit values", () => {
  for (const option of ["-extension_picky", "-reference_stream"]) {
    assert.notEqual(cliArgumentError("ffmpeg", [option, ""]), undefined);
  }
  for (const map of ["0:", "0:?", "-1:?"]) {
    assert.notEqual(cliArgumentError("ffmpeg", ["-map", map]), undefined);
  }
  assert.equal(
    cliArgumentError("ffmpeg", ["-extension_picky", "0", "-reference_stream", "auto"]),
    undefined,
  );
});

await test("segment playlist flags accept removals and reject missing operands", () => {
  for (const value of ["-cache", "-live", "-cache+live"]) {
    assert.equal(cliArgumentError("ffmpeg", ["-segment_list_flags", value]), undefined);
  }
  for (const value of ["", " ", "-an"]) {
    assert.notEqual(cliArgumentError("ffmpeg", ["-segment_list_flags", value]), undefined);
  }
});

await test("explicit metadata selectors and bitstream filter lists cannot be whitespace", () => {
  for (const args of [
    ["-map_metadata:s:", "0:g"],
    ["-map_metadata", "0:s:"],
    ["-bsf:v", " "],
  ]) {
    assert.notEqual(cliArgumentError("ffmpeg", args), undefined);
  }
  assert.equal(cliArgumentError("ffmpeg", ["-map_metadata:s:a", "0:s:v", "-bsf:v", ""]), undefined);
});

await test("a trailing delimiter cannot broaden an audio track selection", () => {
  for (const value of ["0:a:", "0:a:?", "0:a:   ", "0:v:"]) {
    assert.notEqual(cliArgumentError("ffmpeg", ["-map", value]), undefined);
  }
  assert.notEqual(cliArgumentError("ffprobe", ["-select_streams", "a:"]), undefined);
  assert.equal(cliArgumentError("ffprobe", ["-select_streams", "a:0"]), undefined);
  assert.equal(cliArgumentError("ffmpeg", ["-map", "0:a:0?"]), undefined);
});

await test("per-stream options cannot silently target every stream of a type", () => {
  for (const flag of ["-bsf:v:", "-filter:v:", "-c:a:", "-disposition:s:", "-frames:v:  "]) {
    assert.match(cliArgumentError("ffmpeg", [flag, ""]) ?? "", /stream selector/u);
  }
  assert.equal(cliArgumentError("ffmpeg", ["-codec:", "copy", "-bsf:v", ""]), undefined);
});

await test("explicit stream IDs and selectors may omit the default input index", () => {
  for (const map of ["#0x2dc", "#1", "i:1", "v:0?", "a", "-a", "-0:v:0", "-#0x1"]) {
    assert.equal(cliArgumentError("ffmpeg", ["-map", "0", "-map", map]), undefined);
  }
  for (const flag of ["-an", "-t", "-s", "-s:0", "-i", "-v", "-"]) {
    assert.notEqual(cliArgumentError("ffmpeg", ["-map", flag]), undefined);
  }
  assert.equal(cliArgumentError("ffmpeg", ["-map", "-0:t"]), undefined);
});

await test("both loglevel spellings can remove the level prefix", () => {
  for (const tool of ["ffmpeg", "ffprobe"] as const) {
    for (const flag of ["-v", "-loglevel"]) {
      assert.equal(cliArgumentError(tool, [flag, "-level", "-i", "input.mp4"]), undefined);
      assert.match(cliArgumentError(tool, [flag, "-an"]) ?? "", /Missing/u);
    }
  }
});

await test("a missing log level must not redirect media to a codec level", () => {
  for (const flag of ["-v", "-loglevel"]) {
    assert.match(cliArgumentError("ffmpeg", [flag, "-level", "3", "out.wav"]) ?? "", /Ambiguous/u);
    for (const value of ["0x3", "3e0", "3.e0", "3.1", "unknown", "default", "1+2", "1/2"]) {
      assert.match(
        cliArgumentError("ffmpeg", [flag, "-level", value, "out.wav"]) ?? "",
        /Ambiguous/u,
      );
    }
    for (const output of ["./3", "out.wav", "out.rgb", "out.YUV", "image.jpg", "pipe:1", "-"]) {
      assert.equal(cliArgumentError("ffmpeg", [flag, "-level", output]), undefined);
    }
    assert.equal(cliArgumentError("ffprobe", [flag, "-level", "3"]), undefined);
  }
});

await test("protocol allowlists can start with a native exclusion", () => {
  for (const tool of ["ffmpeg", "ffprobe"] as const) {
    assert.equal(
      cliArgumentError(tool, ["-protocol_whitelist", "-file,pipe", "-i", "pipe:0"]),
      undefined,
    );
    assert.notEqual(cliArgumentError(tool, ["-protocol_whitelist", "-file,file,pipe"]), undefined);
    assert.match(cliArgumentError(tool, ["-protocol_whitelist", "-fd", "3"]) ?? "", /Missing/u);
    assert.match(cliArgumentError(tool, ["-protocol_whitelist", "-hide_banner"]) ?? "", /Missing/u);
  }
});

await test("an empty metadata value is distinct from a missing stream index", () => {
  assert.notEqual(cliArgumentError("ffmpeg", ["-map", "0:m:title:   "]), undefined);
  assert.equal(cliArgumentError("ffprobe", ["-select_streams", "m:title:"]), undefined);
  assert.equal(
    cliArgumentError("ffmpeg", ["-map", "0:m:title:", "-c:m:title:", "copy"]),
    undefined,
  );
  assert.notEqual(cliArgumentError("ffprobe", ["-select_streams", "a:"]), undefined);
});

await test("empty metadata values only apply to stream-scoped metadata maps", () => {
  assert.notEqual(cliArgumentError("ffmpeg", ["-map_metadata", "0:g:m:title:"]), undefined);
  assert.notEqual(cliArgumentError("ffmpeg", ["-map_metadata:g:m:title:", "0:g"]), undefined);
  assert.equal(cliArgumentError("ffmpeg", ["-map_metadata:s:m:title:", "0:s:m:title:"]), undefined);
});

await test("stream selection belongs in the map value and chapter indices are required", () => {
  assert.notEqual(cliArgumentError("ffmpeg", ["-map:m:language:", "0"]), undefined);
  assert.notEqual(cliArgumentError("ffmpeg", ["-map_metadata", "0:c:?"]), undefined);
});

await test("only stream-scoped metadata options accept an empty tag value selector", () => {
  for (const flag of ["-metadata", "-keep_metadata", "-map_metadata"]) {
    assert.notEqual(cliArgumentError("ffmpeg", [`${flag}:c:m:language:`, "title="]), undefined);
    assert.equal(cliArgumentError("ffmpeg", [`${flag}:s:m:language:`, "0:g"]), undefined);
  }
});

await test("chapter and program metadata require an explicit index", () => {
  for (const scope of ["c", "p"]) {
    assert.notEqual(cliArgumentError("ffmpeg", ["-map_metadata", `0:${scope}`]), undefined);
    assert.notEqual(cliArgumentError("ffmpeg", ["-map_metadata", `:${scope}:1`]), undefined);
    assert.equal(cliArgumentError("ffmpeg", ["-map_metadata", `0:${scope}:0x1`]), undefined);
    assert.notEqual(cliArgumentError("ffmpeg", [`-metadata:${scope}`, "title="]), undefined);
    assert.equal(
      cliArgumentError("ffmpeg", [`-map_metadata:${scope}:0`, `0:${scope}:1`]),
      undefined,
    );
  }
});

await test("metadata indices tolerate line endings but protocol names match literally", () => {
  assert.equal(cliArgumentError("ffmpeg", ["-map_metadata", "0:c:0\n"]), undefined);
  assert.equal(cliArgumentError("ffmpeg", ["-map_metadata", "0:c: 1"]), undefined);
  assert.notEqual(cliArgumentError("ffmpeg", ["-map_metadata", "0:c:\u00A01"]), undefined);
  assert.notEqual(cliArgumentError("ffmpeg", ["-map_metadata", "\u00A01:c:1"]), undefined);
  assert.notEqual(cliArgumentError("ffmpeg", ["-map_metadata", "0:c:  "]), undefined);
  assert.notEqual(
    cliArgumentError("ffprobe", ["-protocol_whitelist", "file, -file,pipe"]),
    undefined,
  );
});

await test("metadata opt-outs do not select a chapter or program", () => {
  for (const flag of ["-map_metadata:c", "-map_metadata:p"]) {
    for (const value of ["-1", "-1:s", "-1:c", "-1:s:a", "-0x01:p", "-01:g"]) {
      assert.equal(cliArgumentError("ffmpeg", [flag, value]), undefined);
    }
    assert.notEqual(cliArgumentError("ffmpeg", [flag, "0:g"]), undefined);
  }
});

await test("metadata mappings require the whole input index and a scope delimiter", () => {
  for (const value of ["08", "0 c", "0x", "0.5:g"]) {
    assert.notEqual(cliArgumentError("ffmpeg", ["-map_metadata", value]), undefined);
  }
  assert.equal(cliArgumentError("ffmpeg", ["-map_metadata", "0x1:g"]), undefined);
});

await test("metadata selectors may end with literal colons or question marks", () => {
  for (const selector of ["m:title:Part:?", "m:title:Part:", "m:title:?"]) {
    assert.equal(cliArgumentError("ffprobe", ["-select_streams", selector]), undefined);
    assert.equal(cliArgumentError("ffmpeg", ["-reference_stream", selector]), undefined);
  }
});

await test("optional map delimiters cannot mask a whitespace-only metadata filter", () => {
  for (const map of ["0:m:language:   :?", "0:m:language::?"]) {
    assert.notEqual(cliArgumentError("ffmpeg", ["-map", map]), undefined);
  }
  assert.equal(cliArgumentError("ffmpeg", ["-map", "0:m:language:eng:?"]), undefined);
  assert.equal(cliArgumentError("ffmpeg", ["-map", "0:m:title:?"]), undefined);
  assert.notEqual(cliArgumentError("ffmpeg", ["-map", "0:m:title:Part:"]), undefined);
  assert.equal(cliArgumentError("ffmpeg", ["-map", String.raw`0:m:title:Part\:`]), undefined);
});
