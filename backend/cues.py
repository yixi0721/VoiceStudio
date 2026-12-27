"""Inline delivery instructions. The UI uses the same grammar for editing."""

import json
import re
from dataclasses import dataclass
from pathlib import Path

GRAMMAR = json.loads(Path(__file__).with_name("cues.json").read_text("utf8"))
TOKEN, PAUSE, SPEED, RESET, EMOTION, EMOTION_RESET, RESERVED = (
    re.compile(GRAMMAR[key], re.I)
    for key in (
        "token",
        "pause",
        "speed",
        "reset",
        "emotion",
        "emotionReset",
        "reserved",
    )
)
DANGLING = re.compile(
    r"[【\[]\s*(?:停顿|语速|恢复默认|恢复语速|默认情绪|恢复情绪|(?:情绪|语气|emotion)\s*[:：])",
    re.I,
)
HAS_VOICE = re.compile(r"[^\W_]", re.UNICODE)


@dataclass
class Phrase:
    text: str
    speed: float
    # None = speed/emotion transition or soft wrap. Zero is never a valid explicit pause.
    pause: int | None = None  # milliseconds before this phrase
    emotion: str = ""


@dataclass
class Plan:
    phrases: list[Phrase]
    tail: int


def parse(text, default_speed, default_emotion=""):
    """Return None for legacy text, including brackets unrelated to speech."""
    if "【" not in text and "[" not in text:
        return None
    spans = []
    cursor = 0
    pending = None
    speed = float(default_speed)
    emotion = str(default_emotion or "").strip()

    prev_space = False

    def emit(raw):
        nonlocal pending, prev_space
        if DANGLING.search(raw):
            raise ValueError("标记不完整，请检查停顿、语速或情绪的括号")
        original = raw
        raw = raw.strip()
        if not raw:
            return
        if not HAS_VOICE.search(raw):
            if spans:
                spans[-1].text += raw
            return
        if (
            spans
            and pending is None
            and speed == spans[-1].speed
            and emotion == spans[-1].emotion
        ):
            joiner = " " if original[0].isspace() or prev_space else ""
            spans[-1].text += joiner + raw
        else:
            spans.append(Phrase(raw, speed, pending, emotion))
        pending = None
        prev_space = original[-1].isspace()

    for match in TOKEN.finditer(text):
        tag = (match[1] or match[2] or "").strip()
        if not RESERVED.match(tag):
            continue
        emit(text[cursor : match.start()])
        cursor = match.end()
        pause = PAUSE.fullmatch(tag)
        rate = SPEED.fullmatch(tag)
        emo = EMOTION.fullmatch(tag)
        if pause:
            ms = float(pause[1]) * (1 if pause[2].lower() in ("ms", "毫秒") else 1000)
            if (
                not GRAMMAR["pauseMin"] * 1000 <= ms <= GRAMMAR["pauseMax"] * 1000
                or abs(ms - round(ms)) > 1e-6
            ):
                raise ValueError("停顿需为 0.01–60 秒，最小单位为 1 毫秒")
            pending = (pending or 0) + round(ms)
        elif rate:
            speed = float(rate[1])
            if not GRAMMAR["speedMin"] <= speed <= GRAMMAR["speedMax"]:
                raise ValueError("局部语速需为 0.6–1.65 倍")
        elif RESET.fullmatch(tag):
            speed = float(default_speed)
        elif emo:
            emotion = emo[1].strip()
        elif EMOTION_RESET.fullmatch(tag):
            emotion = str(default_emotion or "").strip()
        else:
            raise ValueError(
                f"无法识别标记 {match[0][:24]}，请使用【停顿0.5秒】、【语速0.9】或【情绪:开心】"
            )
    if cursor == 0:
        if DANGLING.search(text):
            raise ValueError("标记不完整，请检查停顿、语速或情绪的括号")
        return None
    emit(text[cursor:])
    if not spans:
        raise ValueError("请输入需要配音的文字，不能只有标记")
    if any(not GRAMMAR["speedMin"] <= p.speed <= GRAMMAR["speedMax"] for p in spans):
        raise ValueError("语速需为 0.6–1.65 倍")
    return Plan(spans, pending or 0)


def legacy_lines(text):
    """Preserve the 1.1.3 chunk boundaries for unmarked text."""
    parts = []
    for line in re.findall(
        r"[\s\S]{1,260}(?:[。！？\n.!?]|$)|[\s\S]{1,260}", text.strip()
    ):
        if not line.strip():
            continue
        if parts and len(parts[-1]) + len(line) <= 260:
            parts[-1] += line
        else:
            parts.append(line)
    return parts


def groups(plan, natural):
    """Bound one coherent take to short sentences, and never carry speed or emotion across a cue."""
    batch = []
    for phrase in plan.phrases:
        for i, raw in enumerate(legacy_lines(phrase.text)):
            if not HAS_VOICE.search(raw):
                continue
            item = Phrase(
                raw.strip(),
                phrase.speed,
                phrase.pause if i == 0 else None,
                phrase.emotion,
            )
            # Long lines and explicit paragraph breaks retain the user's normal cut strategy.
            if batch and (
                not natural
                or batch[-1].speed != item.speed
                or batch[-1].emotion != item.emotion
                or item.pause is None
                or "\n" in item.text
                or "\n" in batch[-1].text
                or len(batch) >= 8
                or sum(len(x.text) + 1 for x in batch) + len(item.text) > 86
            ):
                yield batch
                batch = []
            batch.append(item)
    if batch:
        yield batch
