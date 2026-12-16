/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
/** Core video workbench service: probe, download, learn, analyze, persist. */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import {
  buildEnv,
  fileExists,
  getToolchainStatus,
  resolveToolchain,
} from './toolchain.js';
import {
  failureDetail,
  isAbortError,
  killTree,
  runCommand,
  stripAnsi,
  tailLines,
} from './proc.js';
import { messageOf, WorkbenchError } from './errors.js';
import {
  compactText,
  formatClock,
  languageLabel,
  parseSubtitleText,
  pickSubtitleFile,
  subtitleLanguageOf,
  toSrt,
  toTimelineText,
  transcriptStats,
} from './subtitles.js';
import { buildReportMarkdown, buildStyle } from './analyze.js';
import { deepAnalyzeWithLlm } from './ai.js';
import { extractFrames, makeContactSheets } from './frames.js';
import { generatorInfo } from './brand.js';
import {
  apiKeyEnvCandidates,
  credentialRecordKey,
  isProviderId,
  normalizeBaseUrl,
  normalizeModel,
  normalizeProvider,
  providerPreset,
  publicAiPresets,
  resolveAiSettings,
  resolveEnvApiKey,
  validateApiKeyInput,
} from './ai-providers.js';

const QUALITIES = new Set(['1080', '720', 'best', 'audio']);
const BROWSERS = new Set(['edge', 'chrome', 'firefox', 'brave']);
const LANG_RE = /^[a-z]{2,5}$/;
const SUB_LANGS = 'zh-Hans,zh-CN,zh,zh-TW,zh-Hant,en,en-US,en-GB,ai-zh';
const MAX_JOBS = 30;
const AI_TIMEOUT_MS = 150_000;
const LEARN_ARTIFACT_NAMES = [
  'frames', 'sheets', 'frames_index.txt', 'sheets_index.txt', 'transcript.srt', 'transcript.txt',
  'transcript.json', 'transcript.meta.json', 'analysis.json',
];

function nowIso() {
  return new Date().toISOString();
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function normalizeInputUrl(input) {
  const raw = String(input ?? '').trim();
  if (!raw) throw new WorkbenchError('请先粘贴一个视频链接。', 400, 'URL_REQUIRED');
  const match = /https?:\/\/[^\s<>"']+/i.exec(raw);
  let candidate = match ? match[0] : raw;
  candidate = candidate.replace(/[)\]}>，。；！？、"'”’]+$/u, '');
  let url;
  try {
    url = new URL(candidate);
  } catch {
    throw new WorkbenchError('这不是有效的视频链接，请粘贴 http:// 或 https:// 开头的地址。', 400, 'URL_INVALID');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new WorkbenchError('只支持 http:// 或 https:// 链接。', 400, 'URL_INVALID');
  }
  return url.href;
}

export function hashUrl(url) {
  return crypto.createHash('sha1').update(url).digest('hex').slice(0, 10);
}

export function slugifyTitle(title) {
  const cleaned = String(title || 'video')
    .normalize('NFKC')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/^[.\-\s]+|[.\-\s]+$/g, '');
  const chars = Array.from(cleaned);
  const trimmed = chars.slice(0, 42).join('').replace(/^[.\-\s]+|[.\-\s]+$/g, '');
  return trimmed || 'video';
}

function safeBrowser(value) {
  const browser = String(value ?? '').trim().toLowerCase();
  return BROWSERS.has(browser) ? browser : '';
}

function formatSelector(quality) {
  if (quality === '720') return 'bv*[height<=720]+ba/b[height<=720]/bv*+ba/b';
  if (quality === 'best') return 'bv*+ba/b';
  return 'bv*[height<=1080]+ba/b[height<=1080]/bv*+ba/b';
}

function qualityLabel(quality) {
  if (quality === 'audio') return '仅音频 MP3';
  if (quality === '720') return '720p 以内 MP4';
  if (quality === 'best') return '最高画质 MP4';
  return '1080p 以内 MP4';
}

function downloadPercent(line) {
  const match = /\[download\]\s+(\d+(?:\.\d+)?)%/.exec(line);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? clamp(value, 0, 100) : null;
}

function dedupeSegments(segments) {
  const out = [];
  for (const segment of segments || []) {
    if (!segment || !segment.text) continue;
    if (out.length > 0 && out[out.length - 1].text === segment.text) continue;
    out.push(segment);
  }
  return out;
}

export class Workbench {
  constructor({ ctx, config = {}, pluginDir }) {
    this.ctx = ctx;
    this.config = config || {};
    this.pluginDir = pluginDir;
    this.chain = resolveToolchain({ config: this.config, pluginDir });
    this.jobs = new Map();
    this.controllers = new Map();
    this.activeJobId = null;
    this.catalog = [];
    this.probeCache = new Map();
    this.summaryModulePromise = null;
    this.disposed = false;
    this.catalogPromise = this.loadCatalog();
    this.aiConfigFile = path.join(this.chain.libraryDir, 'ai-config.json');
  }

  async loadCatalog() {
    try {
      await fsp.mkdir(this.chain.libraryDir, { recursive: true });
      const raw = await fsp.readFile(this.chain.catalogFile, 'utf8');
      const parsed = JSON.parse(raw);
      this.catalog = Array.isArray(parsed?.entries) ? parsed.entries.filter((entry) => entry && typeof entry.id === 'string') : [];
    } catch {
      this.catalog = [];
    }
    return this.catalog;
  }

  async ensureCatalog() {
    await this.catalogPromise;
  }

  credentialsService() {
    try {
      return this.ctx?.get?.('credentials');
    } catch {
      return undefined;
    }
  }

  async readAiSettings() {
    let saved = null;
    try {
      saved = JSON.parse(await fsp.readFile(this.aiConfigFile, 'utf8'));
    } catch {
      saved = null;
    }
    return resolveAiSettings({ saved, config: this.config, env: process.env });
  }

  async resolveAiKey(provider) {
    if (provider === 'dsh') return { value: '', source: '', envName: '' };
    const creds = this.credentialsService();
    if (creds && typeof creds.readRecord === 'function') {
      try {
        const record = await creds.readRecord(credentialRecordKey(provider));
        if (record && record.kind === 'api-key' && typeof record.key === 'string' && record.key.trim()) {
          return { value: record.key.trim(), source: 'credential', envName: '' };
        }
      } catch { /* fall back to environment variables */ }
    }
    return resolveEnvApiKey(provider, process.env, this.config.aiApiKeyEnv || this.config.aiKeyEnv || process.env.VIDEO_WORKBENCH_AI_API_KEY_ENV || '');
  }

  /** Safe, secret-free description of the current AI backend for the panel, tool and docs. */
  async aiStatus() {
    const settings = await this.readAiSettings();
    const preset = providerPreset(settings.provider);
    const credentialStoreAvailable = Boolean(this.credentialsService());
    const base = {
      provider: settings.provider,
      providerLabel: preset.label,
      requiresKey: preset.requiresKey,
      presets: publicAiPresets(),
      credentialStoreAvailable,
    };
    if (settings.provider === 'dsh') {
      let selection;
      try {
        selection = this.ctx?.get?.('agentDefaultModel')?.currentSelection?.();
      } catch {
        selection = undefined;
      }
      const available = Boolean(
        selection && typeof selection.provider === 'string' && selection.provider
        && typeof selection.model === 'string' && selection.model,
      );
      return {
        ...base,
        baseUrl: '',
        model: '',
        defaultModel: available ? `${selection.provider} / ${selection.model}` : '',
        apiKeyConfigured: true,
        apiKeySource: '',
        apiKeyEnv: '',
        apiKeyEnvCandidates: [],
        ready: available,
        warning: available ? '' : '当前没有可用的 DSH 默认模型；请在 DSH 中配置默认模型，或在「AI 模型设置」里改选 OpenAI / 豆包 / DeepSeek / 自定义 API。',
      };
    }
    let baseUrl = '';
    let baseError = '';
    try {
      baseUrl = normalizeBaseUrl(settings.baseUrl) || preset.baseUrl;
    } catch (error) {
      baseError = messageOf(error);
      baseUrl = settings.baseUrl || '';
    }
    const model = normalizeModel(settings.model) || preset.model;
    const key = await this.resolveAiKey(settings.provider);
    const envCandidates = apiKeyEnvCandidates(settings.provider, settings.apiKeyEnv);
    const warnings = [];
    if (baseError) warnings.push(baseError);
    else if (!baseUrl) warnings.push('缺少 Base URL');
    if (!model) warnings.push(settings.provider === 'doubao' ? '缺少豆包模型名称或推理接入点 ID' : '缺少模型名称');
    if (preset.requiresKey && !key.value) {
      warnings.push(`未配置 API Key（可在面板填写，或设置环境变量 ${envCandidates[0]}）`);
    }
    return {
      ...base,
      baseUrl,
      model,
      apiKeyConfigured: Boolean(key.value),
      apiKeySource: key.source,
      apiKeyEnv: key.envName || envCandidates[0],
      apiKeyEnvCandidates: envCandidates,
      ready: !baseError && Boolean(baseUrl && model && (!preset.requiresKey || key.value)),
      warning: warnings.join('；'),
    };
  }

