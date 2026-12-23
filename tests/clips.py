import subprocess, json
from pathlib import Path

d = Path("work/QA")
src = json.loads((d / "hot.json").read_text())["result"]["path"]
cuts = [0, 3.22, 5.4, 7.72, 10.13, 11.46, 13.68]
rows = []
for i, text in enumerate(
    [
        "清晨，第一缕阳光越过山脊，",
        "落在安静的海面上。",
        "远处的灯塔渐渐隐去，",
        "海风带来了夏天的气息。",
        "闭上眼睛，",
        "听一听海浪的声音。",
    ]
):
    path = (d / f"{i + 1:03}.wav").resolve()
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-ss",
            str(cuts[i]),
            "-to",
            str(cuts[i + 1]),
            "-i",
            src,
            str(path),
        ],
        check=True,
    )
    rows.append(
        dict(name=path.name, path=str(path), duration=cuts[i + 1] - cuts[i], text=text)
    )
(d / "clips.json").write_text(json.dumps(dict(result=rows)), encoding="utf8")
