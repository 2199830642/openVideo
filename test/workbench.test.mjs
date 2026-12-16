/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
// Portable dependency-free test suite: run `npm test` or `node test/workbench.test.mjs`.
// External-tool integration (ffmpeg) runs only with RUN_TOOL_INTEGRATION=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { Workbench, normalizeInputUrl, slugifyTitle, hashUrl, summarizeResult } from '../lib/service.js';
import { parseSubtitleText, toSrt, toTimelineText, pickSubtitleFile, transcriptStats, formatClock } from '../lib/subtitles.js';
import { buildStyle, buildReportMarkdown } from '../lib/analyze.js';
import { buildAiPrompt, deepAnalyzeWithLlm, deepAnalyzeWithOpenAiCompatible } from '../lib/ai.js';
import {
  AI_PRESETS,
  apiKeyEnvCandidates,
  chatCompletionsUrl,
  credentialRecordKey,
  normalizeBaseUrl,
  resolveAiSettings,
  resolveEnvApiKey,
  validateApiKeyInput,
} from '../lib/ai-providers.js';
import { resolveToolchain, whichSync, buildEnv, expandHome } from '../lib/toolchain.js';
import { planFrameInterval, cellSizeFor, extractFrames, makeContactSheets } from '../lib/frames.js';
import { registerVideoWorkbenchRoutes } from '../lib/http.js';
import { runCommand } from '../lib/proc.js';
import { CLI_VERSION, parseArgs, runCli } from '../lib/cli.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const IS_WIN = process.platform === 'win32';
const exe = (name) => (IS_WIN ? `${name}.exe` : name);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function withTempDir(fn) {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'vw-test-'));
  try { return await fn(dir); } finally { await fsp.rm(dir, { recursive: true, force: true }); }
}

async function writeFile(file, content = '') {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  await fsp.writeFile(file, content, 'utf8');
}

function makeSegments() {
  return [
    { start: 0, end: 3, text: '大家好，今天聊聊视频风格。为什么有些视频让人停不下来？' },
    { start: 3, end: 7, text: '第一，先看开头钩子。你要在前十五秒交代清楚主题。然后看镜头切换和字幕节奏。关注我，下期继续。' },
  ];
}

function makeResultFixture(style, dir) {
  return {
    id: 'learn-test', type: 'learn', title: '保姆级教程：如何做出让人停不下来的短视频', url: 'https://example.com/v',
    uploader: '测试作者', duration: 600, durationClock: '10:00', dir: dir || 'C:/tmp/x', updatedAt: new Date().toISOString(),
    style, files: [{ label: '字幕 SRT', relPath: 'learning/x/transcript.srt', kind: 'subtitle', sizeBytes: 100 }],
    visuals: { sheets: ['learning/x/sheets/sheet_001.jpg'] }, reportRel: 'learning/x/report.md',
    subtitles: { source: 'whisper', sourceLabel: 'Whisper 转写', engine: 'openai-whisper', langLabel: '中文', segmentCount: 2, charCount: 80, unitLabel: '字', speechRate: 480, fileJson: 'learning/x/transcript.json' },
    ai: null, aiError: null, warnings: [],
  };
}

// --------------------------------------------------------------------------- URLs and subtitles

test('URL normalization, title slugs, and URL hashes', () => {
  assert.equal(normalizeInputUrl('看看这个 https://www.bilibili.com/video/BV1xx411c7mD/ 很好'), 'https://www.bilibili.com/video/BV1xx411c7mD/');
  assert.throws(() => normalizeInputUrl('not a link'));
  assert.equal(normalizeInputUrl('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  assert.equal(slugifyTitle('【教程】怎么用 AI 做视频？/ 2026'), '【教程】怎么用-AI-做视频-2026');
  assert.equal(hashUrl('https://example.com/a').length, 10);
});

test('subtitle parsing handles SRT and WebVTT, tags, entities, and timestamps', () => {
  const srt = `1
00:00:00,500 --> 00:00:03,000
大家好，今天聊聊<i>视频风格</i>。

2
00:00:03,000 --> 00:00:06,250
第一，先看开头钩子。
第二，&amp; 看节奏。
`;
  const parsed = parseSubtitleText(srt);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].text, '大家好，今天聊聊视频风格。');
  assert.equal(parsed[0].start, 0.5);
  assert.equal(parsed[1].text, '第一，先看开头钩子。 第二，& 看节奏。');
  assert.match(toSrt(parsed), /00:00:00,500 --> 00:00:03,000/);
  assert.match(toTimelineText(parsed), /\[0\.5-3\.0\]/);
  const vtt = `WEBVTT

00:01.000 --> 00:02.500
Hello <v Speaker>world</v>
`;
  const parsedVtt = parseSubtitleText(vtt);
  assert.equal(parsedVtt.length, 1);
  assert.equal(parsedVtt[0].text, 'Hello world');
  assert.equal(pickSubtitleFile(['media.en.srt', 'media.zh-Hans.srt', 'media.zh-Hans.vtt', 'media.info.json']), 'media.zh-Hans.srt');
  assert.equal(formatClock(3725), '1:02:05');
});

test('transcript statistics count speaking rate, language, and segment lengths', () => {
  const stats = transcriptStats(makeSegments(), 10);
  assert.equal(stats.segmentCount, 2);
  assert.ok(stats.speechRate > 0);
  assert.equal(stats.language, '中文');
  assert.ok(stats.avgCharsPerSegment > 0);
  assert.ok(stats.averageSegmentSeconds > 0);
});

// --------------------------------------------------------------------------- analysis, report, AI prompt

