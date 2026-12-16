/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
/** Agent-facing tool that calls the same Workbench service as the sidebar panel. */
import { messageOf } from './errors.js';
import { summarizeResult } from './service.js';

/** Minimal defineTool-compatible schema compiler so this bundle has no host package import. */
function compilePropertyMap(map) {
  const properties = {};
  const required = [];
  for (const [key, spec] of Object.entries(map || {})) {
    const { required: mark, ...rest } = spec || {};
    if (mark === true) required.push(key);
    properties[key] = compileValue(rest);
  }
  return required.length > 0 ? { properties, required } : { properties };
}

function compileValue(spec) {
  const out = {};
  for (const [key, value] of Object.entries(spec || {})) {
    if (key === 'required') continue;
    if (key === 'properties') {
      const compiled = compilePropertyMap(value);
      out.properties = compiled.properties;
      if (compiled.required) out.required = compiled.required;
      continue;
    }
    if (key === 'items') {
      out.items = compileValue(value);
      continue;
    }
    if (key === 'type' && value === 'json') continue;
    out[key] = value;
  }
  return out;
}

function compileParameters(parameters) {
  const compiled = compilePropertyMap(parameters);
  return { type: 'object', ...compiled };
}

function compileOutputSchema(schema) {
  return compileValue(schema);
}

const RESULT_FIELDS = ['ok', 'action', 'error', 'jobId', 'status', 'message', 'data'];

