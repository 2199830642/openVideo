/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
/** Error helpers shared by the host service, HTTP API, and agent tool. */

export class WorkbenchError extends Error {
  constructor(message, status = 400, code = '') {
    super(message);
    this.name = 'WorkbenchError';
    this.status = status;
    this.code = code;
  }
}

export function messageOf(error) {
  return error instanceof Error ? error.message : String(error ?? '未知错误');
}