  async saveAiSettings(input = {}) {
    const current = await this.readAiSettings();
    const requestedProvider = input.provider === undefined
      ? current.provider
      : String(input.provider || '').trim().toLowerCase();
    if (!isProviderId(requestedProvider)) {
      throw new WorkbenchError(`不支持的 AI 提供商：${requestedProvider || '（空）'}`, 400, 'AI_PROVIDER_INVALID');
    }
    const provider = normalizeProvider(requestedProvider);
    const preset = providerPreset(provider);
    let baseUrl = '';
    let model = '';
    if (provider !== 'dsh') {
      const switching = provider !== current.provider;
      const rawBase = input.baseUrl === undefined ? (switching ? '' : current.baseUrl) : input.baseUrl;
      const rawModel = input.model === undefined ? (switching ? '' : current.model) : input.model;
      baseUrl = normalizeBaseUrl(rawBase) || preset.baseUrl || '';
      if (!baseUrl) throw new WorkbenchError('请填写 AI Base URL。', 400, 'AI_BASE_URL_REQUIRED');
      model = normalizeModel(rawModel) || preset.model || '';
      if (!model) {
        throw new WorkbenchError(
          provider === 'doubao' ? '请填写豆包模型名称或推理接入点 ID。' : '请填写模型名称。',
          400, 'AI_MODEL_REQUIRED',
        );
      }
      const apiKey = validateApiKeyInput(input.apiKey);
      const creds = this.credentialsService();
      const recordKey = credentialRecordKey(provider);
      if (apiKey) {
        if (!creds || typeof creds.modifyRecord !== 'function') {
          throw new WorkbenchError('DSH 凭据服务不可用，无法在面板保存 API Key；请改用环境变量配置。', 503, 'CREDENTIAL_STORE_UNAVAILABLE');
        }
        await creds.modifyRecord(recordKey, async () => ({ kind: 'api-key', key: apiKey }));
      } else if (input.clearApiKey) {
        if (creds && typeof creds.deleteRecord === 'function') await creds.deleteRecord(recordKey);
      }
    }
    const payload = {
      version: 1,
      provider,
      baseUrl: provider === 'dsh' ? '' : baseUrl,
      model: provider === 'dsh' ? '' : model,
      updatedAt: nowIso(),
    };
    await fsp.mkdir(this.chain.libraryDir, { recursive: true });
    const tmp = `${this.aiConfigFile}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(payload, null, 2), 'utf8');
    await fsp.rename(tmp, this.aiConfigFile);
    return this.aiStatus();
  }

  /** Resolve the executable AI backend for one request; contains the secret before a call. */
  async resolveAiBackend() {
    const settings = await this.readAiSettings();
    if (settings.provider === 'dsh') return { mode: 'dsh' };
    const preset = providerPreset(settings.provider);
    let baseUrl;
    try {
      baseUrl = normalizeBaseUrl(settings.baseUrl) || preset.baseUrl;
    } catch (error) {
      throw new WorkbenchError(messageOf(error), 400, 'AI_BASE_URL_INVALID');
    }
    if (!baseUrl) {
      throw new WorkbenchError('还没有配置 AI Base URL。请在「高级选项 → AI 模型设置」中填写，或设置 VIDEO_WORKBENCH_AI_BASE_URL。', 400, 'AI_BASE_URL_MISSING');
    }
    const model = normalizeModel(settings.model) || preset.model;
    if (!model) {
      throw new WorkbenchError(
        preset.id === 'doubao' ? '还没有配置豆包模型名称或推理接入点 ID。请在「AI 模型设置」中填写。' : '还没有配置 AI 模型名称。请在「AI 模型设置」中填写。',
        400, 'AI_MODEL_MISSING',
      );
    }
    const key = await this.resolveAiKey(settings.provider);
    if (preset.requiresKey && !key.value) {
      const envName = apiKeyEnvCandidates(settings.provider, settings.apiKeyEnv)[0];
      throw new WorkbenchError(`还没有配置 ${preset.label} 的 API Key。请在「高级选项 → AI 模型设置」中填写，或设置环境变量 ${envName}。`, 400, 'AI_KEY_MISSING');
    }
    return {
      mode: 'api', provider: settings.provider, label: preset.label, baseUrl, model, apiKey: key.value || '',
    };
  }

  async saveCatalog() {
    await fsp.mkdir(this.chain.libraryDir, { recursive: true });
    const payload = JSON.stringify({ version: 1, updatedAt: nowIso(), entries: this.catalog }, null, 2);
    const tmp = `${this.chain.catalogFile}.tmp`;
    await fsp.writeFile(tmp, payload, 'utf8');
    await fsp.rename(tmp, this.chain.catalogFile);
  }

  dispose() {
    this.disposed = true;
    for (const controller of this.controllers.values()) {
      try { controller.abort(); } catch { /* ignore */ }
    }
  }

  publicJob(job) {
    return {
      id: job.id,
      type: job.type,
      action: job.action,
      url: job.url,
      status: job.status,
      stage: job.stage,
      stageLabel: job.stageLabel,
      message: job.message,
      percent: job.percent,
      title: job.title,
      uploader: job.uploader,
      duration: job.duration,
      resultId: job.resultId,
      error: job.error,
      warnings: job.warnings.slice(),
      options: job.options,
      createdAt: job.createdAt,
      startedAt: job.startedAt,
      finishedAt: job.finishedAt,
      updatedAt: job.updatedAt,
      logs: job.logs.slice(-6),
    };
  }

  setStage(job, stage, stageLabel, message, percent) {
    job.stage = stage;
    job.stageLabel = stageLabel;
    job.message = message;
    if (percent !== undefined) job.percent = clamp(percent, 0, 100);
    job.updatedAt = nowIso();
  }

  addLog(job, line) {
    if (!job || !line) return;
    const clean = stripAnsi(line).trim();
    if (!clean || clean.startsWith('{')) return;
    job.logs.push(clean.slice(0, 300));
    if (job.logs.length > 12) job.logs.shift();
  }

  trimJobs() {
    const finished = Array.from(this.jobs.values())
      .filter((job) => job.id !== this.activeJobId && ['done', 'error', 'cancelled'].includes(job.status))
      .sort((a, b) => String(a.finishedAt || a.createdAt).localeCompare(String(b.finishedAt || b.createdAt)));
    while (this.jobs.size > MAX_JOBS && finished.length > 0) {
      const oldest = finished.shift();
      this.jobs.delete(oldest.id);
    }
  }

  cookieArgs(cookiesBrowser) {
    const browser = safeBrowser(cookiesBrowser) || this.chain.cookiesBrowser;
    if (browser && BROWSERS.has(browser)) return ['--cookies-from-browser', browser];
    if (this.chain.cookiesFile && fileExists(this.chain.cookiesFile)) return ['--cookies', this.chain.cookiesFile];
    return [];
  }

  async state() {
    await this.ensureCatalog();
    const toolchain = await getToolchainStatus(this.chain);
    const active = this.activeJobId ? this.jobs.get(this.activeJobId) : null;
    const recentJobs = Array.from(this.jobs.values())
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 8)
      .map((job) => this.publicJob(job));
    return {
      ok: true,
      toolchain,
      libraryDir: this.chain.libraryDir,
      ai: await this.aiStatus(),
      activeJob: active ? this.publicJob(active) : null,
      recentJobs,
      history: this.catalog.map((entry) => ({
        id: entry.id,
        type: entry.type,
        title: entry.title,
        uploader: entry.uploader,
        duration: entry.duration,
        durationClock: entry.durationClock,
        site: entry.site,
        subtitleSource: entry.subtitleSource || '',
        hasReport: Boolean(entry.hasReport),
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
        dir: entry.dir,
        relDir: entry.relDir,
      })),
    };
  }

  async probe({ url, cookiesBrowser = '', signal } = {}) {
    const normalized = normalizeInputUrl(url);
    const browser = safeBrowser(cookiesBrowser);
    const key = `${normalized}|${browser}`;
    const cached = this.probeCache.get(key);
    if (cached && Date.now() - cached.at < 5 * 60_000) return cached.info;
    const info = await this.runProbe(normalized, browser, { signal });
    this.probeCache.set(key, { at: Date.now(), info });
    if (this.probeCache.size > 40) {
      const oldest = this.probeCache.keys().next().value;
      this.probeCache.delete(oldest);
    }
    return info;
  }

  normalizeInfo(info, url) {
    const uploadDate = typeof info.upload_date === 'string' && /^\d{8}$/.test(info.upload_date)
      ? `${info.upload_date.slice(0, 4)}-${info.upload_date.slice(4, 6)}-${info.upload_date.slice(6, 8)}`
      : '';
    const tags = Array.isArray(info.tags) ? info.tags.filter((tag) => typeof tag === 'string' && tag.trim()).slice(0, 30) : [];
    const chapters = Array.isArray(info.chapters)
      ? info.chapters.filter((chapter) => chapter && typeof chapter.title === 'string').map((chapter) => ({
        title: chapter.title,
        start: Number(chapter.start_time) || 0,
      }))
      : [];
    const subtitleLangs = Object.keys(info.subtitles || {});
    const autoSubtitleLangs = Object.keys(info.automatic_captions || {});
    const duration = Number(info.duration) || 0;
    return {
      url,
      id: info.id ? String(info.id) : '',
      title: String(info.title || '未命名视频').trim(),
      uploader: String(info.uploader || info.channel || info.creator || '').trim(),
      duration,
      durationClock: duration > 0 ? formatClock(duration) : '',
      site: String(info.extractor_key || info.extractor || ''),
      webpageUrl: String(info.webpage_url || url),
      uploadDate,
      viewCount: Number.isFinite(Number(info.view_count)) ? Number(info.view_count) : null,
      likeCount: Number.isFinite(Number(info.like_count)) ? Number(info.like_count) : null,
      commentCount: Number.isFinite(Number(info.comment_count)) ? Number(info.comment_count) : null,
      tags,
      chapters,
      description: typeof info.description === 'string' ? info.description.slice(0, 6000) : '',
      subtitleLangs: subtitleLangs.slice(0, 30),
      autoSubtitleLangs: autoSubtitleLangs.slice(0, 30),
      hasCreatorSubtitles: subtitleLangs.length > 0,
      hasAutoSubtitles: autoSubtitleLangs.length > 0,
      isLive: info.is_live === true,
    };
  }

  async runProbe(url, cookiesBrowser, { signal, job } = {}) {
    if (!this.chain.ytDlpOk) {
      throw new WorkbenchError(this.chain.ytDlp.error || '未找到 yt-dlp。请安装 yt-dlp 并加入 PATH，或配置 ytDlpCommand / toolsDir。', 503, 'YTDLP_MISSING');
    }
    const args = [
      ...this.chain.ytDlp.prefixArgs,
      '--no-warnings',
      '--no-playlist',
      '--skip-download',
      '--dump-single-json',
      ...this.cookieArgs(cookiesBrowser),
      '--',
      url,
    ];
    const env = buildEnv(this.chain);
    const label = 'yt-dlp 解析';
    let result;
    try {
      result = await runCommand(this.chain.ytDlp.command, args, {
        env,
        timeoutMs: 180_000,
        signal,
        label,
        onLine: (line) => {
          if (job) this.addLog(job, line);
        },
      });
    } catch (error) {
      if (isAbortError(error)) throw error;
      throw new WorkbenchError(messageOf(error), 502, 'PROBE_FAILED');
    }
    if (result.code !== 0) {
      throw new WorkbenchError(`解析视频失败：${failureDetail('yt-dlp ', result)}`, 502, 'PROBE_FAILED');
    }
    const start = result.stdout.indexOf('{');
    if (start < 0) throw new WorkbenchError('yt-dlp 没有返回可解析的视频信息。', 502, 'PROBE_EMPTY');
    let info;
    try {
      info = JSON.parse(result.stdout.slice(start));
    } catch (error) {
      throw new WorkbenchError(`视频信息解析失败：${messageOf(error)}`, 502, 'PROBE_INVALID');
    }
    if (info && info._type === 'playlist' && Array.isArray(info.entries)) {
      info = info.entries.find(Boolean) || info;
    }
    return this.normalizeInfo(info || {}, url);
  }

  async resolveTarget(type, baseName, url) {
    await this.ensureCatalog();
    const id = `${type}-${hashUrl(url)}`;
    const existing = this.catalog.find((entry) => entry.id === id);
    const folderName = existing?.folderName || `${baseName}-${hashUrl(url)}`;
    const relDir = `${type === 'download' ? 'downloads' : 'learning'}/${folderName}`;
    const dir = path.join(this.chain.libraryDir, type === 'download' ? 'downloads' : 'learning', folderName);
    return { id, relDir, dir, folderName };
  }

  async startJob(input = {}) {
    await this.ensureCatalog();
    const action = String(input.action || '').trim();
    if (action !== 'download' && action !== 'learn') {
      throw new WorkbenchError('action 必须是 download 或 learn。', 400, 'BAD_ACTION');
    }
    const url = normalizeInputUrl(input.url);
    if (this.activeJobId) {
      const active = this.jobs.get(this.activeJobId);
      if (active && ['queued', 'running'].includes(active.status)) {
        throw new WorkbenchError(`已有任务正在运行（${active.stageLabel || active.stage}），请等它结束或先取消。`, 409, 'JOB_ACTIVE');
      }
    }
    const qualityInput = String(input.quality || '1080');
    const quality = action === 'learn' ? '1080' : QUALITIES.has(qualityInput) ? qualityInput : '1080';
    const everyRaw = Number(input.every);
    const every = Number.isFinite(everyRaw) ? clamp(Math.round(everyRaw), 1, 30) : 3;
    const langInput = String(input.lang || 'auto').toLowerCase();
    const lang = langInput === 'auto' || LANG_RE.test(langInput) ? langInput : 'auto';
    const options = {
      quality,
      qualityLabel: qualityLabel(quality),
      every,
      lang,
      forceWhisper: input.forceWhisper === true,
      useAi: input.useAi !== false,
      cookiesBrowser: safeBrowser(input.cookiesBrowser),
    };
    const createdAt = nowIso();
    const job = {
      id: `job-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      type: action,
      action,
      url,
      status: 'queued',
      stage: 'queued',
      stageLabel: '排队中',
      message: '任务已创建，马上开始…',
      percent: 0,
      title: '',
      uploader: '',
      duration: 0,
      resultId: null,
      error: null,
      warnings: [],
      options,
      createdAt,
      startedAt: null,
      finishedAt: null,
      updatedAt: createdAt,
      logs: [],
    };
    const controller = new AbortController();
    this.jobs.set(job.id, job);
    this.controllers.set(job.id, controller);
    this.activeJobId = job.id;
    setImmediate(() => {
      this.runJob(job, controller.signal).catch(() => { /* runJob handles its own state */ });
    });
    return this.publicJob(job);
  }

  async runJob(job, signal) {
    job.status = 'running';
    job.startedAt = nowIso();
    job.updatedAt = job.startedAt;
    try {
      if (this.disposed) throw new WorkbenchError('插件已卸载，任务中止。', 503, 'DISPOSED');
      if (job.action === 'download') await this.runDownloadJob(job, signal);
      else await this.runLearnJob(job, signal);
      if (signal.aborted) throw Object.assign(new Error('任务已取消'), { name: 'AbortError' });
      await this.dropLearnBackup(job);
      job.status = 'done';
      job.stage = 'done';
      job.stageLabel = '完成';
      job.message = job.action === 'learn'
        ? (job.warnings.length > 0 ? '学习完成（有提示，见结果页）' : '学习完成，报告已生成')
        : '下载完成，文件已保存到媒体库';
      job.percent = 100;
    } catch (error) {
      if (job._learnBackup) {
        const backup = job._learnBackup;
        job._learnBackup = null;
        await this.restoreLearnBackup(backup).catch(() => {});
      }
      if (this.disposed) {
        job.status = 'cancelled';
        job.stage = 'cancelled';
        job.stageLabel = '已停止';
        job.message = '插件已卸载，任务中止';
      } else if (isAbortError(error) || signal.aborted) {
        job.status = 'cancelled';
        job.stage = 'cancelled';
        job.stageLabel = '已取消';
        job.message = '任务已取消';
      } else {
        job.status = 'error';
        job.stage = 'error';
        job.stageLabel = '失败';
        job.error = messageOf(error);
        job.message = job.error;
      }
    } finally {
      job.finishedAt = nowIso();
      job.updatedAt = job.finishedAt;
      this.controllers.delete(job.id);
      if (this.activeJobId === job.id) this.activeJobId = null;
      this.trimJobs();
    }
  }

  getJob(id) {
    const jobId = String(id || this.activeJobId || '').trim();
    if (!jobId) throw new WorkbenchError('当前没有任务。', 404, 'JOB_NOT_FOUND');
    const job = this.jobs.get(jobId);
    if (!job) throw new WorkbenchError('找不到这个任务，可能宿主已重启或记录已清理。', 404, 'JOB_NOT_FOUND');
    return this.publicJob(job);
  }

  cancelJob(id) {
    const jobId = String(id || this.activeJobId || '').trim();
    if (!jobId) throw new WorkbenchError('当前没有任务可取消。', 404, 'JOB_NOT_FOUND');
    const job = this.jobs.get(jobId);
    if (!job) throw new WorkbenchError('找不到这个任务。', 404, 'JOB_NOT_FOUND');
    if (!['queued', 'running'].includes(job.status)) return this.publicJob(job);
    job.message = '正在取消任务…';
    job.updatedAt = nowIso();
    const controller = this.controllers.get(jobId);
    if (controller) controller.abort();
    return this.publicJob(job);
  }

  async runDownloadJob(job, signal) {
    const { url, options } = job;
    this.setStage(job, 'probe', '解析视频', '正在读取标题、时长与可用格式…', 2);
    const info = await this.probeInternal(job, signal);
    job.title = info.title;
    job.uploader = info.uploader;
    job.duration = info.duration;
    const target = await this.resolveTarget('download', slugifyTitle(info.title), url);
    await fsp.mkdir(target.dir, { recursive: true });
    // Download into a per-job staging folder so a failed or cancelled run never destroys
    // the previously persisted download.
    const stagingDir = path.join(target.dir, `.staging-${job.id}`);
    await fsp.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
    await fsp.mkdir(stagingDir, { recursive: true });

    if (!this.chain.ytDlpOk) {
      throw new WorkbenchError(this.chain.ytDlp.error || '未找到 yt-dlp。', 503, 'YTDLP_MISSING');
    }
    const audioOnly = options.quality === 'audio';
    const args = [
      ...this.chain.ytDlp.prefixArgs,
      '--no-warnings',
      '--no-playlist',
      '--newline',
      '--progress',
      '-P', stagingDir,
      '-o', 'media.%(ext)s',
      ...this.cookieArgs(options.cookiesBrowser),
      '--write-info-json',
    ];
    if (audioOnly) {
      args.push('-f', 'ba/b', '-x', '--audio-format', 'mp3');
    } else {
      args.push('-f', formatSelector(options.quality), '--merge-output-format', 'mp4');
    }
    args.push('--', url);

    this.setStage(job, 'download', audioOnly ? '下载音频' : '下载视频', 'yt-dlp 正在下载…', 5);
    const env = buildEnv(this.chain);
    let runResult;
    try {
      runResult = await runCommand(this.chain.ytDlp.command, args, {
        env,
        timeoutMs: 4 * 60 * 60_000,
        signal,
        label: 'yt-dlp 下载',
        onLine: (line) => {
          this.addLog(job, line);
          const percent = downloadPercent(line);
          if (percent !== null) {
            this.setStage(job, 'download', audioOnly ? '下载音频' : '下载视频', `yt-dlp 正在下载… ${percent.toFixed(1)}%`, 5 + percent * 0.9);
          } else if (/\[Merger\]|\[ExtractAudio\]|\[VideoRemuxer\]/.test(line)) {
            this.setStage(job, 'merge', '合并与转码', '正在合并音视频轨…', 96);
          }
        },
      });
    } catch (error) {
      await fsp.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
      if (isAbortError(error)) throw error;
      throw new WorkbenchError(messageOf(error), 500, 'DOWNLOAD_FAILED');
    }
    if (runResult.code !== 0) {
      await fsp.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
      throw new WorkbenchError(`下载失败：${failureDetail('yt-dlp ', runResult)}`, 502, 'DOWNLOAD_FAILED');
    }
    this.setStage(job, 'finalize', '整理文件', '正在检查下载结果…', 98);
    const mediaName = await this.findMediaFile(stagingDir);
    if (!mediaName) {
      await fsp.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
      throw new WorkbenchError('yt-dlp 退出成功，但在目标目录里没有找到媒体文件。', 500, 'DOWNLOAD_EMPTY');
    }
    // Swap in the new files only after a complete download.
    const previous = await fsp.readdir(target.dir).catch(() => []);
    for (const name of previous) {
      if (/^media\./i.test(name)) await fsp.rm(path.join(target.dir, name), { recursive: true, force: true }).catch(() => {});
    }
    const stagedFiles = await fsp.readdir(stagingDir).catch(() => []);
    for (const name of stagedFiles) {
      await fsp.rename(path.join(stagingDir, name), path.join(target.dir, name));
    }
    await fsp.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
    const mediaPath = path.join(target.dir, mediaName);
    const stat = await fsp.stat(mediaPath).catch(() => null);
    const videoInfo = await this.ffprobeMedia(mediaPath, signal).catch(() => null);
    const createdAt = job.createdAt;
    const updatedAt = nowIso();
    const mediaRel = `${target.relDir}/${mediaName}`;
    const duration = info.duration || videoInfo?.duration || 0;
    if (duration > 0) job.duration = duration;
    const result = {
      id: target.id,
      type: 'download',
      generator: generatorInfo(),
      url,
      title: info.title,
      uploader: info.uploader,
      duration,
      durationClock: duration > 0 ? formatClock(duration) : info.durationClock,
      site: info.site,
      uploadDate: info.uploadDate,
      viewCount: info.viewCount,
      likeCount: info.likeCount,
      description: info.description,
      tags: info.tags,
      chapters: info.chapters,
      createdAt,
      updatedAt,
      dir: target.dir,
      relDir: target.relDir,
      media: {
        name: mediaName,
        relPath: mediaRel,
        sizeBytes: stat?.size ?? 0,
        kind: audioOnly ? 'audio' : 'video',
        ext: path.extname(mediaName).replace('.', '').toLowerCase(),
      },
      video: videoInfo,
      files: [
        {
          label: audioOnly ? '音频文件（MP3）' : '视频文件（MP4）',
          relPath: mediaRel,
          kind: 'media',
          sizeBytes: stat?.size ?? 0,
        },
        { label: '视频元数据', relPath: `${target.relDir}/meta.json`, kind: 'metadata', sizeBytes: 0 },
      ],
      warnings: [],
      options: { quality: options.quality, qualityLabel: options.qualityLabel, cookiesBrowser: options.cookiesBrowser },
    };
    await fsp.writeFile(path.join(target.dir, 'meta.json'), JSON.stringify({ ...info, generator: generatorInfo() }, null, 2), 'utf8');
    result.files[1].sizeBytes = await this.fileSize(path.join(target.dir, 'meta.json'));
    await this.persistResult(result, target.folderName);
    job.resultId = result.id;
    this.setStage(job, 'finalize', '整理文件', '下载完成', 100);
  }

  async probeInternal(job, signal) {
    const cacheKey = `${job.url}|${job.options.cookiesBrowser}`;
    const cached = this.probeCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 5 * 60_000) {
      this.setStage(job, 'probe', '解析视频', '已复用刚才解析的视频信息', 6);
      return cached.info;
    }
    this.setStage(job, 'probe', '解析视频', '正在读取标题、时长与可用字幕…', 3);
    const info = await this.runProbe(job.url, job.options.cookiesBrowser, {
      signal,
      job,
    });
    this.probeCache.set(cacheKey, { at: Date.now(), info });
    return info;
  }

  /** Move the previous run's derived artifacts aside so a failed re-run can restore them. */
  async stashLearnArtifacts(dir, backupDir) {
    const names = await fsp.readdir(dir).catch(() => []);
    const candidates = names.filter((name) => LEARN_ARTIFACT_NAMES.includes(name) || /^media\..*\.(srt|vtt)$/i.test(name));
    if (candidates.length === 0) return;
    await fsp.mkdir(backupDir, { recursive: true });
    for (const name of candidates) {
      await fsp.rename(path.join(dir, name), path.join(backupDir, name)).catch(() => {});
    }
  }

  /** Remove partial new artifacts and put the stashed previous artifacts back in place. */
  async restoreLearnBackup(backup) {
    if (!backup) return;
    const { dir, backupDir } = backup;
    for (const name of LEARN_ARTIFACT_NAMES) {
      await fsp.rm(path.join(dir, name), { recursive: true, force: true }).catch(() => {});
    }
    await fsp.rm(path.join(dir, '.whisper-tmp'), { recursive: true, force: true }).catch(() => {});
    const entries = await fsp.readdir(dir).catch(() => []);
    for (const name of entries) {
      if (/^media\..*\.(srt|vtt)$/i.test(name)) await fsp.rm(path.join(dir, name), { force: true }).catch(() => {});
    }
    const backups = await fsp.readdir(backupDir).catch(() => []);
    for (const name of backups) {
      await fsp.rename(path.join(backupDir, name), path.join(dir, name)).catch(() => {});
    }
    await fsp.rm(backupDir, { recursive: true, force: true }).catch(() => {});
  }

  async dropLearnBackup(job) {
    if (!job._learnBackup) return;
    const { backupDir } = job._learnBackup;
    job._learnBackup = null;
    await fsp.rm(backupDir, { recursive: true, force: true }).catch(() => {});
  }

  async loadSummaryHelper() {
    if (!this.chain.summaryHelper) {
      throw new WorkbenchError('未找到 dsh-bilibili-video-summary 的 video-material.mjs。请确认该插件已安装并启用，或配置插件项 summaryHelper。', 503, 'SUMMARY_HELPER_MISSING');
    }
    if (!this.summaryModulePromise) {
      this.summaryModulePromise = import(pathToFileURL(this.chain.summaryHelper).href);
    }
    return this.summaryModulePromise;
  }

  async runLearnJob(job, signal) {
    const { url, options } = job;
    const warnings = [];
    const info = await this.probeInternal(job, signal);
    job.title = info.title;
    job.uploader = info.uploader;
    job.duration = info.duration;
    const target = await this.resolveTarget('learn', slugifyTitle(info.title), url);
    await fsp.mkdir(target.dir, { recursive: true });
    const backupDir = path.join(target.dir, `.backup-${job.id}`);
    await fsp.rm(backupDir, { recursive: true, force: true }).catch(() => {});
    await this.stashLearnArtifacts(target.dir, backupDir);
    job._learnBackup = { dir: target.dir, backupDir };

    if (!this.chain.ytDlpOk) {
      throw new WorkbenchError(this.chain.ytDlp.error || '未找到 yt-dlp。', 503, 'YTDLP_MISSING');
    }
    const args = [
      ...this.chain.ytDlp.prefixArgs,
      '--no-warnings',
      '--no-playlist',
      '--newline',
      '--progress',
      '-P', target.dir,
      '-o', 'media.%(ext)s',
      ...this.cookieArgs(options.cookiesBrowser),
      '--write-info-json',
      '--write-subs',
      '--write-auto-subs',
      '--sub-langs', SUB_LANGS,
      '--sub-format', 'srt/vtt/best',
      '--convert-subs', 'srt',
      '-f', formatSelector('1080'),
      '--merge-output-format', 'mp4',
      '--', url,
    ];
    this.setStage(job, 'download', '下载素材', 'yt-dlp 正在下载视频、字幕与元数据…', 8);
    const env = buildEnv(this.chain);
    let downloadResult;
    try {
      downloadResult = await runCommand(this.chain.ytDlp.command, args, {
        env,
        timeoutMs: 4 * 60 * 60_000,
        signal,
        label: 'yt-dlp 下载',
        onLine: (line) => {
          this.addLog(job, line);
          const percent = downloadPercent(line);
          if (percent !== null) {
            this.setStage(job, 'download', '下载素材', `yt-dlp 正在下载视频、字幕与元数据… ${percent.toFixed(1)}%`, 8 + percent * 0.37);
          } else if (/\[Merger\]|\[VideoRemuxer\]/.test(line)) {
            this.setStage(job, 'download', '下载素材', '正在合并音视频轨…', 44);
          }
        },
      });
    } catch (error) {
      if (isAbortError(error)) throw error;
      throw new WorkbenchError(messageOf(error), 500, 'DOWNLOAD_FAILED');
    }
    if (downloadResult.code !== 0) {
      throw new WorkbenchError(`下载素材失败：${failureDetail('yt-dlp ', downloadResult)}`, 502, 'DOWNLOAD_FAILED');
    }
    const mediaName = await this.findMediaFile(target.dir);
    if (!mediaName) throw new WorkbenchError('yt-dlp 完成下载后没有找到媒体文件。', 500, 'DOWNLOAD_EMPTY');
    const mediaPath = path.join(target.dir, mediaName);
    const mediaStat = await fsp.stat(mediaPath).catch(() => null);

    await fsp.writeFile(path.join(target.dir, 'meta.json'), JSON.stringify({ ...info, generator: generatorInfo() }, null, 2), 'utf8');
    this.setStage(job, 'transcribe', '准备字幕', '正在检查站方字幕与转写条件…', 46);

    // 1) Subtitles: site subtitles first, Whisper fallback (or forced Whisper).
    const dirEntries = await fsp.readdir(target.dir).catch(() => []);
    const subtitleCandidates = dirEntries.filter((name) => /^media\..*\.(srt|vtt)$/i.test(name));
    const chosenSub = pickSubtitleFile(subtitleCandidates);
    let segments = [];
    let transcriptMeta = {
      source: 'none',
      sourceLabel: '无字幕',
      engine: '',
      lang: '',
      langLabel: '',
      model: '',
      sourceFile: '',
    };
    let usedWhisper = false;
    if (chosenSub && !options.forceWhisper) {
      try {
        const raw = await fsp.readFile(path.join(target.dir, chosenSub), 'utf8');
        const parsed = dedupeSegments(parseSubtitleText(raw));
        if (parsed.length > 0) {
          const lang = subtitleLanguageOf(chosenSub);
          const lower = lang.toLowerCase();
          const creatorLangs = info.subtitleLangs.map((item) => item.toLowerCase());
          const isCreator = creatorLangs.some((item) => item === lower || item.startsWith(`${lower}-`) || lower.startsWith(`${item}-`));
          segments = parsed;
          transcriptMeta = {
            source: isCreator ? 'creator' : 'auto',
            sourceLabel: isCreator ? '站方字幕' : '站点自动字幕',
            engine: 'yt-dlp',
            lang,
            langLabel: languageLabel(lang),
            model: '',
            sourceFile: chosenSub,
          };
        }
      } catch (error) {
        warnings.push(`站方字幕解析失败，改用 Whisper：${messageOf(error)}`);
      }
    } else if (chosenSub && options.forceWhisper) {
      warnings.push('已按选择忽略站方字幕，使用 Whisper 转写。');
    }

    if (segments.length === 0 && !options.forceWhisper && chosenSub) {
      warnings.push('站方字幕为空或无法解析，已尝试 Whisper 转写。');
    }

    if (segments.length === 0) {
      usedWhisper = true;
      if (!this.chain.whisperOk) {
        warnings.push(`${this.chain.whisper.error || '未找到 Whisper。'} 本次只做画面与元数据拆解。`);
      } else {
        this.setStage(job, 'transcribe', 'Whisper 转写', `正在用 Whisper ${this.chain.whisperModel} 转写音频（CPU 可能较慢，请耐心等待）…`, 52);
        try {
          const whisper = await this.runWhisper(mediaPath, target.dir, {
            model: this.chain.whisperModel,
            lang: options.lang,
            signal,
            job,
            env,
          });
          if (whisper.segments.length === 0) {
            warnings.push('Whisper 没有识别到语音内容，字幕为空。');
          } else {
            segments = whisper.segments;
            transcriptMeta = {
              source: 'whisper',
              sourceLabel: 'Whisper 转写',
              engine: 'openai-whisper',
              lang: whisper.language || '',
              langLabel: whisper.language ? languageLabel(whisper.language) : '自动识别',
              model: this.chain.whisperModel,
              sourceFile: 'transcript.json',
            };
          }
        } catch (error) {
          if (isAbortError(error) || signal.aborted) throw error;
          const detail = messageOf(error);
          warnings.push(detail.startsWith('Whisper 转写失败') ? detail : `Whisper 转写失败：${detail}`);
        }
      }
    }

    // 2) Normalize and write subtitles.
    const transcriptPaths = { srt: null, txt: null, json: null };
    if (segments.length > 0) {
      const srtPath = path.join(target.dir, 'transcript.srt');
      const txtPath = path.join(target.dir, 'transcript.txt');
      const jsonPath = path.join(target.dir, 'transcript.json');
      await fsp.writeFile(srtPath, toSrt(segments), 'utf8');
      await fsp.writeFile(txtPath, `${toTimelineText(segments)}\n`, 'utf8');
      await fsp.writeFile(jsonPath, JSON.stringify({
        generator: generatorInfo(),
        url,
        title: info.title,
        source: transcriptMeta.source,
        sourceLabel: transcriptMeta.sourceLabel,
        engine: transcriptMeta.engine,
        lang: transcriptMeta.lang,
        model: transcriptMeta.model,
        segments,
        text: segments.map((segment) => segment.text).join('\n'),
      }, null, 2), 'utf8');
      await fsp.writeFile(path.join(target.dir, 'transcript.meta.json'), JSON.stringify({
        generator: generatorInfo(),
        url,
        source: transcriptMeta.source,
        engine: transcriptMeta.engine,
        lang: transcriptMeta.lang,
        model: transcriptMeta.model || undefined,
        lines: segments.length,
        sourceFile: transcriptMeta.sourceFile || undefined,
      }, null, 2), 'utf8');
      transcriptPaths.srt = `${target.relDir}/transcript.srt`;
      transcriptPaths.txt = `${target.relDir}/transcript.txt`;
      transcriptPaths.json = `${target.relDir}/transcript.json`;
    }
    this.setStage(job, 'frames', '抽帧与拼图', this.chain.summaryHelper ? '正在调用 dsh-bilibili-video-summary 的抽帧与接触印相纸管线…' : '正在抽帧并生成 4×4 接触印相纸…', 66);

    // 3) Frames and contact sheets: prefer dsh-bilibili-video-summary's helper
    // when installed; otherwise (or if it fails) use the bundled pipeline.
    let framesCount = 0;
    let sheetRelPaths = [];
    let framesIndexRel = null;
    let sheetsIndexRel = null;
    let coverRel = null;
    let actualEvery = options.every;
    let framesPipeline = 'none';
    let framesDone = false;
    if (this.chain.summaryHelper) {
      try {
        if (!process.env.VIDEOSUM_FFMPEG && this.chain.ffmpegOk) process.env.VIDEOSUM_FFMPEG = this.chain.ffmpegPath;
        if (!process.env.VIDEOSUM_FFPROBE && this.chain.ffprobeOk) process.env.VIDEOSUM_FFPROBE = this.chain.ffprobePath;
        const helper = await this.loadSummaryHelper();
        const frameResult = await helper.extractFrames(mediaPath, target.dir, {
          every: options.every,
          width: 640,
          maxFrames: 192,
        });
        actualEvery = frameResult.every || options.every;
        this.setStage(job, 'frames', '抽帧与拼图', '正在把关键帧拼成 4×4 接触印相纸…', 74);
        await helper.makeContactSheets(target.dir, { cols: 4, rows: 4, cellWidth: 384, every: actualEvery });
        framesDone = true;
        framesPipeline = 'dsh-bilibili-video-summary';
      } catch (error) {
        if (isAbortError(error) || signal.aborted) throw error;
        warnings.push(`dsh-bilibili-video-summary 抽帧/拼图失败，改用内置管线：${messageOf(error)}`);
      }
    }
    if (!framesDone) {
      try {
        if (!this.chain.ffmpegOk) {
          throw new Error(this.chain.ffmpeg.error || '内置抽帧管线需要 ffmpeg。');
        }
        this.setStage(job, 'frames', '抽帧与拼图', '正在抽帧（内置管线）…', 68);
        const frameResult = await extractFrames({
          ffmpeg: this.chain.ffmpeg,
          ffprobe: this.chain.ffprobe,
          env,
          mediaPath,
          dest: target.dir,
          every: options.every,
          width: 640,
          maxFrames: 192,
          duration: info.duration || 0,
          signal,
        });
        actualEvery = frameResult.every || options.every;
        this.setStage(job, 'frames', '抽帧与拼图', '正在把关键帧拼成 4×4 接触印相纸…', 74);
        await makeContactSheets({ ffmpeg: this.chain.ffmpeg, env, dest: target.dir, cols: 4, rows: 4, cellWidth: 384, every: actualEvery, signal });
        framesPipeline = 'builtin';
        framesDone = true;
      } catch (error) {
        if (isAbortError(error) || signal.aborted) throw error;
        warnings.push(`关键帧抽帧/拼图失败：${messageOf(error)}`);
      }
    }
    if (framesDone) {
      const frameFiles = await fsp.readdir(path.join(target.dir, 'frames')).catch(() => []);
      framesCount = frameFiles.filter((name) => /^f_\d+\.jpg$/i.test(name)).length;
      const sheetFiles = (await fsp.readdir(path.join(target.dir, 'sheets')).catch(() => []))
        .filter((name) => /^sheet_\d+\.jpg$/i.test(name))
        .sort();
      sheetRelPaths = sheetFiles.map((name) => `${target.relDir}/sheets/${name}`);
      if (framesCount > 0) coverRel = `${target.relDir}/frames/f_00001.jpg`;
      if (fileExists(path.join(target.dir, 'frames_index.txt'))) framesIndexRel = `${target.relDir}/frames_index.txt`;
      if (fileExists(path.join(target.dir, 'sheets_index.txt'))) sheetsIndexRel = `${target.relDir}/sheets_index.txt`;
    }

    // 4) Metrics: ffprobe, color sampling, scene-cut density.
    this.setStage(job, 'analyze', '风格拆解', '正在分析画面色彩、镜头切换与口播特征…', 80);
    const videoInfo = await this.ffprobeMedia(mediaPath, signal).catch((error) => {
      if (isAbortError(error)) throw error;
      warnings.push(`读取媒体规格失败：${messageOf(error)}`);
      return null;
    });
    const duration = info.duration || videoInfo?.duration || 0;
    const color = await this.sampleColor(mediaPath, duration, target.dir, env, signal).catch((error) => {
      if (isAbortError(error)) throw error;
      warnings.push(`画面色彩采样失败：${messageOf(error)}`);
      return null;
    });
    const cuts = await this.estimateCuts(mediaPath, duration, env, signal).catch((error) => {
      if (isAbortError(error)) throw error;
      warnings.push(`镜头切换密度估算失败：${messageOf(error)}`);
      return null;
    });

    const transcriptMetaFull = { ...transcriptMeta, langLabel: transcriptMeta.langLabel || (transcriptMeta.lang ? languageLabel(transcriptMeta.lang) : '') };
    const style = buildStyle({
      meta: info,
      duration,
      transcript: segments,
      transcriptMeta: transcriptMetaFull,
      videoInfo,
      frames: { count: framesCount, sheets: sheetRelPaths },
      color,
      cuts,
    });
    const stats = transcriptStats(segments, duration);

    const createdAt = job.createdAt;
    const updatedAt = nowIso();
    const subtitles = {
      source: transcriptMeta.source,
      sourceLabel: transcriptMeta.sourceLabel,
      engine: transcriptMeta.engine,
      lang: transcriptMeta.lang,
      langLabel: transcriptMetaFull.langLabel || '未知',
      model: transcriptMeta.model || '',
      segmentCount: stats.segmentCount,
      charCount: stats.charCount,
      unitLabel: stats.unitLabel,
      speechRate: stats.speechRate,
      averageSegmentSeconds: stats.averageSegmentSeconds,
      avgCharsPerSegment: stats.avgCharsPerSegment,
      languageDetected: stats.language,
      fileSrt: transcriptPaths.srt,
      fileTxt: transcriptPaths.txt,
      fileJson: transcriptPaths.json,
      preview: segments.slice(0, 150).map((segment) => ({ start: segment.start, end: segment.end, text: segment.text })),
      previewTruncated: segments.length > 150,
    };

    const mediaRel = `${target.relDir}/${mediaName}`;
    const result = {
      id: target.id,
      type: 'learn',
      generator: generatorInfo(),
      url,
      title: info.title,
      uploader: info.uploader,
      duration,
      durationClock: duration > 0 ? formatClock(duration) : info.durationClock,
      site: info.site,
      webpageUrl: info.webpageUrl,
      uploadDate: info.uploadDate,
      viewCount: info.viewCount,
      likeCount: info.likeCount,
      commentCount: info.commentCount,
      description: info.description,
      tags: info.tags,
      chapters: info.chapters,
      createdAt,
      updatedAt,
      dir: target.dir,
      relDir: target.relDir,
      media: {
        name: mediaName,
        relPath: mediaRel,
        sizeBytes: mediaStat?.size ?? 0,
        kind: 'video',
        ext: path.extname(mediaName).replace('.', '').toLowerCase(),
      },
      video: videoInfo,
      subtitles,
      visuals: {
        framesCount,
        sheetsCount: sheetRelPaths.length,
        sheets: sheetRelPaths,
        cover: coverRel,
        framesIndex: framesIndexRel,
        sheetsIndex: sheetsIndexRel,
        everySeconds: actualEvery,
        pipeline: framesPipeline,
      },
      style,
      ai: null,
      aiError: null,
      warnings,
      files: [],
      options: {
        every: options.every,
        lang: options.lang,
        forceWhisper: options.forceWhisper,
        useAi: options.useAi,
        cookiesBrowser: options.cookiesBrowser,
        qualityLabel: '1080p 以内 MP4',
      },
    };

    // 5) Optional AI deep reading.
    if (options.useAi) {
      this.setStage(job, 'ai', 'AI 深度解读', '正在调用 AI 模型做深度解读（可取消）…', 91);
      try {
        const aiSignal = typeof AbortSignal.any === 'function'
          ? AbortSignal.any([signal, AbortSignal.timeout(AI_TIMEOUT_MS)])
          : signal;
        const backend = await this.resolveAiBackend();
        const ai = await deepAnalyzeWithLlm(this.ctx, result, { signal: aiSignal, segments, backend });
        result.ai = ai;
      } catch (error) {
        // Only the job's own signal means the user cancelled. A timeout on the combined
        // AI signal must never discard the finished local analysis.
        if (signal.aborted) throw error;
        const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError'
          || error?.code === 'LLM_TIMEOUT' || error?.code === 'LLM_ABORTED';
        result.aiError = timedOut ? 'AI 深度解读超时（150 秒）' : messageOf(error);
        warnings.push(`AI 深度解读未生成：${result.aiError}`);
      }
    }

    result.updatedAt = nowIso();
    result.reportRel = `${target.relDir}/report.md`;
    await fsp.writeFile(path.join(target.dir, 'analysis.json'), JSON.stringify({
      generator: generatorInfo(),
      generatedAt: result.updatedAt,
      url,
      title: info.title,
      style: result.style,
      metrics: { color, cuts, video: videoInfo },
      subtitles: { ...subtitles },
    }, null, 2), 'utf8');
    result.files = await this.buildLearnFiles(result, mediaName, transcriptPaths);
    await fsp.writeFile(path.join(target.dir, 'report.md'), buildReportMarkdown(result), 'utf8');
    const reportFile = result.files.find((file) => file.kind === 'report');
    if (reportFile) {
      reportFile.sizeBytes = await this.fileSize(path.join(target.dir, 'report.md'));
      await fsp.writeFile(path.join(target.dir, 'report.md'), buildReportMarkdown(result), 'utf8');
    }
    await this.persistResult(result, target.folderName);
    await this.dropLearnBackup(job);
    job.resultId = result.id;
    job.warnings = warnings.slice();
    this.setStage(job, 'analyze', '整理报告', '学习报告已写入媒体库', 99);
  }

  async runWhisper(mediaPath, dest, { model, lang, signal, job, env }) {
    if (!this.chain.whisperOk) throw new Error(this.chain.whisper.error || '未找到 Whisper。');
    const rawDir = path.join(dest, '.whisper-tmp');
    await fsp.rm(rawDir, { recursive: true, force: true }).catch(() => {});
    await fsp.mkdir(rawDir, { recursive: true });
    const whisper = this.chain.whisper;
    const args = [
      ...whisper.prefixArgs,
      mediaPath,
      '--model', model,
      '--output_format', 'json',
      '--output_dir', rawDir,
      '--verbose', 'False',
    ];
    if (whisper.modelsDir && fs.existsSync(whisper.modelsDir)) args.push('--model_dir', whisper.modelsDir);
    if (lang && lang !== 'auto') args.push('--language', lang);
    let lastProgressAt = 0;
    const res = await runCommand(whisper.command, args, {
      cwd: dest,
      env,
      timeoutMs: 4 * 60 * 60_000,
      signal,
      label: 'Whisper 转写',
      onLine: (line) => {
        this.addLog(job, line);
        const now = Date.now();
        if (now - lastProgressAt < 1200) return;
        const stamp = /\[(\d{2}:\d{2})(?:<|\])/.exec(line);
        if (stamp) {
          lastProgressAt = now;
          this.setStage(job, 'transcribe', 'Whisper 转写', `Whisper 正在转写… 已处理到 ${stamp[1]}（CPU 模式）`, 52);
        } else if (/Detecting language|Transcribing|Loading/i.test(line)) {
          lastProgressAt = now;
          this.setStage(job, 'transcribe', 'Whisper 转写', 'Whisper 正在加载模型并转写音频…', 52);
        }
      },
    });
    if (res.code !== 0) {
      await fsp.rm(rawDir, { recursive: true, force: true }).catch(() => {});
      throw new Error(`Whisper 转写失败：${failureDetail('Whisper ', res)}`);
    }
    const files = await fsp.readdir(rawDir).catch(() => []);
    const jsonName = files.find((name) => name.toLowerCase().endsWith('.json'));
    if (!jsonName) {
      await fsp.rm(rawDir, { recursive: true, force: true }).catch(() => {});
      throw new Error('Whisper 没有生成转写 JSON 文件。');
    }
    let parsed;
    try {
      parsed = JSON.parse(await fsp.readFile(path.join(rawDir, jsonName), 'utf8'));
    } catch (error) {
      throw new Error(`Whisper 转写 JSON 解析失败：${messageOf(error)}`);
    }
    const segments = dedupeSegments((parsed.segments || [])
      .map((segment) => ({
        start: Math.max(0, Number(segment.start) || 0),
        end: Math.max(Number(segment.start) || 0, Number(segment.end) || 0),
        text: String(segment.text || '').replace(/\s+/g, ' ').trim(),
      }))
      .filter((segment) => segment.text));
    await fsp.rm(rawDir, { recursive: true, force: true }).catch(() => {});
    return {
      segments,
      language: typeof parsed.language === 'string' ? parsed.language : (lang !== 'auto' ? lang : ''),
      model,
    };
  }

  async buildLearnFiles(result, mediaName, transcriptPaths) {
    const relDir = result.relDir;
    const files = [];
    const pushFile = async (label, relPath, kind) => {
      if (!relPath) return;
      const abs = path.join(this.chain.libraryDir, ...relPath.split('/'));
      const sizeBytes = await this.fileSize(abs);
      files.push({ label, relPath, kind, sizeBytes });
    };
    await pushFile(result.subtitles.source === 'none' ? '视频文件' : '视频素材', `${relDir}/${mediaName}`, 'media');
    await pushFile('视频元数据', `${relDir}/meta.json`, 'metadata');
    if (transcriptPaths.srt) await pushFile('字幕 SRT', transcriptPaths.srt, 'subtitle');
    if (transcriptPaths.txt) await pushFile('时间轴转写 TXT', transcriptPaths.txt, 'transcript');
    if (transcriptPaths.json) await pushFile('完整字幕 JSON', transcriptPaths.json, 'transcript');
    await pushFile('学习报告 Markdown', `${relDir}/report.md`, 'report');
    await pushFile('风格数据 JSON', `${relDir}/analysis.json`, 'analysis');
    if (result.visuals.framesIndex) await pushFile('单帧索引', result.visuals.framesIndex, 'index');
    if (result.visuals.sheetsIndex) await pushFile('拼图索引', result.visuals.sheetsIndex, 'index');
    for (let index = 0; index < result.visuals.sheets.length; index += 1) {
      await pushFile(`关键帧拼图 #${index + 1}`, result.visuals.sheets[index], 'sheet');
    }
    return files;
  }

  async fileSize(filePath) {
    try {
      return (await fsp.stat(filePath)).size;
    } catch {
      return 0;
    }
  }

  async findMediaFile(dir) {
    const entries = await fsp.readdir(dir).catch(() => []);
    const candidates = [];
    for (const name of entries) {
      if (!/^media\./i.test(name)) continue;
      if (/\.(json|srt|vtt|ass|lrc|part|ytdl|jpg|jpeg|png|webp|description|txt)$/i.test(name)) continue;
      if (/\.f\d+\./i.test(name)) continue;
      const full = path.join(dir, name);
      try {
        const stat = await fsp.stat(full);
        if (stat.isFile() && stat.size > 0) candidates.push({ name, size: stat.size });
      } catch { /* ignore */ }
    }
    candidates.sort((a, b) => b.size - a.size);
    return candidates[0]?.name || '';
  }

  async ffprobeMedia(mediaPath, signal) {
    if (!this.chain.ffprobeOk) return null;
    const res = await runCommand(this.chain.ffprobePath, [
      '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', mediaPath,
    ], {
      env: buildEnv(this.chain),
      timeoutMs: 30_000,
      signal,
      label: 'ffprobe',
      maxStdoutChars: 4 * 1024 * 1024,
    });
    if (res.code !== 0) throw new Error(tailLines(res.stdout, res.stderr, 2) || `ffprobe 退出码 ${res.code}`);
    const parsed = JSON.parse(res.stdout);
    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const video = streams.find((stream) => stream.codec_type === 'video') || null;
    const audio = streams.find((stream) => stream.codec_type === 'audio') || null;
    const format = parsed.format || {};
    let width = Number(video?.width) || 0;
    let height = Number(video?.height) || 0;
    const rotation = Number(video?.tags?.rotate) || Number(
      video?.side_data_list?.find((item) => typeof item.rotation === 'number')?.rotation,
    ) || 0;
    if (Math.abs(rotation) % 180 === 90) [width, height] = [height, width];
    let fps = 0;
    const rate = video?.avg_frame_rate && video.avg_frame_rate !== '0/0' ? video.avg_frame_rate : video?.r_frame_rate;
    if (typeof rate === 'string' && rate.includes('/')) {
      const [num, den] = rate.split('/').map(Number);
      if (num > 0 && den > 0) fps = Math.round((num / den) * 100) / 100;
    }
    const duration = Number(format.duration) || Number(video?.duration) || 0;
    return {
      width,
      height,
      fps,
      codec: video?.codec_name || '',
      audioCodec: audio?.codec_name || '',
      audioChannels: Number(audio?.channels) || 0,
      duration,
      sizeBytes: Number(format.size) || 0,
      bitrate: Number(format.bit_rate) || 0,
      hasVideo: Boolean(video),
    };
  }

  async sampleColor(mediaPath, duration, dest, env, signal) {
    if (!this.chain.ffmpegOk) return null;
    const tmp = path.join(dest, '.color-sample.rgb');
    const fps = clamp(36 / Math.max(duration || 1, 1), 0.01, 1);
    try {
      const res = await runCommand(this.chain.ffmpegPath, [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-i', mediaPath,
        '-an',
        '-vf', `fps=${fps.toFixed(5)},scale=64:36,format=rgb24`,
        '-frames:v', '48',
        '-f', 'rawvideo', tmp,
      ], {
        env,
        timeoutMs: 120_000,
        signal,
        label: 'ffmpeg 色彩采样',
      });
      if (res.code !== 0) throw new Error(tailLines(res.stdout, res.stderr, 3) || `ffmpeg 退出码 ${res.code}`);
      const buffer = await fsp.readFile(tmp);
      const frameSize = 64 * 36 * 3;
      const frameCount = Math.floor(buffer.length / frameSize);
      if (frameCount < 1) throw new Error('没有采样到视频帧（可能是纯音频）');
      let sumLum = 0;
      let sumLumSq = 0;
      let sumSat = 0;
      let sumWarm = 0;
      let pixels = 0;
      const bins = new Map();
      for (let frame = 0; frame < frameCount; frame += 1) {
        const base = frame * frameSize;
        for (let offset = 0; offset < frameSize; offset += 3) {
          const r = buffer[base + offset] / 255;
          const g = buffer[base + offset + 1] / 255;
          const b = buffer[base + offset + 2] / 255;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          sumLum += lum;
          sumLumSq += lum * lum;
          sumSat += max === 0 ? 0 : (max - min) / max;
          sumWarm += r - b;
          pixels += 1;
          const ri = Math.round(r * 255);
          const gi = Math.round(g * 255);
          const bi = Math.round(b * 255);
          const key = ((ri >> 4) << 8) | ((gi >> 4) << 4) | (bi >> 4);
          let bin = bins.get(key);
          if (!bin) {
            bin = { count: 0, r: 0, g: 0, b: 0 };
            bins.set(key, bin);
          }
          bin.count += 1;
          bin.r += ri;
          bin.g += gi;
          bin.b += bi;
        }
      }
      const brightness = sumLum / pixels;
      const variance = Math.max(0, sumLumSq / pixels - brightness * brightness);
      const palette = Array.from(bins.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 5)
        .map((bin) => `#${[bin.r, bin.g, bin.b].map((value) => Math.round(value / bin.count).toString(16).padStart(2, '0')).join('')}`);
      return {
        brightness: Math.round(brightness * 1000) / 1000,
        saturation: Math.round((sumSat / pixels) * 1000) / 1000,
        warmth: Math.round((sumWarm / pixels) * 1000) / 1000,
        contrast: Math.round(Math.sqrt(variance) * 1000) / 1000,
        palette,
        sampledFrames: frameCount,
      };
    } finally {
      await fsp.rm(tmp, { force: true }).catch(() => {});
    }
  }

  async estimateCuts(mediaPath, duration, env, signal) {
    if (!this.chain.ffmpegOk) return null;
    const res = await runCommand(this.chain.ffmpegPath, [
      '-hide_banner', '-nostats',
      '-i', mediaPath,
      '-an',
      '-vf', "fps=1,scale=320:-2,select='gt(scene,0.3)',metadata=print",
      '-f', 'null', '-',
    ], {
      env,
      timeoutMs: 240_000,
      signal,
      label: 'ffmpeg 镜头切换分析',
    });
    const combined = `${res.stderr || ''}\n${res.stdout || ''}`;
    const sceneLines = combined.match(/lavfi\.scene_score=/g) || [];
    const ptsLines = combined.match(/pts_time:\s*[\d.]+/g) || [];
    if (res.code !== 0 && sceneLines.length === 0 && ptsLines.length === 0) {
      throw new Error(tailLines(res.stdout, res.stderr, 2) || `ffmpeg 退出码 ${res.code}`);
    }
    const count = Math.max(sceneLines.length, ptsLines.length);
    const seconds = Math.max(1, duration || 0);
    return {
      count,
      rate: Math.round((count / (seconds / 60)) * 100) / 100,
      sampledSeconds: Math.round(seconds),
      threshold: 0.3,
    };
  }

  async persistResult(result, folderName) {
    await fsp.mkdir(result.dir, { recursive: true });
    if (!result.generator) result.generator = generatorInfo();
    await fsp.writeFile(path.join(result.dir, 'result.json'), JSON.stringify(result, null, 2), 'utf8');
    const entry = {
      id: result.id,
      type: result.type,
      title: result.title,
      uploader: result.uploader || '',
      duration: result.duration || 0,
      durationClock: result.durationClock || '',
      site: result.site || '',
      subtitleSource: result.type === 'learn' ? result.subtitles?.sourceLabel || '' : '',
      hasReport: result.type === 'learn',
      createdAt: result.createdAt,
      updatedAt: result.updatedAt || nowIso(),
      dir: result.dir,
      relDir: result.relDir,
      folderName: folderName || path.basename(result.dir),
    };
    this.catalog = [entry, ...this.catalog.filter((item) => item.id !== entry.id)].slice(0, 80);
    await this.saveCatalog();
  }

  async getResult(id) {
    await this.ensureCatalog();
    const resultId = String(id || '').trim();
    if (!resultId) throw new WorkbenchError('缺少结果 id。', 400, 'RESULT_ID_REQUIRED');
    const entry = this.catalog.find((item) => item.id === resultId);
    if (!entry) throw new WorkbenchError('找不到这条记录，可能已被清理。', 404, 'RESULT_NOT_FOUND');
    const resultFile = path.join(entry.dir, 'result.json');
    try {
      return JSON.parse(await fsp.readFile(resultFile, 'utf8'));
    } catch (error) {
      throw new WorkbenchError(`读取结果失败：${messageOf(error)}。目录可能已被移动或删除：${entry.dir}`, 404, 'RESULT_MISSING');
    }
  }

  async deepAnalyzeResult(id) {
    const result = await this.getResult(id);
    if (result.type !== 'learn') throw new WorkbenchError('只有「学习并分析」的结果才支持 AI 深度解读。', 400, 'NOT_LEARN_RESULT');
    let ai;
    let segments;
    try {
      if (result.subtitles?.fileJson) {
        const jsonPath = path.join(this.chain.libraryDir, ...String(result.subtitles.fileJson).split('/'));
        const transcript = JSON.parse(await fsp.readFile(jsonPath, 'utf8'));
        if (Array.isArray(transcript.segments)) segments = transcript.segments;
      }
    } catch { /* fall back to the saved preview segments */ }
    try {
      const signal = AbortSignal.timeout(AI_TIMEOUT_MS);
      const backend = await this.resolveAiBackend();
      ai = await deepAnalyzeWithLlm(this.ctx, result, { signal, segments, backend });
    } catch (error) {
      const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError'
        || error?.code === 'LLM_TIMEOUT' || error?.code === 'LLM_ABORTED';
      if (timedOut) throw new WorkbenchError('AI 深度解读超时，请稍后重试。', 504, 'LLM_TIMEOUT');
      throw error;
    }
    result.ai = ai;
    result.aiError = null;
    result.warnings = (result.warnings || []).filter((warning) => !warning.startsWith('AI 深度解读未生成'));
    result.updatedAt = nowIso();
    try {
      const analysisPath = path.join(result.dir, 'analysis.json');
      const analysis = JSON.parse(await fsp.readFile(analysisPath, 'utf8'));
      analysis.ai = {
        provider: ai.provider,
        providerLabel: ai.providerLabel || undefined,
        model: ai.model,
        createdAt: ai.createdAt,
        text: ai.text,
      };
      analysis.updatedAt = result.updatedAt;
      await fsp.writeFile(analysisPath, JSON.stringify(analysis, null, 2), 'utf8');
      const analysisFile = (result.files || []).find((file) => file.kind === 'analysis');
      if (analysisFile) analysisFile.sizeBytes = await this.fileSize(analysisPath);
    } catch { /* analysis.json is optional */ }
    const reportPath = path.join(result.dir, 'report.md');
    await fsp.writeFile(reportPath, buildReportMarkdown(result), 'utf8');
    const reportFile = (result.files || []).find((file) => file.kind === 'report' || String(file.relPath || '').endsWith('/report.md'));
    if (reportFile) {
      reportFile.sizeBytes = await this.fileSize(reportPath);
      await fsp.writeFile(reportPath, buildReportMarkdown(result), 'utf8');
      reportFile.sizeBytes = await this.fileSize(reportPath);
    }
    await fsp.writeFile(path.join(result.dir, 'result.json'), JSON.stringify(result, null, 2), 'utf8');
    const entry = this.catalog.find((item) => item.id === result.id);
    if (entry) {
      entry.updatedAt = result.updatedAt;
      await this.saveCatalog();
    }
    return result;
  }

  async revealResult(id) {
    const result = await this.getResult(id);
    const libraryReal = await fsp.realpath(this.chain.libraryDir).catch(() => path.resolve(this.chain.libraryDir));
    const dirReal = await fsp.realpath(result.dir).catch(() => '');
    if (!dirReal || !(dirReal === libraryReal || dirReal.startsWith(libraryReal + path.sep))) {
      throw new WorkbenchError('结果目录不在媒体库内，已拒绝打开。', 400, 'REVEAL_DENIED');
    }
    const command = process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
    const child = spawn(command, [dirReal], { detached: true, stdio: 'ignore', windowsHide: false });
    child.on('error', () => { /* explorer may exit 1 even on success */ });
    child.unref();
    return { ok: true, dir: dirReal };
  }

  /** Validate a library-relative path and return its real absolute path. */
  async resolveLibraryFile(relPath) {
    const raw = String(relPath || '').replace(/\\/g, '/');
    if (!raw || raw.startsWith('/') || /^[A-Za-z]:/.test(raw)) {
      throw new WorkbenchError('文件路径无效。', 400, 'FILE_PATH_INVALID');
    }
    const libraryRoot = path.resolve(this.chain.libraryDir);
    const candidate = path.resolve(libraryRoot, raw);
    if (!(candidate === libraryRoot || candidate.startsWith(libraryRoot + path.sep))) {
      throw new WorkbenchError('文件路径越出媒体库范围。', 400, 'FILE_PATH_DENIED');
    }
    const realRoot = await fsp.realpath(libraryRoot).catch(() => libraryRoot);
    const realFile = await fsp.realpath(candidate).catch(() => '');
    if (!realFile || !(realFile === realRoot || realFile.startsWith(realRoot + path.sep))) {
      throw new WorkbenchError('文件不存在或不在媒体库内。', 404, 'FILE_NOT_FOUND');
    }
    return realFile;
  }
}

