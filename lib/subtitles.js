/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
/** Subtitle parsing, normalization, and serialization. */

const TS_RE = /(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[,.](\d{1,3})\s*-->\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/;

function tsToSeconds(hours, minutes, seconds, millis) {
  return Number(hours || 0) * 3600 + Number(minutes) * 60 + Number(seconds) + Number(String(millis).padEnd(3, '0').slice(0, 3)) / 1000;
}

export function formatClock(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  const whole = Math.floor(total);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

export function formatSrtStamp(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  const ms = Math.round((total % 1) * 1000);
  const whole = Math.floor(total) + (ms === 1000 ? 1 : 0);
  const msPart = ms === 1000 ? 0 : ms;
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(msPart).padStart(3, '0')}`;
}

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, code) => String.fromCodePoint(Number.parseInt(code, 16)));
}

function cleanSubtitleLine(line) {
  return decodeEntities(String(line)
    .replace(/<[^>]+>/g, '')
    .replace(/\{\\[^}]+\}/g, '')
    .replace(/\s+/g, ' '))
    .trim();
}

/** Parse SRT or WebVTT text into [{start, end, text}]. */
export function parseSubtitleText(raw) {
  const lines = String(raw ?? '').replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  const segments = [];
  let current = null;

  const push = () => {
    if (current && current.text) {
      const start = Math.max(0, current.start);
      const end = Math.max(start, current.end);
      segments.push({ start, end, text: current.text });
    }
    current = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const match = TS_RE.exec(line);
    if (match) {
      push();
      current = {
        start: tsToSeconds(match[1], match[2], match[3], match[4]),
        end: tsToSeconds(match[5], match[6], match[7], match[8]),
        text: '',
      };
      continue;
    }
    if (!current) continue;
    if (line === '') {
      push();
      continue;
    }
    if (/^(WEBVTT|NOTE|STYLE|REGION|Kind:|Language:)/i.test(line)) continue;
    if (/^\d+$/.test(line)) continue;
    const cleaned = cleanSubtitleLine(line);
    if (!cleaned) continue;
    current.text = current.text ? `${current.text} ${cleaned}` : cleaned;
  }
  push();
  return segments;
}

export function toSrt(segments) {
  return (segments || [])
    .filter((segment) => segment && segment.text)
    .map((segment, index) => `${index + 1}\n${formatSrtStamp(segment.start)} --> ${formatSrtStamp(segment.end)}\n${segment.text}\n`)
    .join('\n');
}

export function toTimelineText(segments) {
  return (segments || [])
    .filter((segment) => segment && segment.text)
    .map((segment) => `[${Number(segment.start).toFixed(1)}-${Number(segment.end).toFixed(1)}] ${segment.text}`)
    .join('\n');
}

/** Rank subtitle files written by yt-dlp, preferring Chinese, then English. */
export function pickSubtitleFile(fileNames) {
  const preferred = ['zh-hans', 'zh-cn', 'zh', 'zh-tw', 'zh-hant', 'en', 'en-us', 'en-gb'];
  const candidates = (fileNames || []).filter((name) => /\.(srt|vtt)$/i.test(name) && !/\.json$/i.test(name));
  const score = (name) => {
    const lower = name.toLowerCase();
    const lang = /\.([a-z]{2,3}(?:-[a-z]{2,4})?)\.(srt|vtt)$/i.exec(lower)?.[1] || '';
    const idx = preferred.indexOf(lang);
    let value = idx >= 0 ? 100 - idx * 2 : 50;
    if (lower.endsWith('.srt')) value += 5;
    if (lower.endsWith('.vtt')) value += 1;
    return value;
  };
  candidates.sort((a, b) => score(b) - score(a) || a.localeCompare(b));
  return candidates[0] || '';
}

export function subtitleLanguageOf(fileName) {
  const match = /\.([a-z]{2,3}(?:-[a-z]{2,4})?)\.(srt|vtt)$/i.exec(String(fileName || ''));
  return match?.[1] || '';
}

export function languageLabel(code) {
  const lower = String(code || '').toLowerCase();
  if (!lower) return '自动识别';
  if (lower === 'zh' || lower.startsWith('zh-') || lower === 'zh-hans' || lower === 'zh-cn') return '中文';
  if (lower === 'en' || lower.startsWith('en-')) return 'English';
  if (lower === 'ja' || lower.startsWith('ja-')) return '日本語';
  if (lower === 'ko' || lower.startsWith('ko-')) return '한국어';
  return code;
}

export function compactText(text, maxChars = 160) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  return clean.length <= maxChars ? clean : `${clean.slice(0, Math.max(0, maxChars - 1))}…`;
}

export function transcriptStats(segments, duration) {
  const list = (segments || []).filter((segment) => segment && segment.text);
  const fullText = list.map((segment) => segment.text).join(' ');
  const cjkChars = (fullText.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
  const latinWords = (fullText.replace(/[\u3400-\u9fff\uf900-\ufaff]/g, ' ').match(/[A-Za-z0-9][A-Za-z0-9'’_-]*/g) || []).length;
  const units = cjkChars + latinWords;
  const spokenDuration = list.length > 0
    ? Math.max(1, (list[list.length - 1].end || 0) - (list[0].start || 0))
    : 0;
  const reference = spokenDuration > 0 ? spokenDuration : Math.max(1, duration || 0);
  const unitLabel = cjkChars >= latinWords ? '字' : '词';
  const speechRate = units > 0 ? Math.round((units / reference) * 60) : 0;
  const durations = list.map((segment) => Math.max(0.1, (segment.end || 0) - (segment.start || 0)));
  const averageSegmentSeconds = durations.length > 0
    ? durations.reduce((sum, value) => sum + value, 0) / durations.length
    : 0;
  const charCounts = list.map((segment) => segment.text.replace(/\s+/g, '').length);
  const avgCharsPerSegment = charCounts.length > 0
    ? charCounts.reduce((sum, value) => sum + value, 0) / charCounts.length
    : 0;
  let language = '未知';
  if (cjkChars + latinWords > 0) {
    if (cjkChars >= latinWords && cjkChars / (cjkChars + latinWords) >= 0.35) language = '中文';
    else if (latinWords > cjkChars && cjkChars / (cjkChars + latinWords) < 0.1) language = 'English';
    else language = '中英混排';
  }
  return {
    segmentCount: list.length,
    charCount: units,
    cjkChars,
    latinWords,
    unitLabel,
    speechRate,
    unitRate: speechRate,
    avgCharsPerSegment: Math.round(avgCharsPerSegment * 10) / 10,
    averageSegmentSeconds: Math.round(averageSegmentSeconds * 10) / 10,
    language,
    fullText,
  };
}
