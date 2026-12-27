"""Unit tests for multi-engine TTS adapters (Gradio arg fitting, api_v2 REST, and OpenAI-compatible local TTS)."""

from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))


class AdapterTests(unittest.TestCase):
    def test_gradio_dynamic_argument_fitting(self):
        with tempfile.TemporaryDirectory() as tmp:
            with patch.dict(os.environ, {"STUDIO_DATA": tmp}):
                import adapters

                dep_padded = {"inputs": [1, 2, 3, 4]}
                comps = {
                    4: {"id": 4, "props": {"value": "default_extra"}},
                }
                fitted = adapters._fit_gradio_args(["a", "b", "c"], dep_padded, comps)
                self.assertEqual(fitted, ["a", "b", "c", "default_extra"])

                dep_trimmed = {"inputs": [1, 2]}
                trimmed = adapters._fit_gradio_args(["a", "b", "c"], dep_trimmed, comps)
                self.assertEqual(trimmed, ["a", "b"])

    def test_api_v2_and_openai_local_adapters_over_loopback(self):
        received = []
        fake_wav = b"RIFF" + b"\x00" * 128

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, fmt, *args):
                return

            def do_GET(self):
                received.append(("GET", self.path, None, self.headers.get("Authorization")))
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b'{"ok":true}')

            def do_POST(self):
                length = int(self.headers.get("Content-Length", "0"))
                body = json.loads(self.rfile.read(length).decode("utf8"))
                received.append(("POST", self.path, body, self.headers.get("Authorization")))
                self.send_response(200)
                self.send_header("Content-Type", "audio/wav")
                self.send_header("Content-Length", str(len(fake_wav)))
                self.end_headers()
                self.wfile.write(fake_wav)

        server = HTTPServer(("127.0.0.1", 0), Handler)
        port = server.server_port
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with tempfile.TemporaryDirectory() as tmp:
                ref_file = Path(tmp) / "ref.wav"
                ref_file.write_bytes(fake_wav)
                with patch.dict(os.environ, {"STUDIO_DATA": tmp}):
                    import adapters

                    # 1. GPT-SoVITS api_v2 adapter
                    a_v2 = adapters.create_adapter({"backendType": "gsv-api-v2", "port": port})
                    a_v2.switch_weights("D:/models/custom.pth", None, "v2")
                    out1 = a_v2.synthesize(
                        text="你好世界",
                        lang="中文",
                        ref_path=str(ref_file),
                        ref_text="参考文本",
                        prompt_lang="中文",
                        extra_refs=None,
                        cut="凑四句一切",
                        speed=1.0,
                        pause=0.3,
                        top_k=15,
                        top_p=1.0,
                        temperature=1.0,
                        free_ref_text=False,
                    )
                    self.assertTrue(Path(out1).is_file())
                    self.assertEqual(received[0][0], "GET")
                    self.assertIn("/set_sovits_weights", received[0][1])
                    self.assertEqual(received[1][1], "/tts")
                    self.assertEqual(received[1][2]["text"], "你好世界")
                    self.assertEqual(received[1][2]["text_lang"], "zh")

                    # 2. OpenAI-compatible local adapter
                    a_oai = adapters.create_adapter(
                        {
                            "backendType": "openai-tts",
                            "port": port,
                            "externalModel": "cosyvoice-v2",
                            "externalApiKey": "local_key_123",
                        }
                    )
                    out2 = a_oai.synthesize(
                        text="跨引擎配音测试",
                        lang="中文",
                        ref_path=str(ref_file),
                        ref_text="参考文本",
                        speed=0.95,
                        seed=42,
                    )
                    self.assertTrue(Path(out2).is_file())
                    self.assertEqual(received[-1][1], "/v1/audio/speech")
                    self.assertEqual(received[-1][2]["model"], "cosyvoice-v2")
                    self.assertEqual(received[-1][2]["seed"], 42)
                    self.assertEqual(received[-1][3], "Bearer local_key_123")
        finally:
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
