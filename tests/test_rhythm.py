"""Offline signal and protocol regression. No Gradio service or voice library required."""

import sys, os, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from types import SimpleNamespace
import soundfile as sf
import numpy as np

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "backend"))
from cues import parse, legacy_lines, groups
from rhythm import compose, locate


class Grammar(unittest.TestCase):
    def test_pause_aliases(self):
        for mark in [
            "【停顿0.5秒】",
            "[停顿0.5秒]",
            "[.5s]",
            "【500ms】",
            "[500ms]",
            "【停顿500毫秒】",
            "[ 0.5 S ]",
        ]:
            a = parse("Hello, " + mark + "\n世界！", 0.95)
            self.assertEqual([p.text for p in a.phrases], ["Hello,", "世界！"])
            self.assertEqual(a.phrases[1].pause, 500)

    def test_invalid(self):
        for text in [
            "【停顿0.001秒】a",
            "[0ms]b",
            "a【停顿61秒】",
            "a【语速0.59】",
            "a[语速1.66]",
            "【语速】a",
            "a【停顿NaN秒】",
            "a【停顿1.5秒",
            "[停顿x]b",
            "[100ms]",
            "【语速0.8】  【恢复默认】",
        ]:
            with self.subTest(text=text), self.assertRaises(ValueError):
                parse(text, 1)

    def test_legacy(self):
        for text in [
            "文稿第一行。\n第二行！",
            "[旁白]夏日",
            "【序幕】序",
            "테스트",
            "Take [1]",
        ]:
            self.assertIsNone(parse(text, 1))
        self.assertEqual(legacy_lines("测试。第二句！"), ["测试。第二句！"])

    def test_reset_scoping(self):
        a = parse("[10ms]あ【语速0.8】いう[60s]え【恢复默认】お[20ms]", 0.95)
        self.assertEqual([s.speed for s in a.phrases], [0.95, 0.8, 0.8, 0.95])
        self.assertEqual([s.pause for s in a.phrases], [10, None, 60000, None])
        self.assertEqual(a.tail, 20)
        self.assertEqual(parse("x【语速1】 y", 1).phrases[0].text, "x y")

    def test_grouping(self):
        p = parse("a[0.1s][200ms]b。 【语速1.2】c[400ms]d【恢复默认】e", 0.95)
        self.assertEqual(p.phrases[1].pause, 300)
        self.assertEqual([len(x) for x in groups(p, True)], [2, 2, 1])
        self.assertEqual(len(list(groups(p, False))), 5)
        long = parse("文" * 620 + "【停顿0.5秒】結尾", 1)
        self.assertEqual(
            "".join(u.text for g in groups(long, True) for u in g), "文" * 620 + "結尾"
        )


