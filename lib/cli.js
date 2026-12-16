/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
/** Standalone command-line interface over the same Workbench service (no DSH host required). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Workbench } from './service.js';
import { messageOf } from './errors.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(HERE, '..');
const PACKAGE = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, 'package.json'), 'utf8'));
export const CLI_VERSION = PACKAGE.version;

const COMMANDS = new Set(['status', 'list', 'probe', 'download', 'learn', 'result', 'deep-analyze']);
const PROVIDERS = new Set(['dsh', 'openai', 'doubao', 'deepseek', 'custom']);

const BOOL_FLAGS = {
  '--json': 'json',
  '--ai': 'ai',
  '--no-ai': 'noAi',
  '--force-whisper': 'forceWhisper',
  '--help': 'help',
  '-h': 'help',
  '--version': 'version',
  '-v': 'version',
};

const VALUE_FLAGS = {
  '--library': 'library',
  '--cookies-browser': 'cookiesBrowser',
  '--quality': 'quality',
  '--every': 'every',
  '--lang': 'lang',
  '--ai-provider': 'aiProvider',
  '--ai-base-url': 'aiBaseUrl',
  '--ai-model': 'aiModel',
};

export const CLI_HELP = `video-workbench ${CLI_VERSION} — standalone AI video workbench CLI (no DSH required)

Usage:
  video-workbench <command> [arguments] [options]
  video-workbench --help | --version

Commands:
  status                         Show the local toolchain, media library and AI backend status
  list                           List recent download/learning results in the library
  probe <url>                    Read video metadata (title, duration, subtitle availability)
  download <url>                 Download MP4/MP3 into the library
  learn <url>                    Download and build subtitles, keyframes, style report and optional AI reading
  result <id>                    Print a saved result (use list to find ids)
  deep-analyze <id>              Generate/retry the AI deep reading for a learn result

Options:
  --json                         Print one machine-readable JSON document to stdout (progress is suppressed)
  --library <dir>                Media library directory (default: VIDEO_WORKBENCH_LIBRARY or ~/.dsh/video-workbench)
  --cookies-browser <browser>    yt-dlp cookies: edge | chrome | firefox | brave
  --quality <q>                  download quality: 1080 | 720 | best | audio (default 1080)
  --every <seconds>              learn keyframe interval, 1-30 (default 3)
  --lang <code>                  Whisper language hint: auto | zh | en ... (default auto)
  --force-whisper                learn: ignore site subtitles and use Whisper
  --ai                           learn/deep-analyze: call an AI provider (OFF by default in the CLI)
  --no-ai                        Explicitly disable AI (default)
  --ai-provider <id>             dsh | openai | doubao | deepseek | custom (standalone CLI cannot use dsh's model)
  --ai-base-url <url>            Base URL for an OpenAI-compatible provider (saved to <library>/ai-config.json)
  --ai-model <name>              Model name / Doubao endpoint ID (saved to <library>/ai-config.json)

AI providers (used only with --ai / deep-analyze; no model call without them):
  Put the API key in an environment variable, never on the command line:
    OpenAI / ChatGPT API : OPENAI_API_KEY          (--ai-provider openai)
    Doubao / Ark         : ARK_API_KEY             (--ai-provider doubao --ai-model ep-...)
    DeepSeek             : DEEPSEEK_API_KEY        (--ai-provider deepseek)
    Custom / local       : VIDEO_WORKBENCH_AI_API_KEY optional
  Generic environment overrides: VIDEO_WORKBENCH_AI_PROVIDER, VIDEO_WORKBENCH_AI_BASE_URL,
  VIDEO_WORKBENCH_AI_MODEL. Saved ai-config.json in the media library takes precedence.

Examples:
  node bin/video-workbench.mjs status
  node bin/video-workbench.mjs probe "https://www.bilibili.com/video/BV..."
  node bin/video-workbench.mjs learn "https://www.bilibili.com/video/BV..." --json
  node bin/video-workbench.mjs download "https://www.bilibili.com/video/BV..." --quality 720
  OPENAI_API_KEY=sk-... node bin/video-workbench.mjs deep-analyze learn-abc --ai-provider openai --ai-model gpt-4o-mini

Without --ai (and without deep-analyze) the CLI never calls an AI API and uses no AI API key/token.
The plugin still runs locally through yt-dlp, ffmpeg and optional Whisper.
`;

/** Parse CLI arguments into a command, positional arguments and typed flags. */
export function parseArgs(argv) {
  const flags = {};
  const positionals = [];
  const args = Array.isArray(argv) ? argv.slice() : [];
  for (let i = 0; i < args.length; i += 1) {
    let token = String(args[i]);
    if (token === '--') {
      positionals.push(...args.slice(i + 1).map(String));
      break;
    }
    if (!token.startsWith('-') || token === '-') {
      positionals.push(token);
      continue;
    }
    let inline;
    if (token.startsWith('--') && token.includes('=')) {
      const index = token.indexOf('=');
      inline = token.slice(index + 1);
      token = token.slice(0, index);
    }
    if (Object.prototype.hasOwnProperty.call(BOOL_FLAGS, token)) {
      if (inline !== undefined) throw new Error(`Flag ${token} does not take a value.`);
      flags[BOOL_FLAGS[token]] = true;
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(VALUE_FLAGS, token)) {
      let value = inline;
      if (value === undefined) {
        i += 1;
        if (i >= args.length) throw new Error(`Flag ${token} requires a value.`);
        value = String(args[i]);
      }
      flags[VALUE_FLAGS[token]] = value;
      continue;
    }
    throw new Error(`Unknown option: ${token}`);
  }
  if (flags.ai && flags.noAi) throw new Error('Use either --ai or --no-ai, not both.');
  let command = '';
  if (positionals.length > 0 && !flags.help && !flags.version) {
    command = positionals.shift();
    if (!COMMANDS.has(command)) throw new Error(`Unknown command: ${command}`);
  }
  if (!flags.help && !flags.version) {
    if (!command) throw new Error('Missing command. Use --help for usage.');
    const needsOne = ['probe', 'download', 'learn', 'result', 'deep-analyze'].includes(command);
    if (needsOne && positionals.length !== 1) throw new Error(`Command ${command} requires exactly one argument (see --help).`);
    if (!needsOne && positionals.length > 0) throw new Error(`Command ${command} does not take positional arguments.`);
  }
  if (flags.aiProvider && !PROVIDERS.has(flags.aiProvider)) {
    throw new Error(`Unsupported --ai-provider: ${flags.aiProvider}`);
  }
  if (flags.every !== undefined) {
    const every = Number(flags.every);
    if (!Number.isFinite(every) || every < 1 || every > 30) throw new Error('--every must be a number between 1 and 30.');
    flags.every = every;
  }
  return { command, positional: positionals[0] || '', flags };
}

