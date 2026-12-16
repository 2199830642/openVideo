/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
/**
 * Built-in keyframe and contact-sheet pipeline.
 *
 * This is a dependency-free fallback used when dsh-bilibili-video-summary is not
 * installed. It produces the same layout as that plugin's video-material helper:
 * frames/f_00001.jpg, frames_index.txt, sheets/sheet_001.jpg, sheets_index.txt.
 * The approach and file format follow dsh-bilibili-video-summary (MIT).
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { formatClock } from './subtitles.js';
import { runCommand, tailLines } from './proc.js';

/** Choose the effective frame interval so long videos stay under maxFrames. */
export function planFrameInterval(duration, every = 3, maxFrames = 192) {
  const base = Math.max(1, Number(every) || 3);
  const limit = Math.max(1, Number(maxFrames) || 192);
  const seconds = Number(duration) || 0;
  if (seconds > 0 && seconds / base > limit) return Math.ceil(seconds / limit);
  return base;
}

export function cellSizeFor(cellWidth = 384) {
  return Math.floor((cellWidth * 9) / 16 / 2) * 2;
}

async function probeDuration(ffprobe, mediaPath, env, signal) {
  if (!ffprobe || !ffprobe.ok) return 0;
  try {
    const res = await runCommand(ffprobe.command, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', mediaPath], {
      env, timeoutMs: 30_000, signal, label: 'ffprobe', maxStdoutChars: 64 * 1024,
    });
    const value = Number.parseFloat((res.stdout || '').trim());
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export async function extractFrames({ ffmpeg, ffprobe, env, mediaPath, dest, every = 3, width = 640, maxFrames = 192, duration = 0, signal }) {
  if (!ffmpeg || !ffmpeg.ok) throw new Error('需要 ffmpeg 才能抽帧。');
  const frameDir = path.join(dest, 'frames');
  await fsp.mkdir(frameDir, { recursive: true });
  const seconds = Number(duration) > 0 ? Number(duration) : await probeDuration(ffprobe, mediaPath, env, signal);
  const interval = planFrameInterval(seconds, every, maxFrames);
  const res = await runCommand(ffmpeg.command, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', mediaPath,
    '-vf', `fps=1/${interval},scale=${Number(width) || 640}:-2`,
    '-frames:v', String(Math.max(1, Number(maxFrames) || 192)),
    '-q:v', '4',
    path.join(frameDir, 'f_%05d.jpg'),
  ], { env, timeoutMs: 60 * 60_000, signal, label: 'ffmpeg 抽帧' });
  if (res.code !== 0) {
    throw new Error(`抽帧失败：${tailLines(res.stdout, res.stderr, 6) || `ffmpeg 退出码 ${res.code}`}`);
  }
  const frames = (await fsp.readdir(frameDir)).filter((name) => /^f_\d+\.jpg$/i.test(name)).sort();
  const index = frames.map((name, index_) => `${name}\t${formatClock(index_ * interval)}`);
  await fsp.writeFile(path.join(dest, 'frames_index.txt'),
    `# interval=${interval}s count=${frames.length} (time = video-relative mm:ss)\n${index.join('\n')}\n`, 'utf8');
  return { frames: frames.map((name) => path.join(frameDir, name)), every: interval, duration: seconds };
}

export async function makeContactSheets({ ffmpeg, env, dest, cols = 4, rows = 4, cellWidth = 384, every = 3, signal }) {
  if (!ffmpeg || !ffmpeg.ok) throw new Error('需要 ffmpeg 才能生成关键帧拼图。');
  const frameDir = path.join(dest, 'frames');
  if (!fs.existsSync(frameDir)) return { sheets: [], grid: `${cols}x${rows}`, count: 0 };
  const frames = (await fsp.readdir(frameDir)).filter((name) => /^f_\d+\.jpg$/i.test(name)).sort();
  if (frames.length === 0) return { sheets: [], grid: `${cols}x${rows}`, count: 0 };
  const perSheet = Math.max(1, cols * rows);
  const cellWidthSafe = Math.max(64, Number(cellWidth) || 384);
  const cellHeight = cellSizeFor(cellWidthSafe);
  const sheetDir = path.join(dest, 'sheets');
  await fsp.mkdir(sheetDir, { recursive: true });
  const indexLines = [
    '# contact sheet index: read these sheets first to scan the whole video,',
    '# then re-read individual full-resolution frames for details',
    `# cell=${cellWidthSafe}x${cellHeight} grid=${cols}x${rows} order=left-to-right,top-to-bottom`,
    '',
  ];
  const sheets = [];
  for (let start = 0; start < frames.length; start += perSheet) {
    const batch = frames.slice(start, start + perSheet);
    const ordinal = sheets.length + 1;
    const name = `sheet_${String(ordinal).padStart(3, '0')}.jpg`;
    const listFile = path.join(sheetDir, `_list_${String(ordinal).padStart(3, '0')}.txt`);
    await fsp.writeFile(listFile, batch.map((frame) => `file '${path.join(frameDir, frame).replaceAll('\\', '/').replaceAll("'", "'\\''")}'`).join('\n'), 'utf8');
    const out = path.join(sheetDir, name);
    try {
      const res = await runCommand(ffmpeg.command, [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-f', 'concat', '-safe', '0', '-i', listFile,
        '-vf', `scale=${cellWidthSafe}:${cellHeight},tile=${cols}x${rows}`,
        '-frames:v', '1', '-q:v', '3', out,
      ], { env, timeoutMs: 10 * 60_000, signal, label: 'ffmpeg 拼图' });
      if (res.code === 0 && fs.existsSync(out)) {
        sheets.push(out);
        indexLines.push(`== ${name} ==`);
        batch.forEach((frame, index_) => {
          const number = Number.parseInt(frame.slice(2, 7), 10) || index_ + 1;
          const seconds = (number - 1) * Number(every || 1);
          const row = Math.floor(index_ / cols) + 1;
          const col = (index_ % cols) + 1;
          indexLines.push(`  r${row}c${col}  ${formatClock(seconds)}  (${frame})`);
        });
        indexLines.push('');
      }
    } finally {
      await fsp.rm(listFile, { force: true }).catch(() => {});
    }
  }
  if (sheets.length === 0) throw new Error('拼图生成失败（ffmpeg 没有输出任何拼图文件）');
  await fsp.writeFile(path.join(dest, 'sheets_index.txt'), indexLines.join('\n'), 'utf8');
  return { sheets, grid: `${cols}x${rows}`, count: sheets.length };
}
