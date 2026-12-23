"""Regenerate the installed control inventory without importing or starting Gradio."""

import ast, sys
from pathlib import Path

root = Path(sys.argv[1])
files = [
    "webui.py",
    "api.py",
    "api_v2.py",
    "config.py",
    "GPT_SoVITS/inference_webui.py",
    "GPT_SoVITS/inference_webui_fast.py",
    "tools/uvr5/webui.py",
    "tools/subfix_webui.py",
    "tools/asr/config.py",
    "tools/asr/funasr_asr.py",
    "tools/asr/fasterwhisper_asr.py",
    "tools/cmd-denoise.py",
    "tools/slice_audio.py",
    "GPT_SoVITS/s1_train.py",
    "GPT_SoVITS/s2_train.py",
    "GPT_SoVITS/s2_train_v3_lora.py",
]
files += [
    "GPT_SoVITS/prepare_datasets/" + p.name
    for p in (root / "GPT_SoVITS/prepare_datasets").glob("*.py")
]
with open("docs/CONTROLS.md", "w", encoding="utf8") as out:
    print(
        "# 本机 V5 原版控件和调用清单\n\n静态提取，包含隐藏控件及条件表达式。实际开放范围及测试见 AUDIT.md。",
        file=out,
    )
    for f in files:
        tree = ast.parse((root / f).read_text(encoding="utf-8-sig"))
        print("\n## " + f + "\n\n行 | 控件或调用 | 参数\n---|---|---", file=out)
        for n in sorted(ast.walk(tree), key=lambda x: getattr(x, "lineno", 0)):
            if isinstance(n, ast.FunctionDef):
                kind = n.name
                desc = ast.unparse(n.args)
            elif isinstance(n, ast.Call) and (
                ast.unparse(n.func).startswith("gr.")
                or ast.unparse(n.func).endswith(
                    (".click", ".change", ".get_route", ".add_argument")
                )
            ):
                kind = ast.unparse(n.func)
                desc = ast.unparse(n)[len(kind) :]
            else:
                continue
            print(
                n.lineno,
                kind,
                chr(96) + desc.replace("|", "\\|").replace(chr(96), "") + chr(96),
                sep=" | ",
                file=out,
            )
