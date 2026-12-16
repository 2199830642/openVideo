/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
/** Deterministic, evidence-based style analysis and Markdown report generation. */
import { compactText, formatClock, transcriptStats } from './subtitles.js';
import { AUTHOR, COPYRIGHT, PRODUCT } from './brand.js';

const CJK_RUN_RE = /[\u3400-\u9fff]{2,}/g;
const CN_STOP_CHARS = new Set(Array.from('的了呢吗啊呀吧哦嗯是在和就都很我你他她它们这那有要会能可以把被给对为与及或不一个着过得地而但又还再只才让使从到向于之其此啥怎您咱'));
const CN_STOP_WORDS = new Set(['视频', '大家', '我们', '你们', '他们', '这个', '那个', '什么', '怎么', '为什么', '时候', '一下', '今天', '其实', '然后', '如果', '因为', '所以', '就是', '知道', '这样', '那么', '没有', '不是', '一个', '可以', '自己', '任何', '这里', '那里', '起来', '出来', '东西', '事情', '觉得', '感觉', '开始', '最后', '第一', '第二', '第三', '首先', '其次']);
const EN_STOP = new Set('this that with have from they will would there their about which when what where been were into than then them these those your yours ours also just like very much more most some such only over under after before while because through being does did doing done make made take took give gave look looks looking thing things really actually maybe gonna wanna kinda sorta okay yeah right well know think want need come came going goes went'.split(' '));

const FORM_RULES = [
  { form: '教程 / 演示', re: /教程|教学|手把手|保姆级|零基础|入门|怎么|如何|学会|实操|技巧|攻略|步骤|tutorial|how\s*to|guide/i },
  { form: '测评 / 对比', re: /测评|评测|横评|对比|开箱|值不值|优缺点|真实体验|review|\bvs\b|哪个好/i },
  { form: '访谈 / 播客', re: /访谈|对谈|播客|对话|圆桌|连麦|采访|podcast|interview/i },
  { form: '观点 / 评论', re: /观点|评论|时评|争议|回应|怎么看|真相|揭秘|误区|别再|为什么|凭什么|到底|是不是/i },
  { form: '知识 / 解说', re: /科普|原理|知识|历史|盘点|解说|冷知识|思维|认知|经济|物理|数学|编程|人工智能|模型|科技|数码|手机|芯片|ai\b/i },
  { form: 'Vlog / 生活', re: /vlog|日常|旅行|探店|周末|生活|记录|沉浸式|美食|做饭|露营|citywalk/i },
  { form: '剧情 / 叙事', re: /剧情|短剧|故事|搞笑|段子|反转|悬疑|小说|影视/i },
  { form: '直播回放', re: /直播回放|直播切片|录播|直播录像/i },
];

const CTA_RE = /关注|点赞|投币|收藏|转发|分享|评论|三连|订阅|下期|subscribe|like|comment|share|follow/gi;

function pickForm(meta, duration, cuts, hasTranscript) {
  const haystack = [
    meta?.title || '',
    (meta?.tags || []).join(' '),
    (meta?.chapters || []).map((chapter) => chapter.title || '').join(' '),
    String(meta?.description || '').slice(0, 600),
  ].join('\n');
  for (const rule of FORM_RULES) {
    if (rule.re.test(haystack)) return rule.form;
  }
  const rate = cuts?.rate ?? null;
  if (duration > 0 && duration <= 180 && rate !== null && rate >= 12) return '短平快口播';
  if (duration >= 1200 && (rate === null || rate < 5)) return '长口播 / 录屏讲解';
  return hasTranscript ? '综合口播' : '综合短片';
}

function extractKeywords(text, limit = 8) {
  const clean = String(text || '').replace(/https?:\/\/\S+/g, ' ');
  const counts = new Map();
  for (const run of clean.match(CJK_RUN_RE) || []) {
    for (let n = 2; n <= 4; n += 1) {
      for (let i = 0; i + n <= run.length; i += 1) {
        const gram = run.slice(i, i + n);
        let blocked = false;
        for (const ch of gram) {
          if (CN_STOP_CHARS.has(ch)) { blocked = true; break; }
        }
        if (blocked) continue;
        counts.set(gram, (counts.get(gram) || 0) + 1);
      }
    }
  }
  for (const word of clean.toLowerCase().match(/[a-z]{4,}/g) || []) {
    if (EN_STOP.has(word)) continue;
    counts.set(word, (counts.get(word) || 0) + 1);
  }
  const ranked = Array.from(counts.entries())
    .filter(([word, count]) => count >= 2 && !CN_STOP_WORDS.has(word))
    .map(([word, count]) => ({ word, count, score: count * (Math.min(Array.from(word).length, 4) - 0.5) }))
    .sort((a, b) => b.score - a.score || b.count - a.count || a.word.localeCompare(b.word));
  const chosen = [];
  for (const item of ranked) {
    if (chosen.length >= limit) break;
    if (chosen.some((entry) => entry.word.includes(item.word) || item.word.includes(entry.word))) continue;
    chosen.push(item);
  }
  return chosen.map((entry) => entry.word);
}

