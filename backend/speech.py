from common import *
import urllib.request
from cues import parse, legacy_lines

_CLIENT_CACHE = {}


def _get_client(port, force_new=False):
    from gradio_client import Client

    key = int(port)
    if force_new or key not in _CLIENT_CACHE:
        _CLIENT_CACHE[key] = Client(
            f"http://127.0.0.1:{key}",
            verbose=False,
            download_files=str(CACHE / "result"),
        )
    return _CLIENT_CACHE[key]


def _drop_client(port):
    _CLIENT_CACHE.pop(int(port), None)


def config(port):
    with urllib.request.urlopen(f"http://127.0.0.1:{int(port)}/config", timeout=4) as r:
        return json.load(r)


def target(o):
    v = o["version"]
    from_config = {"v2": "v2", "v1": "v1"}
    return o.get("sovits") or f"不训练直接推{v}底模！", o.get(
        "gpt"
    ) or "不训练直接推" + from_config.get(v, "v3") + "底模！"


def generate(o):
    raw_text = o.get("text", "")
    lex_meta = {}
    if not o.get("loadOnly") and (o.get("lexiconRules") or o.get("lexiconOpt")):
        from lexicon import apply_lexicon

        applied = apply_lexicon(
            raw_text,
            o.get("lexiconRules") or [],
            o.get("lexiconOpt") or {},
            o.get("lang", ""),
        )
        raw_text = applied["text"]
        if applied["changed"]:
            lex_meta["lexiconHits"] = applied["hits"]
    plan = None if o.get("loadOnly") else parse(raw_text, o["speed"])
    if plan and o.get("freeze"):
        raise ValueError("使用停顿或局部语速时，请先关闭复用上次语义")
    from gradio_client import handle_file

    start = time.monotonic()
    try:
        c = _get_client(o["port"])
        _ = c.config["dependencies"]
    except Exception:
        c = _get_client(o["port"], force_new=True)
    fast = any(x["api_name"] == "inference" for x in c.config["dependencies"])
    check(fast == bool(o.get("fast")), "当前服务模式不同，请先在设置切换引擎")
    s, g = target(o)
    if o.get("switchS"):
        progress("正在加载 " + o["version"])
        c.predict(s, "中文", "中文", api_name="/change_sovits_weights")
    if o.get("switchG"):
        progress("正在加载 GPT")
        c.predict(g, api_name="/change_gpt_weights")
    if o.get("loadOnly"):
        return dict(loaded=True)
    voice = o["voice"]
    ref = voice["path"]
    check(2.999 <= duration(ref) <= 10.001, "参考音频长度需为 3–10 秒")
    free = bool(o.get("free")) and o["version"].startswith(("v1", "v2"))
    check(free or voice["text"].strip(), "请填写参考音频的文本")
    extras = (
        [handle_file(x) for x in voice.get("extra", [])]
        if o["version"].startswith(("v1", "v2"))
        else None
    )
    p = [o["k"], o["p"], o["temp"]]
    lang = o["lang"]
    prompt = o.get("refLang") or voice["lang"]
    steps = o["steps"]
    parts = [] if plan else legacy_lines(raw_text)

    def render(t, speed, continuous=False):
        cut = "不切" if continuous else o["cut"]
        if fast:
            args = [
                t,
                lang,
                handle_file(ref),
                extras or None,
                voice["text"],
                prompt,
                *p,
                cut,
                o["batchSize"],
                speed,
                free,
                o["bucket"],
                o["pause"],
                o["seed"],
                o["seed"] == -1,
                o["graph"],
                o["flash"],
                o["penalty"],
                steps,
                o.get("sr", False),
                o["cfg"],
            ]
            a = c.predict(*args, api_name="/inference")[0]
        else:
            args = [
                handle_file(ref),
                voice["text"],
                prompt,
                t,
                lang,
                cut,
                *p,
                free,
                speed,
                o["freeze"] and len(parts) == 1,
                extras or None,
                steps,
                o.get("sr", False),
                o["pause"],
                o["graph"],
                o["flash"],
                0.0,
            ]
            a = c.predict(*args, api_name="/get_tts_wav")
        check(a and Path(a).is_file(), "服务没有返回音频")
        return a

    out = unique(
        o.get("output") or DATA / "Outputs",
        time.strftime("%Y%m%d-%H%M%S") + "-" + ident()[:5],
        "wav",
    )
    metadata = dict(lex_meta)
    if plan:
        from rhythm import compose

        metadata["timing"] = compose(
            plan,
            o.get("pauseMode", "natural"),
            lang,
            o.get("alignmentDir")
            or DATA / "Models" / "Audio" / "faster-whisper-large-v3-turbo",
            CACHE,
            out,
            render,
            progress,
            o["pause"],
        )
    else:
        check(parts, "请输入配音文案")
        audio = []
        for i, t in enumerate(parts):
            progress(f"正在合成 {i + 1} / {len(parts)}")
            audio.append(render(t, o["speed"]))
        if len(audio) > 1:
            join(audio, out)
        else:
            shutil.copyfile(audio[0], out)
    return dict(**info(out), **metadata, elapsed=round(time.monotonic() - start, 3))
