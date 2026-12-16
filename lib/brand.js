/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
/** Author, copyright and watermark constants embedded across generated artifacts. */

export const AUTHOR = '耳朵Kerber';
export const PRODUCT = 'dsh-video-workbench';
export const COPYRIGHT = '© 2026 耳朵Kerber';
export const WATERMARK = `${PRODUCT} · ${AUTHOR} · ${COPYRIGHT}`;

/** Generator block embedded in result.json / analysis.json / meta.json / transcript metadata. */
export function generatorInfo(extra = {}) {
  return {
    name: PRODUCT,
    author: AUTHOR,
    copyright: COPYRIGHT,
    watermark: WATERMARK,
    ...extra,
  };
}