function buildOutline(segments, duration) {
  if (!segments || segments.length === 0) return [];
  const total = duration > 0 ? duration : (segments[segments.length - 1].end || 0);
  if (!(total > 0)) return [];
  const marks = [
    { frac: 0, label: '开场' },
    { frac: 0.3, label: '推进一' },
    { frac: 0.65, label: '推进二' },
    { frac: 0.88, label: '收尾' },
  ];
  const used = new Set();
  const outline = [];
  for (const mark of marks) {
    const target = total * mark.frac;
    let index = segments.findIndex((segment) => segment.start >= target);
    if (index < 0) index = segments.length - 1;
    while (used.has(index) && index < segments.length - 1) index += 1;
    if (used.has(index)) {
      index = segments.length - 1;
      while (used.has(index) && index > 0) index -= 1;
    }
    if (used.has(index)) continue;
    used.add(index);
    const pieces = [];
    for (let i = index; i < Math.min(segments.length, index + 2); i += 1) pieces.push(segments[i].text);
    outline.push({
      at: segments[index].start,
      timeLabel: formatClock(segments[index].start),
      label: mark.label,
      excerpt: compactText(pieces.join(' '), 120),
    });
  }
  return outline;
}

export function buildStyle({ meta, duration, transcript, transcriptMeta, videoInfo, frames, color, cuts }) {
  const segments = (transcript || []).filter((segment) => segment && segment.text);
  const stats = transcriptStats(segments, duration);
  const fullText = stats.fullText;

  let warmLabel = '';
  let toneLabel = '画面指标不足';
  const visualTags = [];
  if (color) {
    const brightness = Number(color.brightness) || 0;
    const saturation = Number(color.saturation) || 0;
    const warmth = Number(color.warmth) || 0;
    const contrast = Number(color.contrast) || 0;
    warmLabel = warmth >= 0.045 ? '暖色调' : warmth <= -0.045 ? '冷色调' : '中性色温';
    visualTags.push(warmLabel);
    if (brightness >= 0.58) visualTags.push('明亮');
    else if (brightness <= 0.38) visualTags.push('暗调');
    if (saturation >= 0.42) visualTags.push('高饱和');
    else if (saturation <= 0.24) visualTags.push('低饱和');
    if (contrast >= 0.23) visualTags.push('高对比');
    else if (contrast <= 0.14) visualTags.push('柔和对比');
    const extra = visualTags.slice(1, 3);
    toneLabel = [warmLabel, ...extra].filter(Boolean).join(' · ') || warmLabel;
    if (!visualTags.some((tag) => ['明亮', '暗调', '高饱和', '低饱和', '高对比', '柔和对比'].includes(tag))) {
      visualTags.push('中等亮度');
    }
  }

  const cutRate = cuts && Number.isFinite(cuts.rate) ? cuts.rate : null;
  let paceLabel = '';
  let paceTag = '';
  if (cutRate !== null) {
    if (cutRate >= 15) { paceLabel = '快节奏'; paceTag = '快切镜头'; }
    else if (cutRate >= 6) { paceLabel = '中速节奏'; paceTag = '中速镜头'; }
    else { paceLabel = '慢节奏'; paceTag = '长镜头'; }
  }

  const questionMarks = (fullText.match(/[?？]/g) || []).length;
  const exclamationMarks = (fullText.match(/[!！]/g) || []).length;
  const secondPersonCount = (fullText.match(/你|您|大家|各位|咱们/g) || []).length;
  const firstPersonCount = (fullText.match(/我们|我(?!们)/g) || []).length;
  const ctaMatches = Array.from(new Set((fullText.match(CTA_RE) || []).map((word) => word.toLowerCase())));
  const hasCta = ctaMatches.length > 0;
  const questionRate = segments.length > 0 ? questionMarks / segments.length : 0;
  const cjkDominant = stats.cjkChars >= stats.latinWords;
  const fastThreshold = cjkDominant ? 300 : 165;
  const slowThreshold = cjkDominant ? 190 : 115;
  let speechPaceLabel = '';
  if (stats.speechRate > 0) {
    if (stats.speechRate >= fastThreshold) speechPaceLabel = '语速偏快';
    else if (stats.speechRate <= slowThreshold) speechPaceLabel = '语速偏慢';
    else speechPaceLabel = '语速适中';
  }
  let sentenceTag = '';
  if (segments.length > 0) {
    if (stats.avgCharsPerSegment <= 12) sentenceTag = '短句字幕';
    else if (stats.avgCharsPerSegment >= 24) sentenceTag = '长句字幕';
    else sentenceTag = '中等句长字幕';
  }

  const contentForm = pickForm(meta, duration, cuts, segments.length > 0);
  const keywords = extractKeywords(fullText, 8);
  const hook = segments.length > 0
    ? compactText(segments.slice(0, Math.min(3, segments.length)).map((segment) => segment.text).join(' '), 180)
    : '';
  const endingSegments = segments.slice(Math.max(0, segments.length - 2));
  const ending = endingSegments.length > 0
    ? compactText(endingSegments.map((segment) => segment.text).join(' '), 180)
    : '';
  const outline = buildOutline(segments, duration);
  const chapters = (meta?.chapters || [])
    .filter((chapter) => chapter && typeof chapter.title === 'string')
    .slice(0, 16)
    .map((chapter) => ({
      title: chapter.title,
      start: Number(chapter.start) || 0,
      timeLabel: formatClock(Number(chapter.start) || 0),
    }));

  const sourceLabel = transcriptMeta?.sourceLabel || '无字幕';
  const subtitleStyleTag = segments.length > 0 ? `${sourceLabel} · ${sentenceTag}` : '未取得字幕';

  const tags = [];
  const pushTag = (tag) => {
    if (tag && !tags.includes(tag) && tags.length < 7) tags.push(tag);
  };
  pushTag(contentForm);
  pushTag(paceTag);
  pushTag(warmLabel);
  pushTag(visualTags.find((tag) => ['高对比', '柔和对比', '高饱和', '低饱和'].includes(tag)) || '');
  pushTag(speechPaceLabel);
  pushTag(questionMarks >= 2 && questionRate >= 0.04 ? '爱用提问' : '');
  pushTag(secondPersonCount >= 3 && secondPersonCount >= segments.length * 0.06 ? '强对话感' : '');
  pushTag(sentenceTag);

  const headlineParts = [contentForm, paceLabel, toneLabel, speechPaceLabel].filter(Boolean);
  const headline = headlineParts.join(' · ');

  const summaryParts = [];
  summaryParts.push(`这是一条「${contentForm}」向的视频。`);
  if (cutRate !== null) {
    summaryParts.push(`镜头切换约 ${cutRate.toFixed(1)} 次/分钟（1 fps 抽样估算），属于${paceLabel}。`);
  }
  if (segments.length > 0) {
    summaryParts.push(`口播约 ${stats.speechRate} ${stats.unitLabel}/分钟，${speechPaceLabel || '语速未定'}；字幕平均每段 ${stats.avgCharsPerSegment} 字，${sentenceTag}。`);
    if (questionMarks >= 2 && questionRate >= 0.04) summaryParts.push('常靠提问推进节奏。');
    if (secondPersonCount >= 3 && secondPersonCount >= segments.length * 0.06) summaryParts.push('大量使用第二人称，对话感强。');
  } else {
    summaryParts.push('没有取得转写稿，语言与口播风格未评估。');
  }
  if (color) {
    summaryParts.push(`画面为${toneLabel}，主色板 ${color.palette.slice(0, 4).join(' ')}。`);
  }
  const summary = summaryParts.join('');

  const videoLabel = videoInfo && videoInfo.width && videoInfo.height
    ? `${videoInfo.width}×${videoInfo.height}${videoInfo.fps ? ` · ${videoInfo.fps}fps` : ''}`
    : '未知';
  const metrics = [
    {
      key: 'duration',
      label: '时长',
      value: duration > 0 ? formatClock(duration) : '未知',
      hint: duration > 0 ? `${(duration / 60).toFixed(1)} 分钟` : '元数据未给出时长',
    },
    {
      key: 'video',
      label: '画面规格',
      value: videoLabel,
      hint: videoInfo?.codec ? `${videoInfo.codec}${videoInfo.sizeBytes ? ` · ${(videoInfo.sizeBytes / 1024 / 1024).toFixed(1)} MB` : ''}` : '来自 ffprobe',
    },
    {
      key: 'cuts',
      label: '切换密度',
      value: cutRate !== null ? `${cutRate.toFixed(1)} 次/分` : '—',
      hint: cutRate !== null
        ? `1 fps 抽样估算 · 平均每 ${Math.max(0.1, 60 / Math.max(cutRate, 0.01)).toFixed(1)} 秒一切`
        : '未能完成镜头切换估算',
    },
    {
      key: 'speech',
      label: '口播速度',
      value: stats.speechRate > 0 ? `${stats.speechRate} ${stats.unitLabel}/分` : '—',
      hint: segments.length > 0
        ? `共 ${stats.segmentCount} 段 · 平均 ${stats.avgCharsPerSegment} 字/段`
        : '没有转写稿',
    },
    {
      key: 'tone',
      label: '画面基调',
      value: toneLabel,
      hint: color
        ? `亮度 ${Math.round((Number(color.brightness) || 0) * 100)}% · 饱和 ${Math.round((Number(color.saturation) || 0) * 100)}% · 采样 ${color.sampledFrames || 0} 帧`
        : '未能采样画面色彩',
    },
    {
      key: 'subtitle',
      label: '字幕特征',
      value: subtitleStyleTag,
      hint: segments.length > 0
        ? `平均 ${stats.averageSegmentSeconds} 秒/段 · ${stats.language}`
        : '未取得字幕，可改用 Whisper 或检查站点登录态',
    },
  ];

  const blueprint = [];
  const keywordHint = keywords.slice(0, 5).join('、');
  blueprint.push({
    title: '选题与定位',
    text: `按「${contentForm}」来理解这条片子${keywordHint ? `；转写里反复出现：${keywordHint}` : ''}。${meta?.tags?.length ? `标题/标签还给出：${meta.tags.slice(0, 5).join('、')}。` : ''}`,
  });
  if (hook) {
    blueprint.push({ title: '开场钩子', text: `开场这样切入：“${compactText(hook, 100)}”。做同类型时，先在前 15～25 秒交代清楚主题与承诺。` });
  } else {
    blueprint.push({ title: '开场钩子', text: '缺少转写稿，无法摘录开场原话；可参考画面与标题判断。' });
  }
  if (cutRate !== null) {
    blueprint.push({
      title: '镜头与节奏',
      text: `抽样切换密度约 ${cutRate.toFixed(1)} 次/分钟（${paceLabel}）；平均每 ${Math.max(0.1, 60 / Math.max(cutRate, 0.01)).toFixed(1)} 秒一个画面。模仿时先用相近的切点密度铺信息，再按内容调整。`,
    });
  }
  if (segments.length > 0) {
    blueprint.push({
      title: '口播与句子',
      text: `口播约 ${stats.speechRate} ${stats.unitLabel}/分钟（${speechPaceLabel}），字幕平均每段 ${stats.avgCharsPerSegment} 字（${sentenceTag}）。${questionMarks >= 2 ? '可以保留“提问—回答”的推进方式。' : '以陈述句推进为主，可在关键段落补一个提问制造停顿。'}`,
    });
  }
  if (color) {
    blueprint.push({
      title: '视觉与字幕样式',
      text: `画面${visualTags.slice(0, 4).join('、') || toneLabel}，色板 ${color.palette.slice(0, 5).join(' ')}；字幕来自${sourceLabel}${sentenceTag ? `，切分为${sentenceTag}` : ''}。封面/剪辑可沿用相近的色彩比例与字幕切分长度。`,
    });
  }
  blueprint.push({
    title: '收尾方式',
    text: ending
      ? `结尾原话：“${compactText(ending, 100)}”${hasCta ? `；包含互动引导（${ctaMatches.slice(0, 4).join('、')}）。` : '；没有明显关注/互动引导。'}`
      : '缺少转写稿，无法判断收尾话术。',
  });

  return {
    headline,
    summary,
    tags,
    contentForm,
    toneLabel,
    paceLabel: paceLabel || '切换密度未测',
    speechPaceLabel: speechPaceLabel || '语速未测',
    confidenceNote: '风格结论来自可计算的视频信号（时长、镜头切换、色彩、语速、用词、字幕结构）以及对转写稿的规则分析，不是逐帧人工审片；语义与立场请结合关键帧拼图、字幕原文或 AI 深度解读核对。',
    metrics,
    pacing: {
      cutRate,
      avgShotSeconds: cutRate !== null && cutRate > 0 ? Math.round((60 / cutRate) * 10) / 10 : null,
      cutCount: cuts?.count ?? null,
      sampledSeconds: cuts?.sampledSeconds ?? null,
      label: paceLabel || '未测',
      note: '用 ffmpeg 以 1 fps 抽样并做 scene 检测，结果只是镜头切换密度的近似值。',
    },
    visual: {
      available: Boolean(color),
      brightness: color?.brightness ?? null,
      saturation: color?.saturation ?? null,
      warmth: color?.warmth ?? null,
      contrast: color?.contrast ?? null,
      palette: color?.palette || [],
      tags: visualTags,
      sampledFrames: color?.sampledFrames ?? 0,
      label: toneLabel,
    },
    language: {
      detected: stats.language,
      speechRate: stats.speechRate,
      unit: stats.unitLabel,
      unitLabel: stats.unitLabel,
      paceLabel: speechPaceLabel || '未测',
      segmentCount: stats.segmentCount,
      charCount: stats.charCount,
      avgCharsPerSegment: stats.avgCharsPerSegment,
      averageSegmentSeconds: stats.averageSegmentSeconds,
      questionMarks,
      questionRatio: Number(questionRate.toFixed(3)),
      secondPersonCount,
      firstPersonCount,
      exclamationMarks,
      ctaDetected: hasCta,
      ctaWords: ctaMatches.slice(0, 6),
      keywords,
    },
    subtitleStyle: {
      source: transcriptMeta?.source || 'none',
      sourceLabel,
      engine: transcriptMeta?.engine || '',
      lang: transcriptMeta?.lang || '',
      langLabel: transcriptMeta?.langLabel || '',
      averageSegmentSeconds: stats.averageSegmentSeconds,
      avgCharsPerSegment: stats.avgCharsPerSegment,
      styleTag: sentenceTag || subtitleStyleTag,
    },
    structure: {
      hook,
      ending,
      hasCta,
      ctaWords: ctaMatches.slice(0, 6),
      outline,
      chapters,
    },
    blueprint,
    framesInfo: frames || { count: 0, sheets: [] },
  };
}

