import os, sys, json, time, subprocess
from pathlib import Path

project = Path(__file__).resolve().parents[1]
data = Path(os.environ["STUDIO_DATA"])
data.mkdir(exist_ok=True, parents=True)
ref = Path.cwd().parent / "参考音频.wav"
text = "清晨，第一缕阳光越过山脊，落在安静的海面上。\n远处的灯塔渐渐隐去，海风带来了夏天的气息。\n闭上眼睛，听一听海浪的声音。"


def call(name, **o):
    start = time.time()
    log = data / (name + ".log")
    with log.open("wb") as f:
        r = subprocess.run(
            [sys.executable, "-I", "-X", "utf8", "-u", project / "backend/worker.py"],
            input=json.dumps(o).encode(),
            stdout=f,
            stderr=f,
        )
    msg = log.read_text(encoding="utf8", errors="replace")
    values = [json.loads(x[8:]) for x in msg.splitlines() if x.startswith("@studio ")]
    gpu = (
        subprocess.check_output(
            [
                "nvidia-smi",
                "--query-gpu=memory.used,utilization.gpu",
                "--format=csv,noheader",
            ]
        )
        .decode()
        .strip()
    )
    result = values[-1] if values else {}
    print(name, round(time.time() - start, 2), gpu, str(result)[:300], flush=True)
    if r.returncode:
        print(msg[-1100:], flush=True)
    (data / (name + ".json")).write_text(
        json.dumps(result, ensure_ascii=False), encoding="utf8"
    )
    return result.get("result")


if __name__ == "__main__":
    for x in sys.argv[1:]:
        if x in ("dev", "turbo", "hot", "en", "long", "fast"):
            call(
                x,
                op="tts",
                version="v5dev" if x == "dev" else "v5turbo",
                port=9872 if x != "fast" else 19872,
                voice=dict(
                    path=str(ref),
                    text="今天的天气很好，阳光透过窗户照进房间，让人感到格外温暖。",
                    lang="中文",
                ),
                lang="英文" if x == "en" else "中文",
                text="The sea is calm this morning."
                if x == "en"
                else text * (5 if x == "long" else 1),
                k=15,
                p=1,
                temp=1,
                cut="凑四句一切",
                speed=1.2 if x == "en" else 1,
                pause=0.3,
                graph=True,
                flash=True,
                freeze=False,
                steps=32 if x == "dev" else 4,
                switchS=x in ("dev", "turbo"),
                fast=x == "fast",
                seed=5,
                cfg=0,
                penalty=1.35,
                bucket=True,
                batchSize=2,
            )
        elif x == "asr":
            call(x, op=x, files=[str(ref)], asr="达摩", device="cpu", language="zh")
        elif x in (
            "HP2_all_vocals",
            "VR-DeEchoNormal",
            "VR-DeEchoDeReverb",
            "onnx_dereverb_By_FoxJoy",
            "降噪",
            "切分",
        ):
            call(x, op="process", mode=x, files=[str(ref)], agg=10, fmt="wav")
