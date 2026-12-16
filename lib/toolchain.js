/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
/** Cross-platform discovery of the external video toolchain and library paths. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runCommand, tailLines } from './proc.js';

const IS_WIN = process.platform === 'win32';

export function fileExists(filePath) {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

export function expandHome(value) {
  const text = String(value || '');
  if (text === '~') return os.homedir();
  if (text.startsWith('~/') || text.startsWith('~\\')) return path.join(os.homedir(), text.slice(2));
  return text;
}

function exeName(base) {
  return IS_WIN ? `${base}.exe` : base;
}

function firstExistingFile(candidates) {
  for (const candidate of candidates) {
    if (candidate && fileExists(candidate)) return path.resolve(candidate);
  }
  return '';
}

/** True when the value names a path rather than a bare command name. */
function looksLikePath(value) {
  return /[\\/]/.test(value) || /^[A-Za-z]:/.test(value) || value.startsWith('~');
}

/**
 * Find an executable by bare name on PATH. On Windows only real executable
 * images (.exe/.com) are accepted: .cmd/.bat shims cannot be spawned safely
 * without a shell, so users should point config at an .exe or use the
 * portable Python layout instead.
 */
export function whichSync(bin, envPath = process.env.PATH || '') {
  const name = String(bin || '').trim();
  if (!name) return '';
  if (looksLikePath(name)) {
    const abs = path.resolve(expandHome(name));
    return fileExists(abs) ? abs : '';
  }
  const extensions = IS_WIN
    ? (path.extname(name) ? [''] : ['.exe', '.com'])
    : [''];
  for (const dir of String(envPath || '').split(path.delimiter)) {
    if (!dir) continue;
    const cleanDir = dir.replace(/^"|"$/g, '');
    for (const extension of extensions) {
      const candidate = path.join(cleanDir, name + extension);
      if (fileExists(candidate)) return path.resolve(candidate);
    }
  }
  return '';
}

/** Resolve a path or a bare command name to an absolute executable path. */
export function resolveExecutable(candidate, envPath = process.env.PATH || '') {
  const value = String(candidate || '').trim();
  if (!value) return '';
  return whichSync(value, envPath);
}

function resolveProfileDir(env) {
  if (env.DSH_PROFILE_DIR) return env.DSH_PROFILE_DIR;
  const home = env.DSH_HOME || path.join(os.homedir(), '.dsh');
  const profile = env.DSH_PROFILE || 'desktop';
  return path.join(home, 'profiles', profile);
}

/**
 * Workspace source layout (this project's own checkout under 01-插件源码) keeps
 * the media library in the project and can reuse a sibling `tools` directory.
 * Public clones/installations do not match this layout and use the user data
 * directory plus PATH discovery instead.
 */
function detectWorkspaceLayout(pluginDir) {
  const parent = path.dirname(pluginDir);
  if (path.basename(parent) !== '01-插件源码') return null;
  const projectDir = path.resolve(pluginDir, '..', '..');
  const workspaceRoot = path.resolve(projectDir, '..');
  const candidates = [path.join(projectDir, 'tools')];
  try {
    for (const entry of fs.readdirSync(workspaceRoot, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === path.basename(projectDir)) continue;
      candidates.push(path.join(workspaceRoot, entry.name, 'tools'));
    }
  } catch { /* workspace root may be unreadable; local layout is optional */ }
  const complete = (dir) => {
    const markers = [
      fileExists(path.join(dir, 'yt-dlp', 'python', exeName('python'))) && fileExists(path.join(dir, 'yt-dlp', 'yt-dlp.pyz')),
      fileExists(path.join(dir, 'ffmpeg', 'bin', exeName('ffmpeg'))),
      fileExists(path.join(dir, 'whisper', 'python', exeName('python'))),
    ];
    return markers.filter(Boolean).length >= 2;
  };
  return { projectDir, workspaceRoot, toolsDir: candidates.find(complete) || '' };
}

function defaultLibraryDir(env) {
  const home = env.DSH_HOME ? path.resolve(expandHome(env.DSH_HOME)) : path.join(os.homedir(), '.dsh');
  return path.join(home, 'video-workbench');
}

