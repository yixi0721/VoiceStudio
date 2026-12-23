"""Explicit opt-in installer for the four extra offline audio models."""

from pathlib import Path
import json, hashlib, subprocess, concurrent.futures, time, sys

base = Path(sys.argv[1])
repos = [
    "FunAudioLLM/Fun-ASR-Nano-2512",
    "FunAudioLLM/SenseVoiceSmall",
    "mobiuslabsgmbh/faster-whisper-large-v3-turbo",
    "damo/speech_frcrn_ans_cirm_16k",
]


def transfer(url, f):
    for _ in range(6):
        p = subprocess.run(
            [
                "curl.exe",
                "-fsSL",
                "--speed-limit",
                "100000",
                "--speed-time",
                "22",
                "--connect-timeout",
                "15",
                "-C",
                "-",
                "-o",
                str(f),
                url,
            ]
        )
        if not p.returncode:
            return
        time.sleep(2)
    raise RuntimeError(f)


def load(i):
    repo = repos[i]
    hf = i < 3
    manifest = Path("work") / f"m{i}.json"
    if not manifest.exists():
        transfer(
            f"https://huggingface.co/api/models/{repo}?blobs=true"
            if hf
            else f"https://www.modelscope.cn/api/v1/models/{repo}/repo/files?Revision=master&Recursive=true",
            manifest,
        )
    r = json.loads(manifest.read_bytes())
    entries = r["siblings"] if hf else r["Data"]["Files"]
    folder = base / repo.split("/")[-1]
    for x in entries:
        name = x["rfilename" if hf else "Path"]
        if name.startswith(
            (".", "image", "example", "description", "demo", "requirements")
        ) or name.endswith((".py", ".md")):
            continue
        dest = folder / name
        assert dest.resolve().is_relative_to(folder.resolve())
        dest.parent.mkdir(exist_ok=True, parents=True)
        n = x["size" if hf else "Size"]
        sha = x.get("lfs", {}).get("sha256") if hf else x["Sha256"]
        url = (
            f"https://huggingface.co/{repo}/resolve/{r['sha']}/{name}"
            if hf
            else f"https://www.modelscope.cn/api/v1/models/{repo}/repo?Revision=master&FilePath={name}"
        )
        tmp = dest.with_suffix(dest.suffix + ".part")
        if not dest.exists():
            if not tmp.exists() or tmp.stat().st_size < n:
                transfer(url, tmp)
            source = tmp
        else:
            source = dest
        if source.stat().st_size != n:
            raise ValueError("size mismatch " + name)
        if sha:
            with source.open("rb") as f:
                assert hashlib.file_digest(f, "sha256").hexdigest() == sha.lower(), name
        elif hf:
            assert (
                hashlib.sha1(
                    ("blob " + str(n) + "\0").encode() + source.read_bytes()
                ).hexdigest()
                == x["blobId"]
            )
        if source != dest:
            tmp.rename(dest)
        print("verified", repo, name, n, flush=True)


with concurrent.futures.ThreadPoolExecutor(4) as pool:
    list(pool.map(load, range(4)))
