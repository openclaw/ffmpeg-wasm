import type { ChildProcess } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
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

// FFmpeg 9.1 switches without operands (ffmpeg_opt.c, ffprobe.c and opt_common.h).
// Other options consume the next token, even if it looks like a switch.
const switches = new Set(
  `
  L license h ? help -help version buildconf formats muxers demuxers devices codecs
  decoders encoders bsfs protocols filters pix_fmts layouts sample_fmts dispositions
  colors hwaccels sections hide_banner report bitexact find_stream_info
  y n ignore_unknown copy_unknown recast_media accurate_seek benchmark benchmark_all
  stdin dump hex re copyts start_at_zero shortest xerror copyinkf print_graphs
  auto_conversion_filters stats debug_ts display_hflip display_vflip vn vstats force_fps
  autorotate autoscale fix_sub_duration_heartbeat an sn fix_sub_duration dn
  unit prefix byte_binary_prefix sexagesimal pretty show_data show_error show_format
  show_frames show_packets show_programs show_stream_groups show_streams show_chapters
  count_frames count_packets show_program_version show_library_versions show_versions
  show_pixel_formats show_private_data private analyze_frames
`
    .trim()
    .split(/\s+/u),
);

const pathOptions = new Set(
  `
  i o segment_header_filename segment_list graph_file attach dump_attachment progress
  print_graphs_file vstats_file sdp_file stats_enc_pre stats_enc_post
  stats_mux_pre fpre filter_script filter_complex_script
`
    .trim()
    .split(/\s+/u),
);

function blankFilename(value: string): boolean {
  const local = value.startsWith("file:") ? value.slice(5) : value;
  if (!value.startsWith("file:") && /^[a-z]+:/iu.test(value)) {
    return false;
  }
  return local.slice(local.lastIndexOf("/") + 1).trim() === "";
}

const scopeOptions = new Set([
  ...pathOptions,
  ...`
  bsf passlogfile dec s discard dframes program stream_group streamid keep_metadata timecode timelimit
  f map map_metadata map_chapters show_entries select_streams read_intervals
  stream_loop ss sseof t to timestamp itsoffset fs frames vframes aframes
  segment_frames segment_times segment_time segment_start_number
  segment_list_size segment_time_delta segment_format segment_list_type
  initial_offset min_seg_duration segment_clocktime_offset segment_clocktime_wrap_duration
  fd stats_period extension_picky reference_stream ignore_chapters ignore_editlist ignore_length
  skip_unknown_pmt scan_all_pmts segment_atclocktime segment_list_flags break_non_keyframes
  use_absolute_path enable_drefs use_editlist advanced_editlist prefer_x_start export_path_metadata
  skip_frame skip_idct skip_loop_filter start_number_range frames_per_packet
  filter_hw_device hwaccel_device init_hw_device ac ch_layout channel_layout
  live_start_index start_number isync itsscale output_ts_offset
  codec_whitelist format_whitelist protocol_whitelist protocol_blacklist
  allowed_extensions allowed_segment_extensions vf af filter filter_complex lavfi
`
    .trim()
    .split(/\s+/u),
]);

