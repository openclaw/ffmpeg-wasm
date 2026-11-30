#!/usr/bin/env node
import { runCli } from "./cli-host-signals.js";

await runCli("ffprobe");
