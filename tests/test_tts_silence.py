"""Local regression tests for empty decodes, short phrases and intentional gaps."""

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))


class SpeechSignalTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.output = self.root / "Outputs"
        with patch.dict(os.environ, {"STUDIO_DATA": tmp.name}):
            import speech

        self.speech = speech
        self.engine = Mock(fast=True)
        self.enterContext(patch("adapters.create_adapter", return_value=self.engine))
        self.enterContext(patch.object(speech, "progress"))
        self.enterContext(patch.object(speech, "CACHE", self.root / "Cache"))
        self.rate = 48000
        reference = self.write("ref", self.tone(3.2))
        self.options = dict(
            text="你好哦", lang="中文", version="v5turbo", output=str(self.output),
            voice=dict(path=reference, text="こんにちは", lang="日文"),
            speed=1, pause=0.3, cut="不切", steps=4, k=15, p=1, temp=1,
        )
        # The reported failure is 240 ms long. A 5 ms impulse and 35 ms of
        # low-level noise precede 200 ms of digital silence at 48 kHz.
        self.click = self.write("click", np.r_[
            self.tone(0.005, 0.04), self.tone(0.035, 0.0006), np.zeros(9600)
        ])
        self.silent = self.write("silent", np.zeros(self.rate))
        self.good = self.write("speech", self.tone(0.4))

    def tone(self, length, volume=0.14):
        return volume * np.sin(2 * np.pi * np.arange(round(self.rate * length)) * 240 / self.rate)

    def write(self, name, audio):
        path = self.root / (name + ".wav")
        sf.write(path, audio, self.rate)
        return str(path)

    def run_tts(self, *paths, **options):
        self.engine.synthesize.side_effect = paths
        return self.speech.generate({**self.options, **options})

    def test_transient_then_silence_never_reaches_outputs(self):
        with self.assertRaisesRegex(ValueError, "参考语言.*配音语言"):
            self.run_tts(self.click, self.silent)
        self.assertEqual(self.engine.synthesize.call_count, 2)
        self.assertEqual(list(self.output.iterdir()), [])
        self.assertTrue(Path(self.click).exists())

    def test_recovers_once_and_keeps_only_the_valid_take(self):
        result = self.run_tts(self.silent, self.good)
        self.assertEqual(self.engine.synthesize.call_count, 2)
        self.assertEqual(list(self.output.iterdir()), [Path(result["path"])])
        self.assertEqual(Path(result["path"]).read_bytes(), Path(self.good).read_bytes())

    def test_short_quiet_syllable_and_long_deliberate_pauses(self):
        quiet = self.write("quiet", self.tone(0.05, 0.0008))
        short = self.run_tts(quiet, text="嗯")
        self.assertAlmostEqual(short["duration"], 0.05)
        padded = self.run_tts(self.good, text="[2s]嗯[2s]", pauseMode="precise")
        self.assertGreater(padded["duration"], 4)
        self.assertEqual(len(padded["timing"]["pauses"]), 2)

    def test_no_implicit_retry_for_explicit_settings_or_external_engines(self):
        for options in (dict(freeze=True), dict(seed=7), dict(backendType="openai-tts"),
                        dict(verifyAsr=True, verifyRetries=0)):
            with self.subTest(options=options), self.assertRaisesRegex(ValueError, "静音"):
                self.run_tts(self.click, **options)
        self.assertEqual(self.engine.synthesize.call_count, 4)
        self.assertEqual(list(self.output.iterdir()), [])

    def test_silent_chunk_does_not_publish_a_partial_script(self):
        for text in ("试" * 300, "你好[1s]再见"):
            with self.subTest(text=text), self.assertRaisesRegex(ValueError, "静音"):
                self.run_tts(self.good, self.silent, text=text, pauseMode="precise")
        self.assertEqual(list(self.output.iterdir()), [])

    def test_rejected_candidates_do_not_replace_a_valid_one(self):
        result = self.run_tts(self.silent, self.good, self.click, takes=3)
        self.assertEqual(self.engine.synthesize.call_count, 3)
        self.assertEqual(list(self.output.iterdir()), [Path(result["path"])])
        self.assertNotIn("candidates", result)

    def test_retry_shares_the_asr_verification_budget(self):
        with patch("verify_tts.evaluate_take", return_value={"score": 0.5, "passed": False}) as verify:
            result = self.run_tts(self.silent, self.good, verifyAsr=True, verifyRetries=1)
        self.assertEqual(self.engine.synthesize.call_count, 2)
        self.assertEqual(verify.call_count, 1)
        self.assertEqual(result["verification"]["attempts"], 2)

    def test_japanese_reference_transcript_repairs_legacy_chinese_label(self):
        voice = {"path": self.good, "text": "こんにちは", "lang": "中文"}
        resolved = self.speech._resolve_reference(voice, "", "")
        self.assertEqual(resolved[2], "日文")

        # Explicit per-generation and saved manual choices remain authoritative.
        self.assertEqual(self.speech._resolve_reference(voice, "", "中文")[2], "中文")
        voice["langManual"] = True
        self.assertEqual(self.speech._resolve_reference(voice, "", "")[2], "中文")


if __name__ == "__main__":
    unittest.main()