export function summarizeResult(result) {
  if (!result) return null;
  if (result.type === 'download') {
    return {
      id: result.id,
      type: result.type,
      title: result.title,
      uploader: result.uploader,
      durationClock: result.durationClock,
      dir: result.dir,
      media: result.media,
      quality: result.options?.qualityLabel,
    };
  }
  return {
    id: result.id,
    type: result.type,
    title: result.title,
    uploader: result.uploader,
    durationClock: result.durationClock,
    dir: result.dir,
    style: {
      headline: result.style?.headline,
      tags: result.style?.tags,
      summary: result.style?.summary,
      blueprint: result.style?.blueprint,
    },
    subtitles: {
      sourceLabel: result.subtitles?.sourceLabel,
      langLabel: result.subtitles?.langLabel,
      segmentCount: result.subtitles?.segmentCount,
      speechRate: result.subtitles?.speechRate,
      unitLabel: result.subtitles?.unitLabel,
      fileSrt: result.subtitles?.fileSrt,
      fileTxt: result.subtitles?.fileTxt,
    },
    visuals: {
      framesCount: result.visuals?.framesCount,
      sheetsCount: result.visuals?.sheetsCount,
      cover: result.visuals?.cover,
    },
    ai: result.ai ? { provider: result.ai.provider, model: result.ai.model, preview: compactText(result.ai.text, 1200) } : null,
    aiError: result.aiError || null,
    report: result.reportRel || null,
    files: result.files || [],
    warnings: result.warnings || [],
    confidenceNote: result.style?.confidenceNote,
  };
}
