"""Pluggable loopback TTS Engine Adapters.

All network adapters enforce strict 127.0.0.1 loopback endpoints so no voice
reference or script text ever leaves the local workstation.
"""

import json
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from common import CACHE, check, ident, progress, unique

_GRADIO_CLIENTS = {}


def assert_loopback_port(port) -> int:
    p = int(port)
    check(1024 <= p <= 65535, "服务端口需在 1024–65535 之间")
    return p


def _get_gradio_client(port: int, force_new: bool = False):
    from gradio_client import Client

    key = int(port)
    if force_new or key not in _GRADIO_CLIENTS:
        _GRADIO_CLIENTS[key] = Client(
            f"http://127.0.0.1:{key}",
            verbose=False,
            download_files=str(CACHE / "result"),
        )
    return _GRADIO_CLIENTS[key]


def _fit_gradio_args(args: list, dep: dict | None, components_by_id: dict) -> list:
    """Adapt positional argument count if an upstream Gradio minor update added/removed trailing inputs."""
    if not dep or "inputs" not in dep:
        return args
    expected = len(dep["inputs"])
    if expected == len(args) or expected <= 0:
        return args
    if expected < len(args):
        return args[:expected]
    padded = list(args)
    for comp_id in dep["inputs"][len(args) :]:
        comp = components_by_id.get(comp_id) or {}
        padded.append((comp.get("props") or {}).get("value"))
    return padded


class GptSovitsGradioAdapter:
    """Adapter for GPT-SoVITS standard (inference_webui.py) and fast (inference_webui_fast.py) Gradio servers."""

    kind = "gradio"

    def __init__(self, port: int, expected_fast: bool | None = None):
        self.port = assert_loopback_port(port)
        try:
            c = _get_gradio_client(self.port)
            _ = c.config["dependencies"]
        except Exception:
            c = _get_gradio_client(self.port, force_new=True)
        deps = c.config.get("dependencies") or []
        dep_fast = next((x for x in deps if x.get("api_name") == "inference"), None)
        if expected_fast is not None and (dep_fast is not None) != bool(expected_fast):
            c = _get_gradio_client(self.port, force_new=True)
            deps = c.config.get("dependencies") or []
            dep_fast = next((x for x in deps if x.get("api_name") == "inference"), None)
        self.client = c
        self.dep_fast = dep_fast
        self.dep_std = next((x for x in deps if x.get("api_name") == "get_tts_wav"), None)
        self.fast = self.dep_fast is not None
        if expected_fast is not None:
            check(
                self.fast == bool(expected_fast),
                "当前服务模式不同，请先在设置切换引擎",
            )
        self.components = {
            comp["id"]: comp
            for comp in (c.config.get("components") or [])
            if isinstance(comp, dict) and "id" in comp
        }

    def switch_weights(self, sovits_target: str | None, gpt_target: str | None, version_label: str = ""):
        if sovits_target:
            progress("正在加载 " + (version_label or "SoVITS"))
            self.client.predict(
                sovits_target, "中文", "中文", api_name="/change_sovits_weights"
            )
        if gpt_target:
            progress("正在加载 GPT")
            self.client.predict(gpt_target, api_name="/change_gpt_weights")

    def synthesize(
        self,
        *,
        text: str,
        lang: str,
        ref_path: str,
        ref_text: str,
        prompt_lang: str,
        extra_refs: list[str] | None,
        cut: str,
        speed: float,
        pause: float,
        top_k: int,
        top_p: float,
        temperature: float,
        free_ref_text: bool,
        freeze: bool,
        steps: int,
        sr: bool,
        cfg: float,
        batch_size: int,
        bucket: bool,
        seed: int,
        graph: bool,
        flash: bool,
        penalty: float,
    ) -> str:
        from gradio_client import handle_file

        extras = [handle_file(x) for x in extra_refs] if extra_refs else None
        p = [top_k, top_p, temperature]
        if self.fast:
            args = [
                text,
                lang,
                handle_file(ref_path),
                extras or None,
                ref_text,
                prompt_lang,
                *p,
                cut,
                batch_size,
                speed,
                free_ref_text,
                bucket,
                pause,
                seed,
                seed == -1,
                graph,
                flash,
                penalty,
                steps,
                sr,
                cfg,
            ]
            args = _fit_gradio_args(args, self.dep_fast, self.components)
            res = self.client.predict(*args, api_name="/inference")
            out = res[0] if isinstance(res, (list, tuple)) else res
        else:
            args = [
                handle_file(ref_path),
                ref_text,
                prompt_lang,
                text,
                lang,
                cut,
                *p,
                free_ref_text,
                speed,
                freeze,
                extras or None,
                steps,
                sr,
                pause,
                graph,
                flash,
                0.0,
            ]
            args = _fit_gradio_args(args, self.dep_std, self.components)
            out = self.client.predict(*args, api_name="/get_tts_wav")
        check(out and Path(out).is_file(), "服务没有返回音频")
        return str(out)


_GSV_API_LANG = {
    "中文": "zh",
    "英文": "en",
    "日文": "ja",
    "粤语": "yue",
    "韩文": "ko",
    "中英混合": "all_zh",
    "日英混合": "all_ja",
    "粤英混合": "all_yue",
    "韩英混合": "all_ko",
    "多语种混合": "auto",
    "多语种混合(粤语)": "auto_yue",
}

_GSV_CUT_MAP = {
    "不切": "cut0",
    "凑四句一切": "cut1",
    "凑50字一切": "cut2",
    "按中文句号。切": "cut3",
    "按英文句号.切": "cut4",
    "按标点符号切": "cut5",
}


