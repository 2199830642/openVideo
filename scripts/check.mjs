/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
// Dependency-free repository checks: run `npm run check` or `node scripts/check.mjs`.
// Imports every module in-process (no child processes), so it also works in restricted sandboxes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const read = (relative) => fsp.readFile(path.join(ROOT, relative), 'utf8');

const pkg = JSON.parse(await read('package.json'));
assert.equal(pkg.name, 'dsh-video-workbench');
assert.equal(pkg.license, 'MIT');
assert.equal(pkg.author, '耳朵Kerber');
assert.equal(pkg.type, 'module');
assert.match(await read('LICENSE'), /Copyright \(c\) 2026 耳朵Kerber/);
assert.ok(pkg.dsh?.bundle?.patch === './cordis.patch.yml');
assert.ok(pkg.dsh?.client?.platform === 'web');

for (const exported of ['.', './client', './locale/*.json', './icon']) {
  assert.ok(pkg.exports?.[exported], `package.json exports missing ${exported}`);
}
for (const file of ['index.js', 'client.js', 'bin/video-workbench.mjs', 'cordis.patch.yml', 'icon.svg', 'LICENSE', 'README.md', 'README.zh-CN.md', 'lib/service.js', 'lib/frames.js', 'lib/cli.js']) {
  assert.ok(fs.existsSync(path.join(ROOT, file)), `missing ${file}`);
}
assert.equal(pkg.bin?.['video-workbench'], 'bin/video-workbench.mjs');
const cliBin = await read('bin/video-workbench.mjs');
assert.match(cliBin, /^#!\/usr\/bin\/env node\r?\n\/\*![\s\S]*耳朵Kerber/);
assert.match(cliBin, /runCli\(process\.argv\.slice\(2\)\)/);
for (const file of pkg.files) {
  if (file.includes('*')) {
    const dir = path.dirname(file);
    assert.ok(fs.existsSync(path.join(ROOT, dir)), `files pattern dir missing: ${dir}`);
  } else if (file !== 'lib') {
    assert.ok(fs.existsSync(path.join(ROOT, file)), `files entry missing: ${file}`);
  }
}
for (const lang of ['zh', 'en']) {
  const locale = JSON.parse(await read(`locale/${lang}.json`));
  assert.equal(typeof locale.meta?.title, 'string');
  assert.ok(locale.meta.title.length > 1);
  assert.ok(typeof locale.meta.description === 'string' && locale.meta.description.length > 30);
}
const icon = await read('icon.svg');
assert.match(icon, /<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
assert.match(icon, /viewBox="0 0 36 36"/);
assert.doesNotMatch(icon, /<script|<style|\son\w+=|<image|<foreignObject/i);
assert.ok(Buffer.byteLength(icon) < 256 * 1024, 'icon must stay below 256 KiB');

const patch = await read('cordis.patch.yml');
assert.match(patch, /id:\s*video-workbench/);
assert.match(patch, /name:\s*['"]?dsh-video-workbench['"]?/);

// Import every runtime module to catch syntax/import errors without spawning subprocesses.
for (const moduleName of ['proc.js', 'errors.js', 'brand.js', 'subtitles.js', 'analyze.js', 'ai-providers.js', 'ai.js', 'toolchain.js', 'frames.js', 'service.js', 'http.js', 'tool.js', 'cli.js']) {
  await import(pathToFileURL(path.join(ROOT, 'lib', moduleName)).href);
}
const host = await import(pathToFileURL(path.join(ROOT, 'index.js')).href);
assert.equal(typeof host.apply, 'function');
assert.equal(host.name, 'dsh-video-workbench');

const previousWindow = globalThis.window;
let registered;
globalThis.window = { __ModuleLoader__: { load(entry) { registered = entry; } } };
try {
  await import(`${pathToFileURL(path.join(ROOT, 'client.js')).href}?check=${Date.now()}`);
} finally {
  if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow;
}
assert.ok(registered && registered.id === pkg.name, 'client bundle must register with the package name');

// Runtime code must not carry machine-specific absolute paths from a developer checkout,
// and every JavaScript runtime file must carry the author/copyright watermark banner.
const runtimeFiles = ['index.js', 'client.js', 'cordis.patch.yml', 'package.json', ...fs.readdirSync(path.join(ROOT, 'lib')).map((name) => `lib/${name}`)];
const forbidden = [/\b[A-Za-z]:\\/, /\/Users\//, /\/home\/[A-Za-z0-9_.-]+\//];
for (const relative of runtimeFiles) {
  const text = await read(relative);
  for (const pattern of forbidden) {
    assert.doesNotMatch(text, pattern, `machine-specific path in ${relative}: ${pattern}`);
  }
  if (relative.endsWith('.js')) {
    assert.ok(text.slice(0, 600).includes('耳朵Kerber'), `${relative} is missing the 耳朵Kerber copyright banner`);
    assert.ok(text.slice(0, 600).includes('Copyright (c) 2026 耳朵Kerber'), `${relative} is missing the copyright line`);
  }
}
for (const doc of ['README.md', 'README.zh-CN.md', 'LICENSE', 'CHANGELOG.md', 'PUBLISHING.md']) {
  assert.ok((await read(doc)).includes('耳朵Kerber'), `${doc} must credit 耳朵Kerber`);
}
// Docs may show example paths, but must not contain machine-specific absolute paths.
for (const doc of ['README.md', 'README.zh-CN.md', 'LICENSE', 'CHANGELOG.md', 'PUBLISHING.md']) {
  const text = await read(doc);
  assert.doesNotMatch(text, /\b[A-Za-z]:\\/, `absolute Windows path in ${doc}`);
}
console.log(`package check passed: ${pkg.name}@${pkg.version}`);
