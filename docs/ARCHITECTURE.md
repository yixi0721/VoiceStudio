# 架构、构建与升级

## 边界

本机公共工具中已配置 Node 24、pnpm 11、.NET SDK 和 Inno Setup。未发现 cargo。选用 Electron 45.8.2 的独立 Windows 宿主，复用 Chromium 的排版、窗口和媒体能力，减少额外编译链。代价是安装体积与常驻内存较大。Windows 11 22H2 及以上使用原生 Acrylic 搭配中性半透明玻璃层和 backdrop-filter，深浅主题均无背景渐变。关闭磨砂玻璃后采用不透明底色。未嵌入原版 Gradio 网页。后端通过匿名管道交换任务数据，不为桌面 UI 额外开放 HTTP 端口。

## 代码入口

|模块|职责|
|---|---|
|src/main.cjs、preload.cjs|单实例、托盘、窗口记忆、导航限制、沙箱隔离和 IPC。渲染器没有 Node 权限|
|src/host.cjs、storage.cjs、downloader.cjs、zip-safe.cjs、local-api.cjs|多表 SQLite WAL 存储与增量切片保存、受控主进程模型下载队列（.part 断点续传、SHA-256 校验、HF 镜像与安全 ZIP 解包）、环境自动探测、常驻 NDJSON Python Sidecar 调度、文件保护及默认关闭的 127.0.0.1 受控 OpenAI 兼容 API|
|src/store.ts、lexicon.ts、subtitles.ts|跨页面状态、脏切片持久化、多配音工程、发音词典预览、多候选抽卡切换及反向 SRT 字幕生成|
|src/index.tsx、ui.css、widgets.tsx|三栏布局、标题栏、主题、字段与弹窗|
|src/interaction.tsx、motion.css|主题与系统设置、导航高亮、专注、快捷键、音色快选、生成状态、材质和动效变量|
|src/playback.tsx、samples.js|播放器、可拖动波形、试听控制和采样归约 Web Worker|
|src/library.tsx、tools.tsx、settings.tsx|批量、音色、历史、音频、训练、模型与系统设置|
|backend/common.py、worker.py|只使用原版 runtime 的 Python，支持单次 stdin JSON 与 `--daemon` 常驻 NDJSON 模式，缓存 WAV 时长探测。stdout 的 @studio 行返回 progress、error 或 result|
|backend/service.py、adapters.py|在本机回环启动原版标准或快速推理脚本，隔离 weight.json、tts_infer.yaml；通过 EngineAdapter 适配 Gradio 动态参数、GPT-SoVITS api_v2 与本地 OpenAI 兼容 TTS 服务|
|backend/speech.py、lexicon.py、verify_tts.py|发音词典与文本规范化前处理、角色多情绪参考槽位解析、多候选抽卡及本地 CPU ASR 合成质检与自动重抽|
|backend/media.py、denoise.py|FFmpeg 双遍线性 EBU R128 响度归一化、人声后期效果链、切分、UVR、FRCRN、语音识别与数据集自动化音频体检|
|backend/training.py、gpt_train.py|按原版配置生成、执行特征及训练进程。GPT 通过 Lightning Callback 记录真实 Loss。SoVITS 取原版日志损失数组首项，LoRA 取 CFM Loss。不能跨路线比较数值|
|scripts/audit.py、tests/|控件静态清单和本机验收脚本。测试样本是系统语音。不要对正式用户数据库运行 seed.cjs|

## 1.1 界面维护

按 [统一需求](UI-UX-标准.md) 维护，背景遵循用户单独指定的无渐变半透明磨砂。浅色与深色使用同一组件树。滑轨上相同位置的两个色标只表示已调节的长度。使用系统原生 Acrylic、分区透明色和局部背景虚化。页面变更仅过渡 main，工具栏、导航和播放器保留。播放与推理只由业务操作控制，动画不能完成任务。

App 和 Sidebar 组织窗口与分组。NavControls、ThemeSwitcher、VoiceSelector 和 GenerateButton 处理标题栏、声音与主操作。Box、Fold、Row、Field、Precision、Icon、Dialog 和 Banner 复用控件、玻璃层、焦点与反馈。Player、ExpandedPlayer、Wave 和 Timeline 共用时间与采样数据。队列和数据集保留各自的编辑行为，表格、卡片、下拉、快捷提示沿用统一 CSS 和 HTML 语义。

