"""Local, private Gradio worker. Redirect mutable configs outside the engine."""

import sys, os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import builtins, runpy

port, mode = sys.argv[1:3]
if len(sys.argv) > 3:
    import threading

    marker = DATA / "Config" / (str(uuid.UUID(sys.argv[3])) + ".stop")

    def watch():
        while True:
            time.sleep(0.7)
            if marker.exists():
                marker.unlink()
                os._exit(0)

    threading.Thread(target=watch, daemon=True).start()
opts = json.load(sys.stdin)
os.environ.update(
    version="v5turbo",
    language="zh_CN",
    is_share="False",
    gpt_path=(PRE / "s1v3.ckpt").as_posix(),
    sovits_path=(PRE / "gsv-v5-pretrained/s2Gv5turbo.pth").as_posix(),
    CUDA_VISIBLE_DEVICES="0",
)
import gradio as gr
import config

for v in ("v1", "v3", "v4"):
    if Path(config.pretrained_sovits_name[v]).exists():
        config.name2sovits_path[f"不训练直接推{v}底模！"] = (
            config.pretrained_sovits_name[v]
        )
config.name2gpt_path["不训练直接推v1底模！"] = config.pretrained_gpt_name["v1"]
old = config.get_weights_names


def names():
    s, g = old()
    for x in opts:
        a = s if x.endswith(".pth") else g
        if x not in a:
            a.append(x)
    return s, g


config.get_weights_names = names
launch = gr.Blocks.launch


def local(self, *a, **kw):
    kw.update(
        server_name="127.0.0.1", server_port=int(port), share=False, inbrowser=False
    )
    return launch(self, *a, **kw)


gr.Blocks.launch = local
default_open = builtins.open


def redirect(file, *args, **kwargs):
    if isinstance(file, (str, Path)) and Path(file).name in [
        "tts_infer.yaml",
        "weight.json",
    ]:
        p = DATA / "Config" / Path(file).name
        if not p.exists() and Path(file).exists():
            p.write_bytes(Path(file).read_bytes())
        file = p
    return default_open(file, *args, **kwargs)


builtins.open = redirect
sys.argv = [
    "GPT_SoVITS/inference_webui" + ("_fast" if mode == "fast" else "") + ".py",
    "zh_CN",
]
runpy.run_path(sys.argv[0], run_name="__main__")