test('deterministic style breakdown and Markdown report', () => {
  const segments = makeSegments();
  const meta = {
    title: '保姆级教程：如何做出让人停不下来的短视频', uploader: '测试作者', duration: 600,
    tags: ['教程', '短视频', '剪辑'], description: '手把手教你做短视频，包含开头钩子、字幕节奏与镜头切换。',
    chapters: [{ title: '开头', start: 0 }, { title: '节奏', start: 120 }],
  };
  const style = buildStyle({
    meta, duration: 600, transcript: segments,
    transcriptMeta: { source: 'whisper', sourceLabel: 'Whisper 转写', engine: 'openai-whisper', lang: 'zh', langLabel: '中文', model: 'small' },
    videoInfo: { width: 1920, height: 1080, fps: 30, codec: 'h264', sizeBytes: 50 * 1024 * 1024 },
    frames: { count: 12, sheets: ['learning/x/sheets/sheet_001.jpg'] },
    color: { brightness: 0.62, saturation: 0.45, warmth: 0.08, contrast: 0.25, palette: ['#cc9966', '#223344', '#ffffff'], sampledFrames: 12 },
    cuts: { count: 45, rate: 4.5, sampledSeconds: 600, threshold: 0.3 },
  });
  assert.equal(style.contentForm, '教程 / 演示');
  assert.match(style.headline, /教程 \/ 演示/);
  assert.ok(style.tags.length >= 3);
  assert.equal(style.metrics.length, 6);
  assert.ok(style.blueprint.length >= 4);
  assert.equal(style.structure.hasCta, true);
  assert.match(style.structure.hook, /停不下来/);

  const result = makeResultFixture(style);
  const report = buildReportMarkdown(result);
  assert.match(report, /^# 《保姆级教程/m);
  assert.match(report, /## 一句话风格/);
  assert.match(report, /## 关键指标/);
  assert.match(report, /## 仿写要点/);
  assert.match(report, /未启用 AI 深度解读/);
  assert.match(report, /著作权人：耳朵Kerber/);
  assert.match(report, /Copyright|© 2026 耳朵Kerber/);
  assert.ok(Buffer.byteLength(report) > 1000);
});

test('AI prompt includes the real transcript, not only metadata', () => {
  const segments = makeSegments();
  const result = makeResultFixture({}, 'C:/tmp/x');
  const { prompt, transcriptTruncated } = buildAiPrompt({ ...result, subtitles: { ...result.subtitles, preview: [] } }, segments);
  assert.ok(prompt.includes('第一，先看开头钩子'));
  assert.match(prompt, /\[00:03\]/);
  assert.equal(transcriptTruncated, false);
  assert.equal(buildAiPrompt(result, []).prompt.includes('（没有转写稿）'), true);
});

test('AI deep reading streams through the default DSH model and handles errors', async () => {
  const result = makeResultFixture({ headline: '教程 / 演示' });
  const makeCtx = (streamFactory, selection) => ({
    get(name) {
      if (name === 'agentDefaultModel') return selection === null ? { currentSelection: () => undefined } : { currentSelection: () => selection || { provider: 'mock-provider', model: 'mock-model' } };
      if (name === 'llm') return { stream: streamFactory };
      return undefined;
    },
  });
  const ok = await deepAnalyzeWithLlm(makeCtx(async function* () {
    yield { type: 'text-delta', text: '## 一句话判断\n' };
    yield { type: 'text-delta', text: '这是一条测试解读。' };
    yield { type: 'finish', reason: { kind: 'stop' } };
  }), result, { segments: makeSegments() });
  assert.equal(ok.text, '## 一句话判断\n这是一条测试解读。');
  assert.equal(ok.provider, 'mock-provider');
  assert.equal(ok.model, 'mock-model');

  const capped = await deepAnalyzeWithLlm(makeCtx(async function* () {
    yield { type: 'text-delta', text: '很长的输出' };
    yield { type: 'finish', reason: { kind: 'max-tokens' } };
  }), result, { segments: makeSegments() });
  assert.match(capped.text, /输出达到长度上限/);

  await assert.rejects(
    deepAnalyzeWithLlm(makeCtx(async function* () {
      yield { type: 'finish', reason: { kind: 'error', failure: { message: 'upstream exploded' } } };
    }), result, { segments: makeSegments() }),
    /upstream exploded/,
  );
  await assert.rejects(deepAnalyzeWithLlm(makeCtx(null, null), result, { segments: makeSegments() }), /默认模型/);
});

// --------------------------------------------------------------------------- multi-provider AI (ChatGPT / Doubao / DeepSeek / custom)

test('AI provider presets, URL normalization, and API key env precedence', () => {
  assert.equal(resolveAiSettings({ saved: null, config: {}, env: {} }).provider, 'dsh');
  let settings = resolveAiSettings({
    saved: null, config: { aiProvider: 'doubao', aiBaseUrl: 'https://my-ark.example/api/v3', aiModel: 'ep-123' }, env: {},
  });
  assert.equal(settings.provider, 'doubao');
  assert.equal(settings.baseUrl, 'https://my-ark.example/api/v3');
  assert.equal(settings.model, 'ep-123');
  settings = resolveAiSettings({
    saved: { provider: 'openai', baseUrl: '', model: '' },
    config: { aiProvider: 'deepseek', aiBaseUrl: 'https://ignored.example' },
    env: { VIDEO_WORKBENCH_AI_PROVIDER: 'custom' },
  });
  assert.equal(settings.provider, 'openai');
  assert.equal(settings.baseUrl, '');
  assert.equal(settings.model, '');
  settings = resolveAiSettings({ saved: null, config: {}, env: { VIDEO_WORKBENCH_AI_PROVIDER: 'deepseek' } });
  assert.equal(settings.provider, 'deepseek');
  assert.equal(settings.preset.baseUrl, AI_PRESETS.deepseek.baseUrl);

  assert.equal(normalizeBaseUrl('https://api.openai.com/v1/'), 'https://api.openai.com/v1');
  assert.equal(chatCompletionsUrl('https://api.openai.com/v1'), 'https://api.openai.com/v1/chat/completions');
  assert.equal(chatCompletionsUrl('https://ark.cn-beijing.volces.com/api/v3'), 'https://ark.cn-beijing.volces.com/api/v3/chat/completions');
  assert.equal(chatCompletionsUrl('https://gateway.example/v1/chat/completions'), 'https://gateway.example/v1/chat/completions');
  assert.throws(() => normalizeBaseUrl('ftp://example.com/v1'), /只支持/);
  assert.throws(() => normalizeBaseUrl('https://user:pass@example.com/v1'), /用户名或密码/);
  assert.throws(() => normalizeBaseUrl('not a url'), /合法的网址/);
  assert.equal(credentialRecordKey('openai'), 'dsh-video-workbench/ai-openai');
  assert.deepEqual(apiKeyEnvCandidates('doubao'), ['ARK_API_KEY', 'DOUBAO_API_KEY', 'VOLCENGINE_API_KEY', 'VIDEO_WORKBENCH_AI_API_KEY']);
  assert.equal(resolveEnvApiKey('openai', { OPENAI_API_KEY: 'sk-env' }).value, 'sk-env');
  assert.equal(resolveEnvApiKey('openai', { OPENAI_API_KEY: 'sk-env' }).source, 'env:OPENAI_API_KEY');
  const preferred = resolveEnvApiKey('openai', { MY_OPENAI_KEY: 'sk-prefer', OPENAI_API_KEY: 'sk-env' }, 'MY_OPENAI_KEY');
  assert.equal(preferred.value, 'sk-prefer');
  assert.equal(preferred.envName, 'MY_OPENAI_KEY');
  assert.equal(resolveEnvApiKey('custom', { VIDEO_WORKBENCH_AI_API_KEY: 'sk-generic' }).value, 'sk-generic');
  assert.throws(() => validateApiKeyInput('bad\nkey'), /换行/);
  assert.equal(validateApiKeyInput('  sk-x  '), 'sk-x');
});

test('OpenAI-compatible API supports Doubao/OpenAI payloads, token-parameter fallback, and errors', async () => {
  const calls = [];
  const okFetch = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({ choices: [{ message: { content: '## 一句话判断\n测试内容。' }, finish_reason: 'stop' }] });
      },
    };
  };
  const doubao = await deepAnalyzeWithOpenAiCompatible({
    provider: 'doubao', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: 'ep-test',
    apiKey: 'ark-key', prompt: 'prompt-body', fetchImpl: okFetch,
  });
  assert.equal(calls[0].url, 'https://ark.cn-beijing.volces.com/api/v3/chat/completions');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.authorization, 'Bearer ark-key');
  assert.equal(calls[0].body.model, 'ep-test');
  assert.equal(calls[0].body.max_tokens, 4096);
  assert.equal(calls[0].body.messages[0].role, 'system');
  assert.equal(calls[0].body.messages[1].content, 'prompt-body');
  assert.equal(doubao.text, '## 一句话判断\n测试内容。');
  assert.equal(doubao.provider, 'doubao');

  const retryCalls = [];
  const retryFetch = async (url, init) => {
    retryCalls.push(JSON.parse(init.body));
    if (retryCalls.length === 1) {
      return {
        ok: false, status: 400,
        async text() {
          return JSON.stringify({ error: { message: "Unsupported parameter: 'max_completion_tokens' is not supported with this model. Use 'max_tokens' instead." } });
        },
      };
    }
    return {
      ok: true, status: 200,
      async text() { return JSON.stringify({ choices: [{ message: { content: 'ok' }, finish_reason: 'length' }] }); },
    };
  };
  const retried = await deepAnalyzeWithOpenAiCompatible({
    provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-test', apiKey: 'sk-test', prompt: 'p', fetchImpl: retryFetch,
  });
  assert.equal(retryCalls.length, 2);
  assert.equal(retryCalls[0].max_completion_tokens, 4096);
  assert.equal(retryCalls[1].max_tokens, 4096);
  assert.match(retried.text, /长度上限/);

  const arrayContent = await deepAnalyzeWithOpenAiCompatible({
    provider: 'custom', baseUrl: 'https://gateway.example/v1', model: 'm', apiKey: 'k', prompt: 'p',
    fetchImpl: async () => ({
      ok: true, status: 200,
      async text() { return JSON.stringify({ choices: [{ message: { content: [{ type: 'text', text: 'hello ' }, { type: 'text', text: 'world' }] }, finish_reason: 'stop' }] }); },
    }),
  });
  assert.equal(arrayContent.text, 'hello world');

  const errorFetch = async () => ({
    ok: false, status: 401, async text() { return JSON.stringify({ error: { message: 'Incorrect API key provided' } }); },
  });
  await assert.rejects(deepAnalyzeWithOpenAiCompatible({
    provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-test', apiKey: 'bad-key', prompt: 'p', fetchImpl: errorFetch,
  }), /鉴权失败/);
  const timeoutError = Object.assign(new Error('timed out'), { name: 'TimeoutError' });
  await assert.rejects(deepAnalyzeWithOpenAiCompatible({
    provider: 'custom', baseUrl: 'http://127.0.0.1:1/v1', model: 'm', apiKey: 'k', prompt: 'p',
    fetchImpl: async () => { throw timeoutError; },
  }), (error) => error.name === 'TimeoutError');
});