布局变量在 ui.css，交互材质与过渡参数在 motion.css。默认微交互 125 ms、常规 185 ms、面板 220 ms、切换主题 305 ms。新增页面时在 index.tsx 注册条目、工作区和右侧面板，补全 Ctrl + O 和另存为语义。不要让键盘监听截获输入法合成、对话框和下拉菜单。

## 1.2 节奏标记

- backend/cues.json 由前端和 Python 共用，TypeScript 的 cues.ts 负责识别与替换，Rhythm.tsx 使用原生输入框和不可交互的标记层。预览和最终合成统一走 backend/cues.py 的解析。原文、模式和语速保存在草稿、队列和历史参数中。
- speech.py 继续使用已部署的标准或快速接口。无标记时沿用旧路径。带标记时由 rhythm.py 按语速与显式停顿规划，限定连续合成的段数和长度。自然模式使用可选本地对齐与低能量边界，找不到时以分段合成保护字音。精确模式按采样率写入静音，边界经过淡变和 PCM 量化检查。分段失败不会发布半段作品。timing 记录采样率、各段样本位置和速度、静音区间、对齐和回退次数。
- tests/rhythm.ps1 只在 work 内注入测试脚本，普通交互测试不启动推理。自备的 CaseFile 为本机私有 JSON，包含测试音色 voice、合成参数 params、已有本地标准服务 port、本地 Whisper 文件夹 align、用例 cases，每个用例为文件短名、带标记文案和 natural 或 precise 组成的三元组。此集成测试按日文 V5 Turbo、0.95 倍、400/800/500 毫秒三处停顿验证，出现局部变速时要求第三段 0.8 倍。batch 为真时追加一条批量测试。验证文件后用 tests/verify_pauses.py 指向证据目录读取实际 PCM。私有配置不得归档。
- 引擎、控件和文件保护的其它验收脚本保持独立，升级版本时重新执行类型检查、标记单测、桌面测试和安装复核。

## 运行与数据

单实例复用同一个 BrowserWindow。只连接 127.0.0.1。探测 Gradio 配置中的调用名、参数数量和模型列表，兼容才复用。独立服务的权重切换会触发原版自身配置写入。声屿启动的服务由子进程句柄管理。若设置退出不释放，重启后用 Gradio app_id 和端口辨识，并以实例专属停止标记通知。避免两个界面同时改权重。所有大任务串行提交，普通预览和目录扫描可独立进行。训练前的释放和结束后的恢复由主进程串行管理，独立服务仅允许确认后操作已核实的本地启动器。

### 1.2.1 推理服务生命周期

- engine-controls.tsx 提供状态、显存和命令。src/engine-lifecycle.cjs 控制一次一项的检查、停止、训练和恢复。renderer 只能提交短期一次性票据。主进程重新检查端口、服务实例、启动方式和模式。后台使用 Windows 进程句柄或实例专属停止标记管理自己的子进程。
- backend/engine_guard.py 只接受当前引擎目录中的已核验 local_tts.py，校验启动器内容、回环监听、运行时、用户、工作目录、命令行、PID 和创建时间。只允许系统 conhost 附属进程。先确认客户端已断开。启动器更新后要先审查新版行为，再更新指纹和回归测试。原版启动时保留原来的回环端口并禁止自动开网页。
- trainCheck 只校验已有训练素材与特征。训练后在 finally 刷新本地权重，恢复原服务和已知模型。未使用的服务不会因训练启动。遇到端口冲突或启动失败，将恢复记录留在 SQLite 中供用户重试。退出时优先遵从释放声屿引擎的个人设置。升级时单次参数 --keep-inference-offline 保持原本关闭的会话，不修改自动启动偏好。
- 在独立的干净构建目录，执行 node --test tests/engine-lifecycle.test.cjs。Windows 桌面回归见 tests/engine-release.ps1 的 success、cancel、smoke 和 tests/engine-original.ps1 的 Original 参数。使用独立测试端口和示例音频。原版核验测试以单独的 TEMP 和配置目录引用现有模型与运行环境。每次重跑请使用空测试目录，不要在生产安装路径注入 QA 驱动。

