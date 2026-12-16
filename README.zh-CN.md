# 视频学习台 · dsh-video-workbench

> **作者与著作权人：耳朵Kerber** · © 2026 · MIT License

**dsh-video-workbench** 是一个本地 AI 视频工作台，提供两种用法：**独立命令行工具（CLI，无需 DSH）** 和 **DeepSeek Harness（DSH）侧栏插件**。它支持多家 AI 平台：OpenAI（ChatGPT API）、豆包（火山方舟）、DeepSeek、任意 OpenAI 兼容接口，以及在 DSH 内使用 DSH 默认模型。贴一条视频链接，就可以：

- **下载视频**：用本机 `yt-dlp` 保存 1080p 内 / 720p / 最高画质 MP4，或仅音频 MP3。
- **学习并分析**：生成字幕（站方字幕优先，没有时用本机 **OpenAI Whisper** 转写）、关键帧拼图、可量化的视频风格拆解报告；还可以用任意已支持 AI 平台生成 **AI 深度解读**。

无需构建步骤、零 npm 运行时依赖；本地流水线通过本机外部工具运行（`yt-dlp`、`ffmpeg`、可选的 `openai-whisper`）。你可以在任意终端或能执行 shell 命令的本地 AI 工具里使用**独立 CLI**，也可以在 DeepSeek Harness（DSH）里安装侧栏插件。

[English README](README.md) · [更新记录](CHANGELOG.md) · [发布说明](PUBLISHING.md)

![视频学习台生成的关键帧拼图示例](examples/contact-sheet.jpg)

## 功能

- **独立命令行工具（CLI）**（`bin/video-workbench.mjs`，命令 `video-workbench`）：`status`、`list`、`probe`、`download`、`learn`、`result`、`deep-analyze`，支持 `--json` 机器可读输出；在 Windows / macOS / Linux 上无需 DeepSeek Harness 即可运行。
- **DSH 左侧栏入口**：胶片图标「视频学习台」+ 同名主面板；包含链接解析、高级选项、实时进度与取消、结果标签页、最近处理历史。
- **链接解析**：标题、作者、时长、站点、播放/点赞、章节、简介与字幕可用性。
- **下载**：1080p 内 MP4（默认）、720p、最高画质或仅音频 MP3，保存到媒体库并写入元数据。
- **字幕**：站方字幕优先；没有字幕或勾选「强制 Whisper」时调用本机 Whisper 转写，产物为 `transcript.srt`、`transcript.txt`、`transcript.json`。
- **关键帧与拼图**：每 2–8 秒抽帧（长视频自动放宽，最多约 192 帧），拼成 4×4 接触印相纸并输出 ASCII 索引。若同一 DSH 档案里装了 **dsh-bilibili-video-summary**，优先复用它的抽帧/拼图函数；未安装或调用失败时自动使用内置管线（输出格式一致）。
- **风格拆解**：内容形态、抽样镜头切换密度、画面规格、主色板与亮度/饱和度/对比度、口播速度、字幕句长、开头钩子、推进脉络、收尾与互动引导、粗略高频词、可复用的仿写要点。
- **报告产物**：`report.md`、`analysis.json`、`result.json`、`meta.json`。
- **可选 AI 深度解读**（DSH 面板默认开启；独立 CLI 默认关闭，需显式 `--ai`）：在「高级选项 → AI 模型设置」（DSH 面板）或 `--ai-provider` / 环境变量（CLI）中切换后端：
  - **DSH 默认模型**（默认，无需 API Key），走 DSH 的 `llm` 服务；
  - **OpenAI / ChatGPT API**、**豆包 / 火山方舟**、**DeepSeek** 或**自定义 OpenAI 兼容** Chat Completions 接口，可填自己的 Base URL、模型名与 API Key。
  - 启用后会把带时间戳的转写稿摘录（最多约 16000 字符）、元数据和计算指标发给所选模型；失败/超时（150 秒）不会丢掉本地结果，可在结果页重试；取消勾选则完全不调用模型。
  - API Key 存入 DSH 凭据库（`dsh-video-workbench/ai-<provider>`）或从环境变量读取，不会写入媒体库、`ai-config.json` 或生成结果。
- **DSH Agent 工具 `video_workbench`**：与面板共用同一套服务，动作有 `status / probe / download / learn / job_status / cancel / result / deep_analyze`。
- **界面中英双语**：面板框架、按钮、阶段与文件标签支持中文/English；分析正文、字幕和报告目前固定为中文。

