# Changelog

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
