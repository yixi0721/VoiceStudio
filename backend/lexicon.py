"""Non-destructive pronunciation lexicon and frontend text normalization.

Cue tokens (pauses, speed, emotion, role) are isolated before applying any
cleaning or dictionary replacements so synthesis timing markers stay intact.
"""

import json
import re
from pathlib import Path

_GRAMMAR = json.loads(Path(__file__).with_name("cues.json").read_text("utf8"))
_CUE_TOKEN = re.compile(_GRAMMAR["token"], re.I)
_CUE_RESERVED = re.compile(_GRAMMAR["reserved"], re.I)

_DIGITS = "零一二三四五六七八九"
_UNITS = ["", "十", "百", "千"]
_BIG_UNITS = ["", "万", "亿", "兆"]

_MD_LINK = re.compile(r"\[([^\[\]\r\n]+)\]\((?:https?://|mailto:)[^\s)]+\)")
_MD_URL = re.compile(r"https?://[^\s)\]>]+")
_MD_HEADING = re.compile(r"(?m)^\s*#{1,6}\s+")
_MD_INLINE = re.compile(r"(\*\*|__|~~|`)(.+?)\1")
_STAGE_DIR = re.compile(r"（[^（）\r\n]{1,16}）|\([^()\r\n]{1,16}\)")

_YEAR_RE = re.compile(r"\b([12]\d{3})年")
_PERCENT_RE = re.compile(r"(?<![A-Za-z0-9])(-?\d+(?:\.\d+)?)%")
_NUMBER_RE = re.compile(r"(?<![A-Za-z0-9.])(-?\d+(?:\.\d+)?)(?![A-Za-z0-9.])")


def _int_to_zh(num_str: str) -> str:
    if len(num_str) > 12 or (len(num_str) > 1 and num_str.startswith("0")):
        return "".join(_DIGITS[int(c)] for c in num_str)
    n = int(num_str)
    if n == 0:
        return "零"
    groups = []
    unit_idx = 0
    while n > 0:
        chunk = n % 10000
        n //= 10000
        if chunk:
            parts = []
            zero_pending = False
            for pos in range(3, -1, -1):
                d = (chunk // (10**pos)) % 10
                if d == 0:
                    if parts:
                        zero_pending = True
                else:
                    if zero_pending:
                        parts.append("零")
                        zero_pending = False
                    if not (d == 1 and pos == 1 and not parts and n == 0):
                        parts.append(_DIGITS[d])
                    parts.append(_UNITS[pos])
            prefix = "零" if (n > 0 and chunk < 1000) else ""
            groups.append(prefix + "".join(parts) + _BIG_UNITS[unit_idx])
        else:
            if groups and not groups[-1].startswith("零"):
                groups.append("零")
        unit_idx += 1
    res = "".join(reversed(groups))
    res = re.sub(r"零+", "零", res).strip("零")
    return res or "零"


def _num_to_zh(raw: str) -> str:
    neg = raw.startswith("-")
    body = raw[1:] if neg else raw
    if "." in body:
        left, right = body.split(".", 1)
        out = _int_to_zh(left) + "点" + "".join(_DIGITS[int(c)] for c in right)
    else:
        out = _int_to_zh(body)
    return ("负" + out) if neg else out


def normalize_chinese_numbers(seg: str) -> str:
    seg = _YEAR_RE.sub(
        lambda m: "".join(_DIGITS[int(c)] for c in m.group(1)) + "年", seg
    )
    seg = _PERCENT_RE.sub(lambda m: "百分之" + _num_to_zh(m.group(1)), seg)
    seg = _NUMBER_RE.sub(lambda m: _num_to_zh(m.group(1)), seg)
    return seg


def _clean_segment(seg: str, options: dict, lang: str) -> tuple[str, int]:
    hits = 0
    if options.get("cleanMarkdown"):
        nxt = _MD_LINK.sub(r"\1", seg)
        nxt = _MD_URL.sub("", nxt)
        nxt = _MD_HEADING.sub("", nxt)
        nxt = _MD_INLINE.sub(r"\2", nxt)
        if nxt != seg:
            hits += 1
            seg = nxt
    if options.get("cleanStage"):
        nxt = _STAGE_DIR.sub("", seg)
        if nxt != seg:
            hits += 1
            seg = nxt
    if options.get("normalizeNumbers"):
        is_zh = (not lang) or any(
            k in lang for k in ("中文", "粤", "中英", "多语", "zh", "yue", "ZH", "YUE")
        )
        if is_zh:
            nxt = normalize_chinese_numbers(seg)
            if nxt != seg:
                hits += 1
                seg = nxt
    return seg, hits


def _apply_rules(seg: str, rules: list, lang: str) -> tuple[str, int]:
    hits = 0
    for rule in rules or []:
        if not isinstance(rule, dict):
            continue
        if rule.get("enabled", True) is False:
            continue
        src = str(rule.get("from") or "")
        if not src:
            continue
        rule_lang = str(rule.get("lang") or "").strip()
        if rule_lang and rule_lang not in ("全部", "all", "*") and lang and rule_lang != lang:
            continue
        dst = str(rule.get("to") or "")
        if rule.get("regex"):
            try:
                pattern = re.compile(src)
            except re.error as exc:
                raise ValueError(f"发音词典正则无效（{src[:24]}）：{exc}") from exc
            nxt, count = pattern.subn(dst, seg)
            if count:
                hits += count
                seg = nxt
        else:
            count = seg.count(src)
            if count:
                hits += count
                seg = seg.replace(src, dst)
    return seg, hits


def apply_lexicon(text: str, rules=None, options=None, lang: str = "") -> dict:
    """Transform spoken spans while leaving all reserved cue brackets intact."""
    options = options or {}
    rules = rules or []
    if not text or (
        options.get("enabled", True) is False
        and not options.get("cleanMarkdown")
        and not options.get("cleanStage")
        and not options.get("normalizeNumbers")
    ):
        return {"text": text, "changed": False, "hits": 0}

    active_rules = rules if options.get("enabled", True) is not False else []
    pieces = []
    cursor = 0
    total_hits = 0

    def transform_span(span: str) -> str:
        nonlocal total_hits
        if not span:
            return span
        span, h1 = _clean_segment(span, options, lang)
        span, h2 = _apply_rules(span, active_rules, lang)
        total_hits += h1 + h2
        return span

    for m in _CUE_TOKEN.finditer(text):
        tag = (m.group(1) or m.group(2) or "").strip()
        if not _CUE_RESERVED.match(tag):
            continue
        pieces.append(transform_span(text[cursor : m.start()]))
        pieces.append(m.group(0))
        cursor = m.end()
    pieces.append(transform_span(text[cursor:]))

    out = "".join(pieces)
    return {"text": out, "changed": out != text, "hits": total_hits}


def parse_lexicon_text(raw: str) -> list[dict]:
    """Parse line-oriented dictionary files (`原词=替换` or `原词\t替换`)."""
    entries = []
    for line in (raw or "").splitlines():
        s = line.strip()
        if not s or s.startswith("#") or s.startswith("//"):
            continue
        sep = "\t" if "\t" in s else ("=" if "=" in s else ("->" if "->" in s else None))
        if not sep:
            continue
        left, right = s.split(sep, 1)
        left = left.strip()
        right = right.strip()
        if left:
            entries.append(
                {
                    "from": left,
                    "to": right,
                    "regex": False,
                    "lang": "",
                    "enabled": True,
                }
            )
    return entries
