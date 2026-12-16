/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
/** Optional LLM deep-reading of a finished learn result. */
import { compactText, formatClock } from './subtitles.js';
import { messageOf, WorkbenchError } from './errors.js';

const SYSTEM_PROMPT = [
  '你是资深视频内容拆解与二创策划顾问。你会拿到一条视频的元数据、转写稿（可能来自站方字幕或 Whisper，存在同音错字），以及程序计算出的镜头、画面、语速和字幕指标。',
  '请给出一条视频的深度风格解读：结论先行、证据具体、可复用。',
  '硬性要求：',
  '1. 严格区分“材料里能看到的事实”和“你的推断”，推断要写明是推断。',
  '2. 不编造视频里没有的内容、数据、作者动机或画面；材料不足处直接写“材料不足”。',
  '3. 引用原话或观点时标注大致时间（如 02:15）。专有名词、型号、数字拿不准时标注“存疑”。',
  '4. 用中文 Markdown 输出，不要使用表格。建议结构：',
  '   ## 一句话判断',
  '   ## 内容主线与结构',
  '   ## 表达与叙事风格',
  '   ## 视觉与剪辑风格（仅依据给出的指标与拼图抽样事实，不假装看过全部画面）',
  '   ## 字幕与语言特征',
  '   ## 可复用的仿写模板',
  '   ## 存疑与限制',
  '5. 控制在 900～1600 字，重点解释“为什么这样有效”和“下一条怎么做”。',
].join('\n');

function pad2(value) {
  return String(value).padStart(2, '0');
}

function promptClock(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
}

function transcriptExcerpt(segments, limit = 16000) {
  const lines = (segments || [])
    .filter((segment) => segment && segment.text)
    .map((segment) => `[${promptClock(segment.start)}] ${segment.text}`);
  const full = lines.join('\n');
  if (full.length <= limit) return { text: full, truncated: false };
  const headLines = [];
  const tailLines = [];
  let headChars = 0;
  let tailChars = 0;
  const headBudget = Math.floor(limit * 0.42);
  const tailBudget = Math.floor(limit * 0.22);
  let headEnd = 0;
  for (let i = 0; i < lines.length; i += 1) {
    if (headChars + lines[i].length > headBudget) break;
    headLines.push(lines[i]);
    headChars += lines[i].length + 1;
    headEnd = i + 1;
  }
  let tailStart = lines.length;
  for (let i = lines.length - 1; i >= headEnd; i -= 1) {
    if (tailChars + lines[i].length > tailBudget) break;
    tailLines.unshift(lines[i]);
    tailChars += lines[i].length + 1;
    tailStart = i;
  }
  const middle = [];
  let middleChars = 0;
  const middleBudget = Math.max(0, limit - headChars - tailChars - 80);
  const middleRange = lines.slice(headEnd, tailStart);
  if (middleRange.length > 0) {
    const step = Math.max(1, Math.ceil(middleRange.length / 40));
    for (let i = 0; i < middleRange.length && middleChars < middleBudget; i += step) {
      const line = middleRange[i];
      if (middleChars + line.length > middleBudget) break;
      middle.push(line);
      middleChars += line.length + 1;
    }
  }
  const merged = [];
  if (headLines.length > 0) merged.push(headLines.join('\n'));
  if (middle.length > 0) merged.push(`…（中段抽样 ${middle.length} 条，省略部分内容）…\n${middle.join('\n')}`);
  if (tailLines.length > 0) merged.push(`…（后段）…\n${tailLines.join('\n')}`);
  return { text: merged.join('\n\n'), truncated: true };
}

