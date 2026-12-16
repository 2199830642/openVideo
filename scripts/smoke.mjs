#!/usr/bin/env node
/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
// Live smoke test against real yt-dlp / ffmpeg / Whisper installations (network required).
// Run from a normal terminal, not inside a restricted sandbox that blocks child processes:
//   node scripts/smoke.mjs --url "https://www.bilibili.com/video/BV..." --learn --download
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Workbench } from '../lib/service.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, '..');

function parseArgs(argv) {
  const options = { url: '', learn: false, download: false, whisper: false, keep: false, quality: '720', every: 3, library: '', language: 'auto' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--learn') options.learn = true;
    else if (arg === '--download') options.download = true;
    else if (arg === '--whisper') options.whisper = true;
    else if (arg === '--keep') options.keep = true;
    else if (arg === '--url') options.url = argv[++i] || '';
    else if (arg === '--library') options.library = argv[++i] || '';
    else if (arg === '--quality') options.quality = argv[++i] || '720';
    else if (arg === '--every') options.every = Number(argv[++i]) || 3;
    else if (arg === '--lang') options.language = argv[++i] || 'auto';
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

function usage() {
  console.log(`Usage: node scripts/smoke.mjs --url <video-url> [options]

Before running, install yt-dlp + ffmpeg (and optionally openai-whisper) and make sure they are on PATH,
or configure VIDEO_WORKBENCH_* environment variables. See README.md.

Options:
  --url <url>        Video URL to test (required)
  --learn            Run the full learning pipeline (frames, subtitles, style report; no AI call)
  --download         Run a download job after probing
  --whisper          Force Whisper transcription for --learn (ignores site subtitles)
  --quality <q>      Download quality: 1080 | 720 | best | audio (default 720)
  --every <seconds>  Keyframe interval for --learn (default 3)
  --lang <code>      Whisper language hint: auto | zh | en ... (default auto)
  --library <dir>    Use this library directory instead of a temporary one
  --keep             Keep the temporary library after the run (prints its path)

The smoke test calls the same Workbench service as the DSH plugin, but without an LLM context
so it always disables AI deep reading. Run --learn --download for full local coverage.`);
}

const options = parseArgs(process.argv.slice(2));
if (options.help || !options.url) {
  usage();
  process.exit(options.help ? 0 : 1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let tempLibrary = '';
let libraryDir = options.library;
if (!libraryDir) {
  tempLibrary = await fsp.mkdtemp(path.join(os.tmpdir(), 'dsh-video-workbench-smoke-'));
  libraryDir = tempLibrary;
}

const workbench = new Workbench({
  ctx: { get() { return undefined; } },
  config: { libraryDir },
  pluginDir: PLUGIN_DIR,
});
let failed = false;

async function waitJob(id) {
  let last = '';
  const started = Date.now();
  for (;;) {
    const job = workbench.getJob(id);
    const line = `[${job.status}] ${job.stageLabel || job.stage} ${Math.round(job.percent || 0)}% — ${job.message}`;
    if (line !== last) { console.log(line); last = line; }
    if (['done', 'error', 'cancelled'].includes(job.status)) return job;
    if (Date.now() - started > 15 * 60_000) throw new Error('smoke job timed out after 15 minutes');
    await sleep(750);
  }
}

try {
  console.log('== Toolchain ==');
  const state = await workbench.state();
  console.log(JSON.stringify(state.toolchain, null, 2));
  console.log(`Library: ${libraryDir}`);

  console.log('\n== Probe ==');
  const info = await workbench.probe({ url: options.url });
  console.log(JSON.stringify({ title: info.title, uploader: info.uploader, durationClock: info.durationClock, site: info.site, creatorSubtitles: info.subtitleLangs, autoSubtitles: info.autoSubtitleLangs }, null, 2));

  if (options.download) {
    console.log('\n== Download ==');
    const started = await workbench.startJob({ action: 'download', url: options.url, quality: options.quality });
    const finished = await waitJob(started.id);
    if (finished.status !== 'done') throw new Error(finished.error || 'download job failed');
    const result = await workbench.getResult(finished.resultId);
    console.log(JSON.stringify({ id: result.id, title: result.title, dir: result.dir, media: result.media, video: result.video }, null, 2));
  }

  if (options.learn) {
    console.log('\n== Learn (local pipeline, AI disabled) ==');
    const started = await workbench.startJob({ action: 'learn', url: options.url, every: options.every, lang: options.language, forceWhisper: options.whisper, useAi: false });
    const finished = await waitJob(started.id);
    if (finished.status !== 'done') throw new Error(finished.error || 'learn job failed');
    const result = await workbench.getResult(finished.resultId);
    console.log(JSON.stringify({
      id: result.id,
      title: result.title,
      dir: result.dir,
      headline: result.style?.headline,
      tags: result.style?.tags,
      subtitles: { source: result.subtitles?.sourceLabel, segments: result.subtitles?.segmentCount, speechRate: result.subtitles?.speechRate, fileSrt: result.subtitles?.fileSrt },
      visuals: { frames: result.visuals?.framesCount, sheets: result.visuals?.sheetsCount, pipeline: result.visuals?.pipeline },
      warnings: result.warnings,
      report: result.reportRel,
    }, null, 2));
  }

  console.log('\nSMOKE TEST PASSED');
} catch (error) {
  failed = true;
  console.error(`\nSMOKE TEST FAILED: ${error instanceof Error ? error.message : String(error)}`);
} finally {
  workbench.dispose();
  if (tempLibrary) {
    if (options.keep) console.log(`Kept temporary library: ${tempLibrary}`);
    else await fsp.rm(tempLibrary, { recursive: true, force: true }).catch(() => {});
  }
}
process.exitCode = failed ? 1 : 0;