function makeIo(overrides = {}) {
  return {
    out: overrides.out || ((line) => process.stdout.write(`${line}\n`)),
    err: overrides.err || ((line) => process.stderr.write(`${line}\n`)),
    sleep: overrides.sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms))),
    createWorkbench: overrides.createWorkbench || ((config) => new Workbench({
      ctx: { get() { return undefined; } },
      config,
      pluginDir: PLUGIN_DIR,
    })),
  };
}

function jsonOut(io, payload) {
  io.out(JSON.stringify(payload, null, 2));
}

function describeTool(name, entry) {
  if (!entry) return `${name}: not available`;
  if (entry.ok === false) return `${name}: not ready${entry.error ? ` — ${entry.error}` : ''}`;
  const detail = entry.version ? ` ${entry.version}` : '';
  return `${name}: ok${detail}`;
}

function formatStatusText(state) {
  const lines = [];
  lines.push(`Library: ${state.libraryDir}`);
  const tc = state.toolchain || {};
  lines.push('Toolchain:');
  lines.push(`  ${describeTool('yt-dlp', tc.ytDlp)}`);
  lines.push(`  ${describeTool('ffmpeg', tc.ffmpeg)}`);
  const whisper = tc.whisper || {};
  lines.push(`  Whisper: ${whisper.ok ? `ok model ${whisper.model || '?'}${whisper.modelPresent === false ? ' (model missing)' : ''}` : `not ready${whisper.error ? ` — ${whisper.error}` : ''}`}`);
  const summary = tc.summary || {};
  lines.push(`  Material pipeline: ${summary.mode === 'plugin' ? `dsh-bilibili-video-summary ${summary.version || ''}` : 'built-in'}`);
  const ai = state.ai || {};
  if (ai.provider === 'dsh') {
    lines.push(`AI: dsh default model (${ai.defaultModel || 'not configured'}) — ${ai.ready ? 'ready' : 'not ready'}`);
    lines.push('  Note: the standalone CLI cannot use the DSH default model; choose an API provider with --ai-provider or env vars.');
  } else {
    lines.push(`AI: ${ai.provider} / ${ai.model || '—'} — ${ai.ready ? 'ready' : 'not ready'}${ai.warning ? ` (${ai.warning})` : ''}`);
  }
  lines.push(`History: ${(state.history || []).length} item(s)`);
  return lines.join('\n');
}