// FFmpeg 9.1 value options followed by AVOptions from both tools’ -h full output.
const valueOptions = new Set(
  `
  - -version
  ab abort_on acodec apad apply_cropping apre aq ar aspect atag b bits_per_raw_sample c
  canvas_size chroma_intra_matrix codec content_light copypriorss copytb cpucount cpuflags
  data_dump_format dcodec display_rotation disposition drop_changed dts_delta_threshold
  dts_error_threshold enc_time_base filter_buffered_frames filter_complex_threads
  filter_threads force_key_frames fps_mode fpsmax frame_drop_threshold guess_layout_max
  hwaccel hwaccel_output_format inter_matrix intra_matrix loglevel mastering_display max_alloc
  max_error_rate max_muxing_queue_size metadata muxdelay muxing_queue_data_threshold
  muxpreload of output_format pass pix_fmt pre print_filename print_format print_graphs_format
  profile q qscale r rc_override readrate readrate_catchup readrate_initial_burst
  reinit_filter reinit_opts sample_fmt scodec seek_timestamp shortest_buf_duration
  show_data_hash show_log show_optional_fields sinks sources spre stag stats_enc_post_fmt
  stats_enc_pre_fmt stats_mux_pre_fmt stereo3d tag target thread_queue_size time_base v vcodec
  vpre vstats_version vtag
  abr activation_bytes advanced_editlist allow_raw_vfw alpha_mode alphablend alternate_scan
  analyzeduration apply_defdispwin apply_phase_inv arnr-maxframes arnr-strength arnr-type
  arnr_max_frames arnr_strength arnr_type async atomic_writing audible_fixed_key audible_iv
  audible_key audio_preload audio_service_type auto-alt-ref avioflags avoid_negative_ts
  b_qfactor b_qoffset b_sensitivity b_strategy bf bidir_refine blocksize border_mask brand
  brd_scale break_non_keyframes bt bufsize bug center_mix_level channel_order cheby
  chroma_elim_threshold chroma_sample_location chunk_duration chunk_size clev
  cluster_size_limit cluster_time_limit cmp color_primaries color_range color_trc colorspace
  comp_duration compression_level copyright correct_ts_overflow cpu-used crf cryptokey
  cues_to_front cutoff dark_mask dash dash_track_number data_partitioning dc dct deadline
  debug decryption_key decryption_keys default_mode dia_size discard_damaged_percentage
  dither_method dither_scale dpi dpm drop-threshold dst_format dst_h_chr_pos dst_range
  dst_v_chr_pos dsth dstw dual_mono_mode dump_separator dumpgraph duration_probesize ec
  empty_hdlr_name enable_drefs enable_er encryption_key encryption_kid encryption_scheme
  err_detect error-resilient error_rate exact_rational export_all export_path_metadata
  export_side_data export_xmp extension_picky extern_huff extra_hw_frames f_err_detect
  f_strict fdebug fflags field_order filter_size filter_type first_pts fix_teletext_pts flags
  flags2 flipped_raw_rgb flush_packets follow formatprobesize fpsprobesize frag_duration
  frag_interleave frag_size fragment_index frame_pts frame_size framerate g gamma
  global_quality graph http_multiple http_persistent http_seekable hwaccel_flags i_qfactor
  i_qoffset ichl id3v2_version idct ignore_chapters ignore_editlist ignore_length ildctcmp
  in_chlayout in_sample_fmt in_sample_rate increment_tc indexmem individual_header_trailer
  intent interleaved_read internal_sample_fmt intra_penalty iods_audio_profile
  iods_video_profile is_avc isf ism_lookahead isr joint_stereo kaiser_beta keyint_min
  lag-in-frames last_pred lcevc-dec-params level lfe_mix_level linear_interp live lmax lmin
  loop lowres luma_elim_threshold lumi_mask m3u8_hold_counters matrix_encoding max-intra-rate
  max_delay max_interleave_delta max_packet_size max_pixels max_probe_packets max_reload
  max_samples max_size max_soft_comp max_streams max_stts_delta max_ts_probe maxrate mb_info
  mbcmp mbd mblmax mblmin me_range mepc mepre merge_pmt_versions metadata_header_padding
  min_comp min_frag_duration min_hard_comp minrate moov_size motion_est mov_gamma movflags
  movie_timescale mpeg_quant mpv_flags mv0_threshold nal_length_size noise-sensitivity
  noise_reduction noref_gray nssew obmc ochl opus_delay original osf osr out_chlayout
  out_sample_fmt out_sample_rate output_sample_bits overshoot-pct p_mask packetsize param0
  param1 pattern_type peak_block_size peak_format peak_ppv phase_shift pixel_format pkt_size
  pre_dia_size precision precmp pred prefer_libcurl prefer_x_start probesize protocol_opts ps
  qblur qcomp qdiff qmax qmin qsquish quality quantizer_noise_shaping raw_packet_size
  rc_buf_aggressivity rc_eq rc_init_cplx rc_init_occupancy rc_lookahead rc_max_vbv_use
  rc_min_vbv_use rc_qmod_amp rc_qmod_freq recursion_limit reference_stream refs
  rematrix_maxval rematrix_volume request_sample_fmt resample_cutoff resampler
  reserve_index_space reservoir reset_timestamps resync_size rf64 rmvol rtbufsize rtpflags
  rw_timeout sar sc_threshold scaler scaler_sub scan_all_pmts scplx_mask screen-content-mode
  seek2any seek_streams_individually seekable seg_format_options seg_max_retry
  segment_atclocktime segment_format_options segment_list_entry_prefix segment_list_flags
  segment_wrap segment_wrap_number sharpness side_data_prefer_packet skip_alpha skip_bottom
  skip_cmp skip_estimate_duration_from_pts skip_exp skip_factor skip_frame skip_gray skip_idct
  skip_initial_bytes skip_iods skip_loop_filter skip_pred skip_threshold skip_top
  skip_unknown_pmt slev slices speed src_format src_h_chr_pos src_range src_v_chr_pos srch
  srcw start_number_range start_time_realtime static-thresh strftime strict strict-displaywin
  sub_charenc sub_charenc_mode subcmp subq surround_mix_level swr_flags sws_backends
  sws_dither sws_flags target_level tcplx_mask thread_type threads trellis truncate
  ts-parameters ts_from_file tsf tune uchl undershoot-pct update update_filemtime
  use_absolute_path use_buggy_lpc use_editlist use_mfra_for use_stream_ids_as_track_ids
  use_tfdt use_wallclock_as_timestamps used_chlayout usetoc video_size video_track_timescale
  view_ids view_ids_available view_pos_available vp8flags write_bext write_btrt write_crc32
  write_empty_segments write_header_trailer write_id3v1 write_peak write_prft write_tmcd
  write_xing x264_build
`
    .trim()
    .split(/\s+/u),
);

