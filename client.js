/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
window.__ModuleLoader__.load({
  id: 'dsh-video-workbench',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useCallback, useContext } = React;

    const NS = 'dsh-video-workbench';
    const PANEL_ID = 'video-workbench';

    const DICTS = {
      zh: {
        nav: '视频学习台',
        overline: 'VIDEO WORKBENCH',
        title: '视频学习台',
        subtitle: '贴一条视频链接：下载保存，或者把字幕、关键帧和风格拆开来看。',
        chipYtdlp: 'yt-dlp',
        chipWhisper: 'Whisper',
        chipSummary: '素材管线',
        chipFfmpeg: 'ffmpeg',
        chipMissing: '未就绪',
        chipModelMissing: '模型 {model} 未就绪',
        loading: '读取中…',
        urlLabel: '视频链接',
        urlHint: '支持 B 站、YouTube、抖音等 yt-dlp 支持的站点',
        urlPlaceholder: '粘贴视频链接，例如 https://www.bilibili.com/video/BV…',
        probe: '解析链接',
        probing: '正在读取标题、时长与字幕信息…',
        needUrl: '先粘贴一条视频链接。',
        advanced: '高级选项',
        advSummary: '{quality} · {sub} · {lang} · 每 {every} 秒抽帧 · AI {ai}',
        quality1080: '1080p 以内 MP4（推荐）',
        quality720: '720p 以内 MP4',
        qualityBest: '最高画质 MP4',
        qualityAudio: '仅音频 MP3',
        qualityShort1080: '1080p',
        qualityShort720: '720p',
        qualityShortBest: '最高画质',
        qualityShortAudio: '仅音频 MP3',
        subAutoShort: '字幕自动',
        subWhisperShort: '强制 Whisper',
        langAuto: '自动识别',
        langZh: '中文',
        langEn: 'English',
        optAiShortOn: '开',
        optAiShortOff: '关',
        fieldQuality: '下载画质（仅「下载视频」生效）',
        fieldCookies: '登录态（cookies）',
        fieldLang: '转写语言',
        fieldEvery: '抽帧间隔',
        fieldForceWhisper: '忽略站方字幕，强制用 Whisper 转写',
        fieldUseAi: '学习后生成 AI 深度解读（把转写稿与统计发给当前配置的 AI 模型）',
        optCookiesNone: '不使用',
        optCookiesEdge: '读取 Microsoft Edge cookies',
        optCookiesChrome: '读取 Google Chrome cookies',
        optEvery: '每 {n} 秒',
        optHintCookies: 'YouTube 或 B 站高清常需要登录态；读取失败时请改用「不使用」。',
        optHintWhisper: 'Whisper 在本机 CPU 上运行，比直接读站方字幕慢。',
        optHintEvery: '长视频会自动放宽抽帧间隔，最多约 192 张关键帧。',
        optHintAi: '不勾选则只做本地可量化拆解，不调用模型；模型可在下方「AI 模型设置」切换为 DSH 默认、OpenAI（ChatGPT API）、豆包、DeepSeek 或自定义 OpenAI 兼容接口。',
        downloadTitle: '下载视频',
        downloadDesc: '用 yt-dlp 把视频保存到媒体库，保留标题与元数据。',
        downloadBtn: '开始下载',
        downloadAudioBtn: '下载音频',
        downloadFoot: '当前：{quality}',
        learnTitle: '学习并分析',
        learnDesc: '下载 1080p 素材 → 字幕转写 → 抽帧拼图 → 风格拆解报告。',
        learnBtn: '开始学习',
        learnAiOn: '会生成 AI 深度解读，任务可随时取消。',
        learnAiOff: '只做本地拆解，不调用模型。',
        starting: '启动中…',
        jobDownload: '下载任务',
        jobLearn: '学习任务',
        jobParsing: '正在解析视频…',
        jobElapsed: '已用时 {time}',
        working: '处理中…',
        cancel: '取消任务',
        jobCancelled: '任务已取消。',
        jobFailed: '任务失败。',
        bannerClose: '关闭提示',
        subsCreator: '站方字幕 {n} 种',
        subsAuto: '自动字幕 {n} 种',
        subsNone: '无现成字幕 · 将用 Whisper',
        probeViews: '播放 {n}',
        probeLikes: '点赞 {n}',
        probeChapters: '{n} 个章节',
        resultLearnBadge: '学习报告',
        resultDownloadBadge: '下载完成',
        openFolder: '打开文件夹',
        downloadReport: '下载报告',
        openOrigin: '打开原链接',
        untitled: '未命名视频',
        tabStyle: '风格拆解',
        tabSubtitles: '字幕文稿',
        tabInfo: '视频信息',
        tabFiles: '文件',
        styleTitle: '一句话风格',
        metricsTitle: '关键指标',
        structureTitle: '内容结构',
        visualTitle: '画面与色彩',
        sheetsTitle: '关键帧拼图',
        sheetsCount: '共 {n} 张拼图，展示前 {shown} 张；约每 {every} 秒抽一帧（长视频会自动放宽）。',
        sheetsEmpty: '这次没有生成关键帧拼图。',
        sheetsOpenHint: '点击图片可在新标签页查看大图',
        hookLabel: '开头钩子',
        outlineLabel: '推进脉络',
        endingLabel: '收尾原话',
        ctaYes: '检测到：{words}',
        ctaNo: '没有明显关注 / 互动引导',
        chaptersLabel: '章节',
        keywordsLabel: '粗略高频词',
        paletteLabel: '画面主色板',
        visualStats: '亮度 {b}% · 饱和 {s}% · 对比 {c}% · 采样 {n} 帧',
        pacingLabel: '镜头切换',
        pacingValue: '{rate} 次/分钟 · {label}',
        pacingUnknown: '未完成镜头切换估算',
        blueprintTitle: '可复用的仿写要点',
        confidenceLabel: '口径说明',
        warningsTitle: '运行提示',
        aiTitle: 'AI 深度解读',
        aiModel: '模型：{model}',
        aiGenerate: '生成 AI 深度解读',
        aiRetry: '重试 AI 深度解读',
        aiWorking: 'AI 正在阅读转写稿并撰写解读…',
        aiEmptyDesc: '这次学习没有调用模型。点击后会使用当前配置的 AI 模型（DSH 默认模型，或 OpenAI / 豆包 / DeepSeek 等 API），基于转写稿、元数据与指标生成深度风格解读。',
        aiFailedTitle: '这次没有生成 AI 解读',
        aiErrorLine: '{title}：{error}',
        visualEmpty: '没有采集到画面色彩指标。',
        subValueAvgChars: '平均 {n} {unit}/段',
        unitChar: '字',
        subSource: '字幕来源',
        subLang: '语言',
        subSegments: '字幕段数',
        subChars: '文本量',
        subRate: '口播速度',
        subValueRate: '{n} {unit}/分',
        subValueCount: '{n} 段',
        subValueChars: '{n} {unit}',
        subValueSeconds: '平均 {n} 秒/段',
        subDownloadSrt: '下载 SRT 字幕',
        subDownloadTxt: '下载 TXT 时间轴',
        subPreview: '字幕预览',
        subPreviewNote: '仅预览前 150 段（共 {n} 段），完整字幕请下载 SRT / TXT。',
        subEmpty: '这次没有取得字幕。可以勾选「强制 Whisper 转写」后重新学习，或检查视频是否有音轨、登录态是否有效。',
        structureEmpty: '没有取得转写稿，未能拆解内容结构。',
        sheetsShowAll: '展开全部拼图（{n} 张）',
        sheetsShowLess: '收起',
        fileMedia: '视频素材',
        fileAudio: '音频文件',
        fileMetadata: '视频元数据',
        fileSubtitle: '字幕 SRT',
        fileTranscriptTxt: '时间轴转写 TXT',
        fileTranscriptJson: '完整字幕 JSON',
        fileReport: '学习报告 Markdown',
        fileAnalysis: '风格数据 JSON',
        fileFramesIndex: '单帧索引',
        fileSheetsIndex: '拼图索引',
        fileSheet: '关键帧拼图 #{n}',
        stage_queued: '排队中',
        stage_probe: '解析视频',
        stage_download: '下载素材',
        stage_merge: '合并与转码',
        stage_transcribe: '转写字幕',
        stage_frames: '抽帧与拼图',
        stage_analyze: '风格拆解',
        stage_ai: 'AI 深度解读',
        stage_finalize: '整理报告',
        stage_done: '完成',
        stage_error: '失败',
        stage_cancelled: '已取消',
        infoTitle: '标题',
        infoUploader: '作者',
        infoSite: '平台',
        infoDuration: '时长',
        infoDate: '发布日期',
        infoViews: '播放',
        infoLikes: '点赞',
        infoComments: '评论',
        infoUrl: '原始链接',
        infoTags: '标签',
        infoChapters: '章节',
        infoDescription: '简介',
        infoNone: '—',
        filesDirLabel: '媒体库目录',
        filesHint: '所有产物都保存在媒体库中；下载按钮会把文件存到浏览器下载目录。',
        filesEmpty: '没有文件记录。',
        open: '查看',
        download: '下载',
        downloadDoneTitle: '下载完成',
        downloadDoneDesc: '已通过 yt-dlp 保存到媒体库（{quality}）。',
        downloadPrimaryBtn: '下载到本机',
        downloadOpenFolder: '打开所在文件夹',
        downloadMediaName: '文件',
        downloadMediaSize: '大小',
        downloadMediaRes: '画面',
        downloadMediaCodec: '编码',
        downloadMediaDuration: '时长',
        historyTitle: '最近处理',
        historyCount: '共 {n} 条',
        historyMore: '仅显示最近 {shown} 条，共 {total} 条。',
        footer: '媒体库：{dir}',
        credit: '© 2026 耳朵Kerber · dsh-video-workbench',
        aiSettingsTitle: 'AI 模型设置',
        aiConfigOpen: '配置 AI 模型',
        aiConfigClose: '收起设置',
        aiCurrentDsh: '当前：DSH 默认模型（{model}）',
        aiCurrentApi: '当前：{provider} / {model}',
        aiDefaultMissing: '未配置 DSH 默认模型',
        aiProviderLabel: '模型服务',
        aiProviderDsh: 'DSH 默认模型',
        aiProviderOpenai: 'OpenAI / ChatGPT API',
        aiProviderDoubao: '豆包 / 火山方舟',
        aiProviderDeepseek: 'DeepSeek',
        aiProviderCustom: '自定义 OpenAI 兼容',
        aiBaseUrlLabel: 'Base URL',
        aiBaseUrlPlaceholder: 'https://…/v1',
        aiModelLabel: '模型',
        aiModelPlaceholder: '模型名称或推理接入点 ID',
        aiApiKeyLabel: 'API Key',
        aiApiKeyPlaceholder: '粘贴 API Key（只保存到 DSH 凭据库，不写入媒体库）',
        aiApiKeyKeepPlaceholder: '已配置（{source}）；留空保持不变',
        aiDshHint: '使用 DSH 当前的默认模型，不需要填写 API Key。',
        aiBaseUrlHint: 'OpenAI 兼容接口根地址；填到 /v1 或 /api/v3 即可，插件会拼接 /chat/completions。',
        aiApiKeyHint: 'API Key 只保存到 DSH 凭据库；也可以改用环境变量：{envs}。',
        aiApiKeyOptionalHint: '自定义兼容接口的 API Key 可以留空（例如本地 Ollama / LM Studio）。',
        aiStoreUnavailable: '当前 DSH 凭据服务不可用，面板不能保存 API Key；请使用环境变量。',
        aiSave: '保存 AI 设置',
        aiSaving: '保存中…',
        aiSaved: 'AI 设置已保存',
        aiClearKey: '清除 API Key',
        aiCleared: 'API Key 已清除',
        aiKeyMissing: '未配置 API Key',
        aiKeyFromEnv: '来自环境变量 {name}',
        aiKeyFromCredential: '已保存在 DSH 凭据库',
        aiNone: '—',
        loadingResult: '正在读取结果…',
      },
      en: {
        nav: 'Video workbench',
        overline: 'VIDEO WORKBENCH',
        title: 'Video workbench',
        subtitle: 'Paste a video link: save it, or take it apart by subtitles, keyframes, and style.',
        chipYtdlp: 'yt-dlp',
        chipWhisper: 'Whisper',
        chipSummary: 'Material pipeline',
        chipFfmpeg: 'ffmpeg',
        chipMissing: 'not ready',
        chipModelMissing: '{model} model not ready',
        loading: 'Loading…',
        urlLabel: 'Video link',
        urlHint: 'Works with Bilibili, YouTube, Douyin and other yt-dlp sites',
        urlPlaceholder: 'Paste a video link, e.g. https://www.bilibili.com/video/BV…',
        probe: 'Inspect link',
        probing: 'Reading title, duration, and subtitle availability…',
        needUrl: 'Paste a video link first.',
        advanced: 'Advanced options',
        advSummary: '{quality} · {sub} · {lang} · frame every {every}s · AI {ai}',
        quality1080: 'MP4 up to 1080p (recommended)',
        quality720: 'MP4 up to 720p',
        qualityBest: 'Best available MP4',
        qualityAudio: 'Audio only, MP3',
        qualityShort1080: '1080p',
        qualityShort720: '720p',
        qualityShortBest: 'best',
        qualityShortAudio: 'audio only',
        subAutoShort: 'auto subtitles',
        subWhisperShort: 'force Whisper',
        langAuto: 'Auto detect',
        langZh: 'Chinese',
        langEn: 'English',
        optAiShortOn: 'on',
        optAiShortOff: 'off',
        fieldQuality: 'Download quality (applies to Download video only)',
        fieldCookies: 'Sign-in state (cookies)',
        fieldLang: 'Transcription language',
        fieldEvery: 'Frame interval',
        fieldForceWhisper: 'Ignore site subtitles and force Whisper',
        fieldUseAi: 'Generate an AI deep reading after learning (sends transcript and stats to the configured AI model)',
        optCookiesNone: 'None',
        optCookiesEdge: 'Read Microsoft Edge cookies',
        optCookiesChrome: 'Read Google Chrome cookies',
        optEvery: 'Every {n}s',
        optHintCookies: 'YouTube and higher-quality Bilibili sources often need a sign-in. Use None if browser cookies cannot be read.',
        optHintWhisper: 'Whisper runs on local CPU and is slower than reusing site subtitles.',
        optHintEvery: 'Long videos automatically widen the interval, capped at about 192 keyframes.',
        optHintAi: 'Uncheck to keep the analysis local and skip any model call. Use AI model settings below to switch between DSH default, OpenAI (ChatGPT API), Doubao, DeepSeek, or a custom OpenAI-compatible endpoint.',
        downloadTitle: 'Download video',
        downloadDesc: 'Save the video into the media library with yt-dlp, keeping its metadata.',
        downloadBtn: 'Start download',
        downloadAudioBtn: 'Download audio',
        downloadFoot: 'Current: {quality}',
        learnTitle: 'Learn and analyze',
        learnDesc: 'Download 1080p material → transcribe → contact sheets → style report.',
        learnBtn: 'Start learning',
        learnAiOn: 'Includes an AI deep reading; the job can be cancelled at any time.',
        learnAiOff: 'Local analysis only; no model call.',
        starting: 'Starting…',
        jobDownload: 'Download job',
        jobLearn: 'Learning job',
        jobParsing: 'Inspecting video…',
        jobElapsed: 'Elapsed {time}',
        working: 'Working…',
        cancel: 'Cancel job',
        jobCancelled: 'Job cancelled.',
        jobFailed: 'Job failed.',
        bannerClose: 'Close notice',
        subsCreator: '{n} site subtitles',
        subsAuto: '{n} auto captions',
        subsNone: 'No ready subtitles · Whisper will run',
        probeViews: '{n} views',
        probeLikes: '{n} likes',
        probeChapters: '{n} chapters',
        resultLearnBadge: 'Learning report',
        resultDownloadBadge: 'Downloaded',
        openFolder: 'Open folder',
        downloadReport: 'Download report',
        openOrigin: 'Open original link',
        untitled: 'Untitled video',
        tabStyle: 'Style',
        tabSubtitles: 'Subtitles',
        tabInfo: 'Video info',
        tabFiles: 'Files',
        styleTitle: 'Style in one line',
        metricsTitle: 'Key metrics',
        structureTitle: 'Content structure',
        visualTitle: 'Picture and color',
        sheetsTitle: 'Keyframe contact sheets',
        sheetsCount: '{n} sheets in total, showing the first {shown}; about one frame every {every}s (widened automatically for long videos).',
        sheetsEmpty: 'No keyframe contact sheets were generated this time.',
        sheetsOpenHint: 'Click an image to open the full size in a new tab',
        hookLabel: 'Opening hook',
        outlineLabel: 'Progression',
        endingLabel: 'Closing words',
        ctaYes: 'Detected: {words}',
        ctaNo: 'No clear follow / interaction prompt',
        chaptersLabel: 'Chapters',
        keywordsLabel: 'Rough top terms',
        paletteLabel: 'Dominant colors',
        visualStats: 'Brightness {b}% · saturation {s}% · contrast {c}% · {n} frames sampled',
        pacingLabel: 'Shot changes',
        pacingValue: '{rate}/min · {label}',
        pacingUnknown: 'Shot-change estimate unavailable',
        blueprintTitle: 'Reusable imitation guide',
        confidenceLabel: 'How to read this',
        warningsTitle: 'Run notes',
        aiTitle: 'AI deep reading',
        aiModel: 'Model: {model}',
        aiGenerate: 'Generate AI deep reading',
        aiRetry: 'Retry AI deep reading',
        aiWorking: 'AI is reading the transcript and writing the analysis…',
        aiEmptyDesc: 'This run did not call a model. Use the button to send the transcript, metadata and metrics to the configured AI model (DSH default, or OpenAI / Doubao / DeepSeek APIs) for a deeper style reading.',
        aiFailedTitle: 'No AI reading this time',
        aiErrorLine: '{title}: {error}',
        visualEmpty: 'No color metrics were sampled for this video.',
        subValueAvgChars: '{n} {unit} per segment on average',
        unitChar: 'chars',
        subSource: 'Subtitle source',
        subLang: 'Language',
        subSegments: 'Segments',
        subChars: 'Text volume',
        subRate: 'Speech rate',
        subValueRate: '{n} {unit}/min',
        subValueCount: '{n} segments',
        subValueChars: '{n} {unit}',
        subValueSeconds: '{n}s per segment on average',
        subDownloadSrt: 'Download SRT',
        subDownloadTxt: 'Download TXT timeline',
        subPreview: 'Subtitle preview',
        subPreviewNote: 'Showing the first 150 segments of {n}; download SRT / TXT for the full transcript.',
        subEmpty: 'No subtitles were obtained. Enable “Force Whisper” and learn again, or check that the video has audio and your sign-in state is valid.',
        structureEmpty: 'No transcript was obtained, so the content structure could not be broken down.',
        sheetsShowAll: 'Show all sheets ({n})',
        sheetsShowLess: 'Show fewer',
        fileMedia: 'Video file',
        fileAudio: 'Audio file',
        fileMetadata: 'Video metadata',
        fileSubtitle: 'Subtitles SRT',
        fileTranscriptTxt: 'Timeline transcript TXT',
        fileTranscriptJson: 'Full subtitle JSON',
        fileReport: 'Learning report Markdown',
        fileAnalysis: 'Style data JSON',
        fileFramesIndex: 'Frame index',
        fileSheetsIndex: 'Contact sheet index',
        fileSheet: 'Keyframe contact sheet #{n}',
        stage_queued: 'Queued',
        stage_probe: 'Inspecting video',
        stage_download: 'Downloading material',
        stage_merge: 'Merging streams',
        stage_transcribe: 'Transcribing',
        stage_frames: 'Keyframes and sheets',
        stage_analyze: 'Style breakdown',
        stage_ai: 'AI deep reading',
        stage_finalize: 'Writing report',
        stage_done: 'Done',
        stage_error: 'Failed',
        stage_cancelled: 'Cancelled',
        infoTitle: 'Title',
        infoUploader: 'Uploader',
        infoSite: 'Platform',
        infoDuration: 'Duration',
        infoDate: 'Published',
        infoViews: 'Views',
        infoLikes: 'Likes',
        infoComments: 'Comments',
        infoUrl: 'Source link',
        infoTags: 'Tags',
        infoChapters: 'Chapters',
        infoDescription: 'Description',
        infoNone: '—',
        filesDirLabel: 'Media library folder',
        filesHint: 'Everything is stored in the media library; download buttons save a copy to your browser downloads folder.',
        filesEmpty: 'No files recorded.',
        open: 'View',
        download: 'Download',
        downloadDoneTitle: 'Download complete',
        downloadDoneDesc: 'Saved into the media library with yt-dlp ({quality}).',
        downloadPrimaryBtn: 'Download to this device',
        downloadOpenFolder: 'Open containing folder',
        downloadMediaName: 'File',
        downloadMediaSize: 'Size',
        downloadMediaRes: 'Picture',
        downloadMediaCodec: 'Codec',
        downloadMediaDuration: 'Duration',
        historyTitle: 'Recent work',
        historyCount: '{n} items',
        historyMore: 'Showing the latest {shown} of {total}.',
        footer: 'Media library: {dir}',
        credit: '© 2026 耳朵Kerber · dsh-video-workbench',
        aiSettingsTitle: 'AI model settings',
        aiConfigOpen: 'Configure AI',
        aiConfigClose: 'Collapse',
        aiCurrentDsh: 'Current: DSH default model ({model})',
        aiCurrentApi: 'Current: {provider} / {model}',
        aiDefaultMissing: 'DSH default model not configured',
        aiProviderLabel: 'Provider',
        aiProviderDsh: 'DSH default model',
        aiProviderOpenai: 'OpenAI / ChatGPT API',
        aiProviderDoubao: 'Doubao / Volcengine Ark',
        aiProviderDeepseek: 'DeepSeek',
        aiProviderCustom: 'Custom OpenAI-compatible',
        aiBaseUrlLabel: 'Base URL',
        aiBaseUrlPlaceholder: 'https://.../v1',
        aiModelLabel: 'Model',
        aiModelPlaceholder: 'Model name or inference endpoint ID',
        aiApiKeyLabel: 'API Key',
        aiApiKeyPlaceholder: 'Paste API key (stored in DSH credentials, never in the media library)',
        aiApiKeyKeepPlaceholder: 'Configured ({source}); leave blank to keep it',
        aiDshHint: 'Uses the current DSH default model; no API key is needed.',
        aiBaseUrlHint: 'Base URL of an OpenAI-compatible API; use the /v1 or /api/v3 root — /chat/completions is appended automatically.',
        aiApiKeyHint: 'API keys are stored only in DSH credentials; alternatively set an environment variable: {envs}.',
        aiApiKeyOptionalHint: 'The API key may be left blank for custom compatible endpoints (for example local Ollama / LM Studio).',
        aiStoreUnavailable: 'DSH credential service is unavailable, so the panel cannot save an API key; use an environment variable instead.',
        aiSave: 'Save AI settings',
        aiSaving: 'Saving…',
        aiSaved: 'AI settings saved',
        aiClearKey: 'Clear API key',
        aiCleared: 'API key cleared',
        aiKeyMissing: 'API key not configured',
        aiKeyFromEnv: 'from environment variable {name}',
        aiKeyFromCredential: 'stored in DSH credentials',
        aiNone: '—',
        loadingResult: 'Loading result…',
      },
    };

    const LocaleContext = React.createContext((key) => key);
    function useT() { return useContext(LocaleContext); }

    const API_BASE = new URL('api/video-workbench', document.baseURI).pathname.replace(/\/+$/, '');

    async function api(path, options) {
      const init = Object.assign({ credentials: 'same-origin', cache: 'no-store' }, options || {});
      if (init.body !== undefined && !init.headers) init.headers = { 'content-type': 'application/json' };
      let response;
      try {
        response = await fetch(API_BASE + path, init);
      } catch (error) {
        throw new Error(String(error && error.message ? error.message : error));
      }
      const text = await response.text();
      let data = {};
      try { data = text ? JSON.parse(text) : {}; } catch { data = {}; }
      if (!response.ok) {
        const message = data && typeof data.error === 'string' ? data.error : 'HTTP ' + response.status;
        throw new Error(message);
      }
      return data;
    }

    function fileUrl(relPath, download, name) {
      let url = API_BASE + '/file?path=' + encodeURIComponent(relPath || '');
      if (download) url += '&download=1';
      if (name) url += '&name=' + encodeURIComponent(name);
      return url;
    }

    function formatBytes(bytes) {
      const value = Number(bytes) || 0;
      if (value < 1024) return value + ' B';
      if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KB';
      if (value < 1024 * 1024 * 1024) return (value / 1024 / 1024).toFixed(1) + ' MB';
      return (value / 1024 / 1024 / 1024).toFixed(2) + ' GB';
    }

    function formatDate(iso) {
      if (!iso) return '';
      try {
        return new Intl.DateTimeFormat(undefined, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
      } catch { return ''; }
    }

    function formatClock(seconds) {
      const total = Math.max(0, Math.floor(Number(seconds) || 0));
      const m = Math.floor(total / 60);
      const s = total % 60;
      return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }

    function formatTimestamp(seconds) {
      const total = Math.max(0, Math.floor(Number(seconds) || 0));
      const h = Math.floor(total / 3600);
      const m = Math.floor((total % 3600) / 60);
      const s = total % 60;
      return h > 0 ? h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') : String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }

    function formatCount(value) {
      if (value === null || value === undefined) return '';
      const num = Number(value);
      if (!Number.isFinite(num)) return '';
      try { return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(num); } catch { return String(num); }
    }

    function extOf(name) {
      const match = /\.[^./\\]+$/.exec(String(name || ''));
      return match ? match[0] : '';
    }

    function safeFileBase(name) {
      return String(name || 'video').replace(/[\\/:*?"<>|]/g, '_').slice(0, 70) || 'video';
    }

    function downloadNameFor(result, file) {
      const base = safeFileBase(result.title || 'video');
      const ext = extOf(file.relPath);
      if (file.kind === 'media') return base + ext;
      if (file.kind === 'subtitle') return base + '.srt';
      if (file.kind === 'transcript') return base + (file.relPath.endsWith('.txt') ? '-transcript.txt' : '-transcript.json');
      if (file.kind === 'report') return base + '-report.md';
      if (file.kind === 'analysis') return base + '-analysis.json';
      if (file.kind === 'metadata') return base + '-meta.json';
      return base + '-' + String(file.relPath || 'file').split('/').pop();
    }

    function fileDisplayLabel(file, t, index) {
      const rel = String(file.relPath || '');
      if (file.kind === 'media') return rel.endsWith('.mp3') ? t('fileAudio') : t('fileMedia');
      if (file.kind === 'metadata') return t('fileMetadata');
      if (file.kind === 'subtitle') return t('fileSubtitle');
      if (file.kind === 'transcript') return rel.endsWith('.txt') ? t('fileTranscriptTxt') : t('fileTranscriptJson');
      if (file.kind === 'report') return t('fileReport');
      if (file.kind === 'analysis') return t('fileAnalysis');
      if (file.kind === 'index') return rel.endsWith('sheets_index.txt') ? t('fileSheetsIndex') : t('fileFramesIndex');
      if (file.kind === 'sheet') {
        const match = /sheet_(\d+)\.jpg$/i.exec(rel);
        const number = match ? String(Number(match[1])) : String(index + 1);
        return t('fileSheet', { n: number });
      }
      return file.label || rel;
    }

    function qualityLabelText(value, t) {
      if (value === '720') return t('qualityShort720');
      if (value === 'best') return t('qualityShortBest');
      if (value === 'audio') return t('qualityShortAudio');
      return t('qualityShort1080');
    }

    function qualityLongText(value, t) {
      if (value === '720') return t('quality720');
      if (value === 'best') return t('qualityBest');
      if (value === 'audio') return t('qualityAudio');
      return t('quality1080');
    }

    function langLabelText(value, t) {
      if (value === 'zh') return t('langZh');
      if (value === 'en') return t('langEn');
      return t('langAuto');
    }

    function optionsSummary(options, t) {
      return t('advSummary', {
        quality: qualityLabelText(options.quality, t),
        sub: options.forceWhisper ? t('subWhisperShort') : t('subAutoShort'),
        lang: langLabelText(options.lang, t),
        every: options.every,
        ai: options.useAi ? t('optAiShortOn') : t('optAiShortOff'),
      });
    }

    const ICONS = {
      link: [
        ['path', { d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' }],
        ['path', { d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' }],
      ],
      download: [
        ['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }],
        ['path', { d: 'M7 10l5 5 5-5' }],
        ['path', { d: 'M12 15V3' }],
      ],
      sparkles: [
        ['path', { d: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z' }],
        ['path', { d: 'M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z' }],
        ['path', { d: 'M5 16l.6 1.4L7 18l-1.4.6L5 20l-.6-1.4L3 18l1.4-.6z' }],
      ],
      film: [
        ['rect', { x: 2, y: 4, width: 20, height: 16, rx: 2 }],
        ['path', { d: 'M7 4v16M17 4v16M2 9h5M2 15h5M17 9h5M17 15h5' }],
      ],
      folder: [
        ['path', { d: 'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z' }],
      ],
      refresh: [
        ['path', { d: 'M23 4v6h-6' }],
        ['path', { d: 'M1 20v-6h6' }],
        ['path', { d: 'M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15' }],
      ],
      x: [
        ['path', { d: 'M18 6L6 18M6 6l12 12' }],
      ],
      check: [
        ['path', { d: 'M20 6L9 17l-5-5' }],
      ],
      alert: [
        ['path', { d: 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z' }],
        ['path', { d: 'M12 9v4M12 17h.01' }],
      ],
      info: [
        ['circle', { cx: 12, cy: 12, r: 10 }],
        ['path', { d: 'M12 16v-4M12 8h.01' }],
      ],
      clock: [
        ['circle', { cx: 12, cy: 12, r: 10 }],
        ['path', { d: 'M12 6v6l4 2' }],
      ],
      file: [
        ['path', { d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z' }],
        ['path', { d: 'M14 2v6h6M8 13h8M8 17h8' }],
      ],
      subtitle: [
        ['path', { d: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z' }],
        ['path', { d: 'M7 14h4M14 14h3M7 10h2M12 10h5' }],
      ],
      chevron: [
        ['path', { d: 'M6 9l6 6 6-6' }],
      ],
      chevronRight: [
        ['path', { d: 'M9 18l6-6-6-6' }],
      ],
      external: [
        ['path', { d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' }],
        ['path', { d: 'M15 3h6v6M10 14L21 3' }],
      ],
      audio: [
        ['path', { d: 'M9 18V5l12-2v13' }],
        ['circle', { cx: 6, cy: 18, r: 3 }],
        ['circle', { cx: 18, cy: 16, r: 3 }],
      ],
      play: [
        ['path', { d: 'M8 5v14l11-7z', fill: 'currentColor', stroke: 'none' }],
      ],
    };

    function Icon({ name, size = 18, className, strokeWidth = 1.8 }) {
      const shapes = ICONS[name] || [];
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true', focusable: 'false', className: className || undefined,
      }, shapes.map((shape, index) => h(shape[0], Object.assign({ key: index }, shape[1]))));
    }

    function Spinner({ small }) {
      return h('span', { className: 'vw-spinner' + (small ? ' vw-spinner-sm' : ''), 'aria-hidden': 'true' });
    }

    // ------------------------------------------------------------------ components

    function Banner({ banner, onClose }) {
      const t = useT();
      const kind = banner.kind || 'info';
      return h('div', { className: 'vw-banner is-' + kind, role: kind === 'error' ? 'alert' : 'status' },
        h('span', { className: 'vw-bannerIcon' }, h(Icon, { name: kind === 'error' ? 'alert' : kind === 'success' ? 'check' : 'info', size: 18 })),
        h('div', { className: 'vw-bannerText' }, banner.text),
        h('button', { type: 'button', className: 'vw-iconBtn', onClick: onClose, 'aria-label': t('bannerClose') }, h(Icon, { name: 'x', size: 16 })));
    }

    function ToolchainChips({ toolchain }) {
      const t = useT();
      if (!toolchain) {
        return h('div', { className: 'vw-chips', 'aria-label': t('loading') }, h('span', { className: 'vw-chip is-warn' }, h(Spinner, { small: true }), t('loading')));
      }
      const tc = toolchain;
      const chips = [
        {
          key: 'ytDlp', label: t('chipYtdlp'),
          ok: tc.ytDlp && tc.ytDlp.ok, cls: 'is-ok',
          value: tc.ytDlp && tc.ytDlp.version ? tc.ytDlp.version : '',
          error: tc.ytDlp && tc.ytDlp.error,
        },
        {
          key: 'whisper', label: t('chipWhisper'),
          ok: tc.whisper && tc.whisper.ok, cls: tc.whisper && tc.whisper.ok ? (tc.whisper.modelPresent ? 'is-ok' : 'is-warn') : 'is-bad',
          value: tc.whisper && tc.whisper.model ? (tc.whisper.modelPresent ? tc.whisper.model : t('chipModelMissing', { model: tc.whisper.model })) : '',
          error: tc.whisper && tc.whisper.error,
        },
        {
          key: 'summary', label: t('chipSummary'),
          ok: tc.summary && tc.summary.ok, cls: 'is-ok',
          value: tc.summary && tc.summary.version ? 'v' + tc.summary.version : '',
          error: tc.summary && tc.summary.error,
        },
        {
          key: 'ffmpeg', label: t('chipFfmpeg'),
          ok: tc.ffmpeg && tc.ffmpeg.ok, cls: 'is-ok',
          value: tc.ffmpeg && tc.ffmpeg.version ? tc.ffmpeg.version : '',
          error: tc.ffmpeg && tc.ffmpeg.error,
        },
      ];
      return h('div', { className: 'vw-chips' }, chips.map((chip) => {
        const stateClass = chip.ok ? chip.cls : 'is-bad';
        const display = chip.ok ? chip.label + (chip.value ? ' ' + chip.value : '') : chip.label + ' · ' + t('chipMissing');
        return h('span', {
          key: chip.key,
          className: 'vw-chip ' + stateClass,
          title: chip.ok ? (chip.error || display) : (chip.error || display),
        }, h('span', { className: 'vw-chip-dot', 'aria-hidden': 'true' }), h('span', { className: 'vw-chipText' }, display));
      }));
    }

    function ProbeCard({ info }) {
      const t = useT();
      const subtitlePill = info.hasCreatorSubtitles
        ? { cls: 'is-ok', text: t('subsCreator', { n: (info.subtitleLangs || []).length }) }
        : info.hasAutoSubtitles
          ? { cls: 'is-info', text: t('subsAuto', { n: (info.autoSubtitleLangs || []).length }) }
          : { cls: 'is-warn', text: t('subsNone') };
      const meta = [info.uploader, info.durationClock, info.uploadDate].filter(Boolean);
      return h('div', { className: 'vw-probeCard' },
        h('div', { className: 'vw-probeTop' },
          h('span', { className: 'vw-siteBadge' }, info.site || 'video'),
          h('div', { className: 'vw-probeTitle', title: info.title }, info.title)),
        meta.length > 0 && h('div', { className: 'vw-probeMeta' }, meta.map((item, index) => h('span', { key: index }, item))),
        h('div', { className: 'vw-probeStats' },
          h('span', { className: 'vw-statPill ' + subtitlePill.cls }, h(Icon, { name: 'subtitle', size: 14 }), subtitlePill.text),
          info.viewCount ? h('span', { className: 'vw-statPill' }, h(Icon, { name: 'play', size: 13 }), t('probeViews', { n: formatCount(info.viewCount) })) : null,
          info.likeCount ? h('span', { className: 'vw-statPill' }, t('probeLikes', { n: formatCount(info.likeCount) })) : null,
          info.chapters && info.chapters.length > 0 ? h('span', { className: 'vw-statPill' }, t('probeChapters', { n: info.chapters.length })) : null),
        info.description ? h('p', { className: 'vw-probeDesc' }, info.description) : null);
    }

    const AI_PROVIDER_IDS = ['dsh', 'openai', 'doubao', 'deepseek', 'custom'];
    const AI_PROVIDER_LABEL_KEYS = {
      dsh: 'aiProviderDsh',
      openai: 'aiProviderOpenai',
      doubao: 'aiProviderDoubao',
      deepseek: 'aiProviderDeepseek',
      custom: 'aiProviderCustom',
    };

    function aiProviderLabel(t, id) {
      return t(AI_PROVIDER_LABEL_KEYS[id] || 'aiProviderCustom');
    }

    function AiSettings({ ai, disabled, onSaved }) {
      const t = useT();
      const [open, setOpen] = useState(false);
      const [form, setForm] = useState({ provider: 'dsh', baseUrl: '', model: '', apiKey: '' });
      const [saving, setSaving] = useState(false);
      const [error, setError] = useState('');
      const [notice, setNotice] = useState('');
      const current = ai || { provider: 'dsh', requiresKey: false, presets: [], apiKeyConfigured: false };
      const presets = Array.isArray(current.presets) ? current.presets : [];
      useEffect(() => {
        if (!open) return;
        setForm({ provider: current.provider || 'dsh', baseUrl: current.baseUrl || '', model: current.model || '', apiKey: '' });
        setError('');
        setNotice('');
      }, [open]);

      const providerName = aiProviderLabel(t, current.provider);
      const summary = current.provider === 'dsh'
        ? t('aiCurrentDsh', { model: current.defaultModel || t('aiDefaultMissing') })
        : t('aiCurrentApi', { provider: providerName, model: current.model || '—' }) + (current.requiresKey && !current.apiKeyConfigured ? ' · ' + t('aiKeyMissing') : '');
      const sourceText = (source) => {
        if (!source) return '';
        if (source === 'credential') return t('aiKeyFromCredential');
        if (String(source).startsWith('env:')) return t('aiKeyFromEnv', { name: String(source).slice(4) });
        return String(source);
      };
      const update = (key, value) => {
        setForm((prev) => Object.assign({}, prev, { [key]: value }));
        setNotice('');
      };
      const changeProvider = (id) => {
        const preset = presets.find((item) => item.id === id);
        setForm({ provider: id, baseUrl: preset ? (preset.baseUrl || '') : '', model: preset ? (preset.model || '') : '', apiKey: '' });
        setError('');
        setNotice('');
      };
      const submit = async (clear) => {
        if (saving) return;
        setSaving(true);
        setError('');
        setNotice('');
        try {
          const body = { provider: form.provider, baseUrl: form.baseUrl, model: form.model };
          if (clear) body.clearApiKey = true;
          else if (form.apiKey.trim()) body.apiKey = form.apiKey.trim();
          const data = await api('/ai-config', { method: 'POST', body: JSON.stringify(body) });
          const next = data.ai || {};
          if (onSaved) onSaved(next);
          setForm({ provider: next.provider || form.provider, baseUrl: next.baseUrl || '', model: next.model || '', apiKey: '' });
          setNotice(clear ? t('aiCleared') : t('aiSaved'));
        } catch (err) {
          setError(String(err && err.message ? err.message : err));
        } finally {
          setSaving(false);
        }
      };

      const preset = presets.find((item) => item.id === form.provider);
      const envNames = Array.isArray(current.apiKeyEnvCandidates) ? current.apiKeyEnvCandidates.join(', ') : '';
      const keyPlaceholder = current.apiKeyConfigured && current.provider === form.provider
        ? t('aiApiKeyKeepPlaceholder', { source: sourceText(current.apiKeySource) || t('aiKeyFromCredential') })
        : t('aiApiKeyPlaceholder');
      return h('div', { className: 'vw-aiSettings' },
        h('div', { className: 'vw-aiSettingsHead' },
          h('div', { className: 'vw-aiSettingsInfo' },
            h('div', { className: 'vw-blockLabel' }, t('aiSettingsTitle')),
            h('div', { className: 'vw-aiSettingsSummary' }, summary)),
          h('button', { type: 'button', className: 'vw-linkBtn', onClick: () => setOpen((value) => !value), 'aria-expanded': open },
            t(open ? 'aiConfigClose' : 'aiConfigOpen'))),
        open ? h('div', { className: 'vw-aiForm' },
          h('label', { className: 'vw-field' },
            h('span', { className: 'vw-fieldLabel' }, t('aiProviderLabel')),
            h('select', { className: 'vw-select', value: form.provider, disabled: disabled || saving, onChange: (e) => changeProvider(e.target.value) },
              AI_PROVIDER_IDS.map((id) => h('option', { key: id, value: id }, aiProviderLabel(t, id))))),
          form.provider === 'dsh'
            ? h('p', { className: 'vw-aiHint' }, t('aiDshHint'))
            : h(React.Fragment, null,
              h('label', { className: 'vw-field' },
                h('span', { className: 'vw-fieldLabel' }, t('aiBaseUrlLabel')),
                h('input', { className: 'vw-textInput', type: 'url', value: form.baseUrl, placeholder: (preset && preset.baseUrl) || t('aiBaseUrlPlaceholder'), disabled: disabled || saving, onChange: (e) => update('baseUrl', e.target.value) })),
              h('label', { className: 'vw-field' },
                h('span', { className: 'vw-fieldLabel' }, t('aiModelLabel')),
                h('input', { className: 'vw-textInput', type: 'text', value: form.model, placeholder: (preset && preset.model) || t('aiModelPlaceholder'), disabled: disabled || saving, onChange: (e) => update('model', e.target.value) })),
              h('label', { className: 'vw-field' },
                h('span', { className: 'vw-fieldLabel' }, t('aiApiKeyLabel')),
                h('input', { className: 'vw-textInput', type: 'password', autoComplete: 'off', value: form.apiKey, placeholder: keyPlaceholder, disabled: disabled || saving, onChange: (e) => update('apiKey', e.target.value) })),
              h('div', { className: 'vw-aiHints' },
                h('span', null, t('aiBaseUrlHint')),
                preset && !preset.requiresKey ? h('span', null, t('aiApiKeyOptionalHint')) : null,
                envNames ? h('span', null, t('aiApiKeyHint', { envs: envNames })) : null,
                ai && !current.credentialStoreAvailable ? h('span', null, t('aiStoreUnavailable')) : null)),
          error ? h('div', { className: 'vw-inlineError', role: 'alert' }, h(Icon, { name: 'alert', size: 15 }), h('span', null, error)) : null,
          notice ? h('div', { className: 'vw-aiNotice', role: 'status' }, notice) : null,
          h('div', { className: 'vw-aiActions' },
            h('button', { type: 'button', className: 'vw-btn vw-btn-primary vw-btn-sm', disabled: disabled || saving, onClick: () => submit(false) },
              saving ? h(Spinner, { small: true }) : null, saving ? t('aiSaving') : t('aiSave')),
            form.provider !== 'dsh' && current.provider === form.provider && current.apiKeyConfigured
              ? h('button', { type: 'button', className: 'vw-btn vw-btn-secondary vw-btn-sm', disabled: disabled || saving, onClick: () => submit(true) }, t('aiClearKey'))
              : null)) : null);
    }

    function OptionsPanel({ options, setOptions, disabled, ai, onAiSaved }) {
      const t = useT();
      const update = (key, value) => setOptions((prev) => Object.assign({}, prev, { [key]: value }));
      const everyValues = [2, 3, 5, 8].includes(Number(options.every)) ? [2, 3, 5, 8] : [2, 3, 5, 8, Number(options.every)];
      return h('div', { className: 'vw-options' },
        h('div', { className: 'vw-optionsGrid' },
          h('label', { className: 'vw-field' },
            h('span', { className: 'vw-fieldLabel' }, t('fieldQuality')),
            h('select', { className: 'vw-select', value: options.quality, disabled, onChange: (e) => update('quality', e.target.value) },
              h('option', { value: '1080' }, t('quality1080')),
              h('option', { value: '720' }, t('quality720')),
              h('option', { value: 'best' }, t('qualityBest')),
              h('option', { value: 'audio' }, t('qualityAudio')))),
          h('label', { className: 'vw-field' },
            h('span', { className: 'vw-fieldLabel' }, t('fieldCookies')),
            h('select', { className: 'vw-select', value: options.cookiesBrowser, disabled, onChange: (e) => update('cookiesBrowser', e.target.value) },
              h('option', { value: '' }, t('optCookiesNone')),
              h('option', { value: 'edge' }, t('optCookiesEdge')),
              h('option', { value: 'chrome' }, t('optCookiesChrome')))),
          h('label', { className: 'vw-field' },
            h('span', { className: 'vw-fieldLabel' }, t('fieldLang')),
            h('select', { className: 'vw-select', value: options.lang, disabled, onChange: (e) => update('lang', e.target.value) },
              h('option', { value: 'auto' }, t('langAuto')),
              h('option', { value: 'zh' }, t('langZh')),
              h('option', { value: 'en' }, t('langEn')))),
          h('label', { className: 'vw-field' },
            h('span', { className: 'vw-fieldLabel' }, t('fieldEvery')),
            h('select', { className: 'vw-select', value: String(options.every), disabled, onChange: (e) => update('every', Number(e.target.value)) },
              everyValues.map((value) => h('option', { key: value, value: String(value) }, t('optEvery', { n: value })))))),
        h('div', { className: 'vw-checkGrid' },
          h('label', { className: 'vw-checkRow' },
            h('input', { type: 'checkbox', className: 'vw-check', checked: options.forceWhisper, disabled, onChange: (e) => update('forceWhisper', e.target.checked) }),
            h('span', null, t('fieldForceWhisper'))),
          h('label', { className: 'vw-checkRow' },
            h('input', { type: 'checkbox', className: 'vw-check', checked: options.useAi, disabled, onChange: (e) => update('useAi', e.target.checked) }),
            h('span', null, t('fieldUseAi')))),
        h(AiSettings, { ai, disabled, onSaved: onAiSaved }),
        h('div', { className: 'vw-optHints' },
          h('span', null, t('optHintCookies')),
          h('span', null, t('optHintWhisper')),
          h('span', null, t('optHintEvery')),
          h('span', null, t('optHintAi'))));
    }

    function ActionCard({ variant, icon, title, desc, buttonLabel, footnote, loading, disabled, onClick }) {
      const t = useT();
      const isLearn = variant === 'learn';
      return h('div', { className: 'vw-actionCard' + (isLearn ? ' is-learn' : '') },
        h('div', { className: 'vw-actionHead' },
          h('span', { className: 'vw-actionIcon' }, h(Icon, { name: icon, size: 20 })),
          h('div', { className: 'vw-actionTitles' },
            h('div', { className: 'vw-actionTitle' }, title),
            h('div', { className: 'vw-actionDesc' }, desc))),
        h('div', { className: 'vw-actionFoot' },
          h('button', {
            type: 'button',
            className: 'vw-btn ' + (isLearn ? 'vw-btn-primary' : 'vw-btn-secondary') + ' vw-actionBtn',
            onClick, disabled: disabled || loading,
          }, loading ? h(Spinner, { small: true }) : null, loading ? t('starting') : buttonLabel),
          footnote ? h('span', { className: 'vw-actionNote' }, footnote) : null));
    }

    function JobCard({ job, onCancel }) {
      const t = useT();
      const [now, setNow] = useState(Date.now());
      useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
      }, []);
      const start = new Date(job.startedAt || job.createdAt).getTime();
      const elapsed = Math.max(0, Math.floor((now - start) / 1000));
      const percent = typeof job.percent === 'number' ? Math.min(100, Math.max(0, job.percent)) : null;
      const typeLabel = job.action === 'learn' ? t('jobLearn') : t('jobDownload');
      const title = job.title || t('jobParsing');
      const stageKey = 'stage_' + job.stage;
      const stageText = t(stageKey);
      const stageLabel = stageText === stageKey ? (job.stageLabel || job.stage) : stageText;
      const lastLog = job.logs && job.logs.length > 0 ? job.logs[job.logs.length - 1] : '';
      return h('section', { className: 'vw-card vw-jobCard', 'aria-busy': 'true' },
        h('div', { className: 'vw-jobTop' },
          h('span', { className: 'vw-jobIcon' }, h(Spinner)),
          h('div', { className: 'vw-jobInfo' },
            h('div', { className: 'vw-jobTitle', title }, title),
            h('div', { className: 'vw-jobStage' }, typeLabel + ' · ' + stageLabel)),
          percent !== null ? h('div', { className: 'vw-jobPct' }, Math.round(percent) + '%') : null,
          h('button', { type: 'button', className: 'vw-btn vw-btn-ghost vw-btn-sm', onClick: onCancel }, t('cancel'))),
        h('div', { className: 'vw-progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(percent || 0) },
          h('div', { className: 'vw-progressBar', style: { width: (percent !== null ? percent : 2) + '%' } })),
        h('div', { className: 'vw-jobMsg', role: 'status', 'aria-live': 'polite' }, job.message || t('working')),
        h('div', { className: 'vw-jobFoot' },
          h('span', { className: 'vw-jobElapsed' }, t('jobElapsed', { time: formatClock(elapsed) })),
          lastLog ? h('span', { className: 'vw-jobLog', title: (job.logs || []).slice(-3).join('\n') }, lastLog) : null));
    }

    function Section({ title, hint, children, className }) {
      return h('section', { className: 'vw-section' + (className ? ' ' + className : '') },
        (title || hint) ? h('div', { className: 'vw-sectionHead' },
          title ? h('h3', { className: 'vw-sectionTitle' }, title) : null,
          hint ? h('p', { className: 'vw-sectionHint' }, hint) : null) : null,
        h('div', { className: 'vw-sectionBody' }, children));
    }

    function RichText({ text }) {
      const lines = String(text || '').split(/\r?\n/);
      const out = [];
      let list = [];
      const inline = (value, keyPrefix) => String(value).split(/(\*\*[^*]+\*\*)/g).map((part, i) => (
        part.length > 4 && part.startsWith('**') && part.endsWith('**')
          ? h('strong', { key: keyPrefix + i }, part.slice(2, -2))
          : part
      ));
      let code = null;
      const flushList = () => {
        if (list.length === 0) return;
        out.push(h('ul', { key: 'ul-' + out.length, className: 'vw-richList' }, list.map((item, i) => h('li', { key: i, className: 'vw-richItem' }, inline(item, 'li' + i)))));
        list = [];
      };
      const flushCode = () => {
        if (code === null) return;
        out.push(h('pre', { key: 'pre-' + out.length, className: 'vw-richCode' }, h('code', null, code.join('\n'))));
        code = null;
      };
      lines.forEach((raw, index) => {
        const trimmed = raw.trim();
        if (/^```/.test(trimmed)) {
          if (code === null) { flushList(); code = []; } else { flushCode(); }
          return;
        }
        if (code !== null) { code.push(raw); return; }
        const line = trimmed;
        if (!line) { flushList(); return; }
        let match;
        if ((match = /^(#{1,4})\s+(.*)$/.exec(line))) {
          flushList();
          const level = match[1].length <= 2 ? 'h4' : 'h5';
          out.push(h(level, { key: 'h-' + index, className: 'vw-richH' + (level === 'h4' ? ' is-top' : '') }, inline(match[2], 'h' + index)));
        } else if ((match = /^[-*•]\s+(.*)$/.exec(line))) {
          list.push(match[1]);
        } else if ((match = /^\d+[.、)]\s+(.*)$/.exec(line))) {
          list.push(match[1]);
        } else if ((match = /^>\s?(.*)$/.exec(line))) {
          flushList();
          out.push(h('blockquote', { key: 'q-' + index, className: 'vw-richQuote' }, inline(match[1], 'q' + index)));
        } else {
          flushList();
          out.push(h('p', { key: 'p-' + index, className: 'vw-richP' }, inline(line, 'p' + index)));
        }
      });
      flushCode();
      flushList();
      return h('div', { className: 'vw-rich' }, out);
    }

    function StyleTab({ result, aiLoading, aiActionError, onRunAi, apiBase }) {
      const t = useT();
      const [showAllSheets, setShowAllSheets] = useState(false);
      const style = result.style || {};
      const structure = style.structure || {};
      const visual = style.visual || {};
      const language = style.language || {};
      const visuals = result.visuals || {};
      const warnings = result.warnings || [];
      const sheets = visuals.sheets || [];
      const shownSheets = showAllSheets ? sheets : sheets.slice(0, 4);
      const tags = style.tags || [];
      const aiErrorText = result.aiError || (aiActionError && aiActionError.id === result.id ? aiActionError.text : '');
      const hasStructure = Boolean(structure.hook) || (structure.outline || []).length > 0 || Boolean(structure.ending) || (structure.chapters || []).length > 0;

      const aiSection = h(Section, { title: t('aiTitle'), className: 'vw-aiSection' },
        result.ai && result.ai.text
          ? h('div', null,
            h('div', { className: 'vw-aiMeta' }, h(Icon, { name: 'sparkles', size: 14 }), t('aiModel', { model: ((result.ai.providerLabel || result.ai.provider || '') + ' / ' + (result.ai.model || '')) })),
            h(RichText, { text: result.ai.text }))
          : h('div', { className: 'vw-aiEmpty' },
            aiErrorText
              ? h('div', { className: 'vw-inlineError vw-aiError', role: 'alert' }, h(Icon, { name: 'alert', size: 16 }), h('span', null, t('aiErrorLine', { title: t('aiFailedTitle'), error: aiErrorText })))
              : h('p', { className: 'vw-aiDesc' }, t('aiEmptyDesc')),
            h('div', { className: 'vw-aiActions' },
              h('button', { type: 'button', className: 'vw-btn vw-btn-primary vw-btn-sm', onClick: onRunAi, disabled: aiLoading },
                aiLoading ? h(Spinner, { small: true }) : h(Icon, { name: 'sparkles', size: 15 }),
                aiLoading ? t('aiWorking') : aiErrorText ? t('aiRetry') : t('aiGenerate')))));

      return h('div', { className: 'vw-tabPanel' },
        h('section', { className: 'vw-card vw-styleHero' },
          h('div', { className: 'vw-styleOverline' }, h(Icon, { name: 'sparkles', size: 14 }), t('styleTitle')),
          h('h3', { className: 'vw-styleHeadline' }, style.headline || t('infoNone')),
          style.summary ? h('p', { className: 'vw-styleSummary' }, style.summary) : null,
          tags.length > 0 ? h('div', { className: 'vw-tagsRow' }, tags.map((tag, index) => h('span', { key: index, className: 'vw-tag' }, tag))) : null,
          warnings.length > 0 ? h('div', { className: 'vw-warnings' },
            h('div', { className: 'vw-warningsTitle' }, h(Icon, { name: 'alert', size: 14 }), t('warningsTitle')),
            h('ul', { className: 'vw-warningList' }, warnings.map((warning, index) => h('li', { key: index, className: 'vw-warningItem' }, warning)))) : null),

        h(Section, { title: t('metricsTitle') },
          h('div', { className: 'vw-metrics' }, (style.metrics || []).map((metric) => h('div', { key: metric.key, className: 'vw-metric' },
            h('div', { className: 'vw-metricLabel' }, metric.label),
            h('div', { className: 'vw-metricValue' }, metric.value || t('infoNone')),
            h('div', { className: 'vw-metricHint' }, metric.hint || ''))))),

        h('div', { className: 'vw-split' },
          h(Section, { title: t('structureTitle'), className: 'vw-splitItem' },
            structure.hook ? h('div', { className: 'vw-block' },
              h('div', { className: 'vw-blockLabel' }, t('hookLabel')),
              h('blockquote', { className: 'vw-quote' }, structure.hook)) : null,
            (structure.outline || []).length > 0 ? h('div', { className: 'vw-block' },
              h('div', { className: 'vw-blockLabel' }, t('outlineLabel')),
              h('ol', { className: 'vw-outline' }, structure.outline.map((item, index) => h('li', { key: index, className: 'vw-outlineItem' },
                h('span', { className: 'vw-outlineTime' }, item.timeLabel),
                h('div', { className: 'vw-outlineBody' },
                  h('div', { className: 'vw-outlineLabel' }, item.label),
                  h('div', { className: 'vw-outlineText' }, item.excerpt)))))) : null,
            structure.ending ? h('div', { className: 'vw-block' },
              h('div', { className: 'vw-blockLabel' }, t('endingLabel')),
              h('blockquote', { className: 'vw-quote' }, structure.ending),
              h('div', { className: 'vw-ctaLine' }, h(Icon, { name: structure.hasCta ? 'check' : 'info', size: 14 }),
                structure.hasCta ? t('ctaYes', { words: (structure.ctaWords || []).join('、') }) : t('ctaNo'))) : null,
            (structure.chapters || []).length > 0 ? h('div', { className: 'vw-block' },
              h('div', { className: 'vw-blockLabel' }, t('chaptersLabel')),
              h('ul', { className: 'vw-chapterList' }, structure.chapters.map((chapter, index) => h('li', { key: index, className: 'vw-chapterItem' },
                h('span', { className: 'vw-chapterTime' }, chapter.timeLabel), h('span', null, chapter.title))))) : null,
            (language.keywords || []).length > 0 ? h('div', { className: 'vw-block' },
              h('div', { className: 'vw-blockLabel' }, t('keywordsLabel')),
              h('div', { className: 'vw-tagsRow' }, language.keywords.map((word, index) => h('span', { key: index, className: 'vw-tag vw-tag-soft' }, word)))) : null,
            !hasStructure
              ? h('p', { className: 'vw-empty' }, t('structureEmpty')) : null),

          h(Section, { title: t('visualTitle'), className: 'vw-splitItem' },
            visual.available ? h('div', null,
              (visual.palette || []).length > 0 ? h('div', { className: 'vw-block' },
                h('div', { className: 'vw-blockLabel' }, t('paletteLabel')),
                h('div', { className: 'vw-palette' }, visual.palette.map((hex, index) => h('div', { key: index, className: 'vw-swatch', title: hex },
                  h('span', { className: 'vw-swatchColor', style: { backgroundColor: hex } }),
                  h('span', { className: 'vw-swatchHex' }, hex))))) : null,
              h('div', { className: 'vw-tagsRow' }, (visual.tags || []).map((tag, index) => h('span', { key: index, className: 'vw-tag vw-tag-soft' }, tag))),
              h('p', { className: 'vw-visualStats' }, t('visualStats', {
                b: Math.round((Number(visual.brightness) || 0) * 100),
                s: Math.round((Number(visual.saturation) || 0) * 100),
                c: Math.round((Number(visual.contrast) || 0) * 100),
                n: visual.sampledFrames || 0,
              }))) : h('p', { className: 'vw-empty' }, t('visualEmpty')),
            h('div', { className: 'vw-block' },
              h('div', { className: 'vw-blockLabel' }, t('pacingLabel')),
              h('div', { className: 'vw-pacingLine' },
                style.pacing && style.pacing.cutRate !== null && style.pacing.cutRate !== undefined
                  ? t('pacingValue', { rate: Number(style.pacing.cutRate).toFixed(1), label: style.pacing.label })
                  : t('pacingUnknown')),
              style.pacing && style.pacing.note ? h('p', { className: 'vw-note' }, style.pacing.note) : null))),

        h(Section, { title: t('sheetsTitle'), hint: sheets.length > 0 ? t('sheetsCount', { n: sheets.length, shown: shownSheets.length, every: visuals.everySeconds || result.options?.every || 3 }) : null },
          shownSheets.length > 0
            ? h('div', null,
              h('div', { className: 'vw-sheetsGrid' }, shownSheets.map((sheet, index) => h('a', {
                key: sheet, className: 'vw-sheetLink', href: fileUrl(sheet), target: '_blank', rel: 'noreferrer', title: t('sheetsOpenHint'),
              }, h('img', { className: 'vw-sheetImg', src: fileUrl(sheet), alt: t('sheetsTitle') + ' #' + (index + 1), loading: 'lazy' })))),
              h('div', { className: 'vw-sheetsFoot' },
                h('p', { className: 'vw-note' }, t('sheetsOpenHint')),
                sheets.length > 4 ? h('button', { type: 'button', className: 'vw-linkBtn', onClick: () => setShowAllSheets((value) => !value) }, showAllSheets ? t('sheetsShowLess') : t('sheetsShowAll', { n: sheets.length })) : null))
            : h('p', { className: 'vw-empty' }, t('sheetsEmpty'))),

        h(Section, { title: t('blueprintTitle') },
          h('div', { className: 'vw-blueprint' }, (style.blueprint || []).map((item, index) => h('div', { key: index, className: 'vw-blueprintItem' },
            h('span', { className: 'vw-blueprintIndex' }, String(index + 1).padStart(2, '0')),
            h('div', { className: 'vw-blueprintBody' },
              h('div', { className: 'vw-blueprintTitle' }, item.title),
              h('div', { className: 'vw-blueprintText' }, item.text))))) ),

        aiSection,

        style.confidenceNote ? h('p', { className: 'vw-confidence' }, h('strong', null, t('confidenceLabel') + '：'), style.confidenceNote) : null);
    }

    function SubtitlesTab({ result, apiBase }) {
      const t = useT();
      const sub = result.subtitles || {};
      const preview = sub.preview || [];
      const base = safeFileBase(result.title);
      const stats = [
        { label: t('subSource'), value: sub.sourceLabel || t('infoNone'), hint: sub.engine ? (sub.engine + (sub.model ? ' · ' + sub.model : '')) : '' },
        { label: t('subLang'), value: sub.langLabel || t('infoNone'), hint: sub.languageDetected || '' },
        { label: t('subSegments'), value: t('subValueCount', { n: sub.segmentCount || 0 }), hint: t('subValueSeconds', { n: sub.averageSegmentSeconds || 0 }) },
        { label: t('subChars'), value: t('subValueChars', { n: sub.charCount || 0, unit: sub.unitLabel || t('unitChar') }), hint: t('subValueAvgChars', { n: sub.avgCharsPerSegment ?? 0, unit: sub.unitLabel || t('unitChar') }) },
        { label: t('subRate'), value: sub.speechRate ? t('subValueRate', { n: sub.speechRate, unit: sub.unitLabel || t('unitChar') }) : t('infoNone'), hint: sub.languageDetected || '' },
      ];
      return h('div', { className: 'vw-tabPanel' },
        h('section', { className: 'vw-card' },
          h('div', { className: 'vw-subGrid' }, stats.map((stat, index) => h('div', { key: index, className: 'vw-subStat' },
            h('div', { className: 'vw-subStatLabel' }, stat.label),
            h('div', { className: 'vw-subStatVal' }, stat.value),
            stat.hint ? h('div', { className: 'vw-subStatHint' }, stat.hint) : null))),
          sub.source !== 'none' ? h('div', { className: 'vw-subActions' },
            sub.fileSrt ? h('a', { className: 'vw-btn vw-btn-primary vw-btn-sm', href: fileUrl(sub.fileSrt, true, base + '.srt'), download: base + '.srt' }, h(Icon, { name: 'subtitle', size: 15 }), t('subDownloadSrt')) : null,
            sub.fileTxt ? h('a', { className: 'vw-btn vw-btn-secondary vw-btn-sm', href: fileUrl(sub.fileTxt, true, base + '-transcript.txt'), download: base + '-transcript.txt' }, h(Icon, { name: 'file', size: 15 }), t('subDownloadTxt')) : null) : null),
        preview.length > 0 ? h(Section, { title: t('subPreview'), hint: sub.previewTruncated ? t('subPreviewNote', { n: sub.segmentCount || 0 }) : null },
          h('div', { className: 'vw-previewList' }, preview.map((segment, index) => h('div', { key: index, className: 'vw-previewRow' },
            h('span', { className: 'vw-previewTime' }, formatTimestamp(segment.start)),
            h('span', { className: 'vw-previewText' }, segment.text)))))
          : h('section', { className: 'vw-card' }, h('p', { className: 'vw-empty' }, t('subEmpty'))));
    }

    function InfoTab({ result, apiBase }) {
      const t = useT();
      const rows = [
        [t('infoTitle'), result.title || t('infoNone')],
        [t('infoUploader'), result.uploader || t('infoNone')],
        [t('infoSite'), result.site || t('infoNone')],
        [t('infoDuration'), result.durationClock || t('infoNone')],
        [t('infoDate'), result.uploadDate || t('infoNone')],
        [t('infoViews'), result.viewCount !== null && result.viewCount !== undefined ? formatCount(result.viewCount) : t('infoNone')],
        [t('infoLikes'), result.likeCount !== null && result.likeCount !== undefined ? formatCount(result.likeCount) : t('infoNone')],
        [t('infoComments'), result.commentCount !== null && result.commentCount !== undefined ? formatCount(result.commentCount) : t('infoNone')],
      ];
      return h('div', { className: 'vw-tabPanel' },
        h(Section, { title: t('tabInfo') },
          h('div', { className: 'vw-infoGrid' }, rows.map((row, index) => h('div', { key: index, className: 'vw-infoItem' },
            h('div', { className: 'vw-infoKey' }, row[0]),
            h('div', { className: 'vw-infoVal' }, row[1]))),
          result.url ? h('div', { className: 'vw-infoUrl' },
            h('span', { className: 'vw-infoKey' }, t('infoUrl')),
            h('a', { className: 'vw-link', href: result.url, target: '_blank', rel: 'noreferrer' }, result.url, h(Icon, { name: 'external', size: 13 }))) : null),
        (result.tags || []).length > 0 ? h(Section, { title: t('infoTags') },
          h('div', { className: 'vw-tagsRow' }, result.tags.map((tag, index) => h('span', { key: index, className: 'vw-tag vw-tag-soft' }, tag)))) : null,
        (result.chapters || []).length > 0 ? h(Section, { title: t('infoChapters') },
          h('ul', { className: 'vw-chapterList' }, result.chapters.map((chapter, index) => h('li', { key: index, className: 'vw-chapterItem' },
            h('span', { className: 'vw-chapterTime' }, formatTimestamp(chapter.start)), h('span', null, chapter.title))))) : null,
        result.description ? h(Section, { title: t('infoDescription') },
          h('div', { className: 'vw-descBox' }, result.description)) : null));
    }

    function FileRow({ result, file, apiBase, index }) {
      const t = useT();
      const name = downloadNameFor(result, file);
      const isImage = ['sheet'].includes(file.kind);
      return h('div', { className: 'vw-fileRow' },
        h('span', { className: 'vw-fileIcon' }, h(Icon, { name: file.kind === 'media' ? (file.relPath.endsWith('.mp3') ? 'audio' : 'film') : file.kind === 'sheet' ? 'subtitle' : 'file', size: 18 })),
        h('div', { className: 'vw-fileInfo' },
          h('div', { className: 'vw-fileLabel' }, fileDisplayLabel(file, t, index)),
          h('div', { className: 'vw-filePath', title: file.relPath }, file.relPath)),
        h('div', { className: 'vw-fileSize' }, formatBytes(file.sizeBytes)),
        h('div', { className: 'vw-fileActions' },
          isImage ? h('a', { className: 'vw-btn vw-btn-ghost vw-btn-sm', href: fileUrl(file.relPath), target: '_blank', rel: 'noreferrer' }, t('open')) : null,
          h('a', { className: 'vw-btn vw-btn-secondary vw-btn-sm', href: fileUrl(file.relPath, true, name), download: name }, h(Icon, { name: 'download', size: 14 }), t('download'))));
    }

    function FilesTab({ result, apiBase }) {
      const t = useT();
      const files = result.files || [];
      return h('div', { className: 'vw-tabPanel' },
        h(Section, { title: t('filesDirLabel'), hint: t('filesHint') },
          h('div', { className: 'vw-codeBox' }, result.dir || t('infoNone')),
          files.length > 0
            ? h('div', { className: 'vw-fileList' }, files.map((file, index) => h(FileRow, { key: index, result, file, apiBase, index })))
            : h('p', { className: 'vw-empty' }, t('filesEmpty'))));
    }

    function DownloadResult({ result, apiBase, onReveal }) {
      const t = useT();
      const media = result.media || {};
      const video = result.video || {};
      const base = safeFileBase(result.title);
      const mediaName = media.name || 'media';
      const mediaDownloadName = base + (extOf(mediaName) || extOf(media.relPath || '')) ;
      const infoRows = [
        [t('downloadMediaName'), mediaName],
        [t('downloadMediaSize'), media.sizeBytes ? formatBytes(media.sizeBytes) : t('infoNone')],
        [t('downloadMediaRes'), video.width && video.height ? video.width + '×' + video.height + (video.fps ? ' · ' + video.fps + 'fps' : '') : t('infoNone')],
        [t('downloadMediaCodec'), [video.codec, video.audioCodec].filter(Boolean).join(' / ') || t('infoNone')],
        [t('downloadMediaDuration'), result.durationClock || (video.duration ? formatClock(video.duration) : t('infoNone'))],
      ];
      return h('div', { className: 'vw-tabPanel' },
        h('section', { className: 'vw-card vw-downloadDone' },
          h('div', { className: 'vw-downloadHero' },
            h('span', { className: 'vw-downloadIcon' }, h(Icon, { name: media.kind === 'audio' ? 'audio' : 'film', size: 26 })),
            h('div', { className: 'vw-downloadText' },
              h('h3', { className: 'vw-sectionTitle' }, t('downloadDoneTitle')),
              h('p', { className: 'vw-sectionHint' }, t('downloadDoneDesc', { quality: qualityLongText(result.options?.quality, t) })))),
          h('div', { className: 'vw-infoGrid' }, infoRows.map((row, index) => h('div', { key: index, className: 'vw-infoItem' },
            h('div', { className: 'vw-infoKey' }, row[0]), h('div', { className: 'vw-infoVal' }, row[1])))),
          h('div', { className: 'vw-subActions' },
            h('a', { className: 'vw-btn vw-btn-primary vw-btn-sm', href: fileUrl(media.relPath, true, mediaDownloadName), download: mediaDownloadName }, h(Icon, { name: 'download', size: 15 }), t('downloadPrimaryBtn')),
            h('button', { type: 'button', className: 'vw-btn vw-btn-secondary vw-btn-sm', onClick: onReveal }, h(Icon, { name: 'folder', size: 15 }), t('downloadOpenFolder')))),
        h(FilesTab, { result, apiBase }));
    }

    function ResultHeader({ result, apiBase, onReveal }) {
      const t = useT();
      const isLearn = result.type === 'learn';
      const meta = [result.uploader, result.durationClock, result.site, result.uploadDate].filter(Boolean);
      const reportPath = result.reportRel || (result.relDir ? result.relDir + '/report.md' : '');
      return h('div', { className: 'vw-resultHead' },
        h('div', { className: 'vw-resultTitleRow' },
          h('div', { className: 'vw-resultTitleWrap' },
            h('span', { className: 'vw-siteBadge' }, isLearn ? t('resultLearnBadge') : t('resultDownloadBadge')),
            h('h2', { className: 'vw-resultTitle' }, result.title || t('untitled'))),
          h('div', { className: 'vw-resultActions' },
            isLearn && reportPath ? h('a', { className: 'vw-btn vw-btn-secondary vw-btn-sm', href: fileUrl(reportPath, true, safeFileBase(result.title) + '-report.md'), download: safeFileBase(result.title) + '-report.md' }, h(Icon, { name: 'download', size: 14 }), t('downloadReport')) : null,
            h('button', { type: 'button', className: 'vw-btn vw-btn-secondary vw-btn-sm', onClick: onReveal }, h(Icon, { name: 'folder', size: 14 }), t('openFolder')))),
        h('div', { className: 'vw-resultMeta' },
          meta.map((item, index) => h('span', { key: index, className: 'vw-metaItem' }, item)),
          result.url ? h('a', { className: 'vw-resultMetaLink', href: result.url, target: '_blank', rel: 'noreferrer' }, t('openOrigin'), h(Icon, { name: 'external', size: 12 })) : null));
    }

    function ResultView({ result, tab, setTab, aiLoading, aiActionError, onRunAi, onReveal, apiBase, resultRef }) {
      const t = useT();
      if (!result) return null;
      if (result.type === 'download') {
        return h('section', { className: 'vw-result', ref: resultRef },
          h(ResultHeader, { result, apiBase, onReveal }),
          h(DownloadResult, { result, apiBase, onReveal }));
      }
      const tabs = [
        ['style', t('tabStyle')],
        ['subtitles', t('tabSubtitles')],
        ['info', t('tabInfo')],
        ['files', t('tabFiles')],
      ];
      const onTabKeyDown = (event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const currentIndex = tabs.findIndex(([key]) => key === tab);
        const step = event.key === 'ArrowRight' ? 1 : tabs.length - 1;
        const nextKey = tabs[(currentIndex + step) % tabs.length][0];
        setTab(nextKey);
        const nextButton = document.getElementById('vw-tab-' + nextKey);
        if (nextButton && nextButton.focus) nextButton.focus();
      };
      return h('section', { className: 'vw-result', ref: resultRef },
        h(ResultHeader, { result, apiBase, onReveal }),
        h('div', { className: 'vw-tabs', role: 'tablist' }, tabs.map(([key, label]) => h('button', {
          key, id: 'vw-tab-' + key, type: 'button', role: 'tab', 'aria-selected': tab === key, 'aria-controls': 'vw-tabpanel',
          tabIndex: tab === key ? 0 : -1,
          className: 'vw-tab' + (tab === key ? ' is-active' : ''), onClick: () => setTab(key), onKeyDown: onTabKeyDown,
        }, label))),
        h('div', { id: 'vw-tabpanel', role: 'tabpanel', 'aria-labelledby': 'vw-tab-' + tab, tabIndex: 0 },
          tab === 'style' ? h(StyleTab, { result, aiLoading, aiActionError, onRunAi, apiBase }) : null,
          tab === 'subtitles' ? h(SubtitlesTab, { result, apiBase }) : null,
          tab === 'info' ? h(InfoTab, { result, apiBase }) : null,
          tab === 'files' ? h(FilesTab, { result, apiBase }) : null));
    }

    function HistoryList({ history, activeId, onOpen }) {
      const t = useT();
      const items = history.slice(0, 15);
      return h('section', { className: 'vw-history' },
        h('div', { className: 'vw-historyHead' },
          h('h3', { className: 'vw-historyTitle' }, t('historyTitle')),
          h('span', { className: 'vw-muted' }, t('historyCount', { n: history.length }))),
        h('div', { className: 'vw-historyList' }, items.map((item) => h('button', {
          key: item.id, type: 'button', className: 'vw-historyRow' + (activeId === item.id ? ' is-active' : ''),
          onClick: () => onOpen(item.id),
        },
          h('span', { className: 'vw-historyIcon' + (item.type === 'learn' ? ' is-learn' : '') }, h(Icon, { name: item.type === 'learn' ? 'sparkles' : 'download', size: 16 })),
          h('span', { className: 'vw-historyInfo' },
            h('span', { className: 'vw-historyName' }, item.title || t('untitled')),
            h('span', { className: 'vw-historyMeta' }, [item.uploader, item.durationClock, item.subtitleSource, formatDate(item.updatedAt || item.createdAt)].filter(Boolean).join(' · '))),
          h(Icon, { name: 'chevronRight', size: 16, className: 'vw-historyChevron' })))),
        history.length > items.length ? h('p', { className: 'vw-note vw-historyNote' }, t('historyMore', { shown: items.length, total: history.length })) : null);
    }

    // ------------------------------------------------------------------ app

    function App() {
      const t = useT();
      const [state, setState] = useState(null);
      const [url, setUrl] = useState('');
      const [probe, setProbe] = useState({ loading: false, info: null, error: '', url: '' });
      const [options, setOptions] = useState({ quality: '1080', every: 3, lang: 'auto', forceWhisper: false, useAi: true, cookiesBrowser: '' });
      const [advancedOpen, setAdvancedOpen] = useState(false);
      const [job, setJob] = useState(null);
      const [result, setResult] = useState(null);
      const [resultLoading, setResultLoading] = useState(false);
      const [banner, setBanner] = useState(null);
      const [tab, setTab] = useState('style');
      const [aiLoading, setAiLoading] = useState(false);
      const [aiActionError, setAiActionError] = useState(null);
      const [starting, setStarting] = useState('');
      const resultRef = useRef(null);
      const probeSeq = useRef(0);
      const loadSeq = useRef(0);
      const currentIdRef = useRef(null);
      const activeJobId = job && (job.status === 'queued' || job.status === 'running') ? job.id : null;
      const busy = Boolean(activeJobId);

      const refreshState = useCallback(async () => {
        try {
          const data = await api('/state');
          setState(data);
          return data;
        } catch (error) {
          return null;
        }
      }, []);

      const handleAiSaved = useCallback((ai) => {
        setState((prev) => (prev ? Object.assign({}, prev, { ai }) : prev));
      }, []);

      const loadResult = useCallback(async (id, opts) => {
        if (!id) return;
        const seq = ++loadSeq.current;
        setResultLoading(true);
        setAiLoading(false);
        setAiActionError(null);
        try {
          const data = await api('/result?id=' + encodeURIComponent(id));
          if (seq !== loadSeq.current) return;
          setResult(data.result);
          setTab('style');
          setAiActionError(null);
          if (opts && opts.scroll) {
            setTimeout(() => { if (resultRef.current && resultRef.current.scrollIntoView) resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
          }
        } catch (error) {
          if (seq !== loadSeq.current) return;
          setBanner({ kind: 'error', text: error.message });
        } finally {
          if (seq === loadSeq.current) setResultLoading(false);
        }
      }, []);

      useEffect(() => {
        currentIdRef.current = result ? result.id : null;
      }, [result]);

      useEffect(() => {
        let cancelled = false;
        api('/state').then((data) => {
          if (cancelled) return;
          setState(data);
          if (data.activeJob) setJob(data.activeJob);
        }).catch((error) => {
          if (!cancelled) setBanner({ kind: 'error', text: error.message });
        });
        return () => { cancelled = true; };
      }, []);

      useEffect(() => {
        if (!activeJobId) return undefined;
        let cancelled = false;
        let timer = null;
        const tick = async () => {
          try {
            const data = await api('/job?id=' + encodeURIComponent(activeJobId));
            if (cancelled) return;
            const next = data.job;
            if (next.status === 'done') {
              setJob(null);
              if (next.resultId) await loadResult(next.resultId);
              await refreshState();
              return;
            }
            if (next.status === 'error') {
              setJob(null);
              setBanner({ kind: 'error', text: next.error || next.message || t('jobFailed') });
              await refreshState();
              return;
            }
            if (next.status === 'cancelled') {
              setJob(null);
              setBanner({ kind: 'info', text: t('jobCancelled') });
              await refreshState();
              return;
            }
            setJob(next);
            timer = setTimeout(tick, 900);
          } catch (error) {
            if (cancelled) return;
            setJob(null);
            setBanner({ kind: 'error', text: error.message });
            await refreshState();
          }
        };
        timer = setTimeout(tick, 400);
        return () => { cancelled = true; if (timer) clearTimeout(timer); };
      }, [activeJobId, loadResult, refreshState, t]);

      const onUrlChange = (value) => {
        probeSeq.current += 1;
        setUrl(value);
        setProbe((prev) => (prev.loading || prev.info || prev.error || prev.url ? { loading: false, info: null, error: '', url: '' } : prev));
      };

      const runProbe = async () => {
        const trimmed = url.trim();
        if (!trimmed) {
          setBanner({ kind: 'error', text: t('needUrl') });
          return;
        }
        if (probe.loading || busy || starting) return;
        const seq = ++probeSeq.current;
        setProbe({ loading: true, info: null, error: '', url: trimmed });
        try {
          const data = await api('/probe', { method: 'POST', body: JSON.stringify({ url: trimmed, cookiesBrowser: options.cookiesBrowser }) });
          if (seq !== probeSeq.current) return;
          setProbe({ loading: false, info: data.info, error: '', url: trimmed });
        } catch (error) {
          if (seq !== probeSeq.current) return;
          setProbe({ loading: false, info: null, error: error.message, url: trimmed });
        }
      };

      const startJob = async (action) => {
        const trimmed = url.trim();
        if (!trimmed) {
          setBanner({ kind: 'error', text: t('needUrl') });
          return;
        }
        if (busy || starting) return;
        setStarting(action);
        setBanner(null);
        setAiLoading(false);
        setAiActionError(null);
        try {
          const payload = { action, url: trimmed, cookiesBrowser: options.cookiesBrowser };
          if (action === 'download') {
            payload.quality = options.quality;
          } else {
            payload.every = Number(options.every);
            payload.lang = options.lang;
            payload.forceWhisper = options.forceWhisper;
            payload.useAi = options.useAi;
          }
          const data = await api('/jobs', { method: 'POST', body: JSON.stringify(payload) });
          loadSeq.current += 1;
          setResultLoading(false);
          setResult(null);
          setTab('style');
          setJob(data.job);
        } catch (error) {
          setBanner({ kind: 'error', text: error.message });
        } finally {
          setStarting('');
        }
      };

      const cancelJob = async () => {
        if (!job) return;
        try {
          await api('/cancel', { method: 'POST', body: JSON.stringify({ id: job.id }) });
        } catch (error) {
          setBanner({ kind: 'error', text: error.message });
        }
      };

      const runAi = async () => {
        if (!result || !result.id || aiLoading) return;
        const targetId = result.id;
        setAiLoading(true);
        setAiActionError(null);
        setBanner(null);
        try {
          const data = await api('/deep-analyze', { method: 'POST', body: JSON.stringify({ id: targetId }) });
          if (currentIdRef.current !== targetId) return;
          setResult(data.result);
          setAiActionError(null);
          await refreshState();
        } catch (error) {
          if (currentIdRef.current === targetId) {
            setAiActionError({ id: targetId, text: error.message });
            setBanner({ kind: 'error', text: error.message });
          }
        } finally {
          if (currentIdRef.current === targetId) setAiLoading(false);
        }
      };

      const reveal = async () => {
        if (!result || !result.id) return;
        try {
          await api('/reveal', { method: 'POST', body: JSON.stringify({ id: result.id }) });
        } catch (error) {
          setBanner({ kind: 'error', text: error.message });
        }
      };

      const history = state && Array.isArray(state.history) ? state.history : [];

      return h('div', { className: 'vw-root' },
        h('div', { className: 'vw-hero' },
          h('div', { className: 'vw-page vw-heroInner' },
            h('div', { className: 'vw-heroRow' },
              h('div', { className: 'vw-heroLeft' },
                h('div', { className: 'vw-mark' }, h(Icon, { name: 'film', size: 22 })),
                h('div', { className: 'vw-heroText' },
                  h('div', { className: 'vw-overline' }, t('overline')),
                  h('h1', { className: 'vw-h1' }, t('title')),
                  h('p', { className: 'vw-sub' }, t('subtitle')))),
              h(ToolchainChips, { toolchain: state ? state.toolchain : null })))),
        h('div', { className: 'vw-page vw-main' },
          banner ? h(Banner, { banner, onClose: () => setBanner(null) }) : null,
          h('section', { className: 'vw-card vw-inputCard' },
            h('div', { className: 'vw-labelRow' },
              h('label', { className: 'vw-label', htmlFor: 'vw-url' }, t('urlLabel')),
              h('span', { className: 'vw-muted' }, t('urlHint'))),
            h('div', { className: 'vw-urlRow' },
              h('div', { className: 'vw-inputWrap' },
                h(Icon, { name: 'link', size: 18 }),
                h('input', {
                  id: 'vw-url', className: 'vw-input', type: 'url', value: url,
                  placeholder: t('urlPlaceholder'),
                  onChange: (e) => onUrlChange(e.target.value),
                  onKeyDown: (e) => { if (e.key === 'Enter') { e.preventDefault(); runProbe(); } },
                  spellCheck: false, autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'off',
                })),
              h('button', { type: 'button', className: 'vw-btn vw-btn-secondary vw-probeBtn', onClick: runProbe, disabled: probe.loading || busy || Boolean(starting) || !url.trim() },
                probe.loading ? h(Spinner, { small: true }) : h(Icon, { name: 'refresh', size: 16 }), t('probe'))),
            probe.loading ? h('div', { className: 'vw-probeLoading' }, h(Spinner, { small: true }), t('probing')) : null,
            probe.error ? h('div', { className: 'vw-inlineError', role: 'alert' }, h(Icon, { name: 'alert', size: 16 }), h('span', null, probe.error)) : null,
            probe.info ? h(ProbeCard, { info: probe.info }) : null,
            h('div', { className: 'vw-advToggleRow' },
              h('button', { type: 'button', className: 'vw-linkBtn', onClick: () => setAdvancedOpen((value) => !value), 'aria-expanded': advancedOpen },
                h(Icon, { name: 'chevron', size: 15, className: 'vw-advChevron' + (advancedOpen ? ' is-open' : '') }), t('advanced')),
              h('span', { className: 'vw-advSummary', title: optionsSummary(options, t) }, optionsSummary(options, t))),
            advancedOpen ? h(OptionsPanel, { options, setOptions, disabled: busy, ai: state && state.ai, onAiSaved: handleAiSaved }) : null,
            h('div', { className: 'vw-actions' },
              h(ActionCard, {
                variant: 'download', icon: 'download', title: t('downloadTitle'), desc: t('downloadDesc'),
                buttonLabel: options.quality === 'audio' ? t('downloadAudioBtn') : t('downloadBtn'),
                footnote: t('downloadFoot', { quality: qualityLabelText(options.quality, t) }),
                loading: starting === 'download', disabled: busy || Boolean(starting) || !url.trim(), onClick: () => startJob('download'),
              }),
              h(ActionCard, {
                variant: 'learn', icon: 'sparkles', title: t('learnTitle'), desc: t('learnDesc'),
                buttonLabel: t('learnBtn'),
                footnote: options.useAi ? t('learnAiOn') : t('learnAiOff'),
                loading: starting === 'learn', disabled: busy || Boolean(starting) || !url.trim(), onClick: () => startJob('learn'),
              }))),
          job ? h(JobCard, { job, onCancel: cancelJob }) : null,
          resultLoading ? h('div', { className: 'vw-loadingCard' }, h(Spinner), t('loadingResult')) : null,
          result ? h(ResultView, { result, tab, setTab, aiLoading, aiActionError, onRunAi: runAi, onReveal: reveal, apiBase: API_BASE, resultRef }) : null,
          history.length > 0 ? h(HistoryList, { history, activeId: result ? result.id : null, onOpen: (id) => loadResult(id, { scroll: true }) }) : null,
          h('footer', { className: 'vw-footer' },
            h('div', { className: 'vw-footerDir' }, t('footer', { dir: state && state.libraryDir ? state.libraryDir : '—' })),
            h('div', { className: 'vw-credit', 'data-watermark': '耳朵Kerber' }, t('credit')))));
    }

    // ------------------------------------------------------------------ styles

    const CSS = `
.vw-root {
  --vw-radius: 16px;
  --vw-radius-sm: 10px;
  height: 100%;
  min-height: 100%;
  overflow-y: auto;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 14px;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}
.vw-root *, .vw-root *::before, .vw-root *::after { box-sizing: border-box; }
.vw-root button, .vw-root input, .vw-root select { font: inherit; color: inherit; }
.vw-root a { color: inherit; }
.vw-page { width: 100%; max-width: 1040px; margin: 0 auto; padding-left: 28px; padding-right: 28px; }
.vw-hero { border-bottom: 1px solid var(--dsw-alias-border-l1); background: radial-gradient(1100px 280px at 6% -30%, color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent), transparent 72%), var(--dsw-alias-bg-base); }
.vw-heroInner { padding-top: 26px; padding-bottom: 22px; }
.vw-heroRow { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px 28px; flex-wrap: wrap; }
.vw-heroLeft { display: flex; align-items: flex-start; gap: 14px; min-width: 250px; flex: 1 1 420px; }
.vw-mark { width: 46px; height: 46px; flex: none; border-radius: 14px; display: grid; place-items: center; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-layer-1)); border: 1px solid var(--dsw-alias-border-l1); }
.vw-heroText { min-width: 0; }
.vw-overline { font-size: 10.5px; font-weight: 700; letter-spacing: 0.14em; color: var(--dsw-alias-label-tertiary); line-height: 1.2; margin-bottom: 6px; }
.vw-h1 { margin: 0; font-size: 26px; line-height: 1.22; font-weight: 650; letter-spacing: -0.02em; }
.vw-sub { margin: 6px 0 0; font-size: 13.5px; color: var(--dsw-alias-label-secondary); max-width: 560px; }
.vw-chips { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; align-content: flex-start; max-width: 470px; padding-top: 2px; }
.vw-chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 78%, transparent); font-size: 11.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; max-width: 230px; overflow: hidden; text-overflow: ellipsis; }
.vw-chip-dot { width: 6px; height: 6px; border-radius: 50%; flex: none; background: var(--dsw-alias-state-idle-primary); }
.vw-chip.is-ok .vw-chip-dot { background: var(--dsw-alias-state-success-primary); }
.vw-chip.is-warn .vw-chip-dot { background: var(--dsw-alias-state-warn-primary); }
.vw-chip.is-warn { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, var(--dsw-alias-border-l1)); }
.vw-chip.is-bad .vw-chip-dot { background: var(--dsw-alias-state-error-primary); }
.vw-chip.is-bad { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, var(--dsw-alias-border-l1)); }
.vw-chipText { overflow: hidden; text-overflow: ellipsis; }
.vw-main { padding-top: 20px; padding-bottom: 56px; display: flex; flex-direction: column; gap: 14px; }
.vw-card { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--vw-radius); padding: 18px; box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); }
.vw-inputCard { padding: 20px; }
.vw-labelRow { display: flex; align-items: baseline; justify-content: space-between; gap: 10px 16px; flex-wrap: wrap; margin-bottom: 9px; }
.vw-label { font-size: 13px; font-weight: 650; color: var(--dsw-alias-label-primary); }
.vw-muted { font-size: 12px; color: var(--dsw-alias-label-tertiary); }
.vw-urlRow { display: flex; gap: 8px; align-items: stretch; }
.vw-inputWrap { flex: 1; min-width: 0; display: flex; align-items: center; gap: 9px; height: 44px; padding: 0 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-tertiary); transition: border-color 0.15s, box-shadow 0.15s; }
.vw-inputWrap:focus-within { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); color: var(--dsw-alias-label-primary); }
.vw-input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: transparent; color: var(--dsw-alias-label-primary); font-size: 14px; padding: 0; }
.vw-input::placeholder { color: var(--dsw-alias-label-tertiary); opacity: 0.85; }
.vw-btn { appearance: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border-radius: 10px; border: 1px solid transparent; padding: 0 14px; height: 36px; font-size: 13px; font-weight: 600; line-height: 1; cursor: pointer; text-decoration: none; white-space: nowrap; transition: background 0.15s, border-color 0.15s, opacity 0.15s, transform 0.05s; }
.vw-btn:active { transform: translateY(0.5px); }
.vw-btn:disabled { opacity: 0.48; cursor: not-allowed; }
.vw-btn-primary { background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); border-color: var(--dsw-alias-brand-primary); }
.vw-btn-primary:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 86%, var(--dsw-alias-bg-layer-1)); }
.vw-btn-secondary { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }
.vw-btn-secondary:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 72%, var(--dsw-alias-brand-primary) 8%); border-color: var(--dsw-alias-border-l2); }
.vw-btn-ghost { background: transparent; color: var(--dsw-alias-label-secondary); border-color: transparent; }
.vw-btn-ghost:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.vw-btn-sm { height: 31px; padding: 0 11px; font-size: 12.5px; border-radius: 9px; }
.vw-probeBtn { height: 44px; padding: 0 16px; border-radius: 12px; flex: none; }
.vw-iconBtn { appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-tertiary); width: 28px; height: 28px; border-radius: 8px; display: inline-grid; place-items: center; cursor: pointer; flex: none; }
.vw-iconBtn:hover { background: color-mix(in srgb, currentColor 10%, transparent); color: var(--dsw-alias-label-primary); }
.vw-spinner { width: 16px; height: 16px; border-radius: 50%; display: inline-block; flex: none; border: 2px solid color-mix(in srgb, currentColor 22%, transparent); border-top-color: currentColor; animation: vw-spin 0.8s linear infinite; vertical-align: middle; }
.vw-spinner-sm { width: 13px; height: 13px; border-width: 1.8px; }
@keyframes vw-spin { to { transform: rotate(360deg); } }
.vw-root button:focus-visible, .vw-root a:focus-visible, .vw-root input:focus-visible, .vw-root select:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.vw-root .vw-input:focus-visible { outline: none; }
.vw-banner { display: flex; align-items: flex-start; gap: 10px; padding: 11px 12px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); font-size: 13px; }
.vw-banner.is-error { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 38%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--dsw-alias-bg-layer-1)); }
.vw-banner.is-info { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, var(--dsw-alias-border-l1)); }
.vw-banner.is-success { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 36%, var(--dsw-alias-border-l1)); }
.vw-bannerIcon { flex: none; margin-top: 1px; color: var(--dsw-alias-label-secondary); display: inline-flex; }
.vw-banner.is-error .vw-bannerIcon { color: var(--dsw-alias-state-error-primary); }
.vw-bannerText { flex: 1; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.vw-probeLoading { display: flex; align-items: center; gap: 8px; margin-top: 10px; font-size: 12.5px; color: var(--dsw-alias-label-secondary); }
.vw-inlineError { display: flex; align-items: flex-start; gap: 8px; margin-top: 10px; padding: 9px 11px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 34%, var(--dsw-alias-border-l1)); color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); font-size: 12.5px; white-space: pre-wrap; overflow-wrap: anywhere; }
.vw-inlineError > svg { flex: none; margin-top: 2px; color: var(--dsw-alias-state-error-primary); }
.vw-inlineError > span { min-width: 0; }
.vw-probeCard { margin-top: 12px; padding: 13px 14px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); }
.vw-probeTop { display: flex; align-items: flex-start; gap: 9px; }
.vw-siteBadge { display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border-radius: 6px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 650; letter-spacing: 0.02em; flex: none; text-transform: uppercase; white-space: nowrap; }
.vw-probeTitle { font-size: 14.5px; font-weight: 650; line-height: 1.4; min-width: 0; overflow-wrap: anywhere; }
.vw-probeMeta { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 6px; font-size: 12.5px; color: var(--dsw-alias-label-secondary); }
.vw-probeStats { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 9px; }
.vw-statPill { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 8px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11.5px; white-space: nowrap; }
.vw-statPill.is-ok { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 13%, transparent); }
.vw-statPill.is-warn { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent); }
.vw-statPill.is-info { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
.vw-probeDesc { margin: 10px 0 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; white-space: pre-wrap; overflow-wrap: anywhere; }
.vw-advToggleRow { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; margin-top: 13px; padding-top: 12px; border-top: 1px dashed var(--dsw-alias-border-l1); }
.vw-linkBtn { appearance: none; border: 0; padding: 0; background: transparent; display: inline-flex; align-items: center; gap: 3px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; font-weight: 600; cursor: pointer; }
.vw-linkBtn:hover { color: var(--dsw-alias-label-primary); }
.vw-advChevron { transition: transform 0.15s; }
.vw-advChevron.is-open { transform: rotate(180deg); }
.vw-advSummary { font-size: 12px; color: var(--dsw-alias-label-tertiary); flex: 1 1 260px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vw-options { margin-top: 12px; padding: 14px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 55%, transparent); }
.vw-optionsGrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 11px 14px; }
.vw-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.vw-fieldLabel { font-size: 11.5px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.vw-select { appearance: auto; height: 34px; padding: 0 9px; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 12.5px; min-width: 0; width: 100%; }
.vw-checkGrid { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
.vw-checkRow { display: flex; align-items: flex-start; gap: 8px; font-size: 12.5px; color: var(--dsw-alias-label-primary); cursor: pointer; }
.vw-check { width: 15px; height: 15px; margin: 2px 0 0; accent-color: var(--dsw-alias-brand-primary); flex: none; }
.vw-optHints { display: flex; flex-direction: column; gap: 3px; margin-top: 10px; padding-top: 9px; border-top: 1px dashed var(--dsw-alias-border-l1); font-size: 11.5px; color: var(--dsw-alias-label-tertiary); }
.vw-aiSettings { margin-top: 12px; padding-top: 10px; border-top: 1px dashed var(--dsw-alias-border-l1); }
.vw-aiSettingsHead { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.vw-aiSettingsInfo { min-width: 0; }
.vw-aiSettingsSummary { margin-top: 3px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.vw-aiForm { margin-top: 10px; display: flex; flex-direction: column; gap: 10px; }
.vw-aiHint { margin: 0; font-size: 12px; color: var(--dsw-alias-label-secondary); line-height: 1.55; }
.vw-aiHints { display: flex; flex-direction: column; gap: 3px; font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-label-tertiary); }
.vw-aiActions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.vw-aiNotice { font-size: 12px; color: var(--dsw-alias-label-primary); }
.vw-textInput { height: 34px; width: 100%; min-width: 0; padding: 0 10px; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 12.5px; outline: none; }
.vw-textInput::placeholder { color: var(--dsw-alias-label-tertiary); opacity: 0.85; }
.vw-textInput:focus { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }
.vw-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 14px; }
.vw-actionCard { display: flex; flex-direction: column; justify-content: space-between; gap: 14px; padding: 15px; border-radius: 14px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); min-width: 0; }
.vw-actionCard.is-learn { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, var(--dsw-alias-border-l1)); background: linear-gradient(160deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1)); }
.vw-actionHead { display: flex; align-items: flex-start; gap: 11px; min-width: 0; }
.vw-actionIcon { width: 36px; height: 36px; border-radius: 11px; display: grid; place-items: center; flex: none; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l1); }
.vw-actionCard.is-learn .vw-actionIcon { background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); border-color: transparent; }
.vw-actionTitles { min-width: 0; }
.vw-actionTitle { font-size: 14.5px; font-weight: 650; line-height: 1.3; }
.vw-actionDesc { margin-top: 4px; font-size: 12.5px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.vw-actionFoot { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.vw-actionBtn { flex: 1 1 auto; min-width: 120px; height: 38px; }
.vw-actionNote { font-size: 11.5px; color: var(--dsw-alias-label-tertiary); flex: 1 1 150px; min-width: 0; }
.vw-jobCard { display: flex; flex-direction: column; gap: 10px; }
.vw-jobTop { display: flex; align-items: center; gap: 10px; }
.vw-jobIcon { color: var(--dsw-alias-brand-primary); display: inline-flex; flex: none; }
.vw-jobInfo { flex: 1; min-width: 0; }
.vw-jobTitle { font-size: 13.5px; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vw-jobStage { font-size: 12px; color: var(--dsw-alias-label-secondary); margin-top: 1px; }
.vw-jobPct { font-variant-numeric: tabular-nums; font-size: 13px; font-weight: 650; color: var(--dsw-alias-label-primary); flex: none; }
.vw-progress { height: 7px; border-radius: 999px; overflow: hidden; background: var(--dsw-alias-bg-layer-2); }
.vw-progressBar { height: 100%; min-width: 4px; border-radius: inherit; background: var(--dsw-alias-brand-primary); transition: width 0.35s ease; }
.vw-jobMsg { font-size: 12.5px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.vw-jobFoot { display: flex; align-items: baseline; justify-content: space-between; gap: 10px 16px; flex-wrap: wrap; font-size: 11.5px; color: var(--dsw-alias-label-tertiary); }
.vw-jobLog { min-width: 0; flex: 1 1 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; opacity: 0.85; }
.vw-loadingCard { display: flex; align-items: center; justify-content: center; gap: 9px; padding: 22px; border-radius: var(--vw-radius); border: 1px dashed var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); font-size: 13px; }
.vw-result { display: flex; flex-direction: column; gap: 12px; }
.vw-resultHead { display: flex; flex-direction: column; gap: 9px; padding: 4px 2px 0; }
.vw-resultTitleRow { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px 16px; flex-wrap: wrap; }
.vw-resultTitleWrap { display: flex; align-items: flex-start; gap: 9px; min-width: 0; flex: 1 1 320px; }
.vw-resultTitle { margin: 0; font-size: 20px; line-height: 1.32; font-weight: 650; letter-spacing: -0.015em; overflow-wrap: anywhere; }
.vw-resultActions { display: flex; flex-wrap: wrap; gap: 7px; flex: none; }
.vw-resultMeta { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); }
.vw-metaItem + .vw-metaItem::before { content: '·'; margin: 0 8px; color: var(--dsw-alias-label-tertiary); }
.vw-resultMetaLink { display: inline-flex; align-items: center; gap: 4px; margin-left: 10px; color: var(--dsw-alias-label-secondary); text-decoration: none; font-size: 12px; border-bottom: 1px solid color-mix(in srgb, currentColor 30%, transparent); }
.vw-resultMetaLink:hover { color: var(--dsw-alias-label-primary); }
.vw-tabs { display: flex; gap: 4px; flex-wrap: wrap; padding: 4px; border-radius: 12px; background: var(--dsw-alias-bg-layer-2); align-self: flex-start; }
.vw-tab { appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); height: 31px; padding: 0 13px; border-radius: 9px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
.vw-tab:hover { color: var(--dsw-alias-label-primary); }
.vw-tab.is-active { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); }
.vw-tabPanel { display: flex; flex-direction: column; gap: 12px; }
.vw-section { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--vw-radius); padding: 16px 18px 18px; min-width: 0; }
.vw-sectionHead { margin-bottom: 11px; }
.vw-sectionTitle { margin: 0; font-size: 14.5px; font-weight: 650; line-height: 1.35; letter-spacing: -0.005em; }
.vw-sectionHint { margin: 4px 0 0; font-size: 12px; color: var(--dsw-alias-label-secondary); line-height: 1.5; }
.vw-sectionBody { min-width: 0; }
.vw-styleHero { padding: 20px; background: linear-gradient(160deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 55%); }
.vw-styleOverline { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 650; color: var(--dsw-alias-label-secondary); margin-bottom: 7px; }
.vw-styleHeadline { margin: 0; font-size: 23px; line-height: 1.35; font-weight: 650; letter-spacing: -0.015em; overflow-wrap: anywhere; }
.vw-styleSummary { margin: 9px 0 0; font-size: 13.5px; line-height: 1.7; color: var(--dsw-alias-label-secondary); max-width: 840px; overflow-wrap: anywhere; }
.vw-tagsRow { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 11px; }
.vw-tag { display: inline-flex; align-items: center; min-height: 25px; padding: 3px 9px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); font-size: 11.5px; font-weight: 600; color: var(--dsw-alias-label-primary); line-height: 1.35; }
.vw-tag-soft { background: transparent; font-weight: 500; color: var(--dsw-alias-label-secondary); }
.vw-warnings { margin-top: 13px; padding: 10px 12px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 32%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, transparent); }
.vw-warningsTitle { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 650; color: var(--dsw-alias-label-primary); }
.vw-warningsTitle svg { color: var(--dsw-alias-state-warn-primary); }
.vw-warningList { margin: 6px 0 0; padding-left: 18px; display: flex; flex-direction: column; gap: 3px; }
.vw-warningItem { font-size: 12px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.vw-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 9px; }
.vw-metric { padding: 11px 12px; border-radius: 11px; background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1); min-width: 0; }
.vw-metricLabel { font-size: 11px; font-weight: 600; color: var(--dsw-alias-label-tertiary); letter-spacing: 0.03em; }
.vw-metricValue { margin-top: 3px; font-size: 14px; font-weight: 650; line-height: 1.35; overflow-wrap: anywhere; }
.vw-metricHint { margin-top: 4px; font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.vw-split { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr); gap: 12px; align-items: start; }
.vw-splitItem { min-width: 0; }
.vw-block + .vw-block { margin-top: 14px; }
.vw-blockLabel { font-size: 11.5px; font-weight: 650; color: var(--dsw-alias-label-tertiary); margin-bottom: 6px; letter-spacing: 0.02em; }
.vw-quote { margin: 0; padding: 9px 12px; border-left: 3px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent); border-radius: 0 9px 9px 0; background: var(--dsw-alias-bg-base); font-size: 12.5px; line-height: 1.65; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.vw-outline { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.vw-outlineItem { display: flex; align-items: flex-start; gap: 10px; position: relative; padding-left: 2px; }
.vw-outlineTime { flex: none; min-width: 42px; height: 22px; padding: 0 6px; border-radius: 6px; background: var(--dsw-alias-bg-layer-2); display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 650; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-secondary); }
.vw-outlineBody { min-width: 0; }
.vw-outlineLabel { font-size: 11.5px; font-weight: 650; color: var(--dsw-alias-label-primary); }
.vw-outlineText { margin-top: 2px; font-size: 12.5px; line-height: 1.6; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.vw-ctaLine { display: flex; align-items: flex-start; gap: 6px; margin-top: 7px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.vw-ctaLine svg { flex: none; margin-top: 3px; }
.vw-chapterList { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.vw-chapterItem { display: flex; align-items: baseline; gap: 8px; font-size: 12.5px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.vw-chapterTime { flex: none; min-width: 38px; font-size: 11px; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-tertiary); }
.vw-palette { display: flex; flex-wrap: wrap; gap: 7px; }
.vw-swatch { display: inline-flex; align-items: center; gap: 5px; padding: 3px 7px 3px 3px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); }
.vw-swatchColor { width: 20px; height: 20px; border-radius: 5px; border: 1px solid color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent); display: inline-block; }
.vw-swatchHex { font-size: 10.5px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; color: var(--dsw-alias-label-secondary); }
.vw-visualStats { margin: 9px 0 0; font-size: 11.5px; color: var(--dsw-alias-label-tertiary); }
.vw-pacingLine { font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.vw-note { margin: 6px 0 0; font-size: 11.5px; line-height: 1.5; color: var(--dsw-alias-label-tertiary); }
.vw-sheetsFoot { display: flex; align-items: center; justify-content: space-between; gap: 6px 14px; flex-wrap: wrap; margin-top: 7px; }
.vw-sheetsFoot .vw-note { margin: 0; }
.vw-empty { margin: 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); line-height: 1.6; overflow-wrap: anywhere; }
.vw-sheetsGrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
.vw-sheetLink { display: block; border-radius: 11px; overflow: hidden; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); line-height: 0; transition: border-color 0.15s, transform 0.15s; }
.vw-sheetLink:hover { border-color: var(--dsw-alias-border-l2); transform: translateY(-1px); }
.vw-sheetImg { width: 100%; height: auto; display: block; aspect-ratio: 16 / 9; object-fit: cover; background: var(--dsw-alias-bg-layer-2); }
.vw-blueprint { display: flex; flex-direction: column; gap: 11px; }
.vw-blueprintItem { display: flex; align-items: flex-start; gap: 10px; padding-bottom: 11px; border-bottom: 1px dashed var(--dsw-alias-border-l1); }
.vw-blueprintItem:last-child { padding-bottom: 0; border-bottom: 0; }
.vw-blueprintIndex { flex: none; width: 25px; height: 25px; border-radius: 8px; display: inline-grid; place-items: center; background: var(--dsw-alias-bg-layer-2); font-size: 10.5px; font-weight: 700; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.vw-blueprintBody { min-width: 0; }
.vw-blueprintTitle { font-size: 13px; font-weight: 650; }
.vw-blueprintText { margin-top: 2px; font-size: 12.5px; line-height: 1.65; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.vw-aiSection { background: linear-gradient(155deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 4%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 50%); }
.vw-aiMeta { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--dsw-alias-label-tertiary); margin-bottom: 8px; }
.vw-aiEmpty { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
.vw-aiDesc { margin: 0; font-size: 12.5px; line-height: 1.65; color: var(--dsw-alias-label-secondary); max-width: 720px; }
.vw-aiError { margin-top: 0; width: 100%; }
.vw-aiActions { display: flex; flex-wrap: wrap; gap: 8px; }
.vw-rich { font-size: 13px; line-height: 1.75; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.vw-richH { margin: 16px 0 5px; font-size: 13.5px; font-weight: 650; line-height: 1.45; color: var(--dsw-alias-label-primary); }
.vw-richH.is-top:first-child { margin-top: 0; }
.vw-richH:first-child { margin-top: 0; }
h5.vw-richH { font-size: 12.5px; color: var(--dsw-alias-label-secondary); margin-top: 12px; }
.vw-richP { margin: 0 0 8px; }
.vw-richList { margin: 0 0 9px; padding-left: 19px; display: flex; flex-direction: column; gap: 4px; }
.vw-richItem { padding-left: 1px; }
.vw-richQuote { margin: 0 0 9px; padding: 7px 11px; border-left: 3px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); border-radius: 0 8px 8px 0; }
.vw-richCode { margin: 0 0 10px; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-primary); overflow-x: auto; white-space: pre-wrap; overflow-wrap: anywhere; }
.vw-richCode code { font: inherit; }
.vw-rich strong { color: var(--dsw-alias-label-primary); font-weight: 650; }
.vw-confidence { margin: 2px 2px 0; font-size: 11.5px; line-height: 1.6; color: var(--dsw-alias-label-tertiary); }
.vw-confidence strong { color: var(--dsw-alias-label-secondary); font-weight: 600; }
.vw-subGrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 9px; }
.vw-subStat { padding: 11px 12px; border-radius: 11px; background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1); min-width: 0; }
.vw-subStatLabel { font-size: 11px; font-weight: 600; color: var(--dsw-alias-label-tertiary); }
.vw-subStatVal { margin-top: 3px; font-size: 13.5px; font-weight: 650; line-height: 1.35; overflow-wrap: anywhere; }
.vw-subStatHint { margin-top: 3px; font-size: 11px; color: var(--dsw-alias-label-secondary); line-height: 1.4; overflow-wrap: anywhere; }
.vw-subActions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 13px; }
.vw-previewList { display: flex; flex-direction: column; gap: 1px; max-height: 460px; overflow-y: auto; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); }
.vw-previewRow { display: flex; align-items: flex-start; gap: 11px; padding: 8px 11px; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 12.5px; line-height: 1.6; }
.vw-previewRow:last-child { border-bottom: 0; }
.vw-previewTime { flex: none; min-width: 42px; font-size: 11px; font-weight: 650; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; padding-top: 1px; }
.vw-previewText { min-width: 0; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.vw-infoGrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px 18px; }
.vw-infoItem { min-width: 0; }
.vw-infoKey { font-size: 11px; font-weight: 600; color: var(--dsw-alias-label-tertiary); }
.vw-infoVal { margin-top: 2px; font-size: 13px; line-height: 1.5; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.vw-infoUrl { display: flex; flex-direction: column; gap: 2px; margin-top: 12px; padding-top: 11px; border-top: 1px dashed var(--dsw-alias-border-l1); }
.vw-link { display: inline-flex; align-items: center; gap: 4px; color: var(--dsw-alias-label-secondary); font-size: 12px; text-decoration: none; overflow-wrap: anywhere; }
.vw-link:hover { color: var(--dsw-alias-label-primary); text-decoration: underline; }
.vw-descBox { padding: 11px 12px; border-radius: 11px; background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1); font-size: 12.5px; line-height: 1.7; color: var(--dsw-alias-label-secondary); white-space: pre-wrap; overflow-wrap: anywhere; max-height: 320px; overflow-y: auto; }
.vw-codeBox { padding: 9px 11px; border-radius: 9px; background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; word-break: break-all; }
.vw-fileList { display: flex; flex-direction: column; margin-top: 11px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 11px; overflow: hidden; background: var(--dsw-alias-bg-base); }
.vw-fileRow { display: flex; align-items: center; gap: 10px; padding: 9px 11px; border-bottom: 1px solid var(--dsw-alias-border-l1); min-width: 0; }
.vw-fileRow:last-child { border-bottom: 0; }
.vw-fileIcon { flex: none; color: var(--dsw-alias-label-tertiary); display: inline-flex; }
.vw-fileInfo { flex: 1; min-width: 0; }
.vw-fileLabel { font-size: 12.5px; font-weight: 600; color: var(--dsw-alias-label-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vw-filePath { margin-top: 1px; font-size: 11px; color: var(--dsw-alias-label-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.vw-fileSize { flex: none; font-size: 11.5px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.vw-fileActions { flex: none; display: flex; gap: 6px; align-items: center; }
.vw-downloadDone { display: flex; flex-direction: column; gap: 13px; }
.vw-downloadHero { display: flex; align-items: center; gap: 12px; }
.vw-downloadIcon { width: 46px; height: 46px; flex: none; display: grid; place-items: center; border-radius: 13px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-base)); border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-brand-primary); }
.vw-downloadText { min-width: 0; }
.vw-downloadDone .vw-subActions { margin-top: 0; }
.vw-history { margin-top: 6px; display: flex; flex-direction: column; gap: 9px; }
.vw-historyHead { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 0 2px; }
.vw-historyTitle { margin: 0; font-size: 14px; font-weight: 650; }
.vw-historyList { display: flex; flex-direction: column; border-radius: var(--vw-radius); border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); overflow: hidden; }
.vw-historyRow { appearance: none; display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 13px; border: 0; border-bottom: 1px solid var(--dsw-alias-border-l1); background: transparent; text-align: left; cursor: pointer; color: inherit; transition: background 0.12s; }
.vw-historyRow:last-child { border-bottom: 0; }
.vw-historyRow:hover { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 60%, transparent); }
.vw-historyRow.is-active { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, transparent); }
.vw-historyIcon { flex: none; width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
.vw-historyIcon.is-learn { background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); }
.vw-historyInfo { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.vw-historyName { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vw-historyMeta { font-size: 11.5px; color: var(--dsw-alias-label-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vw-historyChevron { flex: none; color: var(--dsw-alias-label-tertiary); }
.vw-historyNote { margin: 0 2px; }
.vw-footer { margin-top: 6px; padding-top: 12px; border-top: 1px solid var(--dsw-alias-border-l1); font-size: 11px; color: var(--dsw-alias-label-tertiary); overflow-wrap: anywhere; }
.vw-credit { margin-top: 4px; font-size: 10.5px; letter-spacing: 0.03em; color: var(--dsw-alias-label-tertiary); opacity: 0.92; }
@media (max-width: 860px) {
  .vw-page { padding-left: 18px; padding-right: 18px; }
  .vw-split { grid-template-columns: minmax(0, 1fr); }
  .vw-chips { justify-content: flex-start; max-width: none; }
}
@media (max-width: 620px) {
  .vw-page { padding-left: 14px; padding-right: 14px; }
  .vw-heroInner { padding-top: 20px; padding-bottom: 18px; }
  .vw-h1 { font-size: 22px; }
  .vw-inputCard { padding: 15px; }
  .vw-urlRow { flex-direction: column; }
  .vw-probeBtn { width: 100%; }
  .vw-actions { grid-template-columns: minmax(0, 1fr); }
  .vw-section { padding: 14px; }
  .vw-styleHeadline { font-size: 20px; }
  .vw-fileRow { flex-wrap: wrap; }
  .vw-fileActions { width: 100%; justify-content: flex-end; }
  .vw-resultActions { width: 100%; }
}
`;

    // ------------------------------------------------------------------ plugin entry

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, DICTS), 'dsh-video-workbench: dictionaries');
      const t = ctx.locale.bind(NS);

      function Panel(props) {
        return h(LocaleContext.Provider, { value: t },
          h(React.Fragment, null, h('style', null, CSS), h(App, props)));
      }
      function SidebarIcon(owner) {
        return h(Icon, { name: 'film', size: (owner && owner.size) || 16 });
      }

      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
        locale: NS,
        inject: () => ({ t }),
      }, Panel));

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 2,
        label: () => t('nav'),
        locale: NS,
      }, SidebarIcon));
    }

    return {
      inject: ['slots', 'locale'],
      apply,
    };
  },
});