SQLite 位于 Data\Database\studio.db。1.3 起由 `storage.cjs` 自动将历史单行 `settings('state')` 无损迁移至规范化多表（`voices`、`history`、`queue_items`、`dataset_rows`、`dataset_projects`、`voiceover_projects`、`lexicon_rules`、`training_runs` 及轻量 `coreState`），日常编辑按脏切片增量落盘，同时保持对 `host.get("state")` / `host.put("state")` 的完整兼容。Data\Voices、Covers、Outputs、Datasets、Training、Models、Logs、Backups、Cache 分开。模型目录的 Audio 存放额外基础权重，默认不重复打包和备份。普通导出重名自动编号。用户自选外部路径保留原引用。原版权重、模型和脚本不打包。不要清理用户指定的输出目录。

## 本机重建

在项目根目录 PowerShell 运行下列命令。首次重建需要网络访问公共 npm 和 Electron 官方发行文件，已缓存时复用。项目私有的 addict 2.4.0 位于 backend/vendor，保留发行许可证。Electron 的 ZIP 有固定 SHA-256。主程序图标由 scripts/icon.cjs 生成，并由 resedit 写入 Windows PE。安装包默认不请求管理员权限。

~~~powershell
.\build.ps1
~~~

使用 -SkipInstaller 可只重建 dist。完整程序必须同时保留 dist 下的运行时文件、Backend 和 resources。正式安装包在 outputs\VoiceStudio-Setup.exe。更新时先退出托盘内的声屿。不要把 dist\Data 或 QA 钩子复制到正式安装位置。安装器没有 UninstallDelete 数据规则，默认保留 Data。卸载走 Windows 已安装的应用。

额外音频模型与第三方角色权重不随小型安装包分发。1.4 起可在「模型训练 → 模型管理 → 下载模型」（或官方增强模型折叠栏）中直接粘贴 Hugging Face（支持一键切换 `hf-mirror.com`）、ModelScope、GitHub Release 或 HTTPS 直链，预览清单并自定义保存目录与校验磁盘剩余空间后在后台断点续传下载；仍保留命令行离线恢复脚本：

~~~powershell
python -X utf8 scripts/models.py '<安装目录>\Data\Models\Audio'
~~~

## 升级与验证

引擎升级前备份索引和素材，保留可回退的整合包。在项目根运行 python scripts/audit.py 后附实际版本目录，核对 docs/CONTROLS.md。重点检查 config.py 版本映射、标准/快速输入顺序、训练主页面版本选择、采样率、权重格式、ASR 和 UVR 调用。新增控件要同时附实际引擎参数，禁用无效组合。

UI 测试仅在开发目录独立 Data 上运行。构建后 node tests/seed.cjs 读取 work/QA 内已生成的本地素材，测试脚本需先按 tests/live.py、tests/audio.py、tests/clips.py 的依赖生成它们。将单个 tests/qa.cjs、desktop.cjs、features.cjs 或 scale.cjs 复制为 dist/resources/app/qa.cjs，设置进程环境变量 STUDIO_QA=capture 再启动 dist/VoiceStudio.exe。测试程序自截客户区。scale 脚本按不同 --force-device-scale-factor 启动。请在专用测试环境使用独立的历史、检查点和参考素材。

运行 1.1 交互回归可在仓库根用 pwsh -File scripts/ux-test.ps1 -Mode check。需先构建干净的 dist 并准备上述 work/QA 素材。另有 scale、durability、inspect、recovery 和 demo 模式。后两者会调用本机推理，demo 仅采集独立窗口和程序内的音轨。脚本在 work 里创建独立副本，不向正式软件添加录制权限。验收后清理测试目录前先检查保留证据。发布应使用没有 Data 和注入脚本的程序目录。测试录屏用到的音频核验脚本另需 PyAV、SoundFile、NumPy。

升级 Electron 时同步版本、下载地址、校验值，另建干净的构建目录重建，保留旧用户数据。公共工具入口变动时同步 host.cjs 的 FFmpeg 搜索路径。不要对用户提供的陌生模型执行不受信任的反序列化。

## 1.1.3 历史音频保护

移除弹窗通过 store.ts 先保存最新状态，再请求 historyRemovalFiles。宿主 host.cjs 的 retainedAudio 将当前标注、已保存项目的片段、主参考音频和辅助参考加入路径集合。界面仅允许回收内部作品目录中未受保护的文件。调用 recycleHistory 时宿主重新从本地 SQLite 核对登记、引用与作品目录边界。通用 trash 入口仅回收模型权重。

播放状态检查仍使用 historyFiles 和 watchPlayback。引用扫描只在移除前和回收时进行。此机制按当前工作站所记录的本机路径核对，不能识别其他软件或独立副本中的引用，也无法阻止用户在文件管理器中直接删除文件。
