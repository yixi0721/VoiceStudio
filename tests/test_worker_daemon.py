"""Integration test for persistent worker.py --daemon NDJSON protocol."""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKER = ROOT / "backend" / "worker.py"


class WorkerDaemonTests(unittest.TestCase):
    @unittest.skipUnless(
        sys.platform == "win32"
        and (Path(sys.executable).parent / "Lib/site-packages/nvidia/cudnn/bin").is_dir()
        and (Path(sys.executable).parent / "Lib/site-packages/faster_whisper").is_dir(),
        "Requires a Windows runtime with bundled cuDNN and Faster Whisper",
    )
    def test_offline_whisper_import_in_fresh_cpu_worker(self):
        with tempfile.TemporaryDirectory() as tmp:
            proc = subprocess.run(
                [
                    sys.executable, "-I", "-B", "-X", "utf8", "-c",
                    "import sys; sys.path.insert(0, sys.argv[1]); "
                    "import worker; from faster_whisper import WhisperModel",
                    str(WORKER.parent),
                ],
                cwd=tmp,
                env=dict(os.environ, STUDIO_DATA=tmp, CUDA_VISIBLE_DEVICES="-1"),
                capture_output=True,
                text=True,
                encoding="utf8",
                timeout=60,
            )
            self.assertEqual(proc.returncode, 0, proc.stderr)

    def test_ndjson_multiplexing_and_error_recovery(self):
        with tempfile.TemporaryDirectory() as tmp:
            env = dict(os.environ, STUDIO_DATA=tmp, PYTHONUTF8="1")
            proc = subprocess.Popen(
                [sys.executable, "-I", "-B", "-X", "utf8", "-u", str(WORKER), "--daemon"],
                cwd=str(ROOT),
                env=env,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf8",
            )
            try:
                def rpc(req_id: str, payload: dict) -> dict:
                    assert proc.stdin is not None and proc.stdout is not None
                    proc.stdin.write(
                        json.dumps({"id": req_id, "payload": payload}, ensure_ascii=False)
                        + "\n"
                    )
                    proc.stdin.flush()
                    while True:
                        line = proc.stdout.readline()
                        if not line:
                            raise RuntimeError("Worker exited unexpectedly")
                        line = line.strip()
                        if line.startswith("@studio "):
                            msg = json.loads(line[8:])
                            if "result" in msg or "error" in msg:
                                return msg

                r1 = rpc("r-1", {"op": "ping"})
                self.assertEqual(r1, {"id": "r-1", "result": {"pong": True}})

                r2 = rpc(
                    "r-2",
                    {
                        "op": "cuePreview",
                        "text": "你好【停顿0.4秒】【情绪:开心】世界",
                        "speed": 1.0,
                        "emotion": "平静",
                    },
                )
                self.assertEqual(r2["id"], "r-2")
                self.assertEqual(len(r2["result"]["phrases"]), 2)
                self.assertEqual(r2["result"]["phrases"][1]["emotion"], "开心")

                # Error in one request must not crash daemon
                r3 = rpc(
                    "r-3",
                    {
                        "op": "cuePreview",
                        "text": "【停顿999秒】超限",
                        "speed": 1.0,
                    },
                )
                self.assertEqual(r3["id"], "r-3")
                self.assertIn("error", r3)

                # Daemon continues serving subsequent requests cleanly
                r4 = rpc(
                    "r-4",
                    {
                        "op": "lexiconPreview",
                        "text": "2026年去银行",
                        "rules": [{"from": "银行", "to": "银航", "enabled": True}],
                        "options": {"enabled": True, "normalizeNumbers": True},
                        "lang": "中文",
                    },
                )
                self.assertEqual(r4["id"], "r-4")
                self.assertEqual(r4["result"]["text"], "二零二六年去银航")
            finally:
                if proc.stdin:
                    proc.stdin.close()
                proc.wait(timeout=10)
                if proc.stdout:
                    proc.stdout.close()
                if proc.stderr:
                    proc.stderr.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