test('Workbench stores AI keys in DSH credentials and deep-analyzes through an API provider', async () => {
  await withTempDir(async (root) => {
    const records = new Map();
    const credentials = {
      async readRecord(key) { return records.get(key); },
      async modifyRecord(key, mutate) {
        const next = await mutate(records.get(key));
        if (next !== undefined) records.set(key, next);
        return records.get(key);
      },
      async deleteRecord(key) { records.delete(key); },
    };
    const ctx = {
      get(name) {
        if (name === 'credentials') return credentials;
        if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'mock-default', model: 'default-model' }) };
        if (name === 'llm') {
          return {
            async *stream() {
              yield { type: 'text-delta', text: 'dsh default reply' };
              yield { type: 'finish', reason: { kind: 'stop' } };
            },
          };
        }
        return undefined;
      },
    };
    const wb = new Workbench({ ctx, config: { libraryDir: root }, pluginDir: path.join(root, 'plain-plugin') });
    let status = await wb.aiStatus();
    assert.equal(status.provider, 'dsh');
    assert.equal(status.ready, true);
    assert.equal(status.defaultModel, 'mock-default / default-model');
    assert.equal(status.presets.length, 5);

    const saved = await wb.saveAiSettings({ provider: 'doubao', model: 'ep-123', apiKey: 'ark-secret-key' });
    assert.equal(saved.provider, 'doubao');
    assert.equal(saved.baseUrl, AI_PRESETS.doubao.baseUrl);
    assert.equal(saved.model, 'ep-123');
    assert.equal(saved.apiKeyConfigured, true);
    assert.equal(saved.apiKeySource, 'credential');
    assert.equal(saved.ready, true);
    assert.ok(!JSON.stringify(saved).includes('ark-secret-key'));
    assert.equal(records.get('dsh-video-workbench/ai-doubao').key, 'ark-secret-key');
    const configText = await fsp.readFile(path.join(root, 'ai-config.json'), 'utf8');
    assert.ok(!configText.includes('ark-secret-key'));
    assert.equal(JSON.parse(configText).provider, 'doubao');

    status = await wb.saveAiSettings({ provider: 'deepseek', apiKey: '' });
    assert.equal(status.provider, 'deepseek');
    assert.equal(status.baseUrl, AI_PRESETS.deepseek.baseUrl);
    assert.equal(status.model, AI_PRESETS.deepseek.model);
    assert.equal(status.apiKeyConfigured, false);
    assert.equal(records.get('dsh-video-workbench/ai-doubao').key, 'ark-secret-key');

    status = await wb.saveAiSettings({ provider: 'doubao', baseUrl: AI_PRESETS.doubao.baseUrl, model: 'ep-123', clearApiKey: true });
    assert.equal(records.has('dsh-video-workbench/ai-doubao'), false);
    assert.equal(status.apiKeyConfigured, false);

    await assert.rejects(wb.saveAiSettings({ provider: 'doubao', model: '' }), /模型/);
    await assert.rejects(wb.saveAiSettings({ provider: 'custom', baseUrl: 'ftp://example.com/v1', model: 'm' }), /只支持/);
    await assert.rejects(wb.saveAiSettings({ provider: 'nope' }), /不支持/);

    status = await wb.saveAiSettings({ provider: 'custom', baseUrl: 'https://my-gateway.example/v1', model: 'my-model' });
    assert.equal(status.ready, true);
    assert.equal(status.apiKeyConfigured, false);
    assert.equal(status.warning, '');
    const customBackend = await wb.resolveAiBackend();
    assert.equal(customBackend.mode, 'api');
    assert.equal(customBackend.apiKey, '');
    const noKeyFetch = async (url, init) => {
      assert.equal(init.headers.authorization, undefined);
      return { ok: true, status: 200, async text() { return JSON.stringify({ choices: [{ message: { content: 'keyless custom reply' }, finish_reason: 'stop' }] }); } };
    };
    const keyless = await deepAnalyzeWithOpenAiCompatible({
      provider: 'custom', baseUrl: customBackend.baseUrl, model: customBackend.model, apiKey: '', prompt: 'p', fetchImpl: noKeyFetch,
    });
    assert.equal(keyless.text, 'keyless custom reply');

    // A required-key provider reports the missing key clearly.
    status = await wb.saveAiSettings({ provider: 'openai', model: 'gpt-test' });
    assert.equal(status.ready, false);
    assert.match(status.warning, /API Key/);
    assert.match(status.warning, /OPENAI_API_KEY/);
    await assert.rejects(wb.resolveAiBackend(), /API Key/);

    await wb.saveAiSettings({ provider: 'openai', model: 'gpt-test', apiKey: 'sk-openai-secret' });
    const dir = path.join(root, 'learning', 'item');
    const segments = makeSegments();
    const style = buildStyle({
      meta: { title: '测试视频', uploader: 'a', tags: [], description: '' }, duration: 10, transcript: segments,
      transcriptMeta: { source: 'whisper', sourceLabel: 'Whisper 转写', engine: 'openai-whisper', lang: 'zh', langLabel: '中文', model: 'small' },
      videoInfo: null, frames: { count: 0, sheets: [] }, color: null, cuts: null,
    });
    const result = makeResultFixture(style, dir);
    result.relDir = 'learning/item';
    result.subtitles.fileJson = 'learning/item/transcript.json';
    await fsp.mkdir(dir, { recursive: true });
    await fsp.writeFile(path.join(dir, 'transcript.json'), JSON.stringify({ segments }), 'utf8');
    await wb.persistResult(result, 'item');

    const originalFetch = globalThis.fetch;
    let fetchCall;
    globalThis.fetch = async (url, init) => {
      fetchCall = { url, init };
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({ choices: [{ message: { content: '## API 解读\n来自 OpenAI 兼容接口。' }, finish_reason: 'stop' }] });
        },
      };
    };
    try {
      const analyzed = await wb.deepAnalyzeResult('learn-test');
      assert.match(analyzed.ai.text, /来自 OpenAI 兼容接口/);
      assert.equal(analyzed.ai.provider, 'openai');
      assert.equal(analyzed.ai.providerLabel, 'OpenAI / ChatGPT API');
      assert.equal(analyzed.ai.model, 'gpt-test');
      assert.equal(fetchCall.url, 'https://api.openai.com/v1/chat/completions');
      assert.equal(fetchCall.init.headers.authorization, 'Bearer sk-openai-secret');
      assert.ok(!JSON.stringify(analyzed).includes('sk-openai-secret'));
      const reportText = await fsp.readFile(path.join(dir, 'report.md'), 'utf8');
      assert.ok(reportText.includes('来自 OpenAI 兼容接口'));
      assert.ok(!reportText.includes('sk-openai-secret'));
      const savedConfig = await fsp.readFile(path.join(root, 'ai-config.json'), 'utf8');
      assert.ok(!savedConfig.includes('sk-openai-secret'));
    } finally {
      globalThis.fetch = originalFetch;
    }
    wb.dispose();
  });
});