function resolveTool({ configKey, envKey, binName, toolDir, config, env }) {
  let command = '';
  let source = '';
  let error = '';
  if (config[configKey]) {
    command = resolveExecutable(config[configKey], env.PATH);
    source = 'config';
    if (!command) error = `配置的 ${configKey} 不存在：${config[configKey]}`;
  } else if (env[envKey]) {
    command = resolveExecutable(env[envKey], env.PATH);
    source = 'env';
    if (!command) error = `环境变量 ${envKey} 指向的可执行文件不存在：${env[envKey]}`;
  } else if (toolDir) {
    const candidate = firstExistingFile([path.join(toolDir, ...toolDirPathParts(binName))]);
    if (candidate) {
      command = candidate;
      source = 'toolsDir';
    }
  }
  if (!command && !error) {
    const onPath = whichSync(binName, env.PATH);
    if (onPath) {
      command = onPath;
      source = 'PATH';
    }
  }
  return { ok: Boolean(command), command, source, error };
}

function toolDirPathParts(binName) {
  if (binName === 'ffmpeg' || binName === 'ffprobe') return ['ffmpeg', 'bin', exeName(binName)];
  return [exeName(binName)];
}

export function resolveToolchain({ config = {}, pluginDir, env = process.env }) {
  const workspace = detectWorkspaceLayout(pluginDir);
  const projectDir = workspace ? workspace.projectDir : '';

  let toolsDir = '';
  if (config.toolsDir !== undefined) toolsDir = config.toolsDir ? path.resolve(expandHome(config.toolsDir)) : '';
  else if (env.VIDEO_WORKBENCH_TOOLS_DIR) toolsDir = path.resolve(expandHome(env.VIDEO_WORKBENCH_TOOLS_DIR));
  else if (workspace) toolsDir = workspace.toolsDir;

  let libraryDir;
  if (config.libraryDir) libraryDir = path.resolve(expandHome(String(config.libraryDir)));
  else if (env.VIDEO_WORKBENCH_LIBRARY) libraryDir = path.resolve(expandHome(env.VIDEO_WORKBENCH_LIBRARY));
  else if (workspace) libraryDir = path.join(workspace.projectDir, '02-媒体库');
  else libraryDir = defaultLibraryDir(env);

  const chain = {
    projectDir,
    workspaceRoot: workspace ? workspace.workspaceRoot : '',
    localLayout: Boolean(workspace),
    toolsDir,
    libraryDir,
    downloadsDir: path.join(libraryDir, 'downloads'),
    learningDir: path.join(libraryDir, 'learning'),
    catalogFile: path.join(libraryDir, 'catalog.json'),
    config,
  };

  // Node.js is optional: it enables yt-dlp's `--js-runtimes node` for sites that
  // need a JavaScript runtime, but yt-dlp still works without it.
  const nodeExplicit = config.nodePath || env.VIDEO_WORKBENCH_NODE || '';
  let nodeCommand = nodeExplicit ? resolveExecutable(nodeExplicit, env.PATH) : '';
  let nodeSource = nodeCommand ? (config.nodePath ? 'config' : 'env') : '';
  if (!nodeCommand && toolsDir) {
    const candidate = firstExistingFile([path.join(toolsDir, 'node', exeName('node'))]);
    if (candidate) { nodeCommand = candidate; nodeSource = 'toolsDir'; }
  }
  if (!nodeCommand) {
    const candidate = whichSync('node', env.PATH);
    if (candidate) { nodeCommand = candidate; nodeSource = 'PATH'; }
  }
  chain.node = { ok: Boolean(nodeCommand), command: nodeCommand, source: nodeSource };
  chain.nodePath = nodeCommand;
  chain.nodeOk = chain.node.ok;
  const jsRuntimeArgs = nodeCommand ? ['--js-runtimes', 'node'] : [];

  // yt-dlp: explicit portable Python + zipapp (config or toolsDir), then an
  // explicit executable, then PATH.
  const pythonCandidates = [];
  if (config.ytDlpPython) pythonCandidates.push(resolveExecutable(config.ytDlpPython, env.PATH));
  if (toolsDir) pythonCandidates.push(firstExistingFile([path.join(toolsDir, 'yt-dlp', 'python', exeName('python')), path.join(toolsDir, 'yt-dlp', 'python', 'python.exe')]));
  const ytDlpPython = firstExistingFile(pythonCandidates);
  let ytDlpScript = '';
  if (config.ytDlpScript) ytDlpScript = resolveExecutable(config.ytDlpScript, env.PATH);
  else if (toolsDir) ytDlpScript = firstExistingFile([path.join(toolsDir, 'yt-dlp', 'yt-dlp.pyz')]);
  let ytDlp;
  if (ytDlpPython && ytDlpScript) {
    ytDlp = {
      ok: true, command: ytDlpPython, prefixArgs: [ytDlpScript, ...jsRuntimeArgs], source: config.ytDlpPython || config.ytDlpScript ? 'config' : 'toolsDir', error: '',
    };
  } else {
    const explicit = config.ytDlpCommand || env.VIDEO_WORKBENCH_YTDLP || '';
    let command = explicit ? resolveExecutable(explicit, env.PATH) : '';
    let source = command ? (config.ytDlpCommand ? 'config' : 'env') : '';
    let error = explicit && !command ? `yt-dlp 可执行文件不存在：${explicit}` : '';
    if (!command && !error) {
      const onPath = whichSync('yt-dlp', env.PATH);
      if (onPath) { command = onPath; source = 'PATH'; }
    }
    ytDlp = {
      ok: Boolean(command), command, prefixArgs: command ? jsRuntimeArgs : [], source, error,
    };
    if (!ytDlp.ok && !ytDlp.error) {
      ytDlp.error = '未找到 yt-dlp。请安装 yt-dlp 并确保命令在 PATH 中（Windows 需 yt-dlp.exe），或在插件配置中填写 ytDlpCommand / ytDlpPython+ytDlpScript / toolsDir。';
    }
  }
  chain.ytDlp = ytDlp;
  chain.ytDlpOk = ytDlp.ok;

  // ffmpeg / ffprobe: explicit config/env, portable toolsDir, then PATH.
  const ffmpeg = resolveTool({ configKey: 'ffmpegPath', envKey: 'VIDEO_WORKBENCH_FFMPEG', binName: 'ffmpeg', toolDir: toolsDir, config, env });
  const ffprobe = resolveTool({ configKey: 'ffprobePath', envKey: 'VIDEO_WORKBENCH_FFPROBE', binName: 'ffprobe', toolDir: toolsDir, config, env });
  if (!ffmpeg.ok && !ffmpeg.error) ffmpeg.error = '未找到 ffmpeg。请安装 ffmpeg 并确保命令在 PATH 中，或在插件配置中填写 ffmpegPath / toolsDir。';
  if (!ffprobe.ok && !ffprobe.error) ffprobe.error = '未找到 ffprobe（通常随 ffmpeg 一起安装）。请在插件配置中填写 ffprobePath，或把 ffmpeg 加入 PATH。';
  chain.ffmpeg = ffmpeg;
  chain.ffprobe = ffprobe;
  chain.ffmpegOk = ffmpeg.ok;
  chain.ffprobeOk = ffprobe.ok;
  chain.ffmpegPath = ffmpeg.command;
  chain.ffprobePath = ffprobe.command;

  // Whisper: portable Python + models dir (config/toolsDir), or an explicit
  // whisper executable, or `whisper` on PATH.
  const whisperModel = config.whisperModel || env.VIDEO_WORKBENCH_WHISPER_MODEL || 'small';
  let whisperModelsDir = '';
  if (config.whisperModelsDir) whisperModelsDir = path.resolve(expandHome(String(config.whisperModelsDir)));
  else if (toolsDir) {
    const portableModels = path.join(toolsDir, 'whisper', 'models');
    if (fs.existsSync(portableModels)) whisperModelsDir = portableModels;
  }
  let whisperCommand = '';
  let whisperPrefixArgs = [];
  let whisperSource = '';
  let whisperError = '';
  const explicitPython = config.whisperPython || env.VIDEO_WORKBENCH_WHISPER_PYTHON || '';
  if (explicitPython) {
    whisperCommand = resolveExecutable(explicitPython, env.PATH);
    whisperSource = config.whisperPython ? 'config' : 'env';
    if (whisperCommand) whisperPrefixArgs = ['-m', 'whisper'];
    else whisperError = `Whisper Python 不存在：${explicitPython}`;
  }
  if (!whisperCommand && !whisperError && toolsDir) {
    const candidate = firstExistingFile([
      path.join(toolsDir, 'whisper', 'python', exeName('python')),
      path.join(toolsDir, 'whisper', 'python', 'python.exe'),
    ]);
    if (candidate) {
      whisperCommand = candidate;
      whisperPrefixArgs = ['-m', 'whisper'];
      whisperSource = 'toolsDir';
    }
  }
  if (!whisperCommand && !whisperError) {
    const explicit = config.whisperCommand || env.VIDEO_WORKBENCH_WHISPER || '';
    if (explicit) {
      whisperCommand = resolveExecutable(explicit, env.PATH);
      whisperSource = config.whisperCommand ? 'config' : 'env';
      if (!whisperCommand) whisperError = `Whisper 可执行文件不存在：${explicit}`;
    } else {
      const onPath = whichSync('whisper', env.PATH);
      if (onPath) { whisperCommand = onPath; whisperSource = 'PATH'; }
    }
  }
  if (!whisperCommand && !whisperError) {
    whisperError = '未找到 Whisper。请安装 openai-whisper（pip install -U openai-whisper，确保 whisper 在 PATH 中），或配置 whisperPython / whisperCommand / toolsDir。没有 Whisper 时仍可学习，但无站方字幕的视频不会转写。';
  }
  const portableModels = whisperSource === 'config' || whisperSource === 'env' || whisperSource === 'toolsDir'
    ? (whisperModelsDir || (toolsDir ? path.join(toolsDir, 'whisper', 'models') : ''))
    : whisperModelsDir;
  if (portableModels && !whisperModelsDir) whisperModelsDir = portableModels;
  const modelFile = whisperModelsDir ? path.join(whisperModelsDir, `${whisperModel}.pt`) : '';
  const whisperModelPresent = modelFile ? fileExists(modelFile) : true;
  let whisperWarning = '';
  if (whisperCommand && modelFile && !whisperModelPresent) {
    whisperWarning = `模型 ${whisperModel}.pt 尚未就绪，首次转写会尝试下载。`;
  }
  chain.whisper = {
    ok: Boolean(whisperCommand),
    command: whisperCommand,
    prefixArgs: whisperPrefixArgs,
    modelsDir: whisperModelsDir,
    model: whisperModel,
    source: whisperSource,
    error: whisperError,
  };
  chain.whisperOk = Boolean(whisperCommand);
  chain.whisperModel = whisperModel;
  chain.whisperModelsDir = whisperModelsDir;
  chain.whisperModelPresent = whisperModelPresent;
  chain.whisperWarning = whisperWarning;
  chain.whisperSource = whisperSource;

  // Optional integration: dsh-bilibili-video-summary's material helper. When it
  // is absent, service.js falls back to the bundled frames pipeline.
  const profileDir = resolveProfileDir(env);
  const helperCandidates = [
    config.summaryHelper && config.summaryHelper !== 'builtin' ? path.resolve(expandHome(String(config.summaryHelper))) : '',
    env.VIDEO_WORKBENCH_SUMMARY_HELPER ? path.resolve(expandHome(String(env.VIDEO_WORKBENCH_SUMMARY_HELPER))) : '',
    path.join(profileDir, 'node_modules', 'dsh-bilibili-video-summary', 'lib', 'video-material.mjs'),
    path.join((env.DSH_HOME || path.join(os.homedir(), '.dsh')), 'profiles', 'desktop', 'node_modules', 'dsh-bilibili-video-summary', 'lib', 'video-material.mjs'),
  ];
  let summaryNote = '';
  if (config.summaryHelper && config.summaryHelper !== 'builtin' && !fileExists(path.resolve(expandHome(String(config.summaryHelper))))) {
    summaryNote = '配置的 summaryHelper 不存在，使用内置抽帧/拼图管线。';
  }
  chain.summaryHelper = config.summaryHelper === 'builtin' ? '' : firstExistingFile(helperCandidates);
  chain.summaryMode = chain.summaryHelper ? 'plugin' : 'builtin';
  chain.summaryVersion = '';
  if (chain.summaryHelper) {
    try {
      const pkgFile = path.resolve(path.dirname(chain.summaryHelper), '..', 'package.json');
      const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
      chain.summaryVersion = typeof pkg.version === 'string' ? pkg.version : '';
    } catch { /* version is optional */ }
  } else if (!summaryNote) {
    summaryNote = '未安装 dsh-bilibili-video-summary 或未找到其素材管线，使用内置抽帧/拼图管线。';
  }
  chain.summaryNote = summaryNote;

  chain.cookiesBrowser = config.cookiesBrowser || '';
  chain.cookiesFile = config.cookiesFile ? path.resolve(expandHome(String(config.cookiesFile))) : '';
  return chain;
}