function formatInfoText(info) {
  const lines = [
    `Title: ${info.title || '—'}`,
    `Uploader: ${info.uploader || '—'}`,
    `Duration: ${info.durationClock || '—'} (${info.duration || 0}s)`,
    `Site: ${info.site || '—'}`,
    `URL: ${info.webpageUrl || info.url || '—'}`,
  ];
  if (info.uploadDate) lines.push(`Upload date: ${info.uploadDate}`);
  if (info.subtitleLangs?.length) lines.push(`Creator subtitles: ${info.subtitleLangs.join(', ')}`);
  if (info.autoSubtitleLangs?.length) lines.push(`Auto subtitles: ${info.autoSubtitleLangs.join(', ')}`);
  if (info.tags?.length) lines.push(`Tags: ${info.tags.slice(0, 12).join(', ')}`);
  return lines.join('\n');
}

function formatResultText(result) {
  const lines = [];
  lines.push(`Result: ${result.id} (${result.type}) ${result.title || ''}`.trim());
  lines.push(`Directory: ${result.dir}`);
  if (result.type === 'learn') {
    lines.push(`Style: ${result.style?.headline || '—'}`);
    lines.push(`Subtitles: ${result.subtitles?.sourceLabel || 'none'} · ${result.subtitles?.segmentCount || 0} segments`);
    lines.push(`Visuals: ${result.visuals?.framesCount || 0} frames · ${result.visuals?.sheetsCount || 0} contact sheets`);
    if (result.ai?.text) lines.push(`AI: ${result.ai.providerLabel ? `${result.ai.providerLabel} / ` : ''}${result.ai.provider || ''} / ${result.ai.model || ''}`);
    else if (result.aiError) lines.push(`AI: not generated (${result.aiError})`);
    if (result.reportRel) lines.push(`Report: ${path.join(result.dir, 'report.md')}`);
  } else {
    lines.push(`Media: ${result.media?.file || result.media?.name || '—'}`);
  }
  if (result.warnings?.length) {
    lines.push('Warnings:');
    for (const warning of result.warnings) lines.push(`  - ${warning}`);
  }
  if (result.files?.length) {
    lines.push('Files:');
    for (const file of result.files) {
      if (file?.relPath) lines.push(`  ${file.relPath}`);
    }
  }
  return lines.join('\n');
}

function formatHistoryEntry(entry) {
  return `${entry.id}  ${entry.type || 'learn'}  ${entry.title || ''}  (${entry.updatedAt || entry.createdAt || ''})`;
}

function formatJobLine(job) {
  const percent = Number.isFinite(Number(job.percent)) ? ` ${Math.round(Number(job.percent))}%` : '';
  return `[${job.status}]${percent} ${job.stageLabel || job.stage || ''}${job.message ? ` — ${job.message}` : ''}`;
}

async function waitForJob(wb, jobId, io, { quiet }) {
  let lastLine = '';
  for (;;) {
    const job = wb.getJob(jobId);
    if (!job) throw new Error(`Job ${jobId} disappeared.`);
    if (!quiet) {
      const line = formatJobLine(job);
      if (line !== lastLine) {
        io.err(line);
        lastLine = line;
      }
    }
    if (job.status === 'done') return job;
    if (job.status === 'error' || job.status === 'cancelled') {
      const error = new Error(job.error || job.message || `Job ${job.status}`);
      error.code = job.status === 'cancelled' ? 'JOB_CANCELLED' : 'JOB_FAILED';
      throw error;
    }
    await io.sleep(500);
  }
}

async function ensureAiReady(wb) {
  const ai = await wb.aiStatus();
  if (ai.ready) return ai;
  let hint = ai.warning || 'AI backend is not ready.';
  if (ai.provider === 'dsh') {
    hint = 'Standalone CLI cannot use the DSH default model. Set --ai-provider openai|doubao|deepseek|custom and an API key environment variable (OPENAI_API_KEY, ARK_API_KEY, DEEPSEEK_API_KEY, or VIDEO_WORKBENCH_AI_API_KEY).';
  }
  const error = new Error(`AI is not ready: ${hint}`);
  error.code = 'AI_NOT_READY';
  throw error;
}

