/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
/** Same-origin HTTP API consumed by the client panel and authenticated like the host. */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { WorkbenchError, messageOf } from './errors.js';

const BASE = '/api/video-workbench';
const MAX_BODY_BYTES = 1024 * 1024;
const MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.srt': 'text/plain; charset=utf-8',
  '.vtt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4',
  '.mkv': 'video/x-matroska',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

function sendJson(res, status, payload) {
  if (res.writableEnded) return;
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

function requestRejected(ctx, req) {
  let connection;
  try {
    connection = ctx.get?.('connection');
  } catch {
    connection = undefined;
  }
  if (connection && typeof connection.requestRejection === 'function') {
    try {
      return connection.requestRejection({ headers: req.headers });
    } catch {
      return 503;
    }
  }
  // Fallback for hosts without the connection service: keep the API loopback-only
  // and reject cross-origin writes.
  const remote = req.socket?.remoteAddress || '';
  const loopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  if (!loopback) return 403;
  const method = String(req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    const origin = req.headers.origin;
    if (origin) {
      try {
        if (new URL(origin).host !== req.headers.host) return 403;
      } catch {
        return 403;
      }
    }
  }
  return undefined;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let bytes = 0;
    let done = false;
    req.on('data', (chunk) => {
      if (done) return;
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        done = true;
        reject(new WorkbenchError('请求体过大。', 413, 'BODY_TOO_LARGE'));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (done) return;
      done = true;
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) {
        resolve({});
        return;
      }
      try {
        const value = JSON.parse(text);
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
          reject(new WorkbenchError('请求体必须是 JSON 对象。', 400, 'BODY_INVALID'));
          return;
        }
        resolve(value);
      } catch {
        reject(new WorkbenchError('请求体不是有效的 JSON。', 400, 'BODY_INVALID'));
      }
    });
    req.on('error', () => {
      if (done) return;
      done = true;
      reject(new WorkbenchError('读取请求体失败。', 400, 'BODY_READ_FAILED'));
    });
  });
}

function safeDownloadName(name, fallback) {
  const base = path.basename(String(name || fallback || 'download'));
  const cleaned = base.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim();
  return cleaned || 'download';
}

function contentDisposition(type, filename) {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

async function serveFile(req, res, workbench, url) {
  const relPath = url.searchParams.get('path') || '';
  const download = ['1', 'true', 'yes'].includes(String(url.searchParams.get('download') || '').toLowerCase());
  const realFile = await workbench.resolveLibraryFile(relPath);
  const stat = await fsp.stat(realFile);
  if (!stat.isFile()) throw new WorkbenchError('文件不存在。', 404, 'FILE_NOT_FOUND');
  const ext = path.extname(realFile).toLowerCase();
  const contentType = MIME[ext] || 'application/octet-stream';
  const headers = {
    'content-type': contentType,
    'content-length': stat.size,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'accept-ranges': 'none',
  };
  if (download) {
    headers['content-disposition'] = contentDisposition('attachment', safeDownloadName(url.searchParams.get('name'), path.basename(realFile)));
  } else if (ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.webp' || ext === '.gif') {
    headers['content-disposition'] = 'inline';
  }
  res.writeHead(200, headers);
  if (String(req.method || 'GET').toUpperCase() === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(realFile);
  stream.on('error', () => {
    if (!res.writableEnded) res.destroy();
  });
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}

async function handleRequest(ctx, workbench, req, res) {
  const rejection = requestRejected(ctx, req);
  if (rejection) {
    sendJson(res, rejection, {
      error: rejection === 401
        ? '需要登录 DSH 后才能操作媒体库。'
        : rejection === 503
          ? 'DSH 的登录检查暂时不可用，请稍后重试。'
          : '请求被拒绝（来源不受信任或登录状态异常）。',
    });
    return;
  }
  const method = String(req.method || 'GET').toUpperCase();
  const url = new URL(req.url || '/', 'http://localhost');
  if (!(url.pathname === BASE || url.pathname.startsWith(`${BASE}/`))) {
    sendJson(res, 404, { error: '未找到接口。' });
    return;
  }
  let route = url.pathname.slice(BASE.length);
  if (route === '') route = '/';
  if (route.length > 1 && route.endsWith('/')) route = route.slice(0, -1);

  const requireMethod = (allowed) => {
    if (!allowed.includes(method)) {
      res.setHeader?.('allow', allowed.join(', '));
      throw new WorkbenchError(`该接口只支持 ${allowed.join(' / ')}。`, 405, 'METHOD_NOT_ALLOWED');
    }
  };
  const readBody = async () => {
    requireMethod(['POST']);
    const contentType = String(req.headers['content-type'] || '').toLowerCase();
    if (contentType && !contentType.includes('application/json')) {
      throw new WorkbenchError('请求体必须是 application/json。', 415, 'CONTENT_TYPE');
    }
    return readJsonBody(req);
  };

  if (route === '/state') {
    requireMethod(['GET', 'HEAD']);
    sendJson(res, 200, await workbench.state());
    return;
  }
  if (route === '/probe') {
    const body = await readBody();
    const info = await workbench.probe({ url: body.url, cookiesBrowser: body.cookiesBrowser });
    sendJson(res, 200, { ok: true, info });
    return;
  }
  if (route === '/jobs') {
    const body = await readBody();
    const job = await workbench.startJob(body);
    sendJson(res, 200, { ok: true, job });
    return;
  }
  if (route === '/ai-config') {
    const body = await readBody();
    const ai = await workbench.saveAiSettings(body);
    sendJson(res, 200, { ok: true, ai });
    return;
  }
  if (route === '/job') {
    requireMethod(['GET', 'HEAD']);
    sendJson(res, 200, { ok: true, job: workbench.getJob(url.searchParams.get('id')) });
    return;
  }
  if (route === '/cancel') {
    const body = await readBody();
    sendJson(res, 200, { ok: true, job: workbench.cancelJob(body.id) });
    return;
  }
  if (route === '/result') {
    requireMethod(['GET', 'HEAD']);
    sendJson(res, 200, { ok: true, result: await workbench.getResult(url.searchParams.get('id')) });
    return;
  }
  if (route === '/deep-analyze') {
    const body = await readBody();
    sendJson(res, 200, { ok: true, result: await workbench.deepAnalyzeResult(body.id) });
    return;
  }
  if (route === '/reveal') {
    const body = await readBody();
    sendJson(res, 200, await workbench.revealResult(body.id));
    return;
  }
  if (route === '/file') {
    requireMethod(['GET', 'HEAD']);
    await serveFile(req, res, workbench, url);
    return;
  }
  sendJson(res, 404, { error: '未找到接口。' });
}

export function registerVideoWorkbenchRoutes(ctx, workbench) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: BASE,
    auth: 'required',
    handler: (req, res) => {
      Promise.resolve()
        .then(() => handleRequest(ctx, workbench, req, res))
        .catch((error) => {
          const status = error instanceof WorkbenchError ? error.status : 500;
          if (!res.headersSent) {
            sendJson(res, status, { error: messageOf(error) });
          } else if (!res.writableEnded) {
            res.end();
          }
        });
    },
  }), 'dsh-video-workbench: http routes');
}
