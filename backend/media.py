from common import *


def recognize(o):
    lang = o.get("language", "zh")
    engine = o.get("asr", "达摩")
    device = o.get("device", "cpu")
    root = Path("tools/asr/models").resolve()
    progress("载入本地识别模型")
    # No implicit model downloads or remote code. Use absolute model paths.
    if engine == "Faster Whisper":
        check(
            o.get("asrDir") and Path(o["asrDir"]).is_dir(),
            "请先配置本地 Whisper 模型目录",
        )
        check(
            not (device == "cpu" and o["precision"] == "float16"),
            "CPU 模式请使用 float32 或 int8",
        )
        if device == "cuda":
            import torch

            dll = Path(torch.__file__).parent / "lib"
            handle = os.add_dll_directory(str(dll))
            os.environ["PATH"] = str(dll) + ";" + os.environ["PATH"]
        from faster_whisper import WhisperModel

        model = WhisperModel(
            o["asrDir"],
            device=device,
            compute_type=o["precision"],
            local_files_only=True,
        )
    else:
        import setuptools
        from funasr import AutoModel

        kwargs = dict(
            device=device,
            disable_update=True,
            disable_pbar=True,
            trust_remote_code=False,
        )
        if engine == "达摩":
            check(lang in ["zh", "yue"], "达摩仅支持中文、粤语")
            if lang == "zh":
                path = next(root.glob("speech_paraformer*"))
                kwargs.update(
                    vad_model=str(next(root.glob("speech_fsmn*"))),
                    punc_model=str(next(root.glob("punc*"))),
                )
            else:
                path = next(root.glob("speech_Uni*"))
        else:
            path = Path(o["asrDir"])
            check(path.is_dir() and o["asrDir"], "请先选择本地模型文件夹")
            kwargs["vad_model"] = str(next(root.glob("speech_fsmn*")))
        model = AutoModel(model=str(path), **kwargs)
    result = []
    for i, p in enumerate(o["files"]):
        progress(f"识别 {i + 1} / {len(o['files'])}")
        sample = wav(p, o.get("start", 0), o.get("end"), rate=16000)
        stamps = []
        actual = lang
        if engine == "Faster Whisper":
            segments, meta = model.transcribe(
                str(sample), language=None if lang == "auto" else lang
            )
            actual = meta.language
            stamps = [[s.start, s.end, s.text] for s in segments]
            text = "".join(x[2] for x in stamps)
        else:
            params = {} if engine == "达摩" else dict(language=lang)
            if engine == "Fun-ASR-Nano":
                params = dict(
                    language={
                        "zh": "中文",
                        "en": "英文",
                        "ja": "日文",
                        "yue": "粤语",
                        "ko": "韩文",
                    }.get(lang)
                )
            values = model.generate(input=str(sample), **params)
            raw = "".join(x.get("text", "") for x in values)
            found = re.search(r"<\|(zh|en|ja|ko|yue)\|>", raw)
            if found:
                actual = found[1]
            text = re.sub(r"<\|.*?\|>", "", raw)
            for val in values:
                for s in val.get("sentence_info", []):
                    stamps.append([s["start"] / 1000, s["end"] / 1000, s["text"]])
                if not stamps and val.get("timestamp"):
                    ts = val["timestamp"]
                    stamps.append([ts[0][0] / 1000, ts[-1][1] / 1000, text])
        check(text.strip(), "未识别到语音，请检查片段及语言")
        if actual == "auto":
            actual = (
                "ja"
                if re.search("[ぁ-ヿ]", text)
                else "ko"
                if re.search("[가-힣]", text)
                else "zh"
                if re.search("[一-龥]", text)
                else "en"
                if re.search("[a-zA-Z]", text)
                else "auto"
            )
        result.append(
            dict(
                **info(p),
                text=text,
                language=actual.upper(),
                speaker="speaker",
                stamps=stamps,
            )
        )
    return result