async function applyAiFlags(wb, flags) {
  if (!flags.aiProvider && !flags.aiBaseUrl && !flags.aiModel) return;
  const current = await wb.aiStatus();
  const provider = flags.aiProvider || (current.provider !== 'dsh' ? current.provider : '');
  if (!provider) {
    throw new Error('Use --ai-provider openai|doubao|deepseek|custom together with --ai-base-url/--ai-model.');
  }
  await wb.saveAiSettings({ provider, baseUrl: flags.aiBaseUrl, model: flags.aiModel });
}

/**
 * Run the CLI. Returns the process exit code (0 success, 1 command error, 2 usage error).
 * `deps` is injectable for tests (out/err/sleep/createWorkbench).
 */
export async function runCli(argv, deps = {}) {
  const io = makeIo(deps);
  const jsonRequested = Array.isArray(argv) && argv.includes('--json');
  let parsed;
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    if (jsonRequested) jsonOut(io, { ok: false, error: messageOf(error), code: 'USAGE_ERROR' });
    else io.err(`Error: ${messageOf(error)}\nRun "video-workbench --help" for usage.`);
    return 2;
  }
  if (parsed.flags.help) {
    io.out(CLI_HELP);
    return 0;
  }
  if (parsed.flags.version) {
    io.out(`video-workbench ${CLI_VERSION} (dsh-video-workbench)`);
    return 0;
  }
  const { command, positional, flags } = parsed;
  const json = flags.json === true;
  let wb;
  try {
    const config = {};
    if (flags.library) config.libraryDir = flags.library;
    wb = io.createWorkbench(config);
    let data;
    if (command === 'status') {
      const state = await wb.state();
      data = {
        toolchain: state.toolchain,
        libraryDir: state.libraryDir,
        ai: state.ai,
        activeJob: state.activeJob,
        history: state.history,
      };
      if (!json) io.out(formatStatusText(data));
    } else if (command === 'list') {
      const state = await wb.state();
      data = { libraryDir: state.libraryDir, history: state.history };
      if (!json) {
        io.out(`Library: ${state.libraryDir}`);
        if (data.history.length === 0) io.out('No saved results yet.');
        else for (const entry of data.history) io.out(formatHistoryEntry(entry));
      }
    } else if (command === 'probe') {
      const info = await wb.probe({ url: positional, cookiesBrowser: flags.cookiesBrowser || '' });
      data = { info };
      if (!json) io.out(formatInfoText(info));
    } else if (command === 'download' || command === 'learn') {
      const useAi = command === 'learn' ? flags.ai === true : false;
      if (command === 'learn' && useAi) {
        await applyAiFlags(wb, flags);
        await ensureAiReady(wb);
      }
      const job = await wb.startJob({
        action: command,
        url: positional,
        quality: flags.quality || '1080',
        every: flags.every,
        lang: flags.lang || 'auto',
        forceWhisper: flags.forceWhisper === true,
        useAi,
        cookiesBrowser: flags.cookiesBrowser || '',
      });
      const finished = await waitForJob(wb, job.id, io, { quiet: json });
      const result = await wb.getResult(finished.resultId);
      data = { jobId: finished.id, status: finished.status, result };
      if (!json) io.out(formatResultText(result));
    } else if (command === 'result') {
      const result = await wb.getResult(positional);
      data = { result };
      if (!json) io.out(formatResultText(result));
    } else if (command === 'deep-analyze') {
      await applyAiFlags(wb, flags);
      await ensureAiReady(wb);
      const result = await wb.deepAnalyzeResult(positional);
      data = { result };
      if (!json) io.out(formatResultText(result));
    } else {
      throw new Error(`Unknown command: ${command}`);
    }
    if (json) jsonOut(io, { ok: true, command, data });
    return 0;
  } catch (error) {
    if (json) {
      jsonOut(io, { ok: false, command, error: messageOf(error), code: error?.code || 'CLI_ERROR' });
    } else {
      io.err(`Error: ${messageOf(error)}`);
    }
    return 1;
  } finally {
    if (wb && typeof wb.dispose === 'function') wb.dispose();
  }
}
