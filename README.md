# Video workbench for DeepSeek Harness

> **Author & copyright holder:** 耳朵Kerber · © 2026 · MIT License

**dsh-video-workbench** adds a **Video workbench** panel to the left sidebar of DeepSeek Harness (DSH). Paste a video link and choose one of two actions:

- **Download video** — save an MP4 (up to 1080p / 720p / best) or an MP3 audio file with local `yt-dlp`.
- **Learn and analyze** — build a local study kit: subtitles, keyframe contact sheets, a measurable style breakdown, and an optional AI deep reading using DSH's current default model.

No API keys of its own, no build step, no npm dependencies. Everything runs through the external tools already on your machine (`yt-dlp`, `ffmpeg`, optional `openai-whisper`) and DSH's own model configuration.

[中文说明](README.zh-CN.md) · [Changelog](CHANGELOG.md) · [Publishing notes](PUBLISHING.md)

![Example contact sheet produced by Video workbench](examples/contact-sheet.jpg)

## Features

- **Left-sidebar entry** (`Video workbench`, film icon) with a full main panel: link inspection, options, live job progress, cancel button, tabbed results, history.
- **Link inspection**: title, uploader, duration, site, views/likes, chapters, description and subtitle availability.
- **Download**: MP4 up to 1080p (default), 720p, best quality, or audio-only MP3; files land in the media library with metadata.
- **Subtitles**: site/creator subtitles are preferred; when missing (or when *Force Whisper* is enabled) local **OpenAI Whisper** transcribes the audio. Outputs `transcript.srt`, `transcript.txt`, `transcript.json`.
- **Keyframes and contact sheets**: 4×4 contact sheets with ASCII indexes. Reuses **dsh-bilibili-video-summary**'s helper when that plugin is installed, otherwise uses a bundled pipeline with the same output layout.
- **Measurable style breakdown**: content form, sampling-based shot-change density, video specs, color palette and brightness/saturation/contrast, speech rate, subtitle length, hook/ending quotes, call-to-action cues, rough top terms, and a reusable imitation guide.
- **Style report**: Markdown report (`report.md`) plus structured `analysis.json`, `result.json`, `meta.json`.
- **Optional AI deep reading** (on by default): calls the current default model through DSH's `llm` service with the timestamped transcript (up to ~16,000 characters), metadata and computed metrics. If the model is unavailable, times out (150 s) or errors, the local report is still saved and the panel offers a retry. Uncheck the option to keep everything local.
- **Agent tool** `video_workbench` with the same operations (`status`, `probe`, `download`, `learn`, `job_status`, `cancel`, `result`, `deep_analyze`).
- **Bilingual panel chrome** (Chinese / English). Generated analysis, subtitles and reports are currently Chinese.

## Requirements