def _measure_loudnorm(p, target_i=-16.0, target_tp=-1.5, target_lra=11.0):
    """Run Pass 1 of EBU R128 loudnorm and return linear Pass 2 filter string if measurable."""
    try:
        proc = subprocess.run(
            [
                "ffmpeg",
                "-nostdin",
                "-hide_banner",
                "-i",
                str(p),
                "-af",
                f"loudnorm=I={target_i}:TP={target_tp}:LRA={target_lra}:print_format=json",
                "-f",
                "null",
                "-",
            ],
            shell=False,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            creationflags=0x08000000,
            encoding="utf8",
            errors="replace",
        )
        if proc.returncode != 0 or not proc.stderr:
            return None
        match = re.search(r"\{\s*\"input_i\"[\s\S]*?\}", proc.stderr)
        if not match:
            return None
        stats = json.loads(match.group(0))
        in_i = float(stats["input_i"])
        in_tp = float(stats["input_tp"])
        in_lra = float(stats["input_lra"])
        in_thresh = float(stats["input_thresh"])
        offset = float(stats["target_offset"])
        if not all(abs(x) < 1e4 for x in (in_i, in_tp, in_lra, in_thresh, offset)):
            return None
        return (
            f"loudnorm=I={target_i}:TP={target_tp}:LRA={target_lra}"
            f":measured_I={in_i:.2f}:measured_TP={in_tp:.2f}"
            f":measured_LRA={in_lra:.2f}:measured_thresh={in_thresh:.2f}"
            f":offset={offset:.2f}:linear=true"
        )
    except Exception:
        return None


def build_audio_filters(o, measured_loudnorm=None):
    filters = []
    if o.get("highpass"):
        filters.append("highpass=f=80")
    if o.get("mode") == "降噪":
        filters.append("afftdn=nf=-25:tn=1:nr=" + str(float(o.get("noise", 12))))
    if o.get("deess"):
        filters.append("equalizer=f=6800:t=q:w=2.2:g=-3.5")
    if o.get("comp"):
        filters.append(
            "acompressor=threshold=-18dB:ratio=2.5:attack=12:release=140:makeup=1.5"
        )
    if o.get("room"):
        filters.append("aecho=0.8:0.88:22|37:0.12|0.08")
    if o.get("norm"):
        filters.append(measured_loudnorm or "loudnorm=I=-16:TP=-1.5:LRA=11")
    if o.get("gain"):
        filters.append("volume=" + str(float(o["gain"])) + "dB")
    return filters


def convert(p, out, o):
    args = []
    measured = _measure_loudnorm(p) if o.get("norm") else None
    filters = build_audio_filters(o, measured)
    if filters:
        args += ["-af", ",".join(filters)]
    if o.get("rate"):
        args += ["-ar", int(o["rate"])]
    elif o.get("norm"):
        args += [
            "-ar",
            int(
                run(
                    [
                        "ffprobe",
                        "-v",
                        "error",
                        "-select_streams",
                        "a:0",
                        "-show_entries",
                        "stream=sample_rate",
                        "-of",
                        "csv=p=0",
                        p,
                    ],
                    True,
                )
            ),
        ]
    if o.get("ch"):
        args += ["-ac", int(o["ch"])]
    if out.suffix in (".mp3", ".m4a", ".ogg"):
        args += ["-b:a", str(int(o.get("kbps", 192))) + "k"]
    if (
        not args
        and Path(p).suffix.lower() == out.suffix
        and not o.get("start")
        and not o.get("end")
    ):
        shutil.copyfile(p, out)
    else:
        st = float(o.get("start", 0))
        ff(
            "-ss",
            st,
            "-i",
            p,
            *(["-t", float(o["end"]) - st] if o.get("end") else []),
            "-vn",
            *args,
            out,
        )
    return info(out)


def separator(mode, o):
    weights = Path("tools/uvr5/uvr5_weights")
    check(
        mode
        in [
            x.stem
            for x in weights.iterdir()
            if x.suffix in (".pth", ".ckpt") or x.is_dir()
        ],
        "未找到本地分离模型",
    )
    if "onnx" in mode:
        from mdxnet import MDXNetDereverb

        return MDXNetDereverb(15)
    if "roformer" in mode:
        from bsroformer import Roformer_Loader

        return Roformer_Loader(
            model_path=str(weights / (mode + ".ckpt")),
            config_path=str(weights / (mode + ".yaml")),
            device="cuda",
            is_half=False,
        )
    from vr import AudioPreDeEcho, AudioPre

    return (AudioPreDeEcho if "DeEcho" in mode else AudioPre)(
        agg=int(o.get("agg", 10)),
        model_path=str(weights / (mode + ".pth")),
        device="cuda",
        is_half=False,
    )