// Some negative flag operands are also option names in the compiled tool.
const signedValues = new Set([
  "loglevel:-level",
  "v:-level",
  "fflags:-bitexact",
  "fflags:-flush_packets",
  "flags:-bitexact",
  "flags:-loop",
  "movflags:-dash",
  "segment_list_flags:-live",
  "sws_backends:-c",
  "sws_backends:-pass",
  "sws_flags:-bitexact",
  "sws_flags:-strict",
  "disposition:-original",
  "disposition:-metadata",
]);

// Output suffixes from -h muxer for this build, plus common raw and MP4 variants.
const outputExtensions = new Set(
  `
  yuv rgb raw pcm mp4 m4a m4v mov webm wav mp3
  bmp dpx exr jls jpeg jpg jxs jxl ljpg pam pbm pcx pfm pgm pgmyuv phm png ppm sgi
  tga tif tiff jp2 j2c j2k xwd sun ras rs im1 im8 im24 sunras vbn xbm xface pix y avif qoi hdr wbmp
`
    .trim()
    .split(/\s+/u),
);

function isSwitch(name: string): boolean {
  return switches.has(name) || (name.startsWith("no") && switches.has(name.slice(2)));
}

function isNamedOption(name: string): boolean {
  if (scopeOptions.has(name) || isSwitch(name) || valueOptions.has(name)) {
    return true;
  }
  // opt_default also accepts media-prefixed codec options such as -vb.
  const unprefixed = name.slice(1);
  return /^[vas]/u.test(name) && (valueOptions.has(unprefixed) || scopeOptions.has(unprefixed));
}

function localOptionValue(path: string): string | undefined {
  if (
    /^[a-z][a-z0-9+.-]*:/iu.test(path) &&
    !path.startsWith("file:") &&
    !/^[a-z]:[\\/]/iu.test(path)
  ) {
    return undefined;
  }
  const local = path.startsWith("file:") ? path.slice(5) : path;
  // Opening a pipe here would consume the value before FFmpeg reads it.
  try {
    return statSync(local).isFile() ? readFileSync(local, "utf8").split("\0", 1)[0] : undefined;
  } catch {
    return undefined;
  }
}