test('Workbench falls back to env keys and does not persist secrets', async () => {
  await withTempDir(async (root) => {
    const previous = process.env.OPENAI_API_KEY;
    process.env.OPENAI_API_KEY = 'sk-env-only';
    try {
      const wb = new Workbench({
        ctx: { get() { return undefined; } },
        config: { libraryDir: root }, pluginDir: path.join(root, 'plain-plugin'),
      });
      const status = await wb.saveAiSettings({ provider: 'openai', model: 'gpt-env', baseUrl: AI_PRESETS.openai.baseUrl });
      assert.equal(status.apiKeyConfigured, true);
      assert.equal(status.apiKeySource, 'env:OPENAI_API_KEY');
      assert.equal(status.ready, true);
      assert.ok(!JSON.stringify(status).includes('sk-env-only'));
      // Without a credentials service, writing a key must fail with an actionable error.
      await assert.rejects(wb.saveAiSettings({ provider: 'openai', model: 'gpt-env', apiKey: 'sk-new' }), /凭据服务不可用/);
      wb.dispose();
    } finally {
      if (previous === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = previous;
    }
  });
});

// --------------------------------------------------------------------------- toolchain discovery

test('toolchain resolves a portable tools directory with whisper models', async () => {
  await withTempDir(async (root) => {
    const toolsDir = path.join(root, 'tools');
    await writeFile(path.join(toolsDir, 'yt-dlp', 'python', exe('python')));
    await writeFile(path.join(toolsDir, 'yt-dlp', 'yt-dlp.pyz'));
    await writeFile(path.join(toolsDir, 'ffmpeg', 'bin', exe('ffmpeg')));
    await writeFile(path.join(toolsDir, 'ffmpeg', 'bin', exe('ffprobe')));
    await writeFile(path.join(toolsDir, 'node', exe('node')));
    await writeFile(path.join(toolsDir, 'whisper', 'python', exe('python')));
    await writeFile(path.join(toolsDir, 'whisper', 'models', 'small.pt'));
    const libraryDir = path.join(root, 'library');
    const chain = resolveToolchain({
      config: { toolsDir, libraryDir },
      pluginDir: path.join(root, 'plain-plugin'),
      env: { PATH: '', DSH_HOME: path.join(root, 'dsh'), DSH_PROFILE: 'test' },
    });
    assert.equal(chain.ytDlpOk, true);
    assert.equal(chain.ytDlp.source, 'toolsDir');
    assert.deepEqual(chain.ytDlp.prefixArgs.slice(-2), ['--js-runtimes', 'node']);
    assert.equal(chain.ffmpegOk, true);
    assert.equal(chain.ffprobeOk, true);
    assert.equal(chain.whisperOk, true);
    assert.equal(chain.whisperModelPresent, true);
    assert.deepEqual(chain.whisper.prefixArgs, ['-m', 'whisper']);
    assert.equal(chain.libraryDir, path.resolve(libraryDir));
    assert.equal(chain.summaryMode, 'builtin');
    const env = buildEnv(chain);
    // Windows env keys are case-insensitive and commonly spelled `Path`.
    const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path');
    assert.ok(pathKey, 'buildEnv must include PATH');
    assert.ok(env[pathKey].split(path.delimiter).some((part) => part.endsWith(path.join('ffmpeg', 'bin'))));
  });
});

test('toolchain discovers executables on PATH without Node.js', async () => {
  await withTempDir(async (root) => {
    const bin = path.join(root, 'bin');
    for (const name of ['yt-dlp', 'ffmpeg', 'ffprobe', 'whisper']) await writeFile(path.join(bin, exe(name)));
    const env = { PATH: bin, DSH_HOME: path.join(root, 'dsh'), DSH_PROFILE: 'test' };
    const chain = resolveToolchain({ config: {}, pluginDir: path.join(root, 'plain-plugin'), env });
    assert.equal(chain.ytDlpOk, true);
    assert.equal(chain.ytDlp.source, 'PATH');
    assert.deepEqual(chain.ytDlp.prefixArgs, []);
    assert.equal(chain.nodeOk, false);
    assert.equal(chain.ffmpegOk, true);
    assert.equal(chain.ffprobeOk, true);
    assert.equal(chain.whisperOk, true);
    assert.equal(chain.whisper.source, 'PATH');
    assert.equal(chain.whisperModelPresent, true);
    assert.equal(chain.libraryDir, path.join(root, 'dsh', 'video-workbench'));
    assert.equal(chain.toolsDir, '');
  });
});

test('toolchain honors explicit config and env overrides, and optional summary helper', async () => {
  await withTempDir(async (root) => {
    const bin = path.join(root, 'bin');
    const names = { ytDlpCommand: exe('yt-dlp-custom'), ffmpegPath: exe('ffmpeg-custom'), ffprobePath: exe('ffprobe-custom'), whisperCommand: exe('whisper-custom'), nodePath: exe('node-custom') };
    for (const file of Object.values(names)) await writeFile(path.join(bin, file));
    const helper = path.join(root, 'profile', 'node_modules', 'dsh-bilibili-video-summary', 'lib', 'video-material.mjs');
    await writeFile(helper);
    await writeFile(path.join(root, 'profile', 'node_modules', 'dsh-bilibili-video-summary', 'package.json'), JSON.stringify({ version: '9.9.9' }));
    const env = { PATH: '', DSH_HOME: path.join(root, 'dsh'), DSH_PROFILE_DIR: path.join(root, 'profile') };
    const config = Object.fromEntries(Object.entries(names).map(([key, file]) => [key, path.join(bin, file)]));
    const chain = resolveToolchain({ config, pluginDir: path.join(root, 'plain-plugin'), env });
    assert.equal(chain.ytDlp.source, 'config');
    assert.equal(chain.ffmpeg.source, 'config');
    assert.equal(chain.whisper.source, 'config');
    assert.equal(chain.node.source, 'config');
    assert.equal(chain.summaryMode, 'plugin');
    assert.equal(chain.summaryVersion, '9.9.9');
    const builtin = resolveToolchain({ config: { ...config, summaryHelper: 'builtin' }, pluginDir: path.join(root, 'plain-plugin'), env });
    assert.equal(builtin.summaryMode, 'builtin');
    assert.equal(builtin.summaryHelper, '');
    const envBased = resolveToolchain({
      config: { summaryHelper: 'builtin' }, pluginDir: path.join(root, 'plain-plugin'),
      env: { ...env, VIDEO_WORKBENCH_YTDLP: path.join(bin, names.ytDlpCommand), VIDEO_WORKBENCH_FFMPEG: path.join(bin, names.ffmpegPath), VIDEO_WORKBENCH_WHISPER: path.join(bin, names.whisperCommand), VIDEO_WORKBENCH_LIBRARY: path.join(root, 'env-library') },
    });
    assert.equal(envBased.ytDlp.source, 'env');
    assert.equal(envBased.ffmpeg.source, 'env');
    assert.equal(envBased.whisper.source, 'env');
    assert.equal(envBased.libraryDir, path.resolve(root, 'env-library'));
    assert.equal(expandHome('~/x'), path.join(os.homedir(), 'x'));
  });
});

test('toolchain reports missing tools with actionable help', async () => {
  await withTempDir(async (root) => {
    const chain = resolveToolchain({
      config: {}, pluginDir: path.join(root, 'plain-plugin'),
      env: { PATH: path.join(root, 'empty-bin'), DSH_HOME: path.join(root, 'dsh'), DSH_PROFILE: 'test' },
    });
    assert.equal(chain.ytDlpOk, false);
    assert.match(chain.ytDlp.error, /yt-dlp/);
    assert.equal(chain.ffmpegOk, false);
    assert.match(chain.ffmpeg.error, /ffmpeg/);
    assert.equal(chain.whisperOk, false);
    assert.match(chain.whisper.error, /openai-whisper/);
    assert.equal(chain.summaryMode, 'builtin');
    assert.ok(chain.summaryNote.length > 0);
    assert.equal(whichSync('definitely-not-a-real-binary-xyz'), '');
  });
});

test('Windows PATH discovery skips unsafe .cmd shims', { skip: !IS_WIN }, async () => {
  await withTempDir(async (root) => {
    const bin = path.join(root, 'bin');
    await writeFile(path.join(bin, 'yt-dlp.cmd'));
    const chain = resolveToolchain({ config: {}, pluginDir: path.join(root, 'plain-plugin'), env: { PATH: bin, DSH_HOME: path.join(root, 'dsh') } });
    assert.equal(chain.ytDlpOk, false);
  });
});

// --------------------------------------------------------------------------- Workbench persistence, re-run safety, AI result path

test('Workbench stash/restore protects previous results on failed re-runs', async () => {
  await withTempDir(async (root) => {
    const wb = new Workbench({ ctx: { get() { return undefined; } }, config: { libraryDir: root }, pluginDir: path.join(root, 'plain-plugin') });
    const dir = path.join(root, 'item');
    await writeFile(path.join(dir, 'frames', 'f_00001.jpg'), 'old frame');
    await writeFile(path.join(dir, 'transcript.srt'), 'old srt');
    await writeFile(path.join(dir, 'result.json'), '{"id":"old"}');
    await writeFile(path.join(dir, 'media.mp4'), 'old video');
    const backupDir = path.join(dir, '.backup-test');
    await wb.stashLearnArtifacts(dir, backupDir);
    assert.equal(await fsp.readFile(path.join(dir, 'result.json'), 'utf8'), '{"id":"old"}');
    assert.equal(await fsp.readFile(path.join(dir, 'media.mp4'), 'utf8'), 'old video');
    assert.equal(await fsp.readFile(path.join(backupDir, 'transcript.srt'), 'utf8'), 'old srt');
    await fsp.rm(path.join(dir, 'frames'), { recursive: true, force: true });
    await writeFile(path.join(dir, 'frames', 'f_00009.jpg'), 'partial new');
    await writeFile(path.join(dir, 'transcript.srt'), 'partial new srt');
    await wb.restoreLearnBackup({ dir, backupDir });
    assert.equal(await fsp.readFile(path.join(dir, 'transcript.srt'), 'utf8'), 'old srt');
    assert.equal(await fsp.readFile(path.join(dir, 'frames', 'f_00001.jpg'), 'utf8'), 'old frame');
    await assert.rejects(fsp.stat(path.join(dir, 'frames', 'f_00009.jpg')));
    await assert.rejects(fsp.stat(backupDir));
    wb.dispose();
  });
});

test('Workbench persists results, resolves library files safely, and deep-analyzes with transcript', async () => {
  await withTempDir(async (root) => {
    const llmCtx = {
      get(name) {
        if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'mock-provider', model: 'mock-model' }) };
        if (name === 'llm') return {
          async *stream() {
            yield { type: 'text-delta', text: '## 一句话判断\n这是补生成的测试解读。' };
            yield { type: 'finish', reason: { kind: 'stop' } };
          },
        };
        return undefined;
      },
    };
    const wb = new Workbench({ ctx: llmCtx, config: { libraryDir: root }, pluginDir: path.join(root, 'plain-plugin') });
    const dir = path.join(root, 'learning', 'item');
    const segments = makeSegments();
    const style = buildStyle({
      meta: { title: '测试视频', uploader: 'a', tags: [], description: '' }, duration: 10, transcript: segments,
      transcriptMeta: { source: 'whisper', sourceLabel: 'Whisper 转写', engine: 'openai-whisper', lang: 'zh', langLabel: '中文', model: 'small' },
      videoInfo: null, frames: { count: 0, sheets: [] }, color: null, cuts: null,
    });
    const result = makeResultFixture(style, dir);
    result.relDir = 'learning/item';
    await fsp.mkdir(dir, { recursive: true });
    await fsp.writeFile(path.join(dir, 'transcript.json'), JSON.stringify({ segments }), 'utf8');
    await fsp.writeFile(path.join(dir, 'analysis.json'), JSON.stringify({ style }), 'utf8');
    await fsp.writeFile(path.join(dir, 'transcript.srt'), '1\n', 'utf8');
    await wb.persistResult(result, 'item');
    const loaded = await wb.getResult('learn-test');
    assert.equal(loaded.title, result.title);
    assert.equal(loaded.generator.author, '耳朵Kerber');
    assert.equal(loaded.generator.copyright, '© 2026 耳朵Kerber');
    const analyzed = await wb.deepAnalyzeResult('learn-test');
    assert.match(analyzed.ai.text, /补生成的测试解读/);
    assert.equal(analyzed.ai.provider, 'mock-provider');
    const reportAfterAi = await fsp.readFile(path.join(dir, 'report.md'), 'utf8');
    assert.ok(reportAfterAi.includes('补生成的测试解读'));
    assert.ok(reportAfterAi.includes('著作权人：耳朵Kerber'));
    const analysis = JSON.parse(await fsp.readFile(path.join(dir, 'analysis.json'), 'utf8'));
    assert.equal(analysis.ai.model, 'mock-model');
    const summary = summarizeResult(analyzed);
    assert.equal(summary.ai.model, 'mock-model');

    // Library-relative file access is confined to the library root.
    await writeFile(path.join(dir, 'transcript.srt'), '1\n00:00:00,000 --> 00:00:01,000\nhi\n');
    assert.ok((await wb.resolveLibraryFile('learning/item/transcript.srt')).endsWith('transcript.srt'));
    await assert.rejects(wb.resolveLibraryFile('../outside.txt'), /越出|不存在|无效/);
    await assert.rejects(wb.resolveLibraryFile('/etc/passwd'));
    await assert.rejects(wb.getResult('missing-id'), /找不到/);
    wb.dispose();
  });
});