export function buildAiPrompt(result, segments) {
  const meta = result;
  const style = result.style || {};
  const transcriptSegments = Array.isArray(segments) && segments.length > 0
    ? segments
    : (Array.isArray(result.subtitles?.segments) ? result.subtitles.segments : (result.subtitles?.preview || []));
  const excerpt = transcriptExcerpt(transcriptSegments, 16000);
  const lines = [];
  lines.push('## 视频元数据');
  lines.push(`- 标题：${meta.title || '—'}`);
  lines.push(`- 作者：${meta.uploader || '—'}`);
  lines.push(`- 时长：${meta.durationClock || '—'}`);
  lines.push(`- 平台：${meta.site || '—'}`);
  if (meta.uploadDate) lines.push(`- 发布日期：${meta.uploadDate}`);
  if (meta.viewCount) lines.push(`- 播放：${meta.viewCount}；点赞：${meta.likeCount ?? '—'}`);
  if (Array.isArray(meta.tags) && meta.tags.length > 0) lines.push(`- 标签：${meta.tags.slice(0, 20).join('、')}`);
  if (Array.isArray(meta.chapters) && meta.chapters.length > 0) {
    lines.push(`- 章节：${meta.chapters.slice(0, 16).map((chapter) => `${formatClock(Number(chapter.start) || 0)} ${chapter.title}`).join('；')}`);
  }
  if (meta.description) lines.push(`- 简介（截取）：${compactText(meta.description, 800)}`);
  lines.push('');
  lines.push('## 程序计算结果（可复核）');
  lines.push(`- 风格标题：${style.headline || '—'}`);
  lines.push(`- 风格标签：${(style.tags || []).join(' · ') || '—'}`);
  for (const metric of style.metrics || []) lines.push(`- ${metric.label}：${metric.value}（${metric.hint}）`);
  if (style.visual?.available) {
    lines.push(`- 画面采样：${style.visual.tags.join('、')}；色板 ${style.visual.palette.join(' ')}；采样 ${style.visual.sampledFrames} 帧`);
  }
  if (style.structure?.hook) lines.push(`- 开场摘录：${style.structure.hook}`);
  if (style.structure?.ending) lines.push(`- 收尾摘录：${style.structure.ending}`);
  if (style.language?.keywords?.length) lines.push(`- 粗略高频词：${style.language.keywords.join('、')}`);
  lines.push(`- 画面证据：另有 ${result.visuals?.framesCount || 0} 张关键帧、${result.visuals?.sheetsCount || 0} 张拼图，供人复核；你没有直接看到这些图片。`);
  lines.push('');
  lines.push(`## 转写稿（来源：${result.subtitles?.sourceLabel || '无'}；语言：${result.subtitles?.langLabel || '未知'}${excerpt.truncated ? '；篇幅较长，已抽样并标注省略' : ''}）`);
  lines.push(excerpt.text || '（没有转写稿）');
  lines.push('');
  lines.push('请按系统要求输出深度风格解读。');
  return { prompt: lines.join('\n'), transcriptTruncated: excerpt.truncated };
}

export function resolveDefaultSelection(ctx) {
  let selection;
  try {
    selection = ctx.get?.('agentDefaultModel')?.currentSelection?.();
  } catch {
    selection = undefined;
  }
  if (!selection || typeof selection.provider !== 'string' || typeof selection.model !== 'string') {
    throw new WorkbenchError('当前没有可用的默认模型选择；请先在 DSH 里配置默认模型，或取消 AI 解读只做本地分析。', 400, 'NO_DEFAULT_MODEL');
  }
  return selection;
}

/**
 * Run one LLM call using the profile's default model. Returns { text, provider, model }.
 * The caller turns failures into aiError/warnings; this function only throws.
 */
export async function deepAnalyzeWithLlm(ctx, result, { signal, segments } = {}) {
  const selection = resolveDefaultSelection(ctx);
  const llm = ctx.get?.('llm');
  if (!llm || typeof llm.stream !== 'function') {
    throw new WorkbenchError('LLM 服务不可用，无法生成 AI 深度解读。', 503, 'LLM_UNAVAILABLE');
  }
  const { prompt } = buildAiPrompt(result, segments);
  const options = {
    provider: selection.provider,
    model: selection.model,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
    temperature: 0.4,
    maxTokens: 4096,
    signal,
  };
  let streamedText = '';
  let blockText = '';
  let finish = null;
  try {
    for await (const chunk of llm.stream(options)) {
      if (!chunk || typeof chunk !== 'object') continue;
      if (chunk.type === 'text-delta' && typeof chunk.text === 'string') streamedText += chunk.text;
      else if (chunk.type === 'block-end' && chunk.block?.type === 'text' && typeof chunk.block.text === 'string') blockText += chunk.block.text;
      else if (chunk.type === 'finish') finish = chunk.reason;
    }
  } catch (error) {
    if (signal?.aborted || error?.name === 'AbortError') throw error;
    throw new WorkbenchError(`AI 深度解读失败：${messageOf(error)}`, 502, 'LLM_FAILED');
  }
  if (finish?.kind === 'error') {
    throw new WorkbenchError(`AI 深度解读失败：${finish.failure?.message || '模型返回错误'}`, 502, 'LLM_FAILED');
  }
  if (finish?.kind === 'aborted') {
    if (signal?.reason?.name === 'TimeoutError') {
      throw new WorkbenchError('AI 深度解读超时（150 秒）', 504, 'LLM_TIMEOUT');
    }
    throw new WorkbenchError('AI 深度解读已中止。', 504, 'LLM_ABORTED');
  }
  let text = (streamedText.trim() || blockText.trim());
  if (!text) throw new WorkbenchError('模型没有返回文本内容。', 502, 'LLM_EMPTY');
  if (finish?.kind === 'max-tokens') {
    text += '\n\n> 输出达到长度上限，以上 AI 解读可能被截断。';
  }
  return {
    text,
    provider: selection.provider,
    model: selection.model,
    createdAt: new Date().toISOString(),
  };
}