function missingSelector(
  text: string,
  metadataMap = false,
  optOut = false,
  optionalMap = false,
): boolean {
  if (metadataMap && text.includes(":")) {
    const scope = text.slice(text.indexOf(":") + 1).trimEnd();
    if (optOut && (scope === "c" || scope === "p")) {
      return false;
    }
    if (scope.startsWith("c") || scope.startsWith("p")) {
      return !/^[cp]:[ \t\n\r\v\f]*\+?(?:0[xX][0-9a-fA-F]+|0[0-7]*|[1-9][0-9]*)$/u.test(scope);
    }
    if (!scope.startsWith("s:")) {
      return scope !== "g" && scope !== "s";
    }
  }
  // Only -map gives a trailing question mark special meaning. Metadata values may contain colons.
  const selector = optionalMap && text.endsWith("?") ? text.slice(0, -1) : text;
  const tag = /(?:^|:)m:(?:[^:\\]|\\.)+:(?<value>.*)$/su.exec(selector)?.groups?.value;
  if (tag !== undefined) {
    const operand = optionalMap ? tag.split(/(?<!\\):/u, 1)[0] : tag;
    if (optionalMap && tag !== "" && /(?<!\\):$/u.test(tag) && !text.endsWith(":?")) {
      return true;
    }
    return operand.trim() === "" && (operand !== "" || (optionalMap && text.endsWith("?")));
  }
  return /(?<!\\):\s*\??$/u.test(selector);
}