export function buildReportMarkdown(result) {
  const style = result.style || {};
  const lines = [];
  lines.push(`# 《${result.title || '未命名视频'}》学习报告`);
  lines.push('');
  lines.push(`> 生成器：${PRODUCT} · 著作权人：${AUTHOR} · ${COPYRIGHT}`);
  lines.push('');
  if (result.url) lines.push(`- 链接：${result.url}`);
  if (result.uploader) lines.push(`- 作者：${result.uploader}`);
  if (result.durationClock) lines.push(`- 时长：${result.durationClock}`);
  lines.push(`- 生成时间：${new Date(result.updatedAt || Date.now()).toLocaleString('zh-CN', { hour12: false })}`);
  if (result.dir) lines.push(`- 素材目录：${result.dir}`);
  lines.push('');
  lines.push('## 一句话风格');
  lines.push('');
  lines.push(style.headline || '—');
  lines.push('');
  if (style.summary) {
    lines.push(style.summary);
    lines.push('');
  }
  if (Array.isArray(style.tags) && style.tags.length > 0) {
    lines.push(`**风格标签：** ${style.tags.join(' · ')}`);
    lines.push('');
  }
  lines.push('## 关键指标');
  lines.push('');
  lines.push('| 指标 | 数值 | 说明 |');
  lines.push('| --- | --- | --- |');
  for (const metric of style.metrics || []) {
    lines.push(`| ${metric.label} | ${String(metric.value ?? '').replace(/\|/g, '/')} | ${String(metric.hint ?? '').replace(/\|/g, '/')} |`);
  }
  lines.push('');
  lines.push('## 内容结构');
  lines.push('');
  if (style.structure?.hook) lines.push(`- **开头钩子：** ${style.structure.hook}`);
  if (Array.isArray(style.structure?.outline)) {
    for (const item of style.structure.outline) {
      lines.push(`- **${item.label}（${item.timeLabel}）：** ${item.excerpt}`);
    }
  }
  if (style.structure?.ending) {
    lines.push(`- **收尾原话：** ${style.structure.ending}`);
  }
  if (style.structure?.hasCta) {
    lines.push(`- **互动引导：** ${style.structure.ctaWords.join('、')}`);
  }
  if (Array.isArray(style.structure?.chapters) && style.structure.chapters.length > 0) {
    lines.push('');
    lines.push('### 章节');
    lines.push('');
    for (const chapter of style.structure.chapters) lines.push(`- ${chapter.timeLabel} ${chapter.title}`);
  }
  if (!style.structure?.hook && !style.structure?.ending && !(style.structure?.outline || []).length && !(style.structure?.chapters || []).length) {
    lines.push('没有取得转写稿，本条视频未能拆解内容结构。');
  }
  lines.push('');
  lines.push('## 画面与色彩');
  lines.push('');
  if (style.visual?.available) {
    lines.push(`- 画面基调：${style.visual.label}`);
    lines.push(`- 标签：${style.visual.tags.join('、') || '—'}`);
    lines.push(`- 色板：${style.visual.palette.join(' ')}`);
    lines.push(`- 采样：${style.visual.sampledFrames} 帧；亮度 ${Math.round((style.visual.brightness || 0) * 100)}%，饱和 ${Math.round((style.visual.saturation || 0) * 100)}%，对比 ${Math.round((style.visual.contrast || 0) * 100)}%`);
  } else {
    lines.push('未能采样画面色彩指标。');
  }
  lines.push(`- 镜头切换：${style.pacing?.cutRate !== null && style.pacing?.cutRate !== undefined ? `${style.pacing.cutRate.toFixed(1)} 次/分钟（${style.pacing.label}），${style.pacing.note}` : '未测'}`);
  if (result.visuals?.sheets?.length) {
    lines.push('');
    lines.push('### 关键帧拼图');
    lines.push('');
    for (const sheet of result.visuals.sheets.slice(0, 6)) {
      const relative = String(sheet).split('/').slice(2).join('/');
      lines.push(`- [${sheet.split('/').pop()}](<${relative}>)`);
    }
  }
  lines.push('');
  lines.push('## 字幕与口播');
  lines.push('');
  const subtitles = result.subtitles || {};
  lines.push(`- 字幕来源：${subtitles.sourceLabel || '无'}${subtitles.engine ? `（${subtitles.engine}${subtitles.model ? ` · ${subtitles.model}` : ''}）` : ''}`);
  lines.push(`- 语言：${subtitles.langLabel || '—'}；共 ${subtitles.segmentCount || 0} 段、${subtitles.charCount || 0} ${subtitles.unitLabel || '字'}`);
  lines.push(`- 口播速度：${subtitles.speechRate || 0} ${subtitles.unitLabel || '字'}/分钟`);
  if (result.files?.length) {
    lines.push('');
    lines.push('### 产物文件');
    lines.push('');
    for (const file of result.files) lines.push(`- ${file.label}：\`${file.relPath}\`${file.sizeBytes ? `（${(file.sizeBytes / 1024).toFixed(1)} KB）` : ''}`);
  }
  lines.push('');
  lines.push('## 仿写要点');
  lines.push('');
  for (const item of style.blueprint || []) lines.push(`- **${item.title}：** ${item.text}`);
  lines.push('');
  lines.push('## AI 深度解读');
  lines.push('');
  if (result.ai?.text) {
    lines.push(`> 模型：${result.ai.providerLabel ? `${result.ai.providerLabel}（${result.ai.provider}）` : result.ai.provider}/${result.ai.model}`);
    lines.push('');
    lines.push(String(result.ai.text).split(/\r?\n/).map((line) => (/^#{1,5}\s/.test(line) ? `#${line}` : line)).join('\n'));
  } else if (result.aiError) {
    lines.push(`本次未生成：${result.aiError}`);
  } else {
    lines.push('本次学习未启用 AI 深度解读，可在「视频学习台」的结果页点击「生成 AI 深度解读」。');
  }
  lines.push('');
  lines.push('## 说明');
  lines.push('');
  lines.push(style.confidenceNote || '');
  if (Array.isArray(result.warnings) && result.warnings.length > 0) {
    lines.push('');
    lines.push('### 运行提示');
    lines.push('');
    for (const warning of result.warnings) lines.push(`- ${warning}`);
  }
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push(`*${PRODUCT} · 著作权人：${AUTHOR} · ${COPYRIGHT}*`);
  lines.push('');
  return lines.join('\n');
}
