import sys, os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import traceback


def main(o):
    op = o["op"]
    if op == "cuePreview":
        from dataclasses import asdict
        from cues import parse

        plan = parse(o["text"], o["speed"])
        return asdict(plan) if plan else {}
    if op == "splitText":
        sys.path.insert(0, str(ROOT / "GPT_SoVITS/TTS_infer_pack"))
        from text_segmentation_method import get_method

        return get_method("cut" + str(int(o["method"])))(o["text"])
    if op == "tts":
        from speech import generate

        return generate(o)
    if op in ("format", "train", "trainCheck", "models", "inspect"):
        from training import execute

        return execute(o)
    from media import execute

    return execute(o)


if __name__ == "__main__":
    try:
        send(result=main(json.load(sys.stdin)))
    except Exception as e:
        traceback.print_exc()
        send(error=str(e)[:500] or "任务失败，请检查运行日志")
        sys.exit(1)
