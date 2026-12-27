"""Unit tests for dataset automated acoustic & linguistic quality audit."""

import array
import math
import os
import sys
import tempfile
import unittest
import wave
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))


def _write_pcm16_wav(path: Path, samples: list[int], sr: int = 16000):
    arr = array.array("h", [max(-32768, min(32767, int(v))) for v in samples])
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(arr.tobytes())


class DatasetQualityTests(unittest.TestCase):
    def test_detects_clean_vs_short_clipped_quiet_and_unlabeled_clips(self):
        with tempfile.TemporaryDirectory() as tmp:
            d = Path(tmp)
            sr = 16000

            # 1. Healthy 3.0s speech-like modulated tone
            good_path = d / "good.wav"
            good_samples = [
                int(14000 * math.sin(2 * math.pi * 220 * i / sr))
                for i in range(sr * 3)
            ]
            _write_pcm16_wav(good_path, good_samples, sr)

            # 2. Too short (0.6s)
            short_path = d / "short.wav"
            _write_pcm16_wav(short_path, good_samples[: int(sr * 0.6)], sr)

            # 3. Clipped (peak = 32767 => ~0.0 dBFS)
            clip_path = d / "clipped.wav"
            clipped_samples = [32767 if (i % 40 < 20) else -32767 for i in range(sr * 2)]
            _write_pcm16_wav(clip_path, clipped_samples, sr)

            # 4. Near-silent (peak = 20 => < -60 dBFS)
            quiet_path = d / "quiet.wav"
            _write_pcm16_wav(quiet_path, [10] * (sr * 2), sr)

            with patch.dict(os.environ, {"STUDIO_DATA": tmp}):
                import media

                res = media.inspect_dataset_quality(
                    {
                        "rows": [
                            {
                                "id": "ok1",
                                "path": str(good_path),
                                "text": "清晨第一缕阳光落在海面上。",
                            },
                            {
                                "id": "s1",
                                "path": str(short_path),
                                "text": "太短",
                            },
                            {
                                "id": "c1",
                                "path": str(clip_path),
                                "text": "这段音频严重爆音了。",
                            },
                            {
                                "id": "q1",
                                "path": str(quiet_path),
                                "text": "",
                            },
                        ]
                    }
                )
                self.assertEqual(res["total"], 4)
                self.assertEqual(res["flagged"], 3)
                by_id = {it["id"]: it["issues"] for it in res["items"]}
                self.assertEqual(by_id["ok1"], [])
                self.assertTrue(any("过短" in x for x in by_id["s1"]))
                self.assertIn("削波失真", by_id["c1"])
                self.assertIn("缺少标注文本", by_id["q1"])
                self.assertIn("音量过低", by_id["q1"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