def _read_pcm_mono(path_str: str):
    """Read mono float samples in [-1, 1] and sample rate using stdlib wave fast-path or soundfile."""
    import array
    import math

    p = Path(path_str)
    if p.suffix.lower() == ".wav":
        try:
            with wave.open(str(p), "rb") as wf:
                sr = wf.getframerate()
                nch = max(1, wf.getnchannels())
                sw = wf.getsampwidth()
                nframes = wf.getnframes()
                raw = wf.readframes(nframes)
                if sw == 2 and sr > 0:
                    arr = array.array("h")
                    arr.frombytes(raw)
                    if nch == 1:
                        return [x / 32768.0 for x in arr], sr
                    mono = []
                    for i in range(0, len(arr), nch):
                        mono.append(sum(arr[i : i + nch]) / (nch * 32768.0))
                    return mono, sr
        except Exception:
            pass
    try:
        import soundfile as sf

        data, sr = sf.read(str(p), always_2d=True, dtype="float32")
        mono = data.mean(axis=1).tolist()
        return mono, int(sr)
    except Exception:
        converted = wav(str(p), rate=16000)
        try:
            return _read_pcm_mono(str(converted))
        finally:
            Path(converted).unlink(missing_ok=True)


def inspect_dataset_quality(o):
    """Audit dataset rows for duration bounds, peak clipping, low level, silence ratio, and char rate."""
    import math

    rows = o.get("rows") or []
    min_dur = float(o.get("minDur", 1.5))
    max_dur = float(o.get("maxDur", 15.0))
    report = []
    flagged_count = 0

    for idx, row in enumerate(rows):
        if idx % 20 == 0 and len(rows) > 20:
            progress(f"体检音频 {idx + 1} / {len(rows)}")
        r_id = row.get("id", str(idx))
        path_str = row.get("path", "")
        text = str(row.get("text") or "").strip()
        issues = []
        metrics = {}
        p = Path(path_str)
        if not path_str or not p.is_file():
            issues.append("文件不存在")
            flagged_count += 1
            report.append({"id": r_id, "issues": issues, "metrics": metrics})
            continue
        if not text:
            issues.append("缺少标注文本")
        try:
            samples, sr = _read_pcm_mono(path_str)
            dur = len(samples) / float(sr) if sr > 0 else 0.0
            peak = max((abs(x) for x in samples), default=0.0)
            sum_sq = sum(x * x for x in samples)
            rms = math.sqrt(sum_sq / len(samples)) if samples else 0.0
            peak_db = 20.0 * math.log10(max(peak, 1e-7))
            rms_db = 20.0 * math.log10(max(rms, 1e-7))

            hop = max(1, int(sr * 0.02))
            frame_energies = []
            for start in range(0, max(0, len(samples) - hop + 1), hop):
                chunk = samples[start : start + hop]
                frame_energies.append(math.sqrt(sum(c * c for c in chunk) / len(chunk)))
            gate = max(0.0025, min(0.015, peak * 0.035))
            voiced_frames = sum(1 for e in frame_energies if e > gate)
            voiced_ratio = (
                voiced_frames / float(len(frame_energies)) if frame_energies else 0.0
            )

            clean_units = len(re.sub(r"[\s\W_]+", "", text, flags=re.UNICODE))
            cps = clean_units / dur if dur > 0 else 0.0

            metrics = {
                "duration": round(dur, 2),
                "peakDb": round(peak_db, 1),
                "rmsDb": round(rms_db, 1),
                "voicedRatio": round(voiced_ratio, 2),
                "charsPerSec": round(cps, 2),
            }
            if dur < min_dur:
                issues.append(f"过短 ({dur:.1f}s)")
            elif dur > max_dur:
                issues.append(f"过长 ({dur:.1f}s)")
            if peak_db >= -0.15:
                issues.append("削波失真")
            elif peak_db < -28.0 or rms_db < -42.0:
                issues.append("音量过低")
            if dur >= 0.8 and voiced_ratio < 0.25:
                issues.append("静音占比过高")
            if clean_units > 0 and dur > 0.5:
                if cps > 13.5:
                    issues.append("语速/字长偏密")
                elif dur > 3.5 and cps < 0.6:
                    issues.append("字数偏少（疑漏标）")
        except Exception as exc:
            issues.append("读取失败: " + str(exc)[:32])

        if issues:
            flagged_count += 1
        report.append({"id": r_id, "issues": issues, "metrics": metrics})

    return {"total": len(rows), "flagged": flagged_count, "items": report}


