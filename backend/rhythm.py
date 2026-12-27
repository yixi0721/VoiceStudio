"""Local TTS timing. No data leaves the workstation. Audio is streamed one take at a time."""

from pathlib import Path
import re
import shutil
import tempfile
import numpy as np
import soundfile as sf

from cues import HAS_VOICE, groups

LANG = {
    "中文": "zh",
    "英文": "en",
    "日文": "ja",
    "粤语": "yue",
    "韩文": "ko",
    "中英混合": "zh",
    "日英混合": "ja",
    "粤英混合": "yue",
    "韩英混合": "ko",
}
BREAK = re.compile(r"[。！？!?，、,.;；…:：]$")


def energy(a, sr):
    hop = max(1, round(sr * 0.005))
    frames = a[: len(a) // hop * hop].reshape(-1, hop)
    return np.sqrt(np.mean(frames * frames, axis=1)), hop


class SilentTakeError(ValueError):
    """TTS returned silence or a brief transient instead of speech."""


def take(path, text=""):
    raw, sr = sf.read(str(path), dtype="float32", always_2d=True)
    x = raw.mean(axis=1)
    if sr < 8000 or len(x) < sr * 0.05 or not np.isfinite(x).all():
        raise SilentTakeError("语音片段不完整，请检查参考语言和配音语言或合并过短的文字")
    e, _ = energy(x, sr)
    # Failed decodes can contain a click followed by the engine's quiet tail.
    # Count active 5 ms frames before pauses are inserted. Lower the gate for
    # quiet voices and allow particularly short one- or two-character takes.
    gate = float(np.clip(np.max(e) * 0.1, 0.0001, 0.0016))
    minimum = 9 if len(HAS_VOICE.findall(text)) <= 2 else 12
    if np.count_nonzero(e > gate) < minimum:
        raise SilentTakeError(
            "合成结果接近静音，请检查参考语言是否与参考音频一致、配音语言是否与文案一致，或更换参考片段"
        )
    return x, sr


def crop(x, sr, natural, leading, trailing):
    # Only remove the engine's edge padding. Retain breath, attack and decay.
    e, hop = energy(x, sr)
    if len(e) == 0:
        raise ValueError("没有检测到发声，请更换切分位置")
    threshold = float(np.clip(np.max(e) * 0.011, 0.0009, 0.006))
    voiced = np.flatnonzero(e > threshold)
    if len(voiced) < 5:
        raise ValueError("语音过短，请合并相邻文字或改用自然停顿")
    margin = 0.013 if natural else 0.002
    start = max(0, voiced[0] * hop - round(sr * (margin if leading else 0.055)))
    end = min(
        len(x), (voiced[-1] + 1) * hop + round(sr * (margin if trailing else 0.065))
    )
    y = x[start:end].copy()
    n = min(round(sr * 0.003), len(y) // 3)
    if n:
        ramp = np.sin(np.linspace(0, np.pi / 2, n + 1)[1:]) ** 2
        y[:n] *= ramp
        y[-n:] *= ramp[::-1]
    if not natural:
        # Quantize only once, then trim just the *digital* zero runs from
        # the fades. Otherwise the adjacent silence is longer by a few samples.
        y = np.clip(np.rint(y * 32768), -32768, 32767).astype(np.int16)
        nonzero = np.flatnonzero(y)
        if len(nonzero) == 0:
            raise ValueError("选段中没有有效语音")
        left = nonzero[0] if leading else 0
        right = nonzero[-1] + 1 if trailing else len(y)
        y = y[left:right]
    return y


class LocalAlignment:
    """Align the supplied text by Whisper attention, never transcribe or replace it."""

    def __init__(self, folder, language, notify):
        self.folder, self.language, self.notify = (
            Path(folder),
            LANG.get(language),
            notify,
        )
        self.model = self.tokenizer = None
        self.usable = bool(self.language and (self.folder / "model.bin").is_file())

    def anchors(self, audio, sr, phrases):
        if not self.usable or len(audio) > 28 * sr:
            return None
        try:
            from scipy.signal import resample_poly

            if self.model is None:
                self.notify("正在载入本地对齐模型")
                from faster_whisper import WhisperModel
                from faster_whisper.tokenizer import Tokenizer

                self.model = WhisperModel(
                    str(self.folder),
                    device="cpu",
                    cpu_threads=4,
                    compute_type="int8",
                    local_files_only=True,
                )
                self.tokenizer = Tokenizer(
                    self.model.hf_tokenizer,
                    self.model.model.is_multilingual,
                    task="transcribe",
                    language=self.language,
                )
            self.notify("正在定位自然停顿")
            bins = [self.tokenizer.encode(t) for t in phrases]
            tokens = [t for part in bins for t in part]
            if len(tokens) > 400 or not all(bins):
                return None
            frames = self.model.feature_extractor(
                resample_poly(audio, 16000, sr), padding=0
            )
            encoded = self.model.encode(frames)
            result = self.model.model.align(
                encoded,
                self.tokenizer.sot_sequence,
                [tokens],
                frames.shape[-1],
                median_filter_width=5,
            )[0]
            starts = {}
            for i, t in result.alignments:
                starts.setdefault(i, t / self.model.tokens_per_second)
            return [starts[i] for i in np.cumsum([len(p) for p in bins[:-1]])]
        except Exception as exc:
            # Portable installations may not have the optional offline model or CPU runtime.
            self.usable = False
            print("Alignment unavailable:", type(exc).__name__, flush=True)
            return None


def locate(audio, sr, texts, anchors):
    """Snap proposed boundaries to quiet intervals only. Never cut on a time ratio alone."""
    level, hop = energy(audio, sr)
    gate = float(np.clip(np.max(level) * 0.027, 0.0018, 0.012))
    edges = np.diff(np.r_[0, (level < gate).astype(int), 0])
    valleys = [
        (lo, hi)
        for lo, hi in zip(np.flatnonzero(edges == 1), np.flatnonzero(edges == -1))
        if hi - lo >= 6 and lo > 12 and hi < len(level) - 12
    ]
    if anchors is None:
        # A conservative acoustic fallback for installations without Whisper.
        strong = [(a, b) for a, b in valleys if b - a >= 22]
        if len(strong) != len(texts) - 1:
            return None
        weights = [max(1, len(re.sub(r"\W", "", t))) for t in texts]
        estimates = np.cumsum(weights)[:-1] / sum(weights) * len(level)
        if any(
            abs((a + b) / 2 - z) > min(len(level) * 0.15, 105)
            for (a, b), z in zip(strong, estimates)
        ):
            return None
        return [int((a + b) // 2 * hop) for a, b in strong]
    points = []
    for index, t in enumerate(anchors):
        left = anchors[index - 1] if index else 0
        right = anchors[index + 1] if index + 1 < len(anchors) else len(audio) / sr
        radius = min(0.27, (t - left) * 0.40, (right - t) * 0.40)
        if radius < 0.025:
            return None
        candidates = []
        for lo, hi in valleys:
            a, b = lo * hop / sr, hi * hop / sr
            off = max(a - t, t - b, 0)
            if off > radius or (b - a < 0.060 and off > 0.105):
                continue
            midpoint = (a + b) / 2
            if midpoint <= left + 0.07 or midpoint >= right - 0.07:
                continue
            cost = off + 0.21 * abs(t - midpoint) - 0.37 * min(0.25, b - a)
            candidates.append((cost, int((lo + hi) // 2 * hop)))
        if not candidates:
            return None
        point = min(candidates)[1]
        if point - (points[-1] if points else 0) < sr * 0.09:
            return None
        points.append(point)
    return points


def coherent_text(group, language):
    phrases = []
    for i, phrase in enumerate(group):
        t = phrase.text
        if i + 1 < len(group) and not BREAK.search(t):
            t += "," if language == "英文" else "、" if language == "日文" else "，"
        if i and language == "英文":
            t = " " + t
        phrases.append(t)
    return phrases


def compose(plan, mode, lang, folder, cache, output, synth, notify, default_gap):
    """Each explicit pause replaces both engine tails with an exact run of zero samples."""
    if mode not in ("natural", "precise"):
        raise ValueError("请选择自然停顿或精确停顿")
    natural = mode == "natural"
    align = LocalAlignment(folder, lang, notify)
    chunks = list(groups(plan, natural))
    if not chunks:
        raise ValueError("请输入需要合成的内容")
    stats = dict(mode=mode, pauses=[], parts=[], aligned=0, acoustic=0, fallback=0)

    def _call_synth(text, speed, together, emotion=""):
        try:
            return synth(text, speed, together, emotion)
        except TypeError:
            return synth(text, speed, together)

    def reads(group):
        emo = getattr(group[0], "emotion", "")
        if len(group) > 1:
            words = coherent_text(group, lang)
            text = "".join(words)
            x, sr = take(_call_synth(text, group[0].speed, True, emo), text)
            anchors = align.anchors(x, sr, words)
            indices = locate(x, sr, words, anchors)
            if indices:
                pieces = np.split(x, indices)
                if all(
                    np.count_nonzero(energy(part, sr)[0] > 0.0016) >= 9
                    for part in pieces
                ):
                    stats["aligned" if anchors else "acoustic"] += len(indices)
                    for p, y in zip(group, pieces):
                        yield p, y, sr
                    return
            # Retrying in individual phrases is safer than splicing through a syllable.
            stats["fallback"] += len(group) - 1
            notify("缺少安全停顿，改为分段合成")
        for p in group:
            x, sr = take(
                _call_synth(p.text, p.speed, False, getattr(p, "emotion", "")), p.text
            )
            yield p, x, sr

    # Keep aborted renders outside the user's output library.
    if cache:
        Path(cache).mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="rhythm-", dir=cache) as tmp:
        path = Path(tmp) / "take.wav"
        stream = None
        try:

            def silence(ms, explicit=True):
                count = round(ms * stream.samplerate / 1000)
                if explicit:
                    stats["pauses"].append(
                        dict(start=stream.tell(), frames=count, ms=ms)
                    )
                while count:
                    size = min(count, 65536)
                    stream.write(np.zeros(size, dtype="float32"))
                    count -= size

            for i, group in enumerate(chunks):
                notify(f"正在合成 {i + 1} / {len(chunks)}")
                for j, (phrase, sound, sr) in enumerate(reads(group)):
                    if stream is None:
                        stream = sf.SoundFile(path, "w", sr, 1, subtype="PCM_16")
                        stats["rate"] = sr
                    if sr != stream.samplerate:
                        raise ValueError("模型采样率发生变化，请检查引擎并重新生成")
                    gap = phrase.pause
                    if gap is not None:
                        silence(gap)
                    elif stats["parts"] and stats["parts"][-1]["speed"] == phrase.speed:
                        silence(round(default_gap * 1000), False)
                    last = i == len(chunks) - 1 and j == len(group) - 1
                    y = crop(
                        sound,
                        sr,
                        natural,
                        bool(stats["parts"]) or bool(gap),
                        not last or bool(plan.tail),
                    )
                    stats["parts"].append(
                        dict(
                            start=stream.tell(),
                            frames=len(y),
                            speed=phrase.speed,
                            emotion=getattr(phrase, "emotion", ""),
                            text=phrase.text,
                        )
                    )
                    stream.write(y)
            if plan.tail:
                silence(plan.tail)
        finally:
            if stream is not None:
                stream.close()
        notify("正在合并语音")
        shutil.copyfile(path, output)
    return stats