export function createVideoWorkbenchTool(workbench) {
  const parameters = compileParameters({
    action: {
      type: 'string',
      required: true,
      enum: ['status', 'probe', 'download', 'learn', 'job_status', 'cancel', 'result', 'deep_analyze'],
      description: 'status 查看工具链与最近记录；probe 只解析视频信息；download 下载视频或音频；learn 下载素材并生成字幕/关键帧/风格报告；job_status 查询任务；cancel 取消任务；result 读取已完成结果摘要；deep_analyze 为已完成的 learn 结果补生成 AI 深度解读（resultId 必填）。',
    },
    url: {
      type: 'string',
      description: '视频链接（probe/download/learn 必填）。支持 yt-dlp 支持的站点，例如 B 站、YouTube、抖音。',
    },
    jobId: {
      type: 'string',
      description: '任务 id；job_status / cancel 省略时使用当前活动任务。',
    },
    resultId: {
      type: 'string',
      description: '结果 id（result 必填），来自任务完成后的 resultId 或 status 的历史记录。',
    },
    quality: {
      type: 'string',
      enum: ['1080', '720', 'best', 'audio'],
      description: 'download 的画质：1080（默认，1080p 内 MP4）、720、best（最高画质）、audio（仅音频 MP3）。learn 固定 1080p 内 MP4。',
    },
    every: {
      type: 'number',
      description: 'learn 的抽帧间隔秒数，1–30，默认 3；画面变化快可调小。',
    },
    lang: {
      type: 'string',
      description: 'learn 的 Whisper 语言提示：auto（默认）或 zh、en 等语言代码。',
    },
    forceWhisper: {
      type: 'boolean',
      description: 'learn 时忽略站方字幕，强制用本机 Whisper 转写（更慢）。',
    },
    useAi: {
      type: 'boolean',
      description: 'learn 时是否调用当前配置的 AI 模型（DSH 默认模型或面板里设置的 OpenAI / 豆包 / DeepSeek / 自定义 API）生成 AI 深度解读，默认 true；false 则只做本地风格拆解。',
    },
    cookiesBrowser: {
      type: 'string',
      enum: ['', 'edge', 'chrome', 'firefox', 'brave'],
      description: '让 yt-dlp 读取本机浏览器 cookies（用于 YouTube、B 站高清等需要登录的站点）；默认不使用。',
    },
  });

  const tool = {
    name: 'video_workbench',
    description: [
      '视频学习台：把视频链接交给本机素材流水线。',
      'probe 解析标题/时长/字幕可用性；download 用 yt-dlp 下载 MP4/MP3 到媒体库；',
      'learn 用 yt-dlp + Whisper（站方字幕优先）+ 抽帧拼图管线准备素材（优先复用 dsh-bilibili-video-summary，未安装时用内置管线），',
      '生成可量化的视频风格拆解、字幕（SRT/TXT）与学习报告，并可调用 AI 做深度解读（支持 DSH 默认模型，或 OpenAI / ChatGPT API、豆包 / 火山方舟、DeepSeek、自定义 OpenAI 兼容接口；在面板高级选项的「AI 模型设置」中切换）。',
      'download/learn 立即返回 jobId，任务在后台运行；用 job_status 轮询进度，完成后用 result 读取摘要。',
      '同一时间只运行一个任务。',
    ].join(' '),
    parameters,
    output: {
      schema: compileOutputSchema({
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          action: { type: 'string' },
          error: { type: 'string' },
          jobId: { type: 'string' },
          status: { type: 'string' },
          message: { type: 'string' },
          data: { type: 'json' },
        },
      }),
      render: (_args, value) => {
        const text = JSON.stringify(value, null, 2);
        return [{ type: 'text', text: text.length > 9000 ? `${text.slice(0, 9000)}\n…（已截断，完整内容请在视频学习台面板查看）` : text }];
      },
    },
    async execute(args = {}) {
      try {
        const action = String(args.action || '').trim();
        if (action === 'deep_analyze') {
          const result = await workbench.deepAnalyzeResult(args.resultId);
          const summary = summarizeResult(result);
          return {
            ok: true,
            action,
            message: 'AI 深度解读已生成并写入学习报告',
            data: {
              resultId: result.id,
              ai: result.ai ? { provider: result.ai.provider, model: result.ai.model, text: result.ai.text } : null,
              summary,
            },
          };
        }
        if (action === 'status') {
          const state = await workbench.state();
          const result = {
            ok: true,
            action,
            message: '视频学习台状态',
            data: {
              toolchain: state.toolchain,
              libraryDir: state.libraryDir,
              ai: state.ai,
              activeJob: state.activeJob,
              recentJobs: state.recentJobs.map((job) => ({
                id: job.id,
                type: job.type,
                status: job.status,
                title: job.title,
                message: job.message,
                resultId: job.resultId,
                error: job.error,
              })),
              history: state.history.slice(0, 10),
            },
          };
          if (state.activeJob && state.activeJob.id) result.jobId = state.activeJob.id;
          return result;
        }
        if (action === 'probe') {
          const info = await workbench.probe({ url: args.url, cookiesBrowser: args.cookiesBrowser });
          return { ok: true, action, message: '解析成功', data: info };
        }
        if (action === 'download' || action === 'learn') {
          const job = await workbench.startJob({
            action,
            url: args.url,
            quality: args.quality,
            every: args.every,
            lang: args.lang,
            forceWhisper: args.forceWhisper,
            useAi: args.useAi,
            cookiesBrowser: args.cookiesBrowser,
          });
          return {
            ok: true,
            action,
            jobId: job.id,
            status: job.status,
            message: '任务已创建，正在后台运行；请用 action=job_status 查询进度。',
            data: job,
          };
        }
        if (action === 'job_status') {
          const job = workbench.getJob(args.jobId);
          return {
            ok: true,
            action,
            jobId: job.id,
            status: job.status,
            message: job.message,
            data: job,
          };
        }
        if (action === 'cancel') {
          const job = workbench.cancelJob(args.jobId);
          return { ok: true, action, jobId: job.id, status: job.status, message: '已请求取消任务', data: job };
        }
        if (action === 'result') {
          const result = await workbench.getResult(args.resultId);
          return { ok: true, action, message: '结果摘要', data: summarizeResult(result) };
        }
        return { ok: false, action, error: '未知 action；可用：status、probe、download、learn、job_status、cancel、result、deep_analyze。' };
      } catch (error) {
        return { ok: false, action: String(args.action || ''), error: messageOf(error) };
      }
    },
  };
  // Keep schema fields limited to accepted properties.
  for (const key of Object.keys(tool.output)) {
    if (!['schema', 'render'].includes(key)) delete tool.output[key];
  }
  return tool;
}
