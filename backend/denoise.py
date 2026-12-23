"""Local FRCRN inference from the packaged ModelScope implementation."""

from common import *


def load(root):
    sys.path.insert(0, str(HERE / "vendor"))
    import setuptools
    import torch
    from modelscope.models.audio.ans.frcrn import FRCRN

    d = Path(root) / "speech_frcrn_ans_cirm_16k"
    conf = json.loads((d / "configuration.json").read_text(encoding="utf8"))["model"]
    conf.pop("type", None)
    model = FRCRN(**conf)
    state = torch.load(d / "pytorch_model.bin", map_location="cpu", weights_only=True)
    status = model.load_state_dict(state, strict=False)
    check(len(status.missing_keys) < 8, "FRCRN 权重不兼容")
    return model.eval().to("cuda" if torch.cuda.is_available() else "cpu")


def denoise(model, source):
    import torch
    import numpy as np
    import soundfile as sf

    x, sr = sf.read(wav(source, rate=16000), dtype="float32")
    y = np.zeros_like(x)
    # Block overlap protects consonants on either side of each boundary.
    size = sr * 16
    for i in range(0, len(x), size):
        left = max(i - 8000, 0)
        a = x[left : i + size + 8000]
        block = np.pad(a, (0, 16000 - len(a) % 16000))
        with torch.inference_mode():
            o = (
                model(
                    torch.from_numpy(block[None, :]).to(next(model.parameters()).device)
                )[4]
                .cpu()
                .numpy()
                .reshape(-1)
            )
        y[i : i + size] = o[i - left : i - left + len(y[i : i + size])]
    dst = unique(CACHE, ident(), "wav")
    sf.write(dst, y, sr)
    return dst
