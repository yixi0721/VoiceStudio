"""Identify this installation's local_tts.py. No process name or PID-only stop."""
from pathlib import Path
import hashlib
import json
import os
import sys
import time

import psutil

ROOT = Path.cwd().resolve()
SCRIPT = ROOT / "local_tts.py"
PYTHON = ROOT / "runtime" / "python.exe"
# Reviewed loopback launcher fingerprints, ignoring BOM and line endings.
TRUSTED_LAUNCHERS = {
    "fec9a0ec1cac9cea43df820f1eaf7846f5a00391a2a4c5df9807e03b83b6e293",
}
UNKNOWN = "无法确认这是本机原版配音服务，已保留进程。请先在原启动器中停止。"


def _allowed_hashes():
    allowed = set(TRUSTED_LAUNCHERS)
    data_dir = os.environ.get("STUDIO_DATA")
    if data_dir:
        extra_file = Path(data_dir) / "Config" / "trusted_launchers.json"
        if extra_file.is_file():
            try:
                items = json.loads(extra_file.read_text(encoding="utf8"))
                if isinstance(items, list):
                    for item in items:
                        if isinstance(item, str) and len(item) == 64:
                            allowed.add(item.lower())
            except Exception:
                pass
    return allowed


def require(value, message=UNKNOWN):
    if not value:
        raise ValueError(message)


def trusted_launcher():
    require(SCRIPT.is_file() and SCRIPT.resolve().parent == ROOT)
    content = SCRIPT.read_text(encoding="utf-8-sig").strip().encode()
    require(hashlib.sha256(content).hexdigest() in _allowed_hashes())
    require(Path(sys.executable).resolve() == PYTHON.resolve())


def listener(port):
    sockets = [c for c in psutil.net_connections(kind="tcp")
               if c.laddr.port == port and c.status == psutil.CONN_LISTEN]
    require(len(sockets) == 1 and sockets[0].laddr.ip == "127.0.0.1")
    return psutil.Process(sockets[0].pid)


def identify(port):
    trusted_launcher()
    proc = listener(port)
    args = proc.cmdline()
    require(Path(proc.exe()).resolve() == PYTHON.resolve())
    require(Path(proc.cwd()).resolve() == ROOT)
    require(len(args) == 3 and args[1] == "-u" and Path(args[2]).resolve() == SCRIPT.resolve())
    require(proc.is_running() and proc.username().casefold() == psutil.Process().username().casefold())
    return proc, f"{proc.pid}:{proc.create_time():.6f}"


def wait_idle(proc, port):
    # Browsers and API clients can keep a connection open for several seconds.
    for _ in range(12):
        if not any(c.laddr.port == port and c.status == psutil.CONN_ESTABLISHED
                   for c in proc.net_connections(kind="tcp")):
            return
        time.sleep(0.25)
    raise ValueError("原版服务仍有连接。请等配音结束并关闭原版网页后重试。")


def main():
    cmd, raw_port = sys.argv[1:3]
    port = int(raw_port)
    require(1024 <= port <= 65535)
    if cmd == "check":
        trusted_launcher()
        return {"trusted": True}
    proc, token = identify(port)
    if cmd == "inspect":
        return {"identity": token}
    require(cmd == "release" and token == sys.argv[3], "服务已更换，请重新确认。")
    wait_idle(proc, port)
    # Recheck ownership after the wait. psutil also rejects reused PID values.
    latest, same = identify(port)
    require(token == same and proc.is_running() and latest == proc)
    # The Windows console host stays alive even for an idle, hidden launcher.
    console = (Path(os.environ["SystemRoot"]) / "System32" / "conhost.exe").resolve()
    require(all(Path(child.exe()).resolve() == console for child in proc.children()),
            "原版服务尚有子任务，未停止。请等任务结束后重试。")
    proc.terminate()
    proc.wait(timeout=10)
    return {"released": True}


if __name__ == "__main__":
    try:
        print(json.dumps(main(), ensure_ascii=False))
    except (psutil.Error, OSError, ValueError, IndexError) as exc:
        print(json.dumps({"error": str(exc) if type(exc) is ValueError else UNKNOWN}, ensure_ascii=False))