// --------------------------------------------------------------------------- HTTP routes

function fakeWorkbench() {
  const calls = [];
  return {
    calls,
    async state() { return { ok: true, toolchain: { stub: true }, history: [], activeJob: null }; },
    async probe(args) { calls.push(['probe', args]); return { title: 'stub', ...args }; },
    async startJob(args) { calls.push(['startJob', args]); return { id: 'job-1', status: 'queued', ...args }; },
    async saveAiSettings(args) { calls.push(['saveAiSettings', args]); return { ok: true, provider: args.provider || 'dsh' }; },
    getJob(id) { calls.push(['getJob', id]); return { id: id || 'job-1', status: 'running' }; },
    cancelJob(id) { calls.push(['cancelJob', id]); return { id: id || 'job-1', status: 'cancelled' }; },
    async getResult(id) { calls.push(['getResult', id]); return { id, type: 'learn', title: 'stub' }; },
    async deepAnalyzeResult(id) { calls.push(['deepAnalyzeResult', id]); return { id, ai: { text: 'ai' } }; },
    async revealResult(id) { calls.push(['revealResult', id]); return { ok: true, dir: '/tmp' }; },
    async resolveLibraryFile(rel) { calls.push(['resolveLibraryFile', rel]); throw new Error('not used'); },
  };
}

