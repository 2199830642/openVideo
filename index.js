/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
/** Host half of dsh-video-workbench: HTTP API + agent tool + shared service. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Workbench } from './lib/service.js';
import { registerVideoWorkbenchRoutes } from './lib/http.js';
import { createVideoWorkbenchTool } from './lib/tool.js';

export const name = 'dsh-video-workbench';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export function apply(ctx, config = {}) {
  const workbench = new Workbench({ ctx, config: config || {}, pluginDir: HERE });
  ctx.effect(() => () => workbench.dispose(), 'dsh-video-workbench: service');

  ctx.inject(['webServer'], (webCtx) => {
    registerVideoWorkbenchRoutes(webCtx, workbench);
  });

  ctx.inject(['tools'], (toolCtx) => {
    toolCtx.effect(
      () => toolCtx.tools.register(createVideoWorkbenchTool(workbench)),
      'dsh-video-workbench: agent tool',
    );
  });
}
