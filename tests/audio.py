import sys, os

sys.path.insert(0, os.path.dirname(__file__))
from live import call, ref, data, json, project

tracks = [
    json.loads((data / (k + ".json")).read_text())["result"]["path"]
    for k in ("hot", "dev")
]
call("trim", op="reference", files=[str(ref)], start=0.3, end=6)
call("manual", op="process", files=[str(ref)], mode="切分", points=[3.2])
call(
    "merged", op="merge", files=tracks, gap=0.4, pattern="合并 {n}", fmt="mp3", kbps=192
)
call("flac", op="export", files=tracks, fmt="flac", ch=2, rate=44100, norm=True)
call(
    "timeline",
    op="merge",
    files=[str(ref), str(ref)],
    fmt="wav",
    times=[[0, 4], [6, 11]],
)
call("bad", op="reference", files=[str(ref)], start=0, end=1)
call(
    "wav",
    op="export",
    files=[str(ref)],
    fmt="wav",
    output=str(data / "有 空格 & 中文"),
    pattern="导出 {n}",
)
