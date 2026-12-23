# 声屿 VoiceStudio

[English](README.en.md) · [下载 Windows x64 安装包](https://github.com/yixi0721/VoiceStudio/releases/latest) · [中文使用说明](docs/GUIDE.md)

声屿是一款面向 Windows 的本地 AI 配音工作站。它连接本机的 GPT-SoVITS，将文字转语音、批量配音、音色管理、波形试听和音频导出放在同一个桌面工作区。录音素材、配音记录和训练数据保存在本机。

![声屿浅色界面的文字转语音工作区，展示节奏标记、声音设置和波形播放器](docs/screenshots/voiceover-light.png)

## 功能

- **配音与节奏编辑**　设置逐段语速和停顿，预览节奏后合成，或将多条台词放进批量队列。
- **音色与作品管理**　收藏参考音色，从作品历史恢复原文与参数，通过波形试听和导出音频。
- **音频与数据集工具**　进行降噪、切分、识别和校对，整理训练素材。部分工具需要额外的本地模型。
- **本地引擎管理**　管理模型和推理显存，在受支持的微调任务前暂停推理，结束后恢复。

| 深色配音界面 | 批量配音队列 |
| --- | --- |
| ![深色主题下的配音编辑器和波形](docs/screenshots/voiceover-dark.png) | ![带有示例台词和逐条设置的批量配音队列](docs/screenshots/batch-voiceover.png) |

截图取自桌面程序，使用示例文案和波形。

## 安装与启动

1. 在 Windows 11 x64 上下载并运行 [VoiceStudio-Setup.exe](https://github.com/yixi0721/VoiceStudio/releases/latest/download/VoiceStudio-Setup.exe)。安装包未签名，可与同版本 Release 的 `SHA256SUMS.txt` 核对。
2. 准备兼容的 Windows GPT-SoVITS V5 运行环境，保留 `runtime/python.exe` 和所需权重。打开声屿，在「设置 → 推理」中选择引擎目录。安装包包含声屿桌面端。推理环境及模型权重需另外安装。
3. 在「我的音色」中添加有权使用的参考音频与对应文本，然后在「文字转语音」输入文案并合成。音频处理功能需要时请另外准备 FFmpeg，并将其加入 `PATH`。

## 从源码构建

在 Windows 上准备 PowerShell 7、Node.js 24、pnpm 11.25.0，以及位于 `PATH` 的 Inno Setup 6 编译器 `ISCC.exe`。按锁文件安装的依赖和 Electron 下载需要网络或已有缓存。

```powershell
pwsh -File .\build.ps1
```

安装包位于 `outputs/VoiceStudio-Setup.exe`。加上 `-SkipInstaller` 可只构建 `dist/` 中的桌面程序。源码构建仍需单独配置推理环境。[架构与测试说明](docs/ARCHITECTURE.md)

## 许可证

声屿源码采用 [MIT](LICENSE) 许可证。推理由 [GPT-SoVITS](https://github.com/RVC-Boss/GPT-SoVITS) 提供，随程序分发的组件见[第三方声明](THIRD-PARTY-NOTICES.md)。
