from common import *
import random
import re
import urllib.request
from cues import parse, legacy_lines

_CLIENT_CACHE = {}


def _get_client(port, force_new=False):
    from gradio_client import Client

    key = int(port)
    if force_new or key not in _CLIENT_CACHE:
        _CLIENT_CACHE[key] = Client(
            f"http://127.0.0.1:{key}",
            verbose=False,
            download_files=str(CACHE / "result"),
        )
    return _CLIENT_CACHE[key]


def _drop_client(port):
    _CLIENT_CACHE.pop(int(port), None)


def config(port):
    with urllib.request.urlopen(f"http://127.0.0.1:{int(port)}/config", timeout=4) as r:
        return json.load(r)


def target(o):
    v = o["version"]
    from_config = {"v2": "v2", "v1": "v1"}
    return o.get("sovits") or f"不训练直接推{v}底模！", o.get(
        "gpt"
    ) or "不训练直接推" + from_config.get(v, "v3") + "底模！"


def _resolve_reference(voice, emotion_label, fallback_ref_lang):
    """Select an emotion reference slot if matched, else fall back to primary voice reference."""
    label = str(emotion_label or "").strip().lower()
    if label:
        for slot in voice.get("emotions") or []:
            if not isinstance(slot, dict):
                continue
            slot_label = str(slot.get("label") or "").strip().lower()
            if slot_label == label and slot.get("path"):
                ref_text = slot.get("text") or voice.get("text", "")
                ref_lang = fallback_ref_lang or slot.get("lang") or voice.get("lang", "中文")
                if not fallback_ref_lang and not voice.get("langManual"):
                    ref_lang = _infer_reference_language(ref_text, ref_lang)
                return slot["path"], ref_text, ref_lang
    ref_text = voice.get("text", "")
    ref_lang = fallback_ref_lang or voice.get("lang", "中文")
    if not fallback_ref_lang and not voice.get("langManual"):
        ref_lang = _infer_reference_language(ref_text, ref_lang)
    return voice["path"], ref_text, ref_lang


def _infer_reference_language(text, language):
    if re.search(r"[\u3040-\u30ff\u31f0-\u31ff]", str(text or "")):
        return "日文"
    if re.search(r"[\uac00-\ud7af]", str(text or "")):
        return "韩文"
    return language