export function buildEnv(chain, extra = {}) {
  const env = { ...process.env, ...extra };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') || 'PATH';
  const dirs = [];
  const addCommandDir = (command) => {
    if (command && path.isAbsolute(command)) {
      const dir = path.dirname(command);
      if (!dirs.includes(dir)) dirs.push(dir);
    }
  };
  addCommandDir(chain.ffmpeg && chain.ffmpeg.command);
  addCommandDir(chain.ffprobe && chain.ffprobe.command);
  addCommandDir(chain.node && chain.node.command);
  addCommandDir(chain.ytDlp && chain.ytDlp.command);
  addCommandDir(chain.whisper && chain.whisper.command);
  if (!dirs.length) dirs.push(path.dirname(process.execPath));
  env[pathKey] = [...dirs, env[pathKey] || ''].filter(Boolean).join(path.delimiter);
  env.PYTHONUTF8 = '1';
  env.PYTHONIOENCODING = 'utf-8';
  return env;
}

let cachedStatus = null;
let cachedAt = 0;
let cachedKey = '';

export async function getToolchainStatus(chain) {
  const key = JSON.stringify([
    chain.ytDlp && chain.ytDlp.command, chain.ytDlp && chain.ytDlp.prefixArgs,
    chain.ffmpeg && chain.ffmpeg.command, chain.ffprobe && chain.ffprobe.command,
    chain.whisper && chain.whisper.command, chain.whisper && chain.whisper.prefixArgs,
    chain.whisperModelsDir, chain.whisperModel, chain.summaryHelper, chain.libraryDir,
  ]);
  const now = Date.now();
  if (cachedStatus && cachedKey === key && now - cachedAt < 60_000) return cachedStatus;

  const env = buildEnv(chain);
  const status = {
    ytDlp: { ok: false, label: 'yt-dlp', version: '', source: chain.ytDlp.source || '', error: '' },
    whisper: {
      ok: chain.whisperOk, label: 'Whisper', version: '', model: chain.whisperModel,
      modelPresent: chain.whisperModelPresent, source: chain.whisper.source || '',
      error: chain.whisperOk ? (chain.whisperWarning || '') : chain.whisper.error,
    },
    ffmpeg: { ok: false, label: 'ffmpeg', version: '', source: chain.ffmpeg.source || '', error: '' },
    summary: {
      ok: true, label: '视频总结素材管线',
      version: chain.summaryMode === 'plugin' ? chain.summaryVersion : '',
      mode: chain.summaryMode, source: chain.summaryMode, error: chain.summaryNote || '',
    },
    libraryDir: chain.libraryDir,
    summaryHelper: chain.summaryHelper,
  };

  if (chain.ytDlpOk) {
    try {
      const res = await runCommand(chain.ytDlp.command, [...chain.ytDlp.prefixArgs, '--version'], {
        env, timeoutMs: 20_000, label: 'yt-dlp 版本检查',
      });
      const line = (res.stdout || res.stderr || '').trim().split(/\r?\n/).pop() || '';
      if (res.code === 0 && line) {
        status.ytDlp = { ok: true, label: 'yt-dlp', version: line, source: chain.ytDlp.source, error: '' };
      } else {
        status.ytDlp.error = tailLines(res.stdout, res.stderr, 2) || `退出码 ${res.code}`;
      }
    } catch (error) {
      status.ytDlp.error = error.message;
    }
  } else {
    status.ytDlp.error = chain.ytDlp.error || '未找到 yt-dlp。';
  }

  if (chain.ffmpegOk) {
    try {
      const res = await runCommand(chain.ffmpeg.command, ['-version'], {
        env, timeoutMs: 15_000, label: 'ffmpeg 版本检查',
      });
      const line = (res.stdout || '').split(/\r?\n/)[0] || '';
      const version = /ffmpeg version\s+(\S+)/i.exec(line)?.[1] || '';
      status.ffmpeg = {
        ok: res.code === 0, label: 'ffmpeg', version, source: chain.ffmpeg.source,
        error: res.code === 0 ? '' : (tailLines(res.stdout, res.stderr, 2) || `退出码 ${res.code}`),
      };
    } catch (error) {
      status.ffmpeg.error = error.message;
    }
  } else {
    status.ffmpeg.error = chain.ffmpeg.error || '未找到 ffmpeg。';
  }

  cachedStatus = status;
  cachedAt = now;
  cachedKey = key;
  return status;
}
