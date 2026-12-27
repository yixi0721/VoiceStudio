"""Local offline ASR verification for TTS output to detect skipped words, loops, or hallucinations.

Runs strictly on CPU by default so it never competes with GPT-SoVITS GPU VRAM during synthesis.
"""

import difflib
import json
import re
from pathlib import Path

_GRAMMAR = json.loads(Path(__file__).with_name("cues.json").read_text("utf8"))
_CUE_TOKEN = re.compile(_GRAMMAR["token"], re.I)
_CUE_RESERVED = re.compile(_GRAMMAR["reserved"], re.I)

_NON_WORD = re.compile(r"[\s\W_]+", re.UNICODE)
_DIGIT_MAP = str.maketrans("0123456789", "零一二三四五六七八九")
_MODEL_CACHE = {}


def strip_cues(text: str) -> str:
    def repl(m):
        tag = (m.group(1) or m.group(2) or "").strip()
        return "" if _CUE_RESERVED.match(tag) else m.group(0)

    return _CUE_TOKEN.sub(repl, text or "").strip()


def normalize_for_compare(text: str) -> str:
    from lexicon import normalize_chinese_numbers

    cleaned = normalize_chinese_numbers(strip_cues(text)).translate(_DIGIT_MAP).lower()
    # Unify common near-identical particles/homophones that don't indicate TTS hallucination
    cleaned = cleaned.replace("地", "的").replace("得", "的")
    return _NON_WORD.sub("", cleaned)


def detect_repetition_loop(norm_transcript: str, norm_expected: str) -> bool:
    """Detect autoregressive stutter/looping (e.g. '你好你好你好你好') absent from source."""
    if len(norm_transcript) < 12:
        return False
    if len(norm_expected) > 0 and len(norm_transcript) > max(len(norm_expected) * 2.2, len(norm_expected) + 18):
        return True
    for n in range(1, 7):
        pattern = re.compile(rf"(.{{{n}}})\1{{3,}}")
        for m in pattern.finditer(norm_transcript):
            unit = m.group(1) * 4
            if unit not in norm_expected:
                return True
    return False


def compute_text_similarity(expected_text: str, transcript_text: str) -> dict:
    norm_exp = normalize_for_compare(expected_text)
    norm_act = normalize_for_compare(transcript_text)
    if not norm_exp:
        return {"score": 1.0, "passed": True, "loop": False, "reason": ""}
    if not norm_act:
        return {
            "score": 0.0,
            "passed": False,
            "loop": False,
            "reason": "未识别出有效语音",
        }
    loop = detect_repetition_loop(norm_act, norm_exp)
    ratio = difflib.SequenceMatcher(None, norm_exp, norm_act).ratio()
    score = round(float(ratio), 3)
    if loop:
        return {
            "score": min(score, 0.45),
            "passed": False,
            "loop": True,
            "reason": "检测到复读或幻觉拖尾",
        }
    return {
        "score": score,
        "passed": True,
        "loop": False,
        "reason": "" if score >= 0.75 else "存在漏字或错读",
    }


def _transcribe_cpu(audio_path: str, asr_cfg: dict, lang_label: str) -> str | None:
    """Transcribe on CPU using locally available Faster Whisper or FunASR Paraformer."""
    asr_cfg = asr_cfg or {}
    whisper_dir = asr_cfg.get("whisperDir") or ""
    if whisper_dir and (Path(whisper_dir) / "model.bin").is_file():
        key = ("whisper", str(Path(whisper_dir).resolve()))
        model = _MODEL_CACHE.get(key)
        if model is None:
            from faster_whisper import WhisperModel

            model = WhisperModel(
                str(whisper_dir),
                device="cpu",
                cpu_threads=4,
                compute_type="int8",
                local_files_only=True,
            )
            _MODEL_CACHE[key] = model
        lang_map = {
            "中文": "zh",
            "英文": "en",
            "日文": "ja",
            "粤语": "yue",
            "韩文": "ko",
        }
        w_lang = lang_map.get(lang_label)
        segments, _ = model.transcribe(str(audio_path), language=w_lang)
        return "".join(s.text for s in segments).strip()

    # Fallback to packaged Damo Paraformer for Chinese if present
    damo_root = Path("tools/asr/models").resolve()
    if damo_root.is_dir() and any(k in (lang_label or "中文") for k in ("中文", "中英", "zh")):
        para = next(damo_root.glob("speech_paraformer*"), None)
        if para:
            key = ("damo", str(para))
            model = _MODEL_CACHE.get(key)
            if model is None:
                from funasr import AutoModel

                kwargs = dict(
                    device="cpu",
                    disable_update=True,
                    disable_pbar=True,
                    trust_remote_code=False,
                )
                vad = next(damo_root.glob("speech_fsmn*"), None)
                if vad:
                    kwargs["vad_model"] = str(vad)
                model = AutoModel(model=str(para), **kwargs)
                _MODEL_CACHE[key] = model
            from common import wav

            sample = wav(audio_path, rate=16000)
            try:
                vals = model.generate(input=str(sample))
                raw = "".join(x.get("text", "") for x in vals)
                return re.sub(r"<\|.*?\|>", "", raw).strip()
            finally:
                Path(sample).unlink(missing_ok=True)
    return None


def evaluate_take(
    audio_path: str,
    expected_text: str,
    asr_cfg: dict | None = None,
    lang_label: str = "中文",
    threshold: float = 0.76,
    transcribe_fn=None,
) -> dict | None:
    """Evaluate a synthesized audio file against expected text. Returns None if no local ASR is available."""
    try:
        transcript = (
            transcribe_fn(audio_path)
            if transcribe_fn is not None
            else _transcribe_cpu(audio_path, asr_cfg or {}, lang_label)
        )
    except Exception as exc:
        print("TTS verification skipped:", type(exc).__name__, exc, flush=True)
        return None
    if transcript is None:
        return None
    sim = compute_text_similarity(expected_text, transcript)
    passed = bool(sim["passed"] and sim["score"] >= threshold)
    return {
        "score": sim["score"],
        "passed": passed,
        "loop": sim["loop"],
        "transcript": transcript,
        "reason": sim["reason"] if not passed else "",
    }
