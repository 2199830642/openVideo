/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
/** Child-process helpers. Every external tool is spawned without a shell. */
import { spawn } from 'node:child_process';

const ANSI_RE = /\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g;

export function stripAnsi(value) {
  return String(value ?? '').replace(ANSI_RE, '');
}

export function abortError(message = '任务已取消') {
  const error = new Error(message);
  error.name = 'AbortError';
  error.code = 'ABORT_ERR';
  return error;
}

export function isAbortError(error) {
  return Boolean(error) && (error.name === 'AbortError' || error.code === 'ABORT_ERR');
}

/** Terminate a child and its descendants. */
export function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32' && child.pid) {
    try {
      const killer = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
      });
      killer.on('error', () => {
        try { child.kill(); } catch { /* already gone */ }
      });
    } catch {
      try { child.kill(); } catch { /* already gone */ }
    }
    return;
  }
  try { child.kill('SIGTERM'); } catch { /* already gone */ }
  const timer = setTimeout(() => {
    try { child.kill('SIGKILL'); } catch { /* already gone */ }
  }, 1500);
  timer.unref?.();
}

/**
 * Run one command, buffer its output, and stream complete lines to onLine.
 * Resolves with { code, signal, stdout, stderr } for any exit code; rejects on
 * spawn error, timeout, or abort.
 */
export function runCommand(command, args, options = {}) {
  const {
    cwd,
    env,
    timeoutMs = 30 * 60 * 1000,
    signal,
    onLine,
    label = '命令',
    maxStdoutChars = 24 * 1024 * 1024,
    maxStderrChars = 3 * 1024 * 1024,
  } = options;

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      reject(new Error(`无法启动${label}：${error.message}`));
      return;
    }

    let stdout = '';
    let stderr = '';
    let outBuf = '';
    let errBuf = '';
    let settled = false;
    let timedOut = false;
    let aborted = false;
    let timer;

    const emitLine = (raw, stream) => {
      const line = stripAnsi(raw).replace(/\s+$/, '');
      if (!line || !onLine) return;
      try { onLine(line, stream); } catch { /* progress listeners must never break the child */ }
    };

    const handleChunk = (which, chunk) => {
      const text = chunk.toString('utf8');
      if (which === 'stdout') {
        stdout += text;
        if (stdout.length > maxStdoutChars) stdout = stdout.slice(-maxStdoutChars);
        outBuf += text;
        let match;
        while ((match = /\r\n|\n|\r/.exec(outBuf)) !== null) {
          const line = outBuf.slice(0, match.index);
          const sepLen = match[0].length;
          outBuf = outBuf.slice(match.index + sepLen);
          emitLine(line, 'stdout');
        }
      } else {
        stderr += text;
        if (stderr.length > maxStderrChars) stderr = stderr.slice(-maxStderrChars);
        errBuf += text;
        let match;
        while ((match = /\r\n|\n|\r/.exec(errBuf)) !== null) {
          const line = errBuf.slice(0, match.index);
          const sepLen = match[0].length;
          errBuf = errBuf.slice(match.index + sepLen);
          emitLine(line, 'stderr');
        }
      }
    };

    child.stdout?.on('data', (chunk) => handleChunk('stdout', chunk));
    child.stderr?.on('data', (chunk) => handleChunk('stderr', chunk));

    const cleanup = () => {
      if (timer) clearTimeout(timer);
      signal?.removeEventListener?.('abort', onAbort);
    };

    const onAbort = () => {
      aborted = true;
      killTree(child);
    };

    timer = setTimeout(() => {
      timedOut = true;
      killTree(child);
    }, timeoutMs);
    timer.unref?.();
    signal?.addEventListener?.('abort', onAbort, { once: true });

    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(`无法启动${label}：${error.message}`));
    });

    child.on('close', (code, exitSignal) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (outBuf) emitLine(outBuf, 'stdout');
      if (errBuf) emitLine(errBuf, 'stderr');
      if (aborted || signal?.aborted) {
        reject(abortError());
        return;
      }
      if (timedOut) {
        reject(new Error(`${label}超时（${Math.round(timeoutMs / 1000)} 秒）`));
        return;
      }
      resolve({ code: code ?? -1, signal: exitSignal, stdout, stderr });
    });
  });
}

/** Last non-empty lines from the richer of stderr/stdout, for compact error text. */
export function tailLines(stdout, stderr, count = 6) {
  const pick = (text) => String(text ?? '')
    .split(/\r?\n|\r/)
    .map((line) => stripAnsi(line).trim())
    .filter(Boolean);
  const err = pick(stderr);
  const out = pick(stdout);
  const lines = err.length > 0 ? err : out;
  return lines.slice(-count).join('\n');
}

export function failureDetail(label, result, fallback = '') {
  const tail = tailLines(result?.stdout, result?.stderr, 8);
  const code = result?.code ?? '?';
  return `${label}退出码 ${code}${tail ? `：\n${tail}` : fallback ? `（${fallback}）` : ''}`;
}
