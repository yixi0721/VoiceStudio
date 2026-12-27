import sys, os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import traceback


def main(o):
    op = o["op"]
    if op == "ping":
        return {"pong": True}
    if op == "cuePreview":
        from dataclasses import asdict
        from cues import parse

        plan = parse(o["text"], o["speed"], o.get("emotion", ""))
        return asdict(plan) if plan else {}
    if op == "lexiconPreview":
        from lexicon import apply_lexicon

        return apply_lexicon(
            o.get("text", ""),
            o.get("rules", []),
            o.get("options", {}),
            o.get("lang", ""),
        )
    if op == "qualityCheck":
        from media import inspect_dataset_quality

        return inspect_dataset_quality(o)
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


def serve_daemon():
    for raw in sys.stdin:
        line = raw.strip()
        if not line:
            continue
        req_id = None
        try:
            packet = json.loads(line)
            req_id = packet.get("id")
            set_request_id(req_id)
            payload = packet.get("payload") or {}
            res = main(payload)
            send(result=res)
        except Exception as e:
            traceback.print_exc()
            send(error=str(e)[:500] or "任务失败，请检查运行日志")
        finally:
            set_request_id(None)


if __name__ == "__main__":
    if "--daemon" in sys.argv[1:]:
        serve_daemon()
    else:
        try:
            send(result=main(json.load(sys.stdin)))
        except Exception as e:
            traceback.print_exc()
            send(error=str(e)[:500] or "任务失败，请检查运行日志")
            sys.exit(1)