class Signal(unittest.TestCase):
    def setUp(self):
        td = tempfile.TemporaryDirectory()
        self.addCleanup(td.cleanup)
        self.d = Path(td.name)
        self.rate = 48000
        self.samples = []
        self.out = self.d / "out.wav"

    def synth(self, text, speed, together):
        sr = self.rate
        self.samples.append((text, speed, together))
        t = np.arange(round(sr * 0.32 / speed)) / sr
        x = 0.5 * np.sin(2 * np.pi * 230 * t)
        if together and self.aligned:
            x = np.r_[x, np.zeros(round(0.18 * sr)), x]
        path = self.d / "fixture.wav"
        sf.write(
            path, np.r_[np.zeros(round(0.05 * sr)), x, np.zeros(round(0.3 * sr))], sr
        )
        return path

    def run_case(self, text, natural=False, aligned=True):
        self.aligned = aligned
        plan = parse(text, 1)
        return compose(
            plan,
            "natural" if natural else "precise",
            "日文",
            self.d,
            self.d,
            self.out,
            self.synth,
            lambda _: None,
            0.3,
        )

    def test_pcm_gaps(self):
        for sr in (24000, 32000, 44100, 48000):
            self.rate = sr
            r = self.run_case(
                "【停顿0.1秒】甲【停顿0.4秒】乙【停顿0.8秒】丙[500ms]丁[10ms]"
            )
            data, rate = sf.read(self.out, dtype="int16")
            self.assertEqual(sr, rate)
            self.assertEqual([g["ms"] for g in r["pauses"]], [100, 400, 800, 500, 10])
            for g in r["pauses"]:
                self.assertEqual(g["frames"], round(sr * g["ms"] / 1000))
                self.assertFalse(data[g["start"] : g["start"] + g["frames"]].any())
                if g["start"] > 0:
                    self.assertNotEqual(data[g["start"] - 1], 0)
                if g["start"] + g["frames"] < len(data):
                    self.assertNotEqual(data[g["start"] + g["frames"]], 0)
            self.assertTrue(all(i["frames"] < sr * 0.42 for i in r["parts"]))
            self.assertEqual(
                sum(i["frames"] for i in r["parts"] + r["pauses"]), len(data)
            )

    def test_speed_only_and_defaults(self):
        r = self.run_case("A【语速0.8】B【恢复默认】C")
        self.assertEqual([x[1] for x in self.samples], [1, 0.8, 1])
        self.assertEqual(r["pauses"], [])
        self.assertGreater(r["parts"][1]["frames"], r["parts"][0]["frames"])

    def test_coherent_and_fallback(self):
        self.assertEqual(self.run_case("あ[400ms]い", True)["acoustic"], 1)
        self.assertEqual(len(self.samples), 1)
        self.samples.clear()
        info = self.run_case("あ[400ms]い", True, False)
        self.assertEqual(info["fallback"], 1)
        self.assertEqual(len(self.samples), 3)
        self.assertIsNone(locate(np.full(48000, 0.3), 48000, ["a", "b"], [0.5]))

    def test_failed_take_not_published(self):
        with (
            patch.object(self, "synth", side_effect=RuntimeError("stopped")),
            self.assertRaises(RuntimeError),
        ):
            self.run_case("あ[0.5s]い")
        self.assertFalse(self.out.exists())
        self.assertEqual(list(self.d.iterdir()), [])

    def test_engine_parameter_order(self):
        sys.modules.pop("common", None)
        with patch.dict(os.environ, {"STUDIO_DATA": str(self.d)}):
            import speech

            for fast, endpoint in ((False, "get_tts_wav"), (True, "inference")):
                sent = []

                def predict(*args, api_name):
                    self.assertEqual(api_name, "/" + endpoint)
                    sent.append((args[0 if fast else 3], args[11 if fast else 10]))
                    self.assertEqual(len(args), 23 if fast else 19)
                    f = str(self.synth("dummy", args[11 if fast else 10], False))
                    return [f] if fast else f

                api = SimpleNamespace(
                    config={"dependencies": [{"api_name": endpoint}]}, predict=predict
                )
                client = SimpleNamespace(
                    Client=lambda *a, **k: api, handle_file=lambda f: f
                )
                o = dict(
                    fast=fast,
                    port=9872,
                    version="v5turbo",
                    speed=0.95,
                    pause=0.3,
                    freeze=False,
                    k=15,
                    p=1,
                    temp=1,
                    steps=4,
                    seed=-1,
                    graph=True,
                    flash=True,
                    penalty=1.35,
                    bucket=True,
                    batchSize=2,
                    cut="不切",
                    cfg=0,
                    lang="日文",
                    voice=dict(path="in.wav", text="参考", lang="中文"),
                )
                with (
                    patch.dict(sys.modules, {"gradio_client": client}),
                    patch.object(speech, "duration", return_value=6),
                    patch.object(speech, "info", return_value=dict(duration=1)),
                    patch.object(speech, "progress"),
                ):
                    speech.generate(dict(o, text="保持原样。"))
                    speech.generate(
                        dict(
                            o,
                            text="甲【停顿0.4秒】【语速0.8】乙【恢复默认】丙",
                            pauseMode="precise",
                        )
                    )
                    self.assertEqual(
                        sent,
                        [("保持原样。", 0.95), ("甲", 0.95), ("乙", 0.8), ("丙", 0.95)],
                    )


if __name__ == "__main__":
    unittest.main(verbosity=2)
