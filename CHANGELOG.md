# Changelog

## 0.4.0 — 2026-12-16

### Added

- **Standalone CLI** (`bin/video-workbench.mjs`, also wired as the `video-workbench` bin): run the video workbench without DeepSeek Harness:
  - `status`, `list`, `probe <url>`, `download <url>`, `learn <url>`, `result <id>`, `deep-analyze <id>`
  - `--json` for machine-readable output (progress goes to stderr / is suppressed), `--library <dir>`, `--every`, `--lang`, `--force-whisper`, `--cookies-browser`, `--quality`
  - AI is **off by default** in the CLI (`--ai` opts in). Uses direct OpenAI-compatible API providers (OpenAI/ChatGPT, Doubao, DeepSeek, custom) with environment-variable keys; the DSH default model is unavailable outside DSH.
  - CLI settings can be given with `--ai-provider` / `--ai-base-url` / `--ai-model` (saved to the library's `ai-config.json`) or environment variables. API keys are never accepted as command-line flags; use `OPENAI_API_KEY`, `ARK_API_KEY` / `DOUBAO_API_KEY` / `VOLCENGINE_API_KEY`, `DEEPSEEK_API_KEY`, or `VIDEO_WORKBENCH_AI_API_KEY`.
- Provider-neutral branding ("Video Workbench") and CLI documentation in both READMEs; package metadata (`bin`, keywords, repository links) updated.

### Changed

- Rebranded the README titles, introductions, package description, and keywords from a DSH-first framing to a provider-neutral **Video Workbench** (standalone CLI + DSH sidebar plugin) that works with OpenAI (ChatGPT API), Doubao (Volcengine Ark), DeepSeek, any OpenAI-compatible endpoint, and DSH's default model. DeepSeek Harness remains documented as the sidebar plugin host and is still required to run the sidebar UI and agent tool.

## 0.3.1 — 2026-12-16 (superseded by 0.4.0)

- Intermediate local-only rebranding commit (never released); its documentation changes are included in 0.4.0.

## 0.3.0 — 2026-12-16

AI deep reading is now provider-neutral.

### Added

- **AI model settings** in the panel (Advanced options → AI model settings): choose **DSH default model**, **OpenAI / ChatGPT API**, **Doubao / Volcengine Ark**, **DeepSeek**, or a **custom OpenAI-compatible** endpoint; edit Base URL, model name / Ark inference endpoint ID, and API key.
- Direct OpenAI-compatible Chat Completions client (`lib/ai.js`) with non-streaming requests, clear HTTP error messages (401/403/404/429/5xx), `max_tokens` ↔ `max_completion_tokens` automatic fallback, content-array parsing, and length/content-filter notes.
- Provider presets and settings resolution (`lib/ai-providers.js`): per-provider defaults and key environment variables, Base URL validation, `ai-config.json` for non-secret choices, optional keyless custom endpoints (local Ollama/LM Studio etc.).
- API keys are stored in DSH credential records (`dsh-video-workbench/ai-<provider>`) through the credentials service, or read from environment variables (`OPENAI_API_KEY`, `ARK_API_KEY` / `DOUBAO_API_KEY` / `VOLCENGINE_API_KEY`, `DEEPSEEK_API_KEY`, `VIDEO_WORKBENCH_AI_API_KEY`, or a custom named variable). Keys are never written into the media library, `ai-config.json`, result JSON, reports or job logs; `/state`, the agent tool status and the panel show only configured state and source.
- New HTTP route `POST /api/video-workbench/ai-config` (same DSH auth) for saving/clearing provider settings; the `video_workbench` status output now includes a secret-free `ai` summary.
- Env/config defaults: `VIDEO_WORKBENCH_AI_PROVIDER`, `VIDEO_WORKBENCH_AI_BASE_URL`, `VIDEO_WORKBENCH_AI_MODEL`, `VIDEO_WORKBENCH_AI_API_KEY_ENV` (config: `aiProvider`, `aiBaseUrl`, `aiModel`, `aiApiKeyEnv`).
- Tests for provider presets/URL validation, env key precedence, Chat Completions payloads and fallbacks, credential storage, env-only keys, and end-to-end deep analysis against a mocked API; README/docs updated (English and Chinese).

### Changed

- `deepAnalyzeWithLlm` accepts a resolved backend; the DSH default path (`agentDefaultModel` + `ctx.llm.stream`) remains the default and is unchanged for existing users.
- AI result metadata (`result.ai` / `analysis.json` / report) may include a `providerLabel` for direct API providers (e.g. `OpenAI / ChatGPT API`).

## 0.2.0 — 2026-12-16

First public open-source release. Author and copyright holder: **耳朵Kerber** (© 2026).

### Added

- Author watermark and copyright notice embedded across the project: copyright banners in every runtime source file, panel footer credit, `generator` / copyright blocks in generated reports and artifact metadata, package author, locale metadata, README and LICENSE.

- Portable toolchain discovery across Windows, macOS, and Linux:
  - yt-dlp: portable Python + zipapp (config or tools directory), explicit executable, or `yt-dlp` on `PATH`.
  - ffmpeg / ffprobe: config, environment, portable tools directory, or `PATH`.
  - Whisper: portable Python + models directory, `whisperCommand` / `whisperPython`, or `whisper` on `PATH`.
  - Node.js is optional; `--js-runtimes node` is only passed to yt-dlp when Node.js is found.
- Built-in keyframe and 4×4 contact-sheet pipeline (`lib/frames.js`) used when
  `dsh-bilibili-video-summary` is not installed, so the plugin works standalone.
- Per-user default media library (`~/.dsh/video-workbench`, or `$DSH_HOME/video-workbench`).
- `scripts/smoke.mjs`: live smoke test against real yt-dlp/ffmpeg/Whisper from a normal terminal.
- `scripts/check.mjs`: dependency-free manifest, locale, icon, syntax, and path hygiene checks.
- Dependency-free test suite (`test/workbench.test.mjs`) with GitHub Actions CI for Linux and Windows.
- `README.md` (English), `README.zh-CN.md` (Chinese), `LICENSE` (MIT), `PUBLISHING.md`.

### Changed

- Environment overrides: `VIDEO_WORKBENCH_LIBRARY`, `VIDEO_WORKBENCH_TOOLS_DIR`,
  `VIDEO_WORKBENCH_YTDLP`, `VIDEO_WORKBENCH_FFMPEG`, `VIDEO_WORKBENCH_FFPROBE`,
  `VIDEO_WORKBENCH_WHISPER`, `VIDEO_WORKBENCH_WHISPER_PYTHON`, `VIDEO_WORKBENCH_WHISPER_MODEL`,
  `VIDEO_WORKBENCH_NODE`, `VIDEO_WORKBENCH_SUMMARY_HELPER`.
- Clearer missing-tool errors with install hints.
- `video_workbench` tool description mentions the optional `dsh-bilibili-video-summary` integration.

### Fixed

- Missing `dsh-bilibili-video-summary` no longer blocks learning; frames fall back to the bundled pipeline.
- AI timeout no longer marks the whole learning job as cancelled or discards local analysis.

## 0.1.0 — 2026-12-16

- Initial local release: left-sidebar "Video workbench" panel, yt-dlp download, OpenAI Whisper
  transcription, keyframe contact sheets, deterministic style breakdown, optional AI deep reading,
  library history, and the `video_workbench` agent tool.
