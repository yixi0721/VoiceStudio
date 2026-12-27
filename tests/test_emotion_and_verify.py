"""Unit tests for inline emotion cues, reference slot resolution, and local ASR TTS verification."""

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from cues import groups, legacy_lines, parse
from verify_tts import compute_text_similarity, evaluate_take, strip_cues


class EmotionCueTests(unittest.TestCase):
    def test_legacy_brackets_stay_untouched(self):
        for text in ["[旁白]夏日", "【序幕】序", "Take [1]", "普通文案。"]:
            self.assertIsNone(parse(text, 1.0))
        self.assertEqual(legacy_lines("第一句。第二句！"), ["第一句。第二句！"])

    def test_inline_emotion_parsing_and_reset(self):
        plan = parse(
            "你好。【情绪:开心】今天真棒！[400ms]【情绪：愤怒】别说了！【默认情绪】再见。",
            1.0,
            default_emotion="平静",
        )
        self.assertIsNotNone(plan)
        self.assertEqual(
            [(p.text, p.emotion, p.pause) for p in plan.phrases],
            [
                ("你好。", "平静", None),
                ("今天真棒！", "开心", None),
                ("别说了！", "愤怒", 400),
                ("再见。", "平静", None),
            ],
        )
        # Natural grouping never merges across an emotion boundary
        grouped = list(groups(plan, natural=True))
        self.assertEqual(len(grouped), 4)

    def test_reference_slot_resolution(self):
        with tempfile.TemporaryDirectory() as tmp:
            with patch.dict(os.environ, {"STUDIO_DATA": tmp}):
                import speech

                voice = {
                    "path": "D:/voices/default.wav",
                    "text": "默认参考文本",
                    "lang": "中文",
                    "emotions": [
                        {
                            "label": "开心",
                            "path": "D:/voices/happy.wav",
                            "text": "开心参考文本",
                            "lang": "中文",
                        },
                        {
                            "label": "愤怒",
                            "path": "D:/voices/angry.wav",
                            "text": "愤怒参考文本",
                            "lang": "日文",
                        },
                    ],
                }
                p1, t1, l1 = speech._resolve_reference(voice, "开心", "")
                self.assertEqual((p1, t1, l1), ("D:/voices/happy.wav", "开心参考文本", "中文"))

                p2, t2, l2 = speech._resolve_reference(voice, "愤怒", "英文")
                self.assertEqual((p2, t2, l2), ("D:/voices/angry.wav", "愤怒参考文本", "英文"))

                # Unknown emotion falls back cleanly to primary voice reference
                p3, t3, l3 = speech._resolve_reference(voice, "未知情绪", "")
                self.assertEqual((p3, t3, l3), ("D:/voices/default.wav", "默认参考文本", "中文"))


class VerificationTests(unittest.TestCase):
    def test_strip_cues_and_similarity(self):
        src = "【情绪:开心】今天一共走了10公里，【停顿0.5秒】【语速0.9】真的很不错！【默认情绪】"
        self.assertEqual(strip_cues(src), "今天一共走了10公里，真的很不错！")

        good = compute_text_similarity(src, "今天一共走了十公里，真的很不错")
        self.assertTrue(good["passed"])
        self.assertGreaterEqual(good["score"], 0.95)

    def test_detects_repetition_hallucination_loop(self):
        src = "清晨海面很安静。"
        looped = compute_text_similarity(src, "清晨海面很安静安静安静安静安静安静")
        self.assertFalse(looped["passed"])
        self.assertTrue(looped["loop"])

    def test_evaluate_take_threshold(self):
        ok = evaluate_take(
            "dummy.wav",
            "远处的灯塔渐渐隐去",
            threshold=0.8,
            transcribe_fn=lambda _: "远处的灯塔渐渐隐去。",
        )
        self.assertTrue(ok["passed"])
        self.assertEqual(ok["score"], 1.0)

        bad = evaluate_take(
            "dummy.wav",
            "远处的灯塔渐渐隐去，海风带来了夏天的气息",
            threshold=0.8,
            transcribe_fn=lambda _: "远处的灯塔",
        )
        self.assertFalse(bad["passed"])
        self.assertLess(bad["score"], 0.6)


if __name__ == "__main__":
    unittest.main(verbosity=2)