def generate(o):
    raw_text = o.get("text", "")
    lex_meta = {}
    if not o.get("loadOnly") and (o.get("lexiconRules") or o.get("lexiconOpt")):
        from lexicon import apply_lexicon

        applied = apply_lexicon(
            raw_text,
            o.get("lexiconRules") or [],
            o.get("lexiconOpt") or {},
            o.get("lang", ""),
        )
        raw_text = applied["text"]
        if applied["changed"]:
            lex_meta["lexiconHits"] = applied["hits"]
    default_emotion = str(o.get("emotion") or "").strip()
    plan = (
        None
        if o.get("loadOnly")
        else parse(raw_text, o["speed"], default_emotion)
    )
    if plan and o.get("freeze"):
        raise ValueError("使用停顿、局部语速或行内情绪时，请先关闭复用上次语义")
    from adapters import create_adapter

    start = time.monotonic()
    adapter = create_adapter(o)
    fast = bool(adapter.fast)
    s, g = target(o)
    if o.get("switchS") or o.get("switchG"):
        adapter.switch_weights(
            s if o.get("switchS") else None,
            g if o.get("switchG") else None,
            o.get("version", ""),
        )
    if o.get("loadOnly"):
        return dict(loaded=True)
    from rhythm import SilentTakeError, compose, take

    voice = o["voice"]
    free = bool(o.get("free")) and o["version"].startswith(("v1", "v2"))
    # Validate primary and any referenced emotion clips upfront
    checked_refs = set()
    for candidate_emo in [default_emotion, *( [p.emotion for p in plan.phrases] if plan else [] )]:
        r_path, r_text, _ = _resolve_reference(voice, candidate_emo, o.get("refLang"))
        if r_path not in checked_refs:
            check(2.999 <= duration(r_path) <= 10.001, "参考音频长度需为 3–10 秒")
            check(free or str(r_text).strip(), "请填写参考音频的文本")
            checked_refs.add(r_path)
    extra_refs = (
        list(voice.get("extra", []))
        if o["version"].startswith(("v1", "v2"))
        else None
    )
    lang = o["lang"]
    steps = o["steps"]
    parts = [] if plan else legacy_lines(raw_text)

    def make_renderer(seed_value):
        def render(t, speed, continuous=False, emotion=""):
            cut = "不切" if continuous else o["cut"]
            ref_path, ref_text, prompt_lang = _resolve_reference(
                voice, emotion or default_emotion, o.get("refLang")
            )
            return adapter.synthesize(
                text=t,
                lang=lang,
                ref_path=ref_path,
                ref_text=ref_text,
                prompt_lang=prompt_lang,
                extra_refs=extra_refs,
                cut=cut,
                speed=speed,
                pause=o["pause"],
                top_k=o["k"],
                top_p=o["p"],
                temperature=o["temp"],
                free_ref_text=free,
                freeze=bool(o.get("freeze")) and len(parts) == 1,
                steps=steps,
                sr=bool(o.get("sr", False)),
                cfg=o.get("cfg", 0.0),
                batch_size=o.get("batchSize", 1),
                bucket=bool(o.get("bucket", True)),
                seed=seed_value,
                graph=bool(o.get("graph", True)),
                flash=bool(o.get("flash", True)),
                penalty=o.get("penalty", 1.35),
            )

        return render

    requested_takes = max(1, min(4, int(o.get("takes") or 1)))
    verify_enabled = bool(o.get("verifyAsr"))
    max_retries = max(0, min(3, int(o.get("verifyRetries", 2)))) if verify_enabled else 0
    verify_threshold = float(o.get("verifyThreshold", 0.76))
    base_seed = int(o.get("seed", -1))
    # Retry a single stochastic local render once. Reuse the verification
    # budget when enabled and never replay a long script, fixed seed or freeze.
    retry_silence = (
        len(parts) == 1
        and requested_takes == 1
        and base_seed == -1
        and not o.get("freeze")
        and (o.get("backendType") or "gradio") in ("gradio", "gsv-api-v2")
    )
    if retry_silence and not verify_enabled:
        max_retries = 1

    def synthesize_one_take(take_idx: int, total_takes: int, seed_override: int):
        out = unique(
            o.get("output") or DATA / "Outputs",
            time.strftime("%Y%m%d-%H%M%S") + "-" + ident()[:5],
            "wav",
        )
        take_meta = dict(lex_meta)
        if fast:
            take_meta["usedSeed"] = seed_override
        render_fn = make_renderer(seed_override)
        prefix = f"[候选 {take_idx}/{total_takes}] " if total_takes > 1 else ""
        if plan:
            take_meta["timing"] = compose(
                plan,
                o.get("pauseMode", "natural"),
                lang,
                o.get("alignmentDir")
                or DATA / "Models" / "Audio" / "faster-whisper-large-v3-turbo",
                CACHE,
                out,
                render_fn,
                lambda msg: progress(prefix + msg),
                o["pause"],
            )
        else:
            check(parts, "请输入配音文案")
            audio = []
            for i, t in enumerate(parts):
                progress(f"{prefix}正在合成 {i + 1} / {len(parts)}")
                path = render_fn(t, o["speed"], False, default_emotion)
                take(path, t)
                audio.append(path)
            if len(audio) > 1:
                join(audio, out)
            else:
                shutil.copyfile(audio[0], out)
        return out, take_meta

    def pick_seed(slot_index: int) -> int:
        if not fast:
            return -1
        if base_seed != -1 and requested_takes == 1 and slot_index == 0:
            return base_seed
        return random.randint(1, 2147483646)

    candidates = []
    for t_idx in range(requested_takes):
        best_candidate = None
        attempts = 0
        for retry in range(max_retries + 1):
            attempts += 1
            cur_seed = pick_seed(t_idx + retry * 7)
            try:
                out_path, meta = synthesize_one_take(t_idx + 1, requested_takes, cur_seed)
            except SilentTakeError:
                if retry_silence and retry == 0 and retry < max_retries:
                    progress("合成结果接近静音，正在重新生成一次")
                    continue
                if best_candidate or candidates or t_idx + 1 < requested_takes:
                    break
                raise
            ver = None
            if verify_enabled:
                from verify_tts import evaluate_take

                progress("正在执行本地 ASR 合成质检")
                ver = evaluate_take(
                    str(out_path),
                    raw_text,
                    asr_cfg={"whisperDir": o.get("alignmentDir") or o.get("verifyWhisperDir") or ""},
                    lang_label=lang,
                    threshold=verify_threshold,
                )
                if ver is not None:
                    ver["attempts"] = attempts
                    meta["verification"] = ver
            cand = dict(**info(out_path), **meta)
            if best_candidate is None:
                best_candidate = cand
            else:
                prev_score = (best_candidate.get("verification") or {}).get("score", -1)
                new_score = (ver or {}).get("score", -1)
                if new_score >= prev_score:
                    # Clean up superseded retry file so failed retries don't clutter Outputs
                    try:
                        Path(best_candidate["path"]).unlink(missing_ok=True)
                    except Exception:
                        pass
                    best_candidate = cand
                else:
                    try:
                        Path(cand["path"]).unlink(missing_ok=True)
                    except Exception:
                        pass
            if not ver or ver.get("passed") or retry >= max_retries:
                break
            progress(f"质检发现{ver.get('reason') or '偏差'}（{int(ver['score']*100)}%），自动重抽 {retry + 1}/{max_retries}")
        if best_candidate is not None:
            candidates.append(best_candidate)

    # Select highest-verified candidate (or first if unverified) as primary take
    primary = max(
        candidates,
        key=lambda x: (x.get("verification") or {}).get("score", 0.0),
    ) if verify_enabled and len(candidates) > 1 else candidates[0]

    elapsed = round(time.monotonic() - start, 3)
    result = dict(**primary, elapsed=elapsed)
    if len(candidates) > 1:
        result["candidates"] = [
            {
                "path": c["path"],
                "name": c["name"],
                "duration": c["duration"],
                "usedSeed": c.get("usedSeed"),
                "verification": c.get("verification"),
                "timing": c.get("timing"),
            }
            for c in candidates
        ]
    return result
