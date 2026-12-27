# 声屿 VoiceStudio

[English](README.en.md) · [下载 Windows x64 安装包](https://github.com/yixi0721/VoiceStudio/releases/latest) · [中文使用说明](docs/GUIDE.md)

声屿是一款面向 Windows 的本地 AI 配音工作站。它连接本机的 GPT-SoVITS，将文字转语音、批量配音、音色管理、波形试听和音频导出放在同一个桌面工作区。录音素材、配音记录和训练数据保存在本机。

![声屿浅色界面的文字转语音工作区，展示节奏标记、声音设置和波形播放器](docs/screenshots/voiceover-light.png)

## 功能

- **配音、节奏与多情绪控制**　支持行内停顿（自然 Whisper 对齐 / 精确采样级静音）、局部语速与情绪切换（`【情绪:开心】`）；内置非侵入式发音词典（多音字替换、数字读法规范化与文本清洗）、多候选抽卡对比与本地 CPU ASR 合成质检自动重抽。
- **批量台本、多工程与字幕导出**　支持多套配音工程保存与导入导出，支持 `角色名（情绪）：台词` 剧本自动匹配音色、按模型权重智能分组调度，支持双遍线性 EBU R128 响度归一化与人声后期滤镜，并可根据实际合成时长反向生成同步 `.srt` 字幕。
- **音色、模型下载与角色包导入**　支持同一角色挂载多情绪参考音频；内置受控后台模型下载器（解析 Hugging Face 含 `hf-mirror.com` 镜像、ModelScope、GitHub Release 与 HTTPS 直链，预览清单、自选非 C 盘保存目录、预检磁盘空间、`.part` 断点续传与 SHA-256 校验），支持 4 款增强识别/对齐/降噪模型一键获取，以及 `.zip` 角色包安全解包、SoVITS/GPT 版本自动配对与一键创建音色。
- **音频清洗、数据集体检与微调对比**　串联 UVR5 分离、FRCRN/频谱降噪、可视化切分、离线多引擎 ASR 与数据集自动化声学体检（时长、削波、静音比、字速异常）；微调前自动暂停推理释放显存、结束后恢复，持久化 Loss 历史并提供多权重同句 A/B 对比试听。
- **多引擎适配与受控本地 API**　兼容 GPT-SoVITS Gradio（标准/快速）、`api_v2` 及本地 OpenAI 兼容 TTS 后端；默认全离线零端口暴露，可手动开启仅限 `127.0.0.1` + Bearer Token 鉴权的本地 OpenAI 兼容接口（`/v1/audio/speech`）。

| 深色配音界面 | 批量配音队列 |
| --- | --- |
| ![深色主题下的配音编辑器和波形](docs/screenshots/voiceover-dark.png) | ![带有示例台词和逐条设置的批量配音队列](docs/screenshots/batch-voiceover.png) |

截图取自桌面程序，使用示例文案和波形。

## 安装与启动

1. 在 Windows 11 x64 上下载并运行 [VoiceStudio-Setup.exe](https://github.com/yixi0721/VoiceStudio/releases/latest/download/VoiceStudio-Setup.exe)（安装向导支持自选任意非 C 盘目录；Chromium 缓存、临时文件与多表 SQLite 数据库均隔离在安装目录的 `Data\` 内，卸载时默认保留个人数据与已下载模型）。安装包未签名，可与同版本 Release 的 `SHA256SUMS.txt` 核对。
2. 准备兼容的 Windows GPT-SoVITS V5 运行环境，保留 `runtime/python.exe` 和所需基础底模。打开声屿，在「设置 → 推理」中选择或自动探测引擎目录。音频处理功能需要 FFmpeg（可放入 `PATH` 或在「设置 → 推理」指定目录）。
3. 可在「模型训练 → 模型管理 → 下载模型」中一键获取官方增强识别/对齐/降噪模型，或粘贴第三方角色模型链接自定义目录后台下载；随后在「我的音色」添加或一键生成角色音色，即可在「文字转语音」或「批量配音」开始创作。

## 版本演进摘要

- **v1.4.0**　新增主进程受控模型下载器（HF 镜像/ModelScope/GitHub Release/HTTPS 直链清单预览、自定义目录与磁盘空间预检、`.part` 断点续传与 SHA-256 校验）、官方 4 款增强音频模型一键获取与外部路径自动绑定、安全 `.zip` 角色包解包与一键建音色。
- **v1.3.0**　升级多表 SQLite 增量切片存储、常驻 Python NDJSON Sidecar 与多配音工程；新增发音词典与文本规范化、双遍 EBU R128 响度归一化与人声后期效果、角色多情绪槽位与行内情绪标记、多候选抽卡与本地 CPU ASR 质检重抽、反向导出同步 `.srt` 字幕、批量权重分组调度、数据集自动体检与多权重 A/B 对比试听、多引擎 `EngineAdapter` 及可选 `127.0.0.1` 受控 OpenAI 兼容 API。
- **v1.2.1**　初始基线版本，包含文字转语音、1.2 节奏停顿与局部语速标记、批量配音、音色与历史音频引用保护、音频/数据集/微调工具及推理显存生命周期守护。

## 从源码构建

在 Windows 上准备 PowerShell 7、Node.js 24、pnpm 11.25.0，以及位于 `PATH` 的 Inno Setup 6 编译器 `ISCC.exe`。按锁文件安装的依赖和 Electron 下载需要网络或已有缓存。

```powershell
pwsh -File .\build.ps1
```

安装包位于 `outputs/VoiceStudio-Setup.exe`。加上 `-SkipInstaller` 可只构建 `dist/` 中的桌面程序。源码构建仍需单独配置推理环境。[架构与测试说明](docs/ARCHITECTURE.md)

## 许可证

声屿源码采用 [MIT](LICENSE) 许可证。推理由 [GPT-SoVITS](https://github.com/RVC-Boss/GPT-SoVITS) 提供，随程序分发的组件见[第三方声明](THIRD-PARTY-NOTICES.md)。
