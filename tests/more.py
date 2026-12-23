import os, sys

sys.path.insert(0, os.path.dirname(__file__))
from live import call, ref

for m in [
    "HP5_only_main_vocal",
    "VR-DeEchoAggressive",
    "model_bs_roformer_ep_317_sdr_12.9755",
]:
    call(m, op="process", mode=m, files=[str(ref)], agg=10, fmt="wav")
for lang in ["zh", "yue"]:
    call(
        "asr" + lang,
        op="asr",
        files=[str(ref)],
        asr="达摩",
        language=lang,
        device="cuda",
    )