## 环境要求

| 组件 | 用途 | 说明 |
| --- | --- | --- |
| DeepSeek Harness（DSH） | **仅 DSH 侧栏插件需要** | 独立 CLI 不需要。已在 DSH 0.2.x（Windows）实测；遵循标准 bundle + Web slot 接口。 |
| Node.js ≥ 22 | CLI 与 DSH bundle | DSH 自身需要，独立 CLI 也必须。若 `node` 在 `PATH` 中，yt-dlp 会额外获得 `--js-runtimes node`（YouTube 等站点可能需要）。 |
| [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) | 解析、下载、学习 | 必需。`PATH` 中可执行的 `yt-dlp`（Windows 需要 `yt-dlp.exe`），或在配置里写明确路径。 |
| [`ffmpeg`](https://ffmpeg.org/) + `ffprobe` | 抽帧、色彩/镜头分析、音视频合并与转码 | 学习功能必需，下载 MP4/MP3 也依赖。 |
| [OpenAI Whisper](https://github.com/openai/whisper) | 无站方字幕时语音转写 | 可选。安装 `openai-whisper` 并确保 `whisper` 在 `PATH` 中，或用 `whisperPython` / `whisperCommand` 指定。没有 Whisper 时，有站方字幕的视频照常学习；无字幕视频仍会生成关键帧和报告，但带一条警告。 |
| [dsh-bilibili-video-summary](https://www.npmjs.com/package/dsh-bilibili-video-summary) | 复用其抽帧/拼图辅助函数 | 可选。没有它时使用内置 `lib/frames.js`。 |
| OpenAI / 豆包 / DeepSeek / 自定义 API Key | 用非 DSH 模型做 AI 深度解读 | 可选。用 DSH 默认模型不需要 Key；在面板配置提供商与 API Key，Key 存入 DSH 凭据库或用环境变量。 |

Whisper 常见安装方式是 CPU 推理：1 分钟视频大约需要 1 分钟转写；默认使用 `small` 模型（可用 `whisperModel` 修改）。

### 安装外部工具

按系统选择命令；改完 `PATH` 后要重启 DSH（或重新打开启动 DSH 的终端），宿主进程才能看到新命令。

**Windows（PowerShell / winget）：**

```powershell
winget install yt-dlp.yt-dlp
winget install Gyan.FFmpeg
# 可选：语音转写（建议 Python 3.9–3.12；会安装较大的 PyTorch）
pip install -U openai-whisper
```

**macOS（Homebrew）：**

```bash
brew install yt-dlp ffmpeg
pip install -U openai-whisper   # 可选
```

**Debian / Ubuntu：**

```bash
sudo apt install yt-dlp ffmpeg
pip install -U openai-whisper   # 可选
```

> Windows 上插件只自动发现 `.exe` / `.com`（不能用 shell 安全地直接启动 `.cmd` / `.bat` 转发脚本）。如果 `yt-dlp` 或 `whisper` 只有 `.cmd`，请在配置中填写真正的 `.exe` 路径，或使用下面的便携目录布局。

## 独立 CLI（不需要 DSH）

仓库自带一个零依赖 CLI（`bin/video-workbench.mjs`），使用与 DSH 插件相同的本地流水线，不依赖 DeepSeek Harness。需要 Node.js ≥ 22 和 `yt-dlp`、`ffmpeg`/`ffprobe`（在 PATH 中或通过环境变量配置）；Whisper 可选。支持 **Windows / macOS / Linux**；任何能执行 shell 命令的终端或本地 AI 工具都能调用它。加 `--json` 会在 stdout 输出单个机器可读 JSON（不输出进度）。

```bash
git clone https://github.com/2199830642/openVideo.git
cd openVideo

node bin/video-workbench.mjs status
node bin/video-workbench.mjs probe "https://www.bilibili.com/video/BV..."
node bin/video-workbench.mjs download "https://www.bilibili.com/video/BV..." --quality 720
node bin/video-workbench.mjs learn "https://www.bilibili.com/video/BV..." --every 3 --json
node bin/video-workbench.mjs list
node bin/video-workbench.mjs result <resultId>
node bin/video-workbench.mjs deep-analyze <resultId> --json
node bin/video-workbench.mjs --help
```

- 可选：在仓库目录执行一次 `npm link`（不会安装依赖），之后可直接用 `video-workbench` 命令；也可以继续用 `node bin/video-workbench.mjs`。
- 媒体库：`--library <目录>`，或 `VIDEO_WORKBENCH_LIBRARY`，默认 `~/.dsh/video-workbench`（在这个项目的源码布局下使用 `项目-视频学习台/02-媒体库`）。
- 输出：默认打印人读摘要；`--json` 输出 `{ ok, command, data }` 或失败时 `{ ok: false, error, code }`（退出码 1）。用法错误退出码 2。

### CLI 里的 AI（默认关闭）

**不带 `--ai`（也不运行 `deep-analyze`）时，CLI 不会调用任何 AI API，也不会使用任何 AI API Key / Token。** 它只运行本机工具（yt-dlp、ffmpeg、可选 Whisper）；CLI 的 `learn` 默认 `useAi: false`。

要在 CLI 里生成 AI 深度解读，显式加 `--ai` 并配置一个直连的 **OpenAI 兼容 API 提供商**。独立 CLI 不能使用 DSH 默认模型；API Key 只从**环境变量**读取（不提供命令行 Key 参数），启用 AI 后会按该提供商正常计费：

```bash
# OpenAI / ChatGPT API
OPENAI_API_KEY=sk-... node bin/video-workbench.mjs learn "URL" --ai --ai-provider openai --ai-model gpt-4o-mini

# 豆包 / 火山方舟（模型填模型名或推理接入点 ID）
ARK_API_KEY=... node bin/video-workbench.mjs learn "URL" --ai --ai-provider doubao --ai-model ep-...

# DeepSeek
DEEPSEEK_API_KEY=... node bin/video-workbench.mjs learn "URL" --ai --ai-provider deepseek

# 自定义 / 本地 OpenAI 兼容接口（本地服务可不填 Key）
node bin/video-workbench.mjs learn "URL" --ai --ai-provider custom --ai-base-url http://127.0.0.1:11434/v1 --ai-model my-model

# 为已有结果重试/生成 AI 解读
OPENAI_API_KEY=sk-... node bin/video-workbench.mjs deep-analyze <resultId> --ai-provider openai --ai-model gpt-4o-mini --json
```

- `--ai-provider` / `--ai-base-url` / `--ai-model` 会作为非敏感设置保存到 `<library>/ai-config.json`。
- 环境变量：`VIDEO_WORKBENCH_AI_PROVIDER`、`VIDEO_WORKBENCH_AI_BASE_URL`、`VIDEO_WORKBENCH_AI_MODEL`；Key：`OPENAI_API_KEY`、`ARK_API_KEY` / `DOUBAO_API_KEY` / `VOLCENGINE_API_KEY`、`DEEPSEEK_API_KEY`、`VIDEO_WORKBENCH_AI_API_KEY`。
- 独立 CLI 没有 DSH 凭据库，面板式保存的 Key 只在 DSH 内有效；CLI 请用环境变量。
- **平台说明**：CLI 可在任何装得动 Node.js + yt-dlp + ffmpeg 的系统上运行，任何**能执行 shell 的** AI 客户端（本地 Agent、IDE Agent、DSH 等）都可以调用它。ChatGPT、豆包等纯网页版聊天本身不能直接执行你电脑上的命令，若要它们接入，需要能执行命令的客户端或额外套一层 MCP / 远程服务。

## 安装到 DSH

### 从 GitHub 安装（推荐）

仓库地址：[`2199830642/openVideo`](https://github.com/2199830642/openVideo)。

1. 在 DSH 里打开 **Plugins → Add plugin**，粘贴仓库地址，例如 `https://github.com/2199830642/openVideo`；或者用命令行：
   ```bash
   dsh plugin --profile desktop add github:2199830642/openVideo
   ```
   如果你的 DSH 档案名不是 `desktop`（例如 `web`），换成对应名字。无需构建步骤。
2. 如 DSH 询问是否启用，选择启用，然后刷新页面或重启 DSH。
3. 左侧栏点胶片图标 **视频学习台**。

### 从本地克隆安装

```bash
git clone https://github.com/2199830642/openVideo.git
```

用 **Plugins → Add plugin → 本地目录** 选择克隆下来的文件夹，或者用 DSH 插件 CLI / 会话里的 `plugin_manager install_bundle` 安装本地目录。改了源码后，把 bundle 关再开（或重启 DSH）让新模块生效。

### 从 npm 安装（如果发布到 npm）

```bash
dsh plugin --profile desktop add dsh-video-workbench
```

写这份说明时 `dsh-video-workbench` 在 npm 上还未被占用，发布前请再确认。

## 在 DSH 里使用（侧栏插件）

1. 左侧栏点胶片图标打开 **视频学习台**。
2. 粘贴视频链接（B 站、YouTube、抖音等 yt-dlp 支持的站点）。
3. 可选：点「解析链接」先看标题、作者、时长与有没有现成字幕。
4. 选择动作：
   - **下载视频**：保存到媒体库 `downloads/`。
   - **学习并分析**：下载 ≤1080p 视频，准备字幕与关键帧拼图，计算指标并生成报告。
5. 需要时展开「高级选项」：
   - 下载画质：1080p 内 MP4（默认）/ 720p / 最高画质 / 仅音频 MP3（学习固定 1080p MP4）。
   - 登录态：读取 Edge / Chrome cookies（YouTube、B 站高清常用）。
   - 转写语言：自动识别 / 中文 / English。
   - 抽帧间隔：每 2 / 3 / 5 / 8 秒（长视频自动放宽，约 192 帧封顶）。
   - 忽略站方字幕，强制 Whisper。
   - 学习后生成 AI 深度解读（默认勾选）。
   - **AI 模型设置**：切换 DSH 默认模型 / OpenAI（ChatGPT API）/ 豆包（火山方舟）/ DeepSeek / 自定义 OpenAI 兼容，填 Base URL、模型名、API Key；面板会显示当前配置及是否就绪。
6. 进度卡片可随时取消。完成后结果页有四个标签：
   - **风格拆解**：一句话风格、标签、指标、内容结构、色板与拼图、仿写要点、AI 深度解读；
   - **字幕文稿**：字幕来源、语言、段数、文本量、口播速度、SRT/TXT 下载、时间轴预览；
   - **视频信息**：元数据、标签、章节、简介；
   - **文件**：全部产物下载、「打开文件夹」、「下载报告」。
7. 历史记录在面板底部「最近处理」，重启 DSH 后仍在。

### 产物目录

默认媒体库：`~/.dsh/video-workbench/`（若设置了 `DSH_HOME` 则为 `$DSH_HOME/video-workbench/`）。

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

真实样例见 [`examples/sample-report.md`](examples/sample-report.md)。

### Agent 工具

对话中可以直接调用 `video_workbench`：

| action | 用途 |
| --- | --- |
| `status` | 工具链状态、媒体库目录、活动任务、最近历史 |
| `probe` | 解析视频元数据 |
| `download` | 启动后台下载（`quality`: `1080` / `720` / `best` / `audio`） |
| `learn` | 启动后台学习（`every`、`lang`、`forceWhisper`、`useAi`、`cookiesBrowser`） |
| `job_status` / `cancel` | 查询进度或取消任务（省略 `jobId` 表示当前活动任务） |
| `result` | 读取已完成结果的摘要 |
| `deep_analyze` | 为已有 learn 结果补生成/重试 AI 深度解读 |

下载/学习会立刻返回 `jobId`；同一时间只运行一个任务。

## 可选：与 dsh-bilibili-video-summary 集成

如果同一 DSH 档案里安装了 `dsh-bilibili-video-summary`（或用 `summaryHelper` 指向它的 `lib/video-material.mjs`），学习流程会动态导入它的 `extractFrames` / `makeContactSheets`，并在 `result.json` 里记录 `visuals.pipeline = "dsh-bilibili-video-summary"`。如果它没有安装、被禁用或调用失败，则使用内置 [`lib/frames.js`](lib/frames.js)，产物目录与索引格式保持一致。工具链状态会显示当前使用的抽帧管线。

本插件不依赖对方的 `video_material` 工具或 skill，只复用素材辅助函数；AI 提示词沿用「结论先行、区分事实与推断、存疑标注」的方法论。

## AI 模型提供商（ChatGPT API、豆包、DeepSeek、自定义）

**AI 深度解读**支持 5 种后端。推荐在面板「高级选项 → AI 模型设置」中切换，选择会保存为媒体库里的非敏感 `ai-config.json`；也可以用插件 config 或环境变量预设。

| 提供商 | 预设 Base URL | 模型填写说明 | API Key 来源 |
| --- | --- | --- | --- |
| DSH 默认模型 | — | 使用 DSH 当前选择的模型（`agentDefaultModel`） | 不需要 |
| OpenAI / ChatGPT API | `https://api.openai.com/v1` | 预设示例 `gpt-4o-mini`，可改成你账号可用的任意模型 | 面板存入 DSH 凭据库；或 `OPENAI_API_KEY` |
| 豆包 / 火山方舟 | `https://ark.cn-beijing.volces.com/api/v3` | 必填；填支持的模型名或方舟推理接入点 ID（常见 `ep-` 开头） | 面板存入 DSH 凭据库；或 `ARK_API_KEY` / `DOUBAO_API_KEY` / `VOLCENGINE_API_KEY` |
| DeepSeek | `https://api.deepseek.com/v1` | 默认 `deepseek-chat` | 面板存入 DSH 凭据库；或 `DEEPSEEK_API_KEY` |
| 自定义 OpenAI 兼容 | —（必填） | 必填；填你的网关/本地服务的模型 ID | 可选；需要时用 `VIDEO_WORKBENCH_AI_API_KEY` |

说明：

- **ChatGPT API 与 ChatGPT 会员不同**：插件调用 OpenAI 的 API（Chat Completions）。ChatGPT 网页版会员不能直接当 API Key 用，需要到 OpenAI 平台创建 API Key。
- **豆包**：在火山方舟控制台创建 API Key，并创建/获取推理接入点（或账号、地域可用的模型 ID）；把模型名或 `ep-...` 接入点 ID 填进模型字段。方舟 OpenAI 兼容接口根地址通常是 `https://ark.cn-beijing.volces.com/api/v3`。
- **自定义兼容接口**：任何提供 OpenAI 兼容 `POST /chat/completions` 的服务都可以（如 Ollama、LM Studio、OpenRouter、OneAPI/LiteLLM 网关）。根地址一般以 `/v1` 结尾，插件会自动拼 `/chat/completions`。本地无鉴权服务可以把 API Key 留空。
- **Base URL 格式**：填 `http://` 或 `https://` 开头的根地址，填到 `/v1` 或 `/api/v3` 即可；不接受 URL 内的用户名/密码；如果填了完整的 `/chat/completions` 地址则原样使用。
- **模型名会随时间和账号/地域变化**：遇到 404 或 “model not found” 时更新模型名；豆包请填准确的推理接入点 ID。
- 选择非 DSH 提供商后，插件会把系统提示词和同一份转写稿/元数据/指标直接发到该提供商的 Chat Completions 接口，不经过 DSH 的 `llm` 路由。
- 不同提供商的 API Key 分开保存；点「清除 API Key」只删除当前提供商在本插件下的凭据记录。

### 用环境变量配置

环境变量由 DSH 宿主进程读取，适合共享机器或 CI。面板保存过的选择会覆盖 config/环境变量的 provider/baseUrl/model；API Key 每次请求单独解析（优先 DSH 凭据记录，其次指定变量、该提供商常用变量、`VIDEO_WORKBENCH_AI_API_KEY`）。

```bash
# 例：豆包 + 环境变量（修改环境变量后需重启 DSH）
VIDEO_WORKBENCH_AI_PROVIDER=doubao
VIDEO_WORKBENCH_AI_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
VIDEO_WORKBENCH_AI_MODEL=ep-your-endpoint-id
ARK_API_KEY=your-ark-api-key
```

`aiApiKeyEnv` / `VIDEO_WORKBENCH_AI_API_KEY_ENV` 可指定优先检查的自定义环境变量名。API Key 不要写进插件 config 或 `ai-config.json`。

## 配置

可以在 DSH 档案的 `cordis.patch.yml`（或配置编辑器）里覆盖插件行的 `config`，也可以在启动 DSH 前设置环境变量。优先级大致为：显式 config → 环境变量 → 便携工具目录 → `PATH`。（面板保存的 AI 设置位于 `<libraryDir>/ai-config.json`，会优先覆盖 provider/baseUrl/model；API Key 只存在 DSH 凭据记录或环境变量里。）

| 配置项 | 环境变量 | 默认值 / 说明 |
| --- | --- | --- |
| `libraryDir` | `VIDEO_WORKBENCH_LIBRARY` | `$DSH_HOME/video-workbench` 或 `~/.dsh/video-workbench` |
| `toolsDir` | `VIDEO_WORKBENCH_TOOLS_DIR` | 可选的便携工具目录（见下）；传空字符串可关闭便携发现 |
| `ytDlpCommand` | `VIDEO_WORKBENCH_YTDLP` | `yt-dlp` 可执行文件；默认在 `PATH` 查找 |
| `ytDlpPython` + `ytDlpScript` | — | 便携方案：Python 可执行文件 + `yt-dlp.pyz` |
| `ffmpegPath` / `ffprobePath` | `VIDEO_WORKBENCH_FFMPEG` / `VIDEO_WORKBENCH_FFPROBE` | 显式指定 ffmpeg / ffprobe |
| `nodePath` | `VIDEO_WORKBENCH_NODE` | Node.js 路径；只用于 yt-dlp 的 JS runtime |
| `whisperCommand` | `VIDEO_WORKBENCH_WHISPER` | `whisper` 可执行文件 |
| `whisperPython` | `VIDEO_WORKBENCH_WHISPER_PYTHON` | 用 `python -m whisper` 运行的解释器（便携 Python 或装了 openai-whisper 的 venv） |
| `whisperModelsDir` | — | 存在时作为 `--model_dir` 传给 Whisper |
| `whisperModel` | `VIDEO_WORKBENCH_WHISPER_MODEL` | 模型名，默认 `small` |
| `summaryHelper` | `VIDEO_WORKBENCH_SUMMARY_HELPER` | `video-material.mjs` 路径，或写 `builtin` 强制内置抽帧管线 |
| `cookiesBrowser` | — | yt-dlp 默认读取的浏览器 cookies（`edge` / `chrome` / `firefox` / `brave`），面板选项优先 |
| `cookiesFile` | — | 未选择浏览器时传给 yt-dlp 的 Netscape 格式 cookies 文件 |
| `aiProvider` | `VIDEO_WORKBENCH_AI_PROVIDER` | 无面板保存时的默认提供商：`dsh`（默认）/ `openai` / `doubao` / `deepseek` / `custom` |
| `aiBaseUrl` | `VIDEO_WORKBENCH_AI_BASE_URL` | 无面板保存时的 Base URL；留空用预设默认值 |
| `aiModel` | `VIDEO_WORKBENCH_AI_MODEL` | 无面板保存时的模型名/接入点 ID；留空用预设默认值（`gpt-4o-mini`、`deepseek-chat`，豆包/自定义为空） |
| `aiApiKeyEnv` | `VIDEO_WORKBENCH_AI_API_KEY_ENV` | 可选：优先检查的环境变量名 |
| — | `VIDEO_WORKBENCH_AI_API_KEY` | 通用 API Key 兜底变量（也是 `custom` 的常用变量） |
| — | `OPENAI_API_KEY`、`ARK_API_KEY` / `DOUBAO_API_KEY` / `VOLCENGINE_API_KEY`、`DEEPSEEK_API_KEY` | 各提供商专用 API Key 环境变量 |

示例（只改你自己的 DSH 档案 patch，不要改插件仓库里的 patch）：

```yaml
- id: video-workbench
  name: dsh-video-workbench
  config:
    libraryDir: "D:/video-library"
    ffmpegPath: "D:/tools/ffmpeg/bin/ffmpeg.exe"
    whisperCommand: "C:/Users/me/AppData/Local/Programs/Python/Python312/Scripts/whisper.exe"
```

路径类配置支持 `~`。环境变量必须对 DSH 宿主进程可见，修改后重启 DSH。

### 可选便携 `toolsDir` 布局

```
<toolsDir>/
├── yt-dlp/
│   ├── python/python.exe          （macOS/Linux 为 python）
│   └── yt-dlp.pyz
├── ffmpeg/bin/ffmpeg.exe, ffprobe.exe
├── node/node.exe                  （可选）
└── whisper/
    ├── python/python.exe          （需已安装 openai-whisper）
    └── models/small.pt            （预置模型）
```

插件会检查目录里是否有若干标志文件来判断它是不是工具目录；yt-dlp 用便携 Python 运行 `yt-dlp.pyz`，Whisper 用 `python -m whisper --model <model> --model_dir <models>`。

## 隐私与数据边界

- 视频下载、抽帧、画面指标与 Whisper 转写都在本机完成，不会把视频上传到外部服务。
- 开启 **AI 深度解读** 时，插件会把标题、作者、简介（截断）、标签、章节、带时间戳的转写稿摘录（最多约 16000 字符）和计算指标发给所选模型。选 **DSH 默认模型** 时通过 DSH 自己的 `llm` 服务；选 **OpenAI / 豆包 / DeepSeek / 自定义** 时直接发到对应提供商的 Chat Completions 接口。取消勾选即可完全不调用模型。
- **API Key 处理**：面板填写的 Key 作为 DSH 凭据记录（`dsh-video-workbench/ai-<provider>`）保存，不会出现在 `ai-config.json`、`result.json`、`analysis.json`、报告或任务日志里；环境变量形式的 Key 留在宿主进程环境中。面板和 Agent 状态只显示是否已配置及来源（凭据库 / 环境变量名），不会返回值本身。
- AI 深度解读**不会**把关键帧图片发给模型；它对画面的描述只来自程序指标，并会标注为推断，请对照拼图与字幕原文核查。
- **独立 CLI**：不带 `--ai`（也不运行 `deep-analyze`）时不会调用任何 AI API、不需要任何 AI API Key，只运行本机工具；带 `--ai` 时才会把转写稿/元数据/指标直接发给 `--ai-provider` 或环境变量指定的提供商，并使用环境变量中的 API Key。CLI **不使用任何 GitHub Token、DSH 登录态或 DSH 凭据库**，也不会调用 GitHub API。
- `/api/video-workbench/*` 路由复用 DSH 的 `connection.requestRejection` 鉴权；文件接口只允许访问媒体库目录内部，不暴露任意路径。
- 禁用插件会移除侧栏入口、路由和 Agent 工具，但媒体库里的文件保留。

## 开发与测试

不需要 `npm install`，在仓库根目录直接运行：

```bash
npm run check       # 清单、locale、图标、exports、模块语法与路径卫生检查
npm test            # 无外部依赖的单元 / 路由 / 客户端注册测试
npm pack --dry-run  # 检查将要发布的文件
```

装有 `ffmpeg` 的机器上，还可以跑内置抽帧管线的集成测试。macOS / Linux：

```bash
RUN_TOOL_INTEGRATION=1 npm test
```

Windows PowerShell：

```powershell
$env:RUN_TOOL_INTEGRATION = '1'; npm test
```

要在真实 `yt-dlp` / `ffmpeg` / Whisper 和网络环境下做端到端冒烟测试，请在普通终端运行（默认使用临时媒体库，不调用大模型）：

```bash
node scripts/smoke.mjs --url "https://www.bilibili.com/video/BV1g71vzmEf4/" --learn --download
# 加 --whisper 强制 Whisper；加 --keep 保留临时媒体库方便查看
```

CLI 快速检查（不需要网络）：

```bash
node bin/video-workbench.mjs --version
node bin/video-workbench.mjs --help
node bin/video-workbench.mjs status --json
# 真实本地流水线测试（临时媒体库；不带 --ai 不调用任何 AI）：
node bin/video-workbench.mjs learn "https://www.bilibili.com/video/BV1g71vzmEf4/" --library /tmp/video-library-test --json
```

CI（`.github/workflows/ci.yml`）会在 Ubuntu 与 Windows + Node 22 上运行检查和测试，在 Ubuntu 上额外安装 ffmpeg 跑集成测试，并执行 `npm pack --dry-run`。单元测试也覆盖 CLI 参数解析与命令分发（含默认不调 AI、AI 未就绪提前报错）。

## 常见问题

| 现象 | 处理 |
| --- | --- |
| 左侧栏没有「视频学习台」 | 在 **Plugins** 里确认已启用该 bundle，然后刷新/重启 DSH；查看插件详情里的加载错误。 |
| 状态标签显示工具有问题 | 确认 `yt-dlp`、`ffmpeg`/`ffprobe`、可选的 `whisper` 在 DSH 宿主进程的 `PATH` 上，或用配置/环境变量指定路径。改完 `PATH` 后重启 DSH。Windows 请用 `.exe` 而不是 `.cmd`。 |
| 「解析链接」或下载提示登录/机器人验证 | 在高级选项里把「登录态」改为 Edge/Chrome，或配置 `cookiesFile`；B 站部分清晰度需要已登录的浏览器。 |
| B 站 412 / 567 或超时 | 刷新浏览器 cookies，或检查系统代理；无法访问 B 站 CDN 的代理会导致看起来像权限问题的下载错误。 |
| 结果里没有字幕 | 安装 `openai-whisper`（或配置 `whisperPython`/`whisperCommand`），勾选「强制 Whisper」重新学习；没有 Whisper 时仍会生成关键帧和元数据，并给出警告。 |
| Whisper 很慢 | CPU 版 Whisper 对长视频较慢；优先用站方字幕，或把 `whisperModel` 换成 `tiny`/`base`，或使用 GPU 版 PyTorch/Whisper。 |
| AI 深度解读失败/超时 | 在「高级选项 → AI 模型设置」检查当前提供商：DSH 默认模型需在 DSH 里配置好默认模型；API 提供商检查 Base URL、模型名/豆包接入点 ID、API Key（401）、额度/限流（429）与网络/代理，然后在结果页点「重试 AI 深度解读」；本地报告已经保存。 |
| API Key 处提示「DSH 凭据服务不可用」 | 改用环境变量保存 Key（如 `OPENAI_API_KEY` 或 `VIDEO_WORKBENCH_AI_API_KEY`），并重启 DSH。 |
| API 提供商返回 404 / “model not found” | 检查模型 ID（或豆包推理接入点 ID）与 Base URL 根地址；OpenAI 模型名会变化，请改成账号可用的模型。 |
| 改了源码后不生效 | 把 bundle 关再开或重启 DSH；本地链接包需要重新加载模块。 |

## 已知限制

- 镜头切换密度用 ffmpeg 1 fps 抽样 + `scene > 0.3` 估算，是近似值；色彩统计最多采样 48 帧。
- 站方与自动字幕经 yt-dlp 获取；自动字幕可能有滚动重复行，存疑时用「强制 Whisper」。
- Whisper 受音质与口音影响，人名、型号、数字可能出现同音错字；AI 提示词会要求标注存疑，也请对照关键帧和字幕核查。
- 分析正文、字幕、报告和任务消息目前为中文；面板框架、按钮、阶段和文件标签提供中/英双语。
- 同一时间只运行一个下载/学习任务；任务状态在内存中，刷新页面会继续轮询，但重启 DSH 会丢失正在运行的任务。重跑同一 URL 会复用已下载视频；失败或取消时旧产物会从备份恢复（只有宿主被强制结束才可能留下 `.staging-*` / `.backup-*` 临时目录，可手动删除）。
- 浏览器下载大视频走本地 HTTP 流式接口；数 GB 的大文件建议直接到媒体库目录取。
- 未对所有 yt-dlp 站点做实测，目前实时测试目标是 B 站；YouTube 等站点沿用 yt-dlp 自身的 cookies、JS runtime 等要求。
- 非 DSH 提供商走 OpenAI 兼容 Chat Completions 协议（非流式）；不支持 Azure 原生路由、Responses-only 模型或各家的专有特性。OpenAI 的预设模型名可能需要随时间更新，豆包需要你自己填写接入点/模型 ID。真实 API 调用取决于你的账号；测试套件用模拟 HTTP 响应覆盖了协议逻辑，DSH 默认模型路径有实时测试覆盖。
- AI 输出因提供商和模型而异；插件只靠提示词要求“存疑标注”，无法核验模型生成内容的事实性。
- **独立 CLI 限制**：AI 默认关闭；不能使用 DSH 默认模型，启用 AI 需要配置 API 提供商和环境变量 Key；CLI 没有保存 Key 的界面/凭据库（用环境变量）；一个 CLI 进程同时只跑一个任务，并且需要本机 shell 权限；ChatGPT / 豆包等纯网页版聊天不能直接调用本机 CLI，需要 MCP/远程桥接。
- 插件本体（侧栏 UI 与 Agent 工具）仍依赖 DeepSeek Harness 运行；只有独立 CLI 不需要 DSH。

## 水印、署名与许可

- **作者与著作权人：耳朵Kerber（© 2026）**。MIT 许可（见 [LICENSE](LICENSE)）要求保留版权声明。
- **底层水印**：全部运行时代码文件顶部都有署名耳朵Kerber的版权水印头；面板页脚显示 `© 2026 耳朵Kerber · dsh-video-workbench`；生成的学习报告、`result.json`、`analysis.json`、`meta.json`、字幕元数据内嵌 `generator` / 版权水印字段；插件元数据（locale 说明、`package.json` author）也署名耳朵Kerber。
- 如果 fork 或二次分发，请保留版权声明、LICENSE 与上述水印署名，不得去除或替换作者信息。

MIT 许可，见 [LICENSE](LICENSE)。Copyright (c) 2026 耳朵Kerber。

- 抽帧/拼图的格式与策略参考 [dsh-bilibili-video-summary](https://www.npmjs.com/package/dsh-bilibili-video-summary)（MIT）：已安装时作为可选集成复用，未安装时由 `lib/frames.js` 重新实现。
- 通过外部程序使用 [yt-dlp](https://github.com/yt-dlp/yt-dlp)（Unlicense）、[OpenAI Whisper](https://github.com/openai/whisper)（MIT）与 [FFmpeg](https://ffmpeg.org/)（遵循各自许可）。
- 本项目与 DeepSeek、Bilibili、YouTube 及上述工具官方无关。