| Component | Needed for | Notes |
| --- | --- | --- |
| DeepSeek Harness | all | Tested with DSH 0.2.x on Windows; client/host APIs follow the standard bundle + Web slot contracts. |
| Node.js ≥ 22 | host bundle | Used by DSH itself. Having `node` on `PATH` also enables yt-dlp's `--js-runtimes node` for sites that need a JS runtime (e.g. YouTube). |
| [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) | download, probe, learn | Required. An `.exe` on `PATH` (Windows) or `yt-dlp` on `PATH` (macOS/Linux), or an explicit path in config. |
| [`ffmpeg`](https://ffmpeg.org/) + `ffprobe` | learn (frames, color, cuts) and MP4/MP3 conversion | Required for the analysis pipeline. Both usually come with the same ffmpeg package. |
| [OpenAI Whisper](https://github.com/openai/whisper) | transcribing videos without site subtitles | Optional. Install `openai-whisper` so `whisper` is on `PATH`, or point `whisperPython` / `whisperCommand` at your installation. Without it, videos with site subtitles still learn normally; videos without subtitles still get frames and metadata with a warning. |
| [dsh-bilibili-video-summary](https://www.npmjs.com/package/dsh-bilibili-video-summary) | reusing its keyframe/contact-sheet helper | Optional. If absent the plugin uses its built-in frames pipeline (`lib/frames.js`). |

Whisper runs on CPU by default in a typical `openai-whisper` install, so a 1-minute video can take about a minute. The `small` model is used by default (change with `whisperModel`).

### Installing the tools

Pick the commands for your OS; reopen DSH (or its launching terminal) after changing `PATH` so the host process sees new executables.

**Windows (PowerShell / winget):**

```powershell
winget install yt-dlp.yt-dlp
winget install Gyan.FFmpeg
# Optional for transcription (Python 3.9–3.12 recommended; this installs a large PyTorch dependency):
pip install -U openai-whisper
```

**macOS (Homebrew):**

```bash
brew install yt-dlp ffmpeg
pip install -U openai-whisper   # optional
```

**Debian / Ubuntu:**

```bash
sudo apt install yt-dlp ffmpeg
pip install -U openai-whisper   # optional
```

> On Windows the plugin intentionally discovers only real executables (`.exe`/`.com`) on `PATH`; `.cmd`/`.bat` shims cannot be spawned safely without a shell. If `yt-dlp` or `whisper` is installed only behind a `.cmd` shim, set `ytDlpCommand` / `whisperCommand` to the real `.exe`, or use the portable layout described below.

## Install the plugin in DSH

### From GitHub (recommended)

Once this repository is pushed to GitHub (see [PUBLISHING.md](PUBLISHING.md)):

1. Open **Plugins → Add plugin** in DSH and paste the repository URL, e.g. `https://github.com/<you>/dsh-video-workbench`, or install from the CLI:
   ```bash
   dsh plugin --profile desktop add github:<you>/dsh-video-workbench
   ```
   Use your DSH profile name if it is not `desktop` (for example `web`). No build step is required.
2. Enable the bundle if DSH asks, then reload/restart DSH.
3. Open **Video workbench** (film icon) in the left sidebar.

### From a local clone

```bash
git clone https://github.com/<you>/dsh-video-workbench.git
```

Then either use **Plugins → Add plugin → local directory** and pick the clone folder, or run DSH's plugin CLI with the local directory as target (or with `plugin_manager install_bundle` when using the agent tool). After editing the source, disable and re-enable the bundle (or restart DSH) so the host loads the fresh modules.

### From npm (if you publish it)

```bash
dsh plugin --profile desktop add dsh-video-workbench
```

The package name `dsh-video-workbench` was unclaimed on npm at the time of writing; check again before publishing.

## Usage

1. Click the film icon in the left sidebar to open **Video workbench**.
2. Paste a video URL (Bilibili, YouTube, Douyin and other yt-dlp sites).
3. Optional: click **Inspect link** to preview the title, author, duration, and whether subtitles already exist.
4. Choose an action:
   - **Download video** saves the file into `downloads/` inside the media library.
   - **Learn and analyze** downloads up to 1080p, prepares subtitles, extracts keyframes and contact sheets, computes metrics, and writes the report.
5. Expand **Advanced options** when needed:
   - Download quality: 1080p MP4 (default), 720p, best, audio-only MP3. (Learn always uses 1080p MP4.)
   - Sign-in state: read cookies from Microsoft Edge or Google Chrome (needed for YouTube and higher-quality Bilibili).
   - Transcription language: auto / Chinese / English.
   - Frame interval: every 2 / 3 / 5 / 8 seconds (auto-widened for long videos, about 192 frames max).
   - Ignore site subtitles and force Whisper.
   - Generate an AI deep reading (checked by default).
6. Follow progress in the job card; cancel any time. When finished, the result opens with four tabs:
   - **Style**: one-line style, tags, metrics, content structure, color palette and contact sheets, imitation guide, AI deep reading.
   - **Subtitles**: source, language, segment count, text volume, speech rate, SRT/TXT downloads, timeline preview.
   - **Video info**: metadata, tags, chapters, description.
   - **Files**: every artifact with download buttons, plus **Open folder** and **Download report**.
7. Recent results are kept in the media library catalog and listed under **Recent work** at the bottom of the panel.

### Outputs

Everything is stored per video under the media library (by default `~/.dsh/video-workbench/`):

```
<library>/
├── catalog.json
├── downloads/<slug>-<hash>/
│   ├── media.mp4 | media.mp3
│   ├── meta.json
│   └── result.json
└── learning/<slug>-<hash>/
    ├── media.mp4
    ├── meta.json
    ├── transcript.srt / transcript.txt / transcript.json / transcript.meta.json
    ├── frames/f_00001.jpg ...
    ├── frames_index.txt
    ├── sheets/sheet_001.jpg ...
    ├── sheets_index.txt
    ├── analysis.json
    ├── report.md
    └── result.json
```

A real sample report is in [`examples/sample-report.md`](examples/sample-report.md).

### Agent tool

Conversations can call `video_workbench` directly:

| Action | Purpose |
| --- | --- |
| `status` | Toolchain state, library folder, active job, recent history. |
| `probe` | Resolve video metadata for a URL. |
| `download` | Start a background download job (`quality`: `1080`, `720`, `best`, `audio`). |
| `learn` | Start a background learning job (`every`, `lang`, `forceWhisper`, `useAi`, `cookiesBrowser`). |
| `job_status` / `cancel` | Poll or cancel a job (uses the active job when `jobId` is omitted). |
| `result` | Read a compact summary of a finished result. |
| `deep_analyze` | Generate or retry the AI deep reading for an existing learn result. |

`download` / `learn` return a `jobId` immediately; only one job runs at a time.

## Optional: dsh-bilibili-video-summary integration

When `dsh-bilibili-video-summary` is installed in the same DSH profile (or `summaryHelper` points at its `lib/video-material.mjs`), the learn pipeline imports its `extractFrames` and `makeContactSheets` functions and records `visuals.pipeline = "dsh-bilibili-video-summary"` in `result.json`. If the plugin is absent, disabled, or its helper fails, the built-in [`lib/frames.js`](lib/frames.js) pipeline produces the same directory layout and index formats. The toolchain status shows the active summary mode.

The plugin does not require the other plugin's `video_material` tool or skill; it only reuses the material helper. The step-by-step AI prompt follows the same "conclusion first, distinguish fact from inference, mark uncertainties" approach.

## Configuration

Tunable values can be set in the plugin row's `config` (in your DSH profile's `cordis.patch.yml` or config editor) or through environment variables read by the DSH host process. Precedence is roughly: explicit config → environment → portable tools directory → `PATH`.

| Config key | Environment variable | Default / meaning |
| --- | --- | --- |
| `libraryDir` | `VIDEO_WORKBENCH_LIBRARY` | `$DSH_HOME/video-workbench` or `~/.dsh/video-workbench` |
| `toolsDir` | `VIDEO_WORKBENCH_TOOLS_DIR` | Optional portable tool layout (see below). Set to empty to disable portable discovery. |
| `ytDlpCommand` | `VIDEO_WORKBENCH_YTDLP` | Path to an `yt-dlp` executable; otherwise `yt-dlp` on `PATH`. |
| `ytDlpPython` + `ytDlpScript` | — | Portable alternative: a Python executable plus `yt-dlp.pyz`. |
| `ffmpegPath` / `ffprobePath` | `VIDEO_WORKBENCH_FFMPEG` / `VIDEO_WORKBENCH_FFPROBE` | Explicit ffmpeg / ffprobe binaries. |
| `nodePath` | `VIDEO_WORKBENCH_NODE` | Path to `node`; needed only for yt-dlp's JS runtime. |
| `whisperCommand` | `VIDEO_WORKBENCH_WHISPER` | Path to a `whisper` executable. |
| `whisperPython` | `VIDEO_WORKBENCH_WHISPER_PYTHON` | Python interpreter used with `-m whisper` (portable Python or a venv with `openai-whisper`). |
| `whisperModelsDir` | — | Directory passed as `--model_dir` when present. |
| `whisperModel` | `VIDEO_WORKBENCH_WHISPER_MODEL` | Model name, default `small`. |
| `summaryHelper` | `VIDEO_WORKBENCH_SUMMARY_HELPER` | Path to `dsh-bilibili-video-summary/lib/video-material.mjs`, or `builtin` to force the built-in frames pipeline. |
| `cookiesBrowser` | — | Default browser for yt-dlp cookies (`edge`, `chrome`, `firefox`, `brave`); the panel option overrides it. |
| `cookiesFile` | — | Netscape-format cookies file passed to yt-dlp when no browser is selected. |

Example profile patch override:

```yaml
- id: video-workbench
  name: dsh-video-workbench
  config:
    libraryDir: "D:/video-library"
    ffmpegPath: "D:/tools/ffmpeg/bin/ffmpeg.exe"
    whisperCommand: "C:/Users/me/AppData/Local/Programs/Python/Python312/Scripts/whisper.exe"
```

`~` is expanded for path settings. Environment variables must be visible to the DSH host process, so restart DSH after changing them.

### Portable `toolsDir` layout

If you want a self-contained toolkit directory, point `toolsDir` / `VIDEO_WORKBENCH_TOOLS_DIR` at a folder with this layout (the plugin checks several of these presence markers to decide it is a toolkit):

```
<toolsDir>/
├── yt-dlp/
│   ├── python/python.exe          (python on macOS/Linux)
│   └── yt-dlp.pyz
├── ffmpeg/bin/ffmpeg.exe, ffprobe.exe
├── node/node.exe                  (optional)
└── whisper/
    ├── python/python.exe          (needs openai-whisper installed)
    └── models/small.pt            (preloaded models)
```

Precedence inside this layout: `yt-dlp.pyz` is run with the portable Python; Whisper runs with `python -m whisper --model <model> --model_dir <models>`.

## Privacy and data boundaries

- Video downloads, frame extraction, color/scene metrics and Whisper transcription are local. The plugin never uploads your video to an external service.
- When **AI deep reading** is enabled, the plugin sends the title, uploader, description (truncated), tags, chapters, a timestamped transcript excerpt (up to about 16,000 characters), and computed metrics to the model selected by DSH's `agentDefaultModel` through DSH's own `llm` service. Cancel the AI checkbox to skip this call entirely.
- AI deep reading does **not** send frames or images to the model; its visual remarks are based on computed metrics and are labelled as inference. Check the contact sheets and transcript for yourself.
- The HTTP API under `/api/video-workbench/*` uses DSH's connection admission (`connection.requestRejection`), serves files only from inside the library directory, and does not expose arbitrary filesystem paths.
- Disabling the plugin removes the sidebar entry, routes and agent tool; files in the media library remain.

## Development and testing

No dependencies to install. From the repository root:

```bash
npm run check     # manifest, locale, icon, exports, syntax/import, path-hygiene checks
npm test          # dependency-free unit + route + client registration tests
npm pack --dry-run
```

On a machine with `ffmpeg` available, also run the built-in frames pipeline integration test. On macOS/Linux:

```bash
RUN_TOOL_INTEGRATION=1 npm test
```

On Windows PowerShell:

```powershell
$env:RUN_TOOL_INTEGRATION = '1'; npm test
```

For a live end-to-end test with real yt-dlp / ffmpeg / Whisper and network access, run the smoke script from a normal terminal (it uses a temporary library by default and never calls an LLM):

```bash
node scripts/smoke.mjs --url "https://www.bilibili.com/video/BV1g71vzmEf4/" --learn --download
# add --whisper to force Whisper, --keep to keep the temporary library for inspection
```

CI (`.github/workflows/ci.yml`) runs checks and tests on Ubuntu and Windows with Node 22, runs the ffmpeg integration test on Ubuntu, and checks `npm pack --dry-run`.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| No **Video workbench** entry in the sidebar | Enable the bundle under **Plugins**, then reload DSH. Check the plugin row's details for load errors. |
| Status chips show tools as not ready | Make sure `yt-dlp`, `ffmpeg`/`ffprobe` and (optionally) `whisper` are on `PATH` for the DSH host process, or set the matching config/env paths. Restart DSH after changing `PATH`. On Windows use `.exe` binaries, not `.cmd` shims. |
| `Inspect link` or download fails with a login/bot check | Select **Sign-in state → Edge/Chrome** under Advanced options, or configure `cookiesFile`. Some Bilibili quality levels need a signed-in browser session. |
| Bilibili returns 412 / 567 or times out | Refresh browser cookies, or check your system proxy. A proxy that cannot reach Bilibili's CDN can cause playback/download errors that look like permission failures. |
| No subtitles in the result | Install `openai-whisper` (or set `whisperPython`/`whisperCommand`), enable **Force Whisper** and learn again. Without Whisper, frames and metadata are still produced with a warning. |
| Whisper transcription is slow | CPU-only Whisper is slow for long videos. Use site subtitles when available, choose `tiny`/`base` via `whisperModel`, or use a GPU-enabled PyTorch/Whisper installation. |
| AI deep reading fails or times out | Configure a default model in DSH, check network/account status, then use **Retry AI deep reading** in the result. The local report is already saved. |
| Opening a GitHub-installed bundle after source changes | Disable and re-enable the bundle or restart DSH; replacing a linked package requires a fresh module load. |

## Known limitations

- Shot-change density is estimated from 1 fps sampling with ffmpeg's `scene > 0.3` filter; it is an approximation, not exact cut detection. Color stats use up to 48 evenly sampled frames.
- Site and automatic subtitles are fetched via yt-dlp; automatic captions may contain rolling duplicate lines. Use **Force Whisper** when in doubt.
- Whisper accuracy varies with audio quality and accents. Transcripts can contain homophone errors in names, models and numbers; the AI prompt asks the model to flag uncertainty, and you should cross-check against the frames.
- The analysis text, subtitles, reports and job messages are produced in Chinese; the panel chrome, buttons, stage names and file labels are localized in English and Chinese.
- One download/learning job at a time. Job state is in memory: a page refresh resumes polling, but restarting the DSH host loses a running job. Re-running a URL reuses an already downloaded video; failed/cancelled re-runs restore the previous derived artifacts (temporary `.staging-*` / `.backup-*` folders may remain only after a hard crash and can be deleted).
- The built-in player/download link streams large videos through the local HTTP API; for multi-GB files open the media library folder directly.
- Not tested with all yt-dlp sites. The current live test target has been Bilibili; YouTube and other sites inherit yt-dlp's requirements (cookies, JS runtime, etc.).

## Watermark, attribution and license

- **Author and copyright holder:** 耳朵Kerber (© 2026). The MIT license in [LICENSE](LICENSE) keeps this copyright notice.
- **Built-in watermark:** every runtime source file carries a copyright banner naming 耳朵Kerber; the panel footer shows `© 2026 耳朵Kerber · dsh-video-workbench`; generated reports and artifact JSON/metadata include a `generator` / copyright watermark block; the plugin metadata (locale files, `package.json` author) names 耳朵Kerber.
- If you fork or redistribute this project, keep the copyright notice, LICENSE and watermark attribution intact.

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 耳朵Kerber.

- Keyframe/contact-sheet format and extraction strategy follow [dsh-bilibili-video-summary](https://www.npmjs.com/package/dsh-bilibili-video-summary) (MIT), reused as an optional integration and reimplemented as a fallback in `lib/frames.js`.
- Uses [yt-dlp](https://github.com/yt-dlp/yt-dlp) (Unlicense), [OpenAI Whisper](https://github.com/openai/whisper) (MIT) and [FFmpeg](https://ffmpeg.org/) (their respective licenses) as separate external programs.
- This project is not affiliated with DeepSeek, Bilibili, YouTube or the referenced tools.
