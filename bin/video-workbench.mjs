#!/usr/bin/env node
/*!
 * dsh-video-workbench — Video workbench for DeepSeek Harness
 * Copyright (c) 2026 耳朵Kerber. All rights reserved.
 * Author / watermark: 耳朵Kerber
 * SPDX-License-Identifier: MIT
 */
import { runCli } from '../lib/cli.js';

process.exitCode = await runCli(process.argv.slice(2));
