# VoiceStudio

[简体中文](README.md) · [Download the Windows x64 installer](https://github.com/yixi0721/VoiceStudio/releases/latest)

VoiceStudio is a local AI voiceover workstation for Windows. It connects to a GPT-SoVITS runtime on your computer and brings text-to-speech, batch voiceovers, voice management, waveform playback, and audio export into one desktop workspace. Source audio, voiceover history, and training data are stored locally.

![VoiceStudio light theme with the speech editor, timing markers, voice settings, and waveform player](docs/screenshots/voiceover-light.png)

## Features

- **Voiceover and timing** — Set pauses and speaking rates for individual passages, preview timing, and queue multiple lines for batch synthesis.
- **Voices and takes** — Save reference voices, recall scripts and parameters from history, and preview or export audio through the waveform player.
- **Audio and dataset tools** — Denoise, split, transcribe, and proofread audio, then organize clips for training. Some tools require optional local models.
- **Local engine management** — Manage models and GPU memory, and pause and resume inference around supported fine-tuning workflows.

| Dark voiceover workspace | Batch voiceover queue |
| --- | --- |
| ![Voiceover editor and waveform in the dark theme](docs/screenshots/voiceover-dark.png) | ![Batch queue with sample lines and per-item settings](docs/screenshots/batch-voiceover.png) |

Screenshots show the desktop app with sample scripts and a demonstration waveform. The current interface is in Simplified Chinese.

## Install and run

1. On Windows 11 x64, download and run [VoiceStudio-Setup.exe](https://github.com/yixi0721/VoiceStudio/releases/latest/download/VoiceStudio-Setup.exe). The installer is unsigned. You can verify its hash against `SHA256SUMS.txt` on the same release.
2. Set up a compatible Windows GPT-SoVITS V5 runtime with `runtime/python.exe` and the required weights. Open VoiceStudio and select the engine folder under 「设置」 (Settings) → 「推理」 (Inference). The installer contains the desktop app. The inference runtime and model weights are installed separately.
3. Add reference audio you have permission to use and its transcript under 「我的音色」 (My Voices). Open 「文字转语音」 (Text to Speech) to enter a script and synthesize it. Install FFmpeg separately and add it to `PATH` for audio tools that require it.

## Build from source

On Windows, install PowerShell 7, Node.js 24, pnpm 11.25.0, and Inno Setup 6 with `ISCC.exe` on `PATH`. The build uses the pnpm lockfile and downloads Electron unless it is cached.

```powershell
pwsh -File .\build.ps1
```

The installer is written to `outputs/VoiceStudio-Setup.exe`. Pass `-SkipInstaller` to build only the desktop app in `dist/`. Configure the inference runtime separately when running from a source build. [Architecture and testing notes (Chinese)](docs/ARCHITECTURE.md)

## License

VoiceStudio source code is available under the [MIT License](LICENSE). Inference is provided by [GPT-SoVITS](https://github.com/RVC-Boss/GPT-SoVITS). See the [third-party notices](THIRD-PARTY-NOTICES.md) for bundled components.