class GptSovitsApiV2Adapter:
    """Direct REST adapter for GPT-SoVITS api_v2.py running on 127.0.0.1."""

    kind = "gsv-api-v2"
    fast = True

    def __init__(self, port: int):
        self.port = assert_loopback_port(port)
        self.base = f"http://127.0.0.1:{self.port}"

    def _get(self, path_and_query: str):
        req = urllib.request.Request(self.base + path_and_query, method="GET")
        with urllib.request.urlopen(req, timeout=60) as resp:
            return resp.read()

    def switch_weights(self, sovits_target: str | None, gpt_target: str | None, version_label: str = ""):
        if sovits_target and not sovits_target.startswith("不训练直接推"):
            progress("正在加载 " + (version_label or "SoVITS"))
            q = urllib.parse.urlencode({"weights_path": sovits_target})
            self._get("/set_sovits_weights?" + q)
        if gpt_target and not gpt_target.startswith("不训练直接推"):
            progress("正在加载 GPT")
            q = urllib.parse.urlencode({"weights_path": gpt_target})
            self._get("/set_gpt_weights?" + q)

    def synthesize(self, **kw) -> str:
        payload = {
            "text": kw["text"],
            "text_lang": _GSV_API_LANG.get(kw["lang"], "zh"),
            "ref_audio_path": str(Path(kw["ref_path"]).resolve()),
            "aux_ref_audio_paths": [str(Path(x).resolve()) for x in (kw.get("extra_refs") or [])],
            "prompt_text": "" if kw.get("free_ref_text") else kw["ref_text"],
            "prompt_lang": _GSV_API_LANG.get(kw["prompt_lang"], "zh"),
            "top_k": int(kw["top_k"]),
            "top_p": float(kw["top_p"]),
            "temperature": float(kw["temperature"]),
            "text_split_method": _GSV_CUT_MAP.get(kw["cut"], "cut1"),
            "batch_size": int(kw.get("batch_size", 1)),
            "speed_factor": float(kw["speed"]),
            "split_bucket": bool(kw.get("bucket", True)),
            "fragment_interval": float(kw["pause"]),
            "seed": int(kw.get("seed", -1)),
            "media_type": "wav",
            "streaming_mode": False,
            "parallel_infer": True,
            "repetition_penalty": float(kw.get("penalty", 1.35)),
            "sample_steps": int(kw.get("steps", 16)),
            "super_sampling": bool(kw.get("sr", False)),
        }
        body = json.dumps(payload).encode("utf8")
        req = urllib.request.Request(
            self.base + "/tts",
            data=body,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=180) as resp:
                audio_bytes = resp.read()
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf8", errors="replace")[:240]
            raise ValueError(f"api_v2 合成失败 ({exc.code}): {detail}") from exc
        check(len(audio_bytes) > 64, "api_v2 未返回有效音频数据")
        out = unique(CACHE / "result", ident(), "wav")
        out.write_bytes(audio_bytes)
        return str(out)


class OpenAICompatibleLocalAdapter:
    """Adapter for local 127.0.0.1 OpenAI-compatible TTS servers (CosyVoice, IndexTTS2, Fish Speech, Kokoro, Speaches)."""

    kind = "openai-tts"
    fast = True

    def __init__(self, port: int, model_name: str = "tts-1", api_key: str = ""):
        self.port = assert_loopback_port(port)
        self.base = f"http://127.0.0.1:{self.port}"
        self.model_name = model_name or "tts-1"
        self.api_key = api_key or ""

    def switch_weights(self, sovits_target: str | None, gpt_target: str | None, version_label: str = ""):
        # OpenAI-compatible servers select models per request via the `model` field.
        return

    def synthesize(self, **kw) -> str:
        payload = {
            "model": self.model_name,
            "input": kw["text"],
            "voice": kw.get("external_voice") or Path(kw["ref_path"]).stem or "alloy",
            "speed": float(kw["speed"]),
            "response_format": "wav",
            # Extra local cloning fields understood by Fish Speech / CosyVoice / AllTalk / Speaches wrappers
            "reference_audio": str(Path(kw["ref_path"]).resolve()),
            "reference_text": kw.get("ref_text", ""),
            "language": kw.get("lang", "中文"),
        }
        if kw.get("seed", -1) != -1:
            payload["seed"] = int(kw["seed"])
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        req = urllib.request.Request(
            self.base + "/v1/audio/speech",
            data=json.dumps(payload).encode("utf8"),
            headers=headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=180) as resp:
                audio_bytes = resp.read()
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf8", errors="replace")[:240]
            raise ValueError(f"本地 OpenAI 兼容服务返回错误 ({exc.code}): {detail}") from exc
        check(len(audio_bytes) > 64, "本地 TTS 服务未返回有效音频")
        out = unique(CACHE / "result", ident(), "wav")
        out.write_bytes(audio_bytes)
        return str(out)


def create_adapter(o: dict):
    backend = str(o.get("backendType") or "gradio").strip()
    port = int(o["port"])
    if backend == "gsv-api-v2":
        return GptSovitsApiV2Adapter(port)
    if backend == "openai-tts":
        return OpenAICompatibleLocalAdapter(
            port,
            model_name=str(o.get("externalModel") or o.get("version") or "tts-1"),
            api_key=str(o.get("externalApiKey") or ""),
        )
    return GptSovitsGradioAdapter(port, expected_fast=o.get("fast"))
