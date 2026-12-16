/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
/**
 * AI provider presets and settings resolution for the optional deep reading.
 *
 * Non-secret choices (provider / base URL / model) live in <library>/ai-config.json.
 * API keys are never put in that file: they come from DSH's credential records
 * (scope `dsh-video-workbench`, id `ai-<provider>`) or from environment variables.
 */
import path from 'node:path';
import { WorkbenchError } from './errors.js';

export const AI_CREDENTIAL_SCOPE = 'dsh-video-workbench';
export const GENERIC_API_KEY_ENV = 'VIDEO_WORKBENCH_AI_API_KEY';
export const AI_CONFIG_FILENAME = 'ai-config.json';

export const AI_PRESET_IDS = Object.freeze(['dsh', 'openai', 'doubao', 'deepseek', 'custom']);

export const AI_PRESETS = Object.freeze({
  dsh: Object.freeze({
    id: 'dsh', label: 'DSH 默认模型', baseUrl: '', model: '', requiresKey: false, keyEnv: [],
  }),
  openai: Object.freeze({
    id: 'openai', label: 'OpenAI / ChatGPT API', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini',
    requiresKey: true, keyEnv: ['OPENAI_API_KEY'],
  }),
  doubao: Object.freeze({
    id: 'doubao', label: '豆包 / 火山方舟', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: '',
    requiresKey: true, keyEnv: ['ARK_API_KEY', 'DOUBAO_API_KEY', 'VOLCENGINE_API_KEY'],
  }),
  deepseek: Object.freeze({
    id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat',
    requiresKey: true, keyEnv: ['DEEPSEEK_API_KEY'],
  }),
  custom: Object.freeze({
    id: 'custom', label: '自定义 OpenAI 兼容', baseUrl: '', model: '', requiresKey: false,
    keyEnv: [GENERIC_API_KEY_ENV],
  }),
});

export function isProviderId(value) {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(AI_PRESETS, value);
}

/** Normalize a provider id for reads; prefer explicit validation at write time. */
export function normalizeProvider(value, fallback = 'dsh') {
  const id = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return isProviderId(id) ? id : fallback;
}

export function providerPreset(provider) {
  return AI_PRESETS[normalizeProvider(provider)] || AI_PRESETS.dsh;
}

export function publicAiPresets() {
  return AI_PRESET_IDS.map((id) => {
    const preset = AI_PRESETS[id];
    return {
      id: preset.id, baseUrl: preset.baseUrl, model: preset.model, requiresKey: preset.requiresKey, keyEnv: [...preset.keyEnv],
    };
  });
}

export function aiConfigPath(libraryDir) {
  return path.join(libraryDir, AI_CONFIG_FILENAME);
}

/** Trim and validate an http(s) base URL; returns '' for an empty value. */
export function normalizeBaseUrl(value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return '';
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new WorkbenchError('AI Base URL 不是合法的网址；请填写 http:// 或 https:// 开头的接口地址。', 400, 'AI_BASE_URL_INVALID');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new WorkbenchError('AI Base URL 只支持 http:// 或 https://。', 400, 'AI_BASE_URL_INVALID');
  }
  if (url.username || url.password) {
    throw new WorkbenchError('AI Base URL 不能包含用户名或密码；API Key 请单独填写。', 400, 'AI_BASE_URL_INVALID');
  }
  if (url.search || url.hash) {
    throw new WorkbenchError('AI Base URL 不能带查询参数或 # 片段；请只填写接口根地址。', 400, 'AI_BASE_URL_INVALID');
  }
  return url.toString().replace(/\/+$/, '');
}

/** Build the OpenAI-compatible chat completions URL from a base URL. */
export function chatCompletionsUrl(baseUrl) {
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!base) return '';
  return /\/chat\/completions$/i.test(base) ? base : `${base}/chat/completions`;
}

export function normalizeModel(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, 200);
}

/** Environment variable names to try for a provider's API key, in priority order. */
export function apiKeyEnvCandidates(provider, preferredEnv = '') {
  const preset = providerPreset(provider);
  const names = [];
  const preferred = String(preferredEnv || '').trim();
  if (preferred) names.push(preferred);
  for (const name of preset.keyEnv) names.push(name);
  names.push(GENERIC_API_KEY_ENV);
  return [...new Set(names.filter(Boolean))];
}

export function resolveEnvApiKey(provider, env, preferredEnv = '') {
  const candidates = apiKeyEnvCandidates(provider, preferredEnv);
  for (const name of candidates) {
    const value = env && env[name];
    if (typeof value === 'string' && value.trim()) {
      return { value: value.trim(), source: `env:${name}`, envName: name };
    }
  }
  return { value: '', source: '', envName: candidates[0] || GENERIC_API_KEY_ENV };
}

/** Credential record key (<scope>/<id>) holding the API key for one provider. */
export function credentialRecordKey(provider) {
  return `${AI_CREDENTIAL_SCOPE}/ai-${normalizeProvider(provider)}`;
}

/**
 * Resolve the effective settings from a saved UI config, then plugin config, then env.
 * A saved provider choice wins wholesale so fields never mix between providers.
 */
export function resolveAiSettings({ saved, config = {}, env = process.env } = {}) {
  const savedValid = saved && typeof saved === 'object' && isProviderId(saved.provider);
  const rawProvider = savedValid
    ? saved.provider
    : (config.aiProvider || env.VIDEO_WORKBENCH_AI_PROVIDER || 'dsh');
  const provider = normalizeProvider(rawProvider);
  const preset = AI_PRESETS[provider];
  const rawBase = savedValid
    ? saved.baseUrl
    : (config.aiBaseUrl ?? config.aiBaseURL ?? env.VIDEO_WORKBENCH_AI_BASE_URL ?? '');
  const rawModel = savedValid
    ? saved.model
    : (config.aiModel ?? env.VIDEO_WORKBENCH_AI_MODEL ?? '');
  const preferredEnv = String(config.aiApiKeyEnv || config.aiKeyEnv || env.VIDEO_WORKBENCH_AI_API_KEY_ENV || '').trim();
  return {
    provider,
    baseUrl: String(rawBase || '').trim(),
    model: normalizeModel(rawModel),
    apiKeyEnv: preferredEnv,
    saved: savedValid,
    preset,
  };
}

/** API key value shape check before it reaches a credential record. */
export function validateApiKeyInput(value) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new WorkbenchError('API Key 必须是字符串。', 400, 'AI_KEY_INVALID');
  }
  if (/[\r\n]/.test(value)) {
    throw new WorkbenchError('API Key 不能包含换行符。', 400, 'AI_KEY_INVALID');
  }
  const key = value.trim();
  if (key.length > 4096) throw new WorkbenchError('API Key 过长。', 400, 'AI_KEY_INVALID');
  return key;
}
