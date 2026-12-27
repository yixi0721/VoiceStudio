import sys, os, json, re, shutil, subprocess, time, uuid, wave
from pathlib import Path

_CURRENT_REQ_ID = None
_DURATION_CACHE = {}


def set_request_id(req_id):
    global _CURRENT_REQ_ID
    _CURRENT_REQ_ID = req_id

HERE = Path(__file__).resolve().parent
ROOT = Path.cwd()
DATA = Path(os.environ["STUDIO_DATA"])
CACHE = DATA / "Cache"
PRE = Path("GPT_SoVITS/pretrained_models")
CACHE.mkdir(exist_ok=True, parents=True)
sys.path[:0] = [
    str(HERE),
    str(ROOT),
    str(ROOT / "GPT_SoVITS"),
    str(ROOT / "tools/uvr5"),
]
os.environ.update(
    TEMP=str(CACHE),
    TMP=str(CACHE),
    GRADIO_TEMP_DIR=str(CACHE / "gradio"),
    GRADIO_ANALYTICS_ENABLED="False",
    MODEL_SCOPE_OFFLINE="1",
    MODELSCOPE_OFFLINE="1",
    HF_HUB_OFFLINE="1",
    TRANSFORMERS_OFFLINE="1",
    HF_HUB_DISABLE_TELEMETRY="1",
    NO_PROXY="localhost,127.0.0.1,::1",
    no_proxy="localhost,127.0.0.1,::1",
    PYTHONUTF8="1",
    PYTHONDONTWRITEBYTECODE="1",
    TOKENIZERS_PARALLELISM="false",
)


def check(ok, msg):
    if not ok:
        raise ValueError(msg)


def send(**data):
    if _CURRENT_REQ_ID is not None and "id" not in data:
        data = {"id": _CURRENT_REQ_ID, **data}
    print("\n@studio " + json.dumps(data, ensure_ascii=False), flush=True)


def progress(msg):
    send(progress=msg)


def safe(s):
    s = re.sub(r'[\\/:*?"<>|\x00-\x1f]+', "_", str(s)).strip(". ")[:100]
    check(s and not re.fullmatch("(?i:con|prn|aux|nul|com\\d|lpt\\d)", s), "名称无效")
    return s


def ident():
    return uuid.uuid4().hex[:12]


def unique(base, name, ext):
    base = Path(base)
    base.mkdir(exist_ok=True, parents=True)
    path = base / (safe(name) + "." + ext)
    i = 1
    while path.exists():
        i += 1
        path = base / (safe(name) + f" ({i})." + ext)
    return path


def run(cmd, capture=False, env=None):
    p = subprocess.run(
        [str(x) for x in cmd],
        shell=False,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE if capture else None,
        creationflags=0x08000000,
        env=env,
    )
    check(
        not p.returncode, f"{Path(cmd[0]).name} 运行失败 ({p.returncode})，请查看日志"
    )
    return p.stdout


def ff(*args):
    run(["ffmpeg", "-nostdin", "-v", "error", "-n", *args])


def duration(p):
    target = Path(p)
    try:
        st = target.stat()
        cache_key = (str(target.resolve()), st.st_mtime_ns, st.st_size)
        cached = _DURATION_CACHE.get(cache_key)
        if cached is not None:
            return cached
    except OSError:
        cache_key = None

    dur = None
    if target.suffix.lower() == ".wav":
        try:
            with wave.open(str(target), "rb") as wf:
                rate = wf.getframerate()
                if rate > 0:
                    dur = wf.getnframes() / float(rate)
        except Exception:
            dur = None
    if dur is None:
        try:
            import soundfile as sf

            inf = sf.info(str(target))
            if inf.samplerate > 0 and inf.frames >= 0:
                dur = inf.frames / float(inf.samplerate)
        except Exception:
            dur = None
    if dur is None:
        dur = float(
            run(
                [
                    "ffprobe",
                    "-v",
                    "error",
                    "-show_entries",
                    "format=duration",
                    "-of",
                    "csv=p=0",
                    p,
                ],
                True,
            ).strip()
        )
    if cache_key is not None:
        if len(_DURATION_CACHE) > 2048:
            _DURATION_CACHE.clear()
        _DURATION_CACHE[cache_key] = dur
    return dur


def info(path):
    p = Path(path)
    return dict(path=str(p), name=p.name, duration=duration(p))


def wav(p, start=0, end=None, channels=1, rate=32000, folder=CACHE):
    out = unique(folder, ident(), "wav")
    ff(
        "-ss",
        float(start),
        "-i",
        p,
        *(["-t", float(end) - float(start)] if end else []),
        "-vn",
        "-ac",
        channels,
        "-ar",
        rate,
        "-c:a",
        "pcm_s16le",
        out,
    )
    return out


def join(files, out, gap=0, times=None):
    import soundfile as sf
    import numpy as np

    with sf.SoundFile(str(out), "w", sf.info(str(files[0])).samplerate, 1) as dest:
        for i, path in enumerate(files):
            a, sr = sf.read(str(path), always_2d=True, dtype="float32")
            a = a.mean(1)
            if sr != dest.samplerate:
                from scipy.signal import resample_poly

                a = resample_poly(a, dest.samplerate, sr)
            pad = int(float(gap) * dest.samplerate) if i else 0
            if times:
                start, end = times[i]
                pad = max(0, int(start * dest.samplerate) - dest.tell())
                size = max(1, int((end - start) * dest.samplerate))
                if len(a) > size:
                    import librosa

                    a = librosa.effects.time_stretch(a, rate=len(a) / size)[:size]
                if i == len(files) - 1 and size > len(a):
                    a = np.pad(a, (0, size - len(a)))
            check(0 <= pad < dest.samplerate * 3600, "间隔过长")
            while pad > 0:
                n = min(pad, dest.samplerate * 30)
                dest.write(np.zeros(n, dtype="float32"))
                pad -= n
            dest.write(a)
    return out