function makeRouteCtx(gate) {
  let handler;
  const ctx = {
    get(name) { return name === 'connection' ? { requestRejection: () => gate.reject } : undefined; },
    webServer: { register(route) { handler = route.handler; return () => {}; } },
    effect(fn) { return fn(); },
  };
  return { ctx, handler: () => handler };
}

function invokeRoute(handler, { method = 'GET', url = '/', headers = {}, body = '' } = {}) {
  return new Promise((resolve, reject) => {
    const req = Readable.from(body ? [Buffer.from(body)] : []);
    req.method = method; req.url = url; req.headers = headers; req.socket = { remoteAddress: '127.0.0.1' };
    const res = new EventEmitter();
    res.headers = {}; res.headersSent = false; res.writableEnded = false; res.chunks = [];
    res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
    res.writeHead = (status, hdrs) => { res.statusCode = status; res.headersSent = true; for (const [k, v] of Object.entries(hdrs || {})) res.headers[k.toLowerCase()] = v; };
    res.end = (chunk) => { if (chunk) res.chunks.push(Buffer.from(chunk)); res.writableEnded = true; res.emit('finish'); };
    res.destroy = () => {};
    res.on('finish', () => {
      const text = Buffer.concat(res.chunks).toString('utf8');
      let json; try { json = JSON.parse(text); } catch { json = undefined; }
      resolve({ status: res.statusCode, headers: res.headers, text, json });
    });
    res.on('error', reject);
    handler(req, res);
    setTimeout(() => { if (!res.writableEnded) reject(new Error('route timed out')); }, 2000);
  });
}

test('HTTP routes gate auth, validate requests, and dispatch to the workbench', async () => {
  const wb = fakeWorkbench();
  const gate = { reject: 401 };
  const { ctx, handler } = makeRouteCtx(gate);
  registerVideoWorkbenchRoutes(ctx, wb);
  const h = handler();

  let res = await invokeRoute(h, { url: '/api/video-workbench/state' });
  assert.equal(res.status, 401);
  assert.match(res.json.error, /登录/);
  gate.reject = undefined;

  res = await invokeRoute(h, { url: '/api/video-workbench/state' });
  assert.equal(res.status, 200);
  assert.equal(res.json.ok, true);
  assert.equal(res.headers['cache-control'], 'no-store');

  res = await invokeRoute(h, { method: 'POST', url: '/api/video-workbench/probe', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: 'https://example.com/v', cookiesBrowser: 'edge' }) });
  assert.equal(res.status, 200);
  assert.deepEqual(wb.calls.at(-1), ['probe', { url: 'https://example.com/v', cookiesBrowser: 'edge' }]);

  res = await invokeRoute(h, { method: 'GET', url: '/api/video-workbench/probe' });
  assert.equal(res.status, 405);
  res = await invokeRoute(h, { method: 'POST', url: '/api/video-workbench/jobs', headers: { 'content-type': 'application/json' }, body: '{bad' });
  assert.equal(res.status, 400);
  res = await invokeRoute(h, { method: 'POST', url: '/api/video-workbench/jobs', headers: { 'content-type': 'text/plain' }, body: '{}' });
  assert.equal(res.status, 415);

  res = await invokeRoute(h, { method: 'POST', url: '/api/video-workbench/jobs', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'learn', url: 'https://example.com/v', useAi: false }) });
  assert.equal(res.status, 200);
  assert.equal(res.json.job.id, 'job-1');
  res = await invokeRoute(h, { method: 'POST', url: '/api/video-workbench/ai-config', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider: 'doubao', model: 'ep-123' }) });
  assert.equal(res.status, 200);
  assert.equal(res.json.ok, true);
  assert.deepEqual(wb.calls.at(-1), ['saveAiSettings', { provider: 'doubao', model: 'ep-123' }]);
  res = await invokeRoute(h, { method: 'GET', url: '/api/video-workbench/ai-config' });
  assert.equal(res.status, 405);
  res = await invokeRoute(h, { method: 'GET', url: '/api/video-workbench/job?id=job-1' });
  assert.equal(res.json.job.status, 'running');
  res = await invokeRoute(h, { method: 'POST', url: '/api/video-workbench/cancel', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'job-1' }) });
  assert.equal(res.json.job.status, 'cancelled');
  res = await invokeRoute(h, { method: 'GET', url: '/api/video-workbench/result?id=learn-abc' });
  assert.equal(res.json.result.id, 'learn-abc');
  res = await invokeRoute(h, { method: 'POST', url: '/api/video-workbench/deep-analyze', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'learn-abc' }) });
  assert.equal(res.json.result.ai.text, 'ai');
  res = await invokeRoute(h, { method: 'POST', url: '/api/video-workbench/reveal', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'learn-abc' }) });
  assert.equal(res.json.ok, true);
  res = await invokeRoute(h, { url: '/api/video-workbench/nope' });
  assert.equal(res.status, 404);
  gate.reject = 403;
  res = await invokeRoute(h, { url: '/api/video-workbench/state' });
  assert.equal(res.status, 403);
  assert.ok(wb.calls.length >= 7);
});

// --------------------------------------------------------------------------- standalone CLI

