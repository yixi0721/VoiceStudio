"""Verify the written PCM samples independently of the composer's JSON counts."""

from pathlib import Path
import json, sys
import numpy as np
import soundfile as sf

folder = Path(sys.argv[1])
verified = []
for name in ("natural", "precise", "local", "combined"):
    wav = folder / (name + ".wav")
    if not wav.exists():
        continue
    pcm, sr = sf.read(wav, dtype="int16")
    data = json.loads(wav.with_suffix(".json").read_text(encoding="utf8"))
    timing = data["timing"]
    assert pcm.ndim == 1 and sr == timing["rate"] and len(pcm) > 3 * sr
    silence = np.diff(np.r_[0, (pcm == 0).astype(int), 0])
    runs = [
        (int(lo), int(hi))
        for lo, hi in zip(np.flatnonzero(silence == 1), np.flatnonzero(silence == -1))
    ]
    result = []
    for gap, ms in zip(timing["pauses"], (400, 800, 500), strict=True):
        start = gap["start"]
        size = round(sr * ms / 1000)
        assert size == gap["frames"] and gap["ms"] == ms
        a, b = next((l, r) for l, r in runs if l <= start and r >= start + size)
        # A few extra zeros can come from edge fades, not an additional engine pause.
        if timing["mode"] == "precise":
            assert (a, b) == (start, start + size), (a, b, start, size)
        else:
            assert b - a - size < 0.025 * sr, (a, b, size)
        result.append(
            {
                "targetMs": ms,
                "startSample": start,
                "exactSamples": size,
                "zeroRunMs": round((b - a) * 1000 / sr, 3),
            }
        )
    lengths = []
    for section in timing["parts"]:
        first = section["start"]
        sample = pcm[first : first + section["frames"]].astype(float)
        assert np.sqrt(np.mean(sample * sample)) > 200
        lengths.append(round(len(sample) / sr, 4))
    assert len(lengths) == 4
    verified.append(
        {
            "name": name,
            "seconds": len(pcm) / sr,
            "rate": sr,
            "silence": result,
            "partSeconds": lengths,
            "speeds": [p["speed"] for p in timing["parts"]],
            "aligned": timing["aligned"],
            "fallback": timing["fallback"],
            "peak": round(float(np.max(np.abs(pcm.astype(float)))) / 32768, 4),
        }
    )
if not verified:
    raise SystemExit("No timing fixtures found")
print(json.dumps(verified, ensure_ascii=False))
