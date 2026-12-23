import sys, os, json, time, subprocess, urllib.request
from pathlib import Path

sys.path.insert(0, os.path.dirname(__file__))
from live import project, data, call, ref, text

weight = data / "Models/GPT_weights_v2/StudioQA3-e1.ckpt"
(data / "Config").mkdir(exist_ok=True)
second = data / "Models/SoVITS_weights_v2/StudioQA3_e1_s100.pth"
for mode in sys.argv[1:]:
    port = 9872
    f = (data / (mode + "-server.log")).open("wb")
    t = time.monotonic()
    proc = subprocess.Popen(
        [
            sys.executable,
            "-I",
            "-B",
            "-X",
            "utf8",
            "-u",
            project / "backend/service.py",
            str(port),
            mode,
        ],
        stdin=subprocess.PIPE,
        stdout=f,
        stderr=f,
        creationflags=0x08000000,
    )
    proc.stdin.write(json.dumps([str(weight), str(second)]).encode())
    proc.stdin.close()
    try:
        for i in range(100):
            if proc.poll() != None:
                break
            try:
                cfg = json.load(
                    urllib.request.urlopen("http://127.0.0.1:9872/config", timeout=2)
                )
                print(mode, "ready", round(time.monotonic() - t, 2), flush=True)
                break
            except Exception:
                time.sleep(0.5)
        else:
            raise TimeoutError()
        if proc.poll() != None:
            print("startup failed")
            continue
        if mode == "normal":
            call("inspect", op="inspect", path=str(weight), version="v2")
        call(
            "both" if mode == "normal" else "fast",
            op="tts",
            version="v2" if mode == "normal" else "v5turbo",
            port=port,
            voice=dict(
                path=str(ref),
                text="今天的天气很好，阳光透过窗户照进房间，让人感到格外温暖。",
                lang="中文",
            ),
            lang="中文",
            text=text,
            k=15,
            p=1,
            temp=1,
            cut="凑四句一切",
            speed=1,
            pause=0.3,
            graph=True,
            flash=True,
            freeze=False,
            steps=4,
            sovits=str(second),
            switchS=mode == "normal",
            switchG=mode == "normal",
            gpt=str(weight) if mode == "normal" else "",
            fast=mode == "fast",
            seed=123,
            cfg=0,
            penalty=1.35,
            bucket=True,
            batchSize=2,
        )
    finally:
        if proc.poll() == None:
            proc.terminate()
        proc.wait()
        f.close()
