"""Unit tests for pronunciation lexicon, text normalization, cue preservation, and audio filter chains."""

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from lexicon import apply_lexicon, normalize_chinese_numbers, parse_lexicon_text


class LexiconTests(unittest.TestCase):
    def test_preserves_rhythm_cues_during_cleaning_and_replacement(self):
        rules = [
            {"from": "银行", "to": "银航", "enabled": True},
            {"from": "0.4", "to": "零点四", "enabled": True},
        ]
        opts = {
            "enabled": True,
            "cleanMarkdown": True,
            "cleanStage": True,
            "normalizeNumbers": True,
        }
        src = "（轻声）**2026年**去[中国银行](https://example.com)存12500元，【停顿0.4秒】【语速0.8】利率上调1.5%！【恢复默认】"
        res = apply_lexicon(src, rules, opts, "中文")
        self.assertTrue(res["changed"])
        self.assertIn("【停顿0.4秒】", res["text"])
        self.assertIn("【语速0.8】", res["text"])
        self.assertIn("【恢复默认】", res["text"])
        self.assertIn("二零二六年", res["text"])
        self.assertIn("中国银航", res["text"])
        self.assertIn("一万二千五百", res["text"])
        self.assertIn("百分之一点五", res["text"])
        self.assertNotIn("（轻声）", res["text"])
        self.assertNotIn("**", res["text"])
        self.assertNotIn("https://", res["text"])

    def test_regex_and_language_scope(self):
        rules = [
            {"from": r"GPT-(\d+)", "to": r"G P T \1", "regex": True, "enabled": True},
            {"from": "重", "to": "虫", "lang": "粤语", "enabled": True},
        ]
        zh = apply_lexicon("测试 GPT-5 重要", rules, {"enabled": True}, "中文")
        self.assertEqual(zh["text"], "测试 G P T 5 重要")

        bad = [{"from": "[unclosed", "to": "x", "regex": True, "enabled": True}]
        with self.assertRaises(ValueError):
            apply_lexicon("abc", bad, {"enabled": True}, "中文")

    def test_number_normalizer(self):
        self.assertEqual(normalize_chinese_numbers("2026年10月05日"), "二零二六年十月零五日")
        self.assertEqual(normalize_chinese_numbers("温度-3.14度"), "温度负三点一四度")

    def test_parse_lexicon_text(self):
        raw = "# 注释\n银行 = 银航\n行走\t刑走\nAI->A I\n"
        parsed = parse_lexicon_text(raw)
        self.assertEqual(len(parsed), 3)
        self.assertEqual(parsed[0]["from"], "银行")
        self.assertEqual(parsed[0]["to"], "银航")
        self.assertEqual(parsed[2]["to"], "A I")


class AudioFilterTests(unittest.TestCase):
    def test_audio_filters_and_atempo_chain(self):
        with tempfile.TemporaryDirectory() as tmp:
            with patch.dict(os.environ, {"STUDIO_DATA": tmp}):
                import common
                import media

                chain = common._atempo_chain(4.5)
                self.assertEqual(chain, "atempo=2.0,atempo=2.0,atempo=1.12500")
                slow = common._atempo_chain(0.25)
                self.assertEqual(slow, "atempo=0.5,atempo=0.50000")

                linear = (
                    "loudnorm=I=-16.0:TP=-1.5:LRA=11.0"
                    ":measured_I=-20.10:measured_TP=-3.20"
                    ":measured_LRA=6.50:measured_thresh=-30.50"
                    ":offset=0.40:linear=true"
                )
                filters = media.build_audio_filters(
                    {
                        "highpass": True,
                        "mode": "降噪",
                        "noise": 14,
                        "deess": True,
                        "comp": True,
                        "room": True,
                        "norm": True,
                        "gain": 2,
                    },
                    measured_loudnorm=linear,
                )
                self.assertIn("highpass=f=80", filters)
                self.assertIn("afftdn=nf=-25:tn=1:nr=14.0", filters)
                self.assertIn("equalizer=f=6800:t=q:w=2.2:g=-3.5", filters)
                self.assertIn(linear, filters)
                self.assertEqual(filters[-1], "volume=2.0dB")


if __name__ == "__main__":
    unittest.main(verbosity=2)