test('CLI parses options, reports usage errors, and prints help/version', async () => {
  const learn = parseArgs(['learn', 'https://example.com/v', '--ai', '--every', '2', '--json', '--library', '/tmp/lib']);
  assert.equal(learn.command, 'learn');
  assert.equal(learn.positional, 'https://example.com/v');
  assert.deepEqual(learn.flags, { ai: true, every: 2, json: true, library: '/tmp/lib' });
  const probe = parseArgs(['probe', 'https://example.com/v', '--cookies-browser=edge']);
  assert.equal(probe.flags.cookiesBrowser, 'edge');
  assert.throws(() => parseArgs(['nope']), /Unknown command/);
  assert.throws(() => parseArgs(['probe']), /exactly one argument/);
  assert.throws(() => parseArgs(['learn', 'u', '--unknown']), /Unknown option/);
  assert.throws(() => parseArgs(['learn', 'u', '--ai', '--no-ai']), /either --ai or --no-ai/);
  assert.throws(() => parseArgs(['learn', 'u', '--every', '0']), /between 1 and 30/);
  assert.throws(() => parseArgs(['learn', 'u', '--ai-provider', 'invalid']), /Unsupported --ai-provider/);
  assert.throws(() => parseArgs(['probe', 'u', '--library']), /requires a value/);
  const output = [];
  const code = await runCli(['--version'], { out: (line) => output.push(line), err: (line) => output.push(line) });
  assert.equal(code, 0);
  assert.match(output.join('\n'), new RegExp(`video-workbench ${CLI_VERSION.replaceAll('.', '\\.')}`));
  const helpOut = [];
  const helpCode = await runCli(['--help'], { out: (line) => helpOut.push(line), err: (line) => helpOut.push(line) });
  assert.equal(helpCode, 0);
  assert.match(helpOut.join('\n'), /Standalone|standalone/);
  assert.match(helpOut.join('\n'), /deep-analyze/);
  const badOut = [];
  const badCode = await runCli(['nope', '--json'], { out: (line) => badOut.push(line), err: (line) => badOut.push(line) });
  assert.equal(badCode, 2);
  assert.equal(JSON.parse(badOut.join('\n')).code, 'USAGE_ERROR');
});

test('CLI commands run against the Workbench service with JSON output and AI off by default', async () => {
  const calls = [];
  const learnResult = makeResultFixture({
    headline: '教程 / 演示', tags: [], blueprint: [], confidenceNote: '',
  }, '/tmp/learn');
  learnResult.type = 'learn';
  learnResult.id = 'learn-cli';
  learnResult.visuals = { framesCount: 3, sheetsCount: 1, cover: 'learning/x/frames/f_00001.jpg' };
  let aiReady = false;
  const fakeWorkbench = {
    async state() {
      return {
        toolchain: { ytDlp: { ok: true, version: '2026.01' }, ffmpeg: { ok: true }, whisper: { ok: true, model: 'small' }, summary: { mode: 'builtin' } },
        libraryDir: '/tmp/lib', ai: { provider: 'dsh', ready: false, defaultModel: '' }, activeJob: null,
        history: [{ id: 'learn-cli', type: 'learn', title: 't', updatedAt: '2026-01-01T00:00:00Z' }],
      };
    },
    async probe(args) { calls.push(['probe', args]); return { title: 'Probe title', uploader: 'u', durationClock: '0:10', duration: 10, site: 'x', url: args.url, subtitleLangs: [], autoSubtitleLangs: [] }; },
    async startJob(args) {
      calls.push(['startJob', args]);
      return { id: 'job-cli', status: 'queued' };
    },
    getJob(id) { calls.push(['getJob', id]); return { id, status: 'done', stageLabel: '完成', percent: 100, resultId: 'learn-cli' }; },
    async getResult(id) { calls.push(['getResult', id]); return learnResult; },
    async deepAnalyzeResult(id) { calls.push(['deepAnalyzeResult', id]); return learnResult; },
    async aiStatus() { return aiReady ? { provider: 'openai', model: 'gpt-test', ready: true, warning: '' } : { provider: 'dsh', ready: false, warning: '' }; },
    async saveAiSettings(args) { calls.push(['saveAiSettings', args]); aiReady = true; return { provider: args.provider, model: args.model, ready: true }; },
    dispose() { calls.push(['dispose']); },
  };
  const makeDeps = () => {
    const out = [];
    const err = [];
    return {
      out, err,
      deps: {
        out: (line) => out.push(line),
        err: (line) => err.push(line),
        sleep: async () => {},
        createWorkbench: (config) => { calls.push(['createWorkbench', config]); return fakeWorkbench; },
      },
    };
  };

  let { out, err, deps } = makeDeps();
  let code = await runCli(['learn', 'https://example.com/v', '--json', '--library', '/tmp/lib'], deps);
  assert.equal(code, 0, err.join('\n'));
  const learnOut = JSON.parse(out.join('\n'));
  assert.equal(learnOut.ok, true);
  assert.equal(learnOut.command, 'learn');
  assert.equal(learnOut.data.result.id, 'learn-cli');
  const start = calls.find(([name]) => name === 'startJob');
  assert.equal(start[1].useAi, false);
  assert.equal(start[1].every, undefined);
  assert.ok(calls.some(([name]) => name === 'dispose'));

  // --ai with flags saves non-secret settings, requires readiness, and enables useAi.
  calls.length = 0;
  ({ out, err, deps } = makeDeps());
  code = await runCli(['learn', 'https://example.com/v', '--ai', '--ai-provider', 'openai', '--ai-model', 'gpt-test', '--json'], deps);
  assert.equal(code, 0, err.join('\n'));
  const saved = calls.find(([name]) => name === 'saveAiSettings');
  assert.equal(saved[1].provider, 'openai');
  assert.equal(saved[1].model, 'gpt-test');
  const aiStart = calls.find(([name]) => name === 'startJob');
  assert.equal(aiStart[1].useAi, true);

  // When AI is not ready, --ai fails early without starting a job.
  calls.length = 0;
  aiReady = false;
  ({ out, err, deps } = makeDeps());
  code = await runCli(['learn', 'https://example.com/v', '--ai', '--json'], deps);
  assert.equal(code, 1);
  assert.equal(JSON.parse(out.join('\n')).code, 'AI_NOT_READY');
  assert.equal(calls.some(([name]) => name === 'startJob'), false);

  // status / probe / deep-analyze JSON paths.
  calls.length = 0;
  aiReady = true;
  ({ out, err, deps } = makeDeps());
  code = await runCli(['status', '--json'], deps);
  assert.equal(code, 0);
  assert.equal(JSON.parse(out.join('\n')).data.libraryDir, '/tmp/lib');
  ({ out, err, deps } = makeDeps());
  code = await runCli(['probe', 'https://example.com/v', '--json'], deps);
  assert.equal(code, 0);
  assert.equal(JSON.parse(out.join('\n')).data.info.title, 'Probe title');
  ({ out, err, deps } = makeDeps());
  code = await runCli(['deep-analyze', 'learn-cli', '--json'], deps);
  assert.equal(code, 0);
  assert.ok(calls.some(([name, id]) => name === 'deepAnalyzeResult' && id === 'learn-cli'));

  // Usage errors in JSON mode remain parseable and exit 2.
  ({ out, err, deps } = makeDeps());
  code = await runCli(['learn', 'https://example.com/v', '--every', 'bad', '--json'], deps);
  assert.equal(code, 2);
  assert.equal(JSON.parse(out.join('\n')).ok, false);
});

// --------------------------------------------------------------------------- client bundle, manifest, and package metadata