export function cliArgumentError(tool: Tool, args: string[]): string | undefined {
  let positional = false;
  let pending = "";
  for (const [index, arg] of args.entries()) {
    if (pending !== "") {
      const fromFile = pending.startsWith("-/");
      const [option] = pending.slice(fromFile ? 2 : 1).split(":", 1);
      if (fromFile && blankFilename(arg)) {
        return `Expected a non-blank filename after ${pending}`;
      }
      // A missing display value can swallow a stream restriction such as -an.
      const nextOption = arg.startsWith("-")
        ? arg.slice(arg.startsWith("-/") ? 2 : 1).split(":", 1)[0]
        : "";
      const flagValue = signedValues.has(`${option}:${arg}`);
      // Encoder levels can be expressions. Require a distinguishable output path after a log toggle.
      const next = args[index + 1];
      if (
        tool === "ffmpeg" &&
        flagValue &&
        arg === "-level" &&
        next !== undefined &&
        !next.startsWith("-") &&
        !/^(?:\.{0,2}\/|(?:file|pipe|fd):)/iu.test(next) &&
        !(
          next.includes(".") &&
          outputExtensions.has(next.slice(next.lastIndexOf(".") + 1).toLowerCase())
        )
      ) {
        return "Ambiguous -level value. Specify the log level or prefix the output path with ./";
      }
      const negativeMap =
        option === "map" &&
        !fromFile &&
        /^-(?:[vVasdtuiemptg](?:[:?]|$)|disp:|view:|vidx:|vpos:)/u.test(arg);
      const excludedProtocol =
        option === "protocol_whitelist" &&
        !fromFile &&
        /^-[a-z][a-z0-9+._-]*(?:,-?[a-z][a-z0-9+._-]*)+$/u.test(arg);
      if (
        !excludedProtocol &&
        ((!negativeMap &&
          scopeOptions.has(option) &&
          option !== "segment_list_flags" &&
          /^-(?:-|[a-z_?/])/iu.test(arg)) ||
          (!flagValue && isNamedOption(nextOption)))
      ) {
        return `Missing argument for ${pending}`;
      }
      if (scopeOptions.has(option)) {
        const value = fromFile ? localOptionValue(arg) : arg;
        if (value === undefined) {
          return `Expected a readable regular file for ${pending}`;
        }
        if (
          option === "read_intervals" &&
          value.split(",").some((interval) => interval.trim() === "%")
        ) {
          return "Expected a start or end for each read interval";
        }
        if (option === "map" && (value.trim() === "-" || /^-?(?:\?|:)/u.test(value.trim()))) {
          return "Expected a stream selection after -map";
        }
        if (
          option === "map_metadata" &&
          value.trim() &&
          !/^[ \t\n\r\v\f]*[+-]?(?:0[xX][0-9a-fA-F]+|0[0-7]*|[1-9][0-9]*)$/u.test(
            value.trimEnd().split(":", 1)[0],
          )
        ) {
          return `Expected an input index after ${pending}`;
        }
        if (
          option === "map_chapters" &&
          value.trim() &&
          !/^[ \t\n\r\v\f]*[+-]?[0-9]/u.test(value)
        ) {
          return `Expected an input index after ${pending}`;
        }
        const streamSelector = [
          "map",
          "select_streams",
          "reference_stream",
          "map_metadata",
        ].includes(option);
        // A negative input disables automatic metadata copying without selecting a chapter.
        const optOut =
          option === "map_metadata" &&
          /^-(?:[1-9][0-9]*|0[0-7]*[1-7][0-7]*|0[xX]0*[1-9a-fA-F][0-9a-fA-F]*)$/u.test(
            value.trim().split(":", 1)[0],
          );
        if (
          streamSelector &&
          (missingSelector(value, option === "map_metadata", optOut, option === "map") ||
            (option === "map_metadata" && missingSelector(pending, true, optOut)))
        ) {
          return `Expected a stream selector after the colon in ${pending}`;
        }
        // Preserve intentional empty stream selectors, attachment names and filter resets.
        const emptyAllowed =
          tool === "ffprobe"
            ? option === "select_streams"
            : option === "dump_attachment" || option === "bsf";
        if (
          (!value.trim() || (pathOptions.has(option) && blankFilename(value))) &&
          !(value === "" && emptyAllowed)
        ) {
          return `Expected a non-blank argument after ${pending}`;
        }
        if (option === "protocol_whitelist") {
          const protocols = new Set(value.split(","));
          if (
            [...protocols].some(
              (entry) =>
                !/^-?[a-z][a-z0-9+._-]*$/u.test(entry) ||
                entry !== entry.trim() ||
                protocols.has(`-${entry}`),
            )
          ) {
            return "Expected a nonempty protocol list without conflicting entries";
          }
        }
        if (
          option === "protocol_blacklist" &&
          value
            .split(",")
            .some((entry) => !/^[a-z][a-z0-9+._-]*$/u.test(entry) || entry !== entry.trim())
        ) {
          return `Expected a protocol list after ${pending}`;
        }
      }
      if ((option === "sources" || option === "sinks") && (!arg.trim() || arg.startsWith("-"))) {
        return `Expected a device name after ${pending}`;
      }
      pending = "";
      continue;
    }
    if (positional || !arg.startsWith("-") || arg === "-") {
      if (blankFilename(arg)) {
        return "Expected a non-blank filename";
      }
      // FFmpeg escapes one output filename. FFprobe ends option parsing.
      positional &&= tool === "ffprobe";
      continue;
    }
    if (arg === "--") {
      positional = true;
      continue;
    }
    if (
      /^-\/?(?:map|map_chapters|select_streams|reference_stream|show_entries|read_intervals):/u.test(
        arg,
      )
    ) {
      return "Put the stream selector in the option value";
    }
    // A bare -codec: applies to all streams, but -codec:v: has lost its track index.
    const selector = arg.slice(arg.indexOf(":") + 1);
    const scopedMetadata = /^-\/?(?:keep_)?metadata:/u.test(arg);
    if (
      !/^-\/?map_metadata:/u.test(arg) &&
      arg.includes(":") &&
      selector !== "" &&
      (!selector.trim() ||
        (scopedMetadata ? missingSelector(arg, true) : missingSelector(selector)))
    ) {
      return `Expected a stream selector after the colon in ${arg}`;
    }
    const [name] = arg.slice(1).split(":", 1);
    if (!isSwitch(name)) {
      pending = arg;
    }
  }
  if (pending === "-sources" || pending === "-sinks") {
    return `Expected a device name after ${pending}`;
  }
  return undefined;
}

export async function runCli(tool: Tool): Promise<void> {
  const args = process.argv.slice(2);
  const error = cliArgumentError(tool, args);
  if (error !== undefined) {
    console.error(`${tool}: ${error}`);
    process.exitCode = 1;
    return;
  }
  if (args.length === 1 && args[0] === "--version") {
    args[0] = "-version";
  }
  let cleanup = () => {};
  try {
    process.exitCode = await execTool(tool, args, {
      onSpawn(child) {
        cleanup = forwardCliProcessSignals(child);
      },
    });
  } finally {
    cleanup();
  }
}