def execute(o):
    op = o["op"]
    files = o["files"]
    check(len(files) > 0, "请先导入音频")
    if op == "asr":
        return recognize(o)
    if op == "info":
        return [info(p) for p in files]
    if op == "reference":
        out = wav(
            files[0],
            o.get("start", 0),
            o.get("end"),
            folder=Path(o.get("output") or DATA / "Voices"),
        )
        if not 2.999 <= duration(out) <= 10.001:
            out.unlink()
            raise ValueError("参考音频应在 3–10 秒之间")
        return info(out)
    if op == "preview":
        return info(wav(files[0], rate=44100))
    if op == "merge":
        files = [
            join(
                files,
                unique(CACHE, ident(), "wav"),
                o.get("gap", 0),
                o.get("times"),
                bool(o.get("levelSegments")),
            )
        ]
    folder = Path(o.get("output") or DATA / "Outputs")
    fmt = o.get("fmt", "wav")
    check(fmt in ["wav", "mp3", "flac", "m4a", "ogg"], "不支持的导出格式")
    mode = o.get("mode", "转码")
    if (
        mode == "切分"
        and not o.get("points")
        and len(files) > 1
        and o.get("workers", 1) > 1
    ):
        from concurrent.futures import ThreadPoolExecutor

        def one(item):
            i, p = item
            return execute(
                dict(o, files=[p], workers=1, pattern=f"{i + 1:03}_{{name}}")
            )

        rows = []
        with ThreadPoolExecutor(max_workers=min(8, int(o["workers"]))) as pool:
            for i, part in enumerate(pool.map(one, enumerate(files))):
                rows.extend(part)
                progress(f"已切分 {i + 1} / {len(files)}")
        return rows
    uvr = None
    results = []
    for i, path in enumerate(files):
        progress(f"{mode} {i + 1} / {len(files)}")
        stem = Path(path).stem
        name = (
            (o.get("pattern") or "{name}")
            .replace("{name}", stem)
            .replace("{n}", f"{i + 1:03}")
        )
        if mode == "切分":
            if o.get("points"):
                points = (
                    [0]
                    + sorted(
                        set(
                            float(x)
                            for x in o["points"]
                            if 0 < float(x) < duration(path)
                        )
                    )
                    + [duration(path)]
                )
                for j, (a, b) in enumerate(zip(points, points[1:])):
                    results.append(
                        convert(
                            path,
                            unique(folder, f"{name}_{j + 1:03}", fmt),
                            dict(o, start=a, end=b),
                        )
                    )
            else:
                tmp = CACHE / ident()
                params = [
                    float(o.get(k, v))
                    for k, v in zip(
                        (
                            "threshold",
                            "minLen",
                            "minGap",
                            "hop",
                            "maxSil",
                            "peak",
                            "alpha",
                        ),
                        (-34, 4000, 300, 10, 500, 0.9, 0.25),
                    )
                ]
                run(
                    [
                        sys.executable,
                        "-I",
                        "tools/slice_audio.py",
                        wav(path),
                        tmp,
                        *map(int, params[:5]),
                        *params[5:],
                        0,
                        1,
                    ]
                )
                for j, p in enumerate(sorted(tmp.glob("*.wav"))):
                    results.append(
                        convert(p, unique(folder, f"{name}_{j + 1:03}", fmt), o)
                    )
        elif mode == "FRCRN":
            from denoise import load, denoise

            if uvr is None:
                uvr = load(o.get("audioRoot") or DATA / "Models/Audio")
            results.append(
                convert(denoise(uvr, path), unique(folder, name + "_FRCRN", fmt), o)
            )
        elif mode in ("转码", "降噪", "导出"):
            results.append(convert(path, unique(folder, name, fmt), o))
        else:
            uvr = uvr or separator(mode, o)
            inp = wav(path, channels=2, rate=44100)
            root = CACHE / ident()
            for d in ("voc", "ins"):
                (root / d).mkdir(parents=True)
            uvr._path_audio_(
                str(inp), str(root / "ins"), str(root / "voc"), "wav", False
            )
            for p in sorted(root.glob("*/*.wav"), reverse=True):
                suffix = "人声" if p.parent.name == "voc" else "伴奏"
                if o.get("stem", "全部") not in ("全部", suffix):
                    continue
                results.append(
                    convert(
                        p,
                        unique(
                            folder
                            if suffix == "人声"
                            else o.get("otherOutput") or folder,
                            name + "_" + suffix,
                            fmt,
                        ),
                        o,
                    )
                )
    check(results, "未检出有效输出，请查看日志")
    return results