test('client bundle registers the sidebar entry and main panel through the module loader', async () => {
  let registered;
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  globalThis.window = { __ModuleLoader__: { load(entry) { registered = entry; } } };
  globalThis.document = { baseURI: 'http://127.0.0.1:1234/' };
  try {
    await import(`${pathToFileURL(path.join(ROOT, 'client.js')).href}?test=${Date.now()}-${Math.random()}`);
    assert.ok(registered, 'client.js must register with window.__ModuleLoader__');
    assert.equal(registered.id, 'dsh-video-workbench');
    const fakeReact = {
      createElement: () => ({}),
      createContext: () => ({}),
      useState: (value) => [value, () => {}],
      useEffect: () => {}, useRef: () => ({ current: null }), useCallback: (fn) => fn, useContext: () => {},
      Fragment: 'fragment',
    };
    const plugin = registered.factory((name) => { assert.equal(name, 'react'); return fakeReact; });
    assert.deepEqual(plugin.inject, ['slots', 'locale']);
    const locales = [];
    const registrations = [];
    let effects = 0;
    const ctx = {
      effect(fn) { effects += 1; return fn(); },
      locale: {
        register(ns, dicts) { locales.push([ns, dicts]); return () => {}; },
        bind() { return (key) => key; },
      },
      slots: {
        inject(_key, cb) { return cb(); },
        register(options, component) { registrations.push([options, component]); return () => {}; },
      },
    };
    plugin.apply(ctx);
    assert.ok(effects >= 1);
    assert.equal(locales[0][0], 'dsh-video-workbench');
    assert.ok(locales[0][1].zh.title && locales[0][1].en.title);
    for (const key of ['aiSettingsTitle', 'aiConfigOpen', 'aiProviderOpenai', 'aiProviderDoubao', 'aiProviderDeepseek', 'aiProviderCustom', 'aiBaseUrlLabel', 'aiModelLabel', 'aiApiKeyLabel', 'aiSave', 'aiClearKey']) {
      assert.equal(typeof locales[0][1].zh[key], 'string', `zh locale missing ${key}`);
      assert.equal(typeof locales[0][1].en[key], 'string', `en locale missing ${key}`);
    }
    const main = registrations.find(([options]) => options.name === 'main');
    const sidebar = registrations.find(([options]) => options.name === 'sidebar.panellist');
    assert.ok(main && sidebar);
    assert.equal(main[0].key, 'video-workbench');
    assert.equal(sidebar[0].id, 'video-workbench');
    assert.equal(typeof main[1], 'function');
    assert.equal(typeof sidebar[1], 'function');
    assert.equal(sidebar[0].label(), 'nav');
  } finally {
    if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow;
    if (previousDocument === undefined) delete globalThis.document; else globalThis.document = previousDocument;
  }
});

test('package manifest, locales, icon, and entry files are consistent', async () => {
  const pkg = JSON.parse(await fsp.readFile(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'dsh-video-workbench');
  assert.ok(/^\d+\.\d+\.\d+/.test(pkg.version));
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.author, '耳朵Kerber');
  assert.match(await fsp.readFile(path.join(ROOT, 'LICENSE'), 'utf8'), /Copyright \(c\) 2026 耳朵Kerber/);
  assert.ok(pkg.dsh.bundle.patch && pkg.dsh.client);
  assert.equal(pkg.bin?.['video-workbench'], 'bin/video-workbench.mjs');
  for (const exported of ['.', './client', './locale/*.json', './icon']) assert.ok(pkg.exports[exported], `missing export ${exported}`);
  for (const relative of ['index.js', 'client.js', 'bin/video-workbench.mjs', 'cordis.patch.yml', 'icon.svg', 'locale/zh.json', 'locale/en.json', 'lib/service.js', 'lib/cli.js', 'README.md', 'LICENSE']) {
    assert.ok(fs.existsSync(path.join(ROOT, relative)), `missing ${relative}`);
  }
  for (const lang of ['zh', 'en']) {
    const dict = JSON.parse(await fsp.readFile(path.join(ROOT, 'locale', `${lang}.json`), 'utf8'));
    assert.ok(dict.meta.title.length > 1 && dict.meta.description.length > 30);
  }
  const icon = await fsp.readFile(path.join(ROOT, 'icon.svg'), 'utf8');
  assert.match(icon, /<svg[^>]+viewBox="0 0 36 36"/);
  assert.doesNotMatch(icon, /<script|<style|onload=/i);
  assert.ok(Buffer.byteLength(icon) < 256 * 1024);
  const patch = await fsp.readFile(path.join(ROOT, 'cordis.patch.yml'), 'utf8');
  assert.match(patch, /dsh-video-workbench/);
  assert.match(patch, /video-workbench/);
  const index = await import(pathToFileURL(path.join(ROOT, 'index.js')).href);
  assert.equal(typeof index.apply, 'function');
  assert.equal(index.name, 'dsh-video-workbench');
});

// --------------------------------------------------------------------------- built-in frames helpers

test('built-in frame interval and tile geometry planning', () => {
  assert.equal(planFrameInterval(0, 3, 192), 3);
  assert.equal(planFrameInterval(60, 3, 192), 3);
  assert.equal(planFrameInterval(3600, 3, 192), 19);
  assert.equal(planFrameInterval(3600, 8, 192), 19);
  assert.equal(planFrameInterval(10, 2, 192), 2);
  assert.equal(cellSizeFor(384), 216);
  assert.equal(cellSizeFor(320), 180);
  assert.equal(cellSizeFor(321) % 2, 0);
});

test('built-in frame pipeline produces contact sheets from a synthetic video (integration)', { skip: process.env.RUN_TOOL_INTEGRATION !== '1' }, async () => {
  await withTempDir(async (root) => {
    const env = { ...process.env, VIDEO_WORKBENCH_SUMMARY_HELPER: '', VIDEO_WORKBENCH_TOOLS_DIR: '' };
    const chain = resolveToolchain({ config: { summaryHelper: 'builtin', toolsDir: '' }, pluginDir: path.join(root, 'plain-plugin'), env });
    assert.ok(chain.ffmpegOk, 'ffmpeg must be installed for RUN_TOOL_INTEGRATION=1');
    assert.equal(chain.summaryHelper, '');
    const childEnv = buildEnv(chain);
    const video = path.join(root, 'synthetic.mp4');
    const made = await runCommand(chain.ffmpeg.command, [
      '-y', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=10:duration=4',
      '-pix_fmt', 'yuv420p', '-c:v', 'mpeg4', video,
    ], { env: childEnv, timeoutMs: 60_000, label: 'ffmpeg synthetic video' });
    assert.equal(made.code, 0, 'synthetic video generation must succeed');
    const dest = path.join(root, 'out');
    await fsp.mkdir(dest, { recursive: true });
    const frames = await extractFrames({ ffmpeg: chain.ffmpeg, ffprobe: chain.ffprobe, env: childEnv, mediaPath: video, dest, every: 1, width: 320, maxFrames: 20 });
    assert.ok(frames.frames.length >= 3, 'expected at least 3 keyframes');
    assert.equal(frames.every, 1);
    assert.ok(fs.existsSync(path.join(dest, 'frames_index.txt')));
    const sheets = await makeContactSheets({ ffmpeg: chain.ffmpeg, env: childEnv, dest, cols: 4, rows: 4, cellWidth: 192, every: frames.every });
    assert.equal(sheets.count, 1);
    assert.ok(fs.existsSync(path.join(dest, 'sheets', 'sheet_001.jpg')));
    assert.ok(fs.existsSync(path.join(dest, 'sheets_index.txt')));
  });
});
