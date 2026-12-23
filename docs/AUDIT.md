# 本机原版功能对照

审计基于 GPT-SoVITS V5 的 Windows 整合环境。go-webui.bat 启动 webui.py，local_tts.py 提供独立推理接口。下表按共用调用和交互分组。静态对照包含原版标签、参数和隐藏项。[架构与测试说明](ARCHITECTURE.md)

|原版功能|源位置与调用|声屿入口|模型或依赖|状态、实测和限制|
|---|---|---|---|---|
|0a 源分离|webui.py change_uvr5 → tools/uvr5/webui.py uvr → vr.AudioPre、AudioPreDeEcho、mdxnet.MDXNetDereverb、bsroformer.Roformer_Loader 的 _path_audio_|创作工具 → 音频处理|HP2、HP5、Roformer、DeEcho Normal / Aggressive / DeReverb、FoxJoy ONNX|七种均实测返回两条音轨。保留 Agg、声部、目录、转码及复听。分离效果没有双盲听评|
|0b 自动切分|webui.py open_slice → tools/slice_audio.py，slicer2.Slicer|音频切分|NumPy、FFmpeg、SciPy|已测自动、手动及多文件。阈值、片长、间隔、步长、尾静音、峰值、混合、进程数。进程数按 1–8 限制|
|隐藏的降噪行|webui.py open_denoise 中 visible=False → tools/cmd-denoise.py|音频处理 → FRCRN 或频谱降噪|ModelScope 内置 FRCRN 类、项目内 addict、FFmpeg afftdn|原包未附 FRCRN。经同意补充后实际输出 16 kHz 音频。直接调本地网络层，未启动联网 pipeline|
|0c 达摩|tools/asr/config.py、funasr_asr.py create_model|语音识别、创建音色|Paraformer、VAD、CT 标点、UniASR|绕开原脚本联网下载逻辑，本地 AutoModel。CPU 普通话、CUDA 中文和粤语引擎运行。未测真正粤语材料|
|0c SenseVoice / Fun-ASR-Nano|funasr_asr.py create_model、create_fun_asr_nano_model|语音识别 → 引擎|FunASR 1.3.22、SenseVoiceSmall、Nano 2512、Qwen3 tokenizer、VAD|已补充、离线加载并识别中文。语言推断优先用引擎返回值，无标识时按文字脚本初判，粤语与中文须人工确认|
|0c Faster Whisper|fasterwhisper_asr.py → WhisperModel.transcribe|语音识别 → Faster Whisper|CTranslate2、faster-whisper 1.2.1、large-v3-turbo|CUDA float16 识别成功且返回时间戳。medium、medium.en、large-v2、large-v3 可指定本地目录，未额外下载|
|0d 校对|tools/subfix_webui.py b_next_index、b_submit_change、b_audio_split、b_merge_audio、b_save_list 等|校对标注、音频切分|LIST、JSON、FFmpeg|重写列表和文本编辑，支持逐条校对、合并、重新切分、搜索、删除和导出。支持 JSON 及逐行 JSON 的音频/文本字段映射。全选、反选、合并和按播放位置切分已测|
|1 实验、版本、底模|webui.py switch_version、config.py pretrained_*、get_weights_names|数据集制作、模型微调、模型管理|预训练权重及实验目录|按原版训练选择 v2、v2Pro、v2ProPlus、v4。识别到预训练文件不等于可训练|
|1Aa 文本特征|open1a → GPT_SoVITS/prepare_datasets/1-get-text.py|数据集制作第一项|中文 RoBERTa、语言前端|V2、V4 实测生成 2-name2text 和 BERT 特征|
|1Ab 语音特征|open1b → 2-get-hubert-wav32k.py，Pro 增加 2-get-sv.py|第二项|中文 HuBERT，Pro 需 ERes2Net|V2、V4 实测生成 4-cnhubert、5-wav32k。Pro 的 7-sv_cn 已接入，未实测|
|1Ac 语义|open1c → 3-get-semantic.py|第三项|S2G、s2.json 等|V2、V4 实测 6-name2semantic.tsv|
|1Aabc|open1abc、close1abc|选择步骤 → 一键格式化|以上三步、文件完整性检查|已实际完成两种版本全流程。单卡运行，不实现跨多 GPU 分片|
|1Ba SoVITS|webui.py open1Ba → s2_train.py --config|模型微调 → SoVITS|S2G、S2D、训练集|V2 一轮、100 步、生成权重、回载与合成通过。保留学习率比例、批大小、轮次、保存参数|
|1Ba LoRA|s2_train_v3_lora.py --config|版本 V4 → SoVITS LoRA|S2G、PEFT、LoRA rank|V4 秩 16 完成一轮、100 步和回载。其他秩未遍历。V5 不在本机训练选项中|
|1Bb GPT|open1Bb → s1_train.py --config_file|模型微调 → GPT|s1longer-v2.yaml、Lightning|V2 50 批、12 优化步、非空 Loss、检查点和导出权重已验证。DPO 未测。训练中止依赖已保存检查点|
|1C 标准|change_tts_inference → inference_webui.py get_tts_wav、change_sovits_weights、change_gpt_weights|文字转语音、批量配音、高级设置|Gradio 4.44.1、19 输入|V5 Turbo、Dev、V2、V4 LoRA 已实测。冻结语义仅本次服务内有效。标准 CFG 在源码中固定为 0，隐藏控制。V3 超分未测|
|1C 快速|inference_webui_fast.py inference、tts_pipeline.stop、to_cut|设置 → 服务 → 快速；声音设置 → 高级|23 输入、TTS_infer_pack|快速 V5 Turbo 已实测。提供步数、CFG、种子、分桶、批大小、重复惩罚、图加速、Flash Attention，切分预览直接调用原版 get_method|
|参考能力|inference_webui*.py v3v4set、字典与 show/hide|创建音色、声音设置|3–10 秒参考音频|非 V3/V4/V5 版本可设多参考和无参考文本。V5 不提供上述组合。识别模型并非克隆必需品|
|权重管理|config.py 与 process_ckpt.py|模型管理、声音设置|.pth / .ckpt|扫描、注册、收藏、加载。SoVITS 原版头部/大小识别，GPT 检查归档结构并由用户确认训练版本。最终兼容性以加载结果为准|
|API|api.py /、/set_model、/control、/change_refer；api_v2.py /tts、/set_*、/control|IPC + Gradio 对应合成/加载/控制|原包 Python 3.12、Torch 2.7.1+cu128|已审查，不同时启动另一套 API，不承诺外部流式 HTTP 协议兼容|
|2 变声|webui.py 末尾“施工中”|不提供|无可用回调|原版未实现，不创建虚假按钮|
|工具目录|tools/acceleration.py、AP_BWE_main、my_utils.py、portable_runtime.py 等|由实际引擎调用|整合包|原版未暴露的开发脚本、实验版导出工具和隐藏 UI 不单列为正式页面|


