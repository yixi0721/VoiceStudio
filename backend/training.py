from common import *
import ast, hashlib


# Read installed mappings as data; do not run webui.py (it clears TEMP).
def presets():
    top = ast.parse(Path("config.py").read_text(encoding="utf8"))
    return {
        a.targets[0].id: ast.literal_eval(a.value)
        for a in top.body
        if isinstance(a, ast.Assign)
        and isinstance(a.targets[0], ast.Name)
        and a.targets[0].id in ("pretrained_sovits_name", "pretrained_gpt_name")
    }


def models(folder):
    m = presets()
    seen = set()
    result = []

    def add(p, kind, v, origin):
        path = str(p.resolve())
        if not p.is_file() or path in seen:
            return
        seen.add(path)
        result.append(
            dict(
                path=path,
                kind=kind,
                version=v,
                name=p.name,
                size=p.stat().st_size,
                origin=origin,
            )
        )

    for kind, key, ext in [
        ("SoVITS", "pretrained_sovits_name", "*.pth"),
        ("GPT", "pretrained_gpt_name", "*.ckpt"),
    ]:
        for v, file in m[key].items():
            add(Path(file), kind, v, "预训练")
        for base in [ROOT, folder]:
            for d in base.glob(kind + "_weights*"):
                for p in d.glob(ext):
                    add(
                        p,
                        kind,
                        d.name.split("_")[-1] if d.name.count("_") > 1 else "v1",
                        "微调",
                    )
    return result


def validate(rows):
    check(rows, "请先导入数据集")
    for row in rows:
        check(Path(row["path"]).is_file(), "文件不存在 " + row["path"])
        check(
            row.get("text", "").strip() and not row.get("bad"),
            "缺少标注或含异常片段 " + row["name"],
        )
        check(
            row["language"].upper() in ["ZH", "EN", "JA", "JP", "YUE", "KO"],
            "请指定有效训练语种",
        )
        check(
            not any(
                "|" in str(v) or "\n" in str(v)
                for v in [row["path"], row["text"], row["speaker"]]
            ),
            "标注不能含竖线和换行",
        )


def execute(o):
    folder = Path(o.get("modelDir") or DATA / "Models")
    if o["op"] == "models":
        return models(folder)
    if o["op"] == "inspect":
        p = Path(o["path"])
        check(p.suffix.lower() in (".ckpt", ".pth"), "仅支持 ckpt / pth")
        if p.suffix.lower() == ".pth":
            from process_ckpt import get_sovits_version_from_path_fast

            _, v, _ = get_sovits_version_from_path_fast(str(p))
        else:
            import zipfile

            check(zipfile.is_zipfile(p), "不是有效的 PyTorch 权重")
            with zipfile.ZipFile(p) as z:
                meta = next(x for x in z.namelist() if x.endswith("/data.pkl"))
                check(z.getinfo(meta).file_size < 32000000, "权重描述过大")
                header = z.read(meta)
                check(
                    b"phoneme_embedding" in header or b"ar_text_embedding" in header,
                    "不匹配 GPT 语义模型",
                )
            v = o["version"]
        return dict(
            path=str(p),
            version=v,
            kind="GPT" if p.suffix.lower() == ".ckpt" else "SoVITS",
            origin="导入",
            size=p.stat().st_size,
            name=p.name,
        )
    m = presets()
    v = o["version"]
    check(v in ("v2", "v2Pro", "v2ProPlus", "v4"), "该版本未列入原版训练页")
    name = safe(o["exp"])
    exp = Path(o.get("training") or DATA / "Training") / name
    check_only = o["op"] == "trainCheck"
    if not check_only:
        exp.mkdir(parents=True, exist_ok=True)
    cfg = Path("GPT_SoVITS/configs") / ("s2" + (v if "Pro" in v else "") + ".json")
    s2 = o.get("s2") or m["pretrained_sovits_name"][v]
    env = dict(
        os.environ,
        version=v,
        is_half=str(bool(o.get("half", True))),
        _CUDA_VISIBLE_DEVICES="0",
        hz="25hz",
        PYTHONIOENCODING="utf8",
        USE_LIBUV="0",
    )
    rows = o["rows"]
    validate(rows)
    group = exp / "clips"
    if not check_only:
        group.mkdir(exist_ok=True)
    lines = []
    for r in rows:
        p = Path(r["path"])
        digest = hashlib.sha256(
            (
                str(p) + str(p.stat().st_mtime_ns) + r["text"] + r["language"] + v
            ).encode()
        ).hexdigest()[:16]
        f = group / (digest + ".wav")
        if not f.exists():
            check(not check_only, "训练集尚未格式化或素材已更新，请先执行一键格式化")
            ff("-i", p, "-ac", 1, "-ar", 32000, f)
        lines.append("|".join((str(f), r["speaker"], r["language"], r["text"])))
    check(len({x.split("|")[0] for x in lines}) == len(lines), "数据集中有重复条目")
    listing = exp / "train.list"
    sem = exp / "6-name2semantic.tsv"
    txt = exp / "2-name2text.txt"
    paths = [Path(x.split("|")[0]).name for x in lines]

    def status():
        def covers(p):
            return p.exists() and set(paths) == {
                x.split("\t")[0]
                for x in p.read_text(encoding="utf8").splitlines()
                if x and not x.startswith("item_name\t")
            }

        return [
            covers(txt),
            all(
                (exp / "4-cnhubert" / (x + ".pt")).is_file()
                and (exp / "5-wav32k" / x).is_file()
                and ("Pro" not in v or (exp / "7-sv_cn" / (x + ".pt")).is_file())
                for x in paths
            ),
            covers(sem),
        ]

    if o["op"] == "format":
        listing.write_text("\n".join(lines) + "\n", encoding="utf8")
        env.update(
            inp_text=str(listing),
            inp_wav_dir=str(group),
            exp_name=name,
            i_part="0",
            all_parts="1",
            opt_dir=str(exp),
            bert_pretrained_dir=o.get("bert")
            or str(PRE / "chinese-roberta-wwm-ext-large"),
            cnhubert_base_dir=o.get("hubert") or str(PRE / "chinese-hubert-base"),
            sv_path=str(PRE / "sv/pretrained_eres2netv2w24s4ep4.ckpt"),
            pretrained_s2G=s2,
            s2config_path=str(cfg),
        )
        for i, script in enumerate(
            ["1-get-text", "2-get-hubert-wav32k", "3-get-semantic"]
        ):
            if not o["steps"][i]:
                continue
            progress(["分词与 BERT 特征", "提取 HuBERT 语音特征", "提取语义 Token"][i])
            if i == 2:
                check(status()[1], "请先完成语音特征提取")
            part = exp / ("2-name2text-0.txt" if i == 0 else "6-name2semantic-0.tsv")
            if i != 1:
                part.unlink(missing_ok=True)

            def prep(s):
                run(
                    [
                        sys.executable,
                        "-I",
                        "-B",
                        "-X",
                        "utf8",
                        "-u",
                        "GPT_SoVITS/prepare_datasets/" + s + ".py",
                    ],
                    env=env,
                )

            prep(script)
            if i == 1 and "Pro" in v:
                prep("2-get-sv")
            if i != 1:
                body = part.read_text(encoding="utf8").strip()
                (txt if i == 0 else sem).write_text(
                    ("" if i == 0 else "item_name\tsemantic_audio\n") + body + "\n",
                    encoding="utf8",
                )
            check(status()[i], "部分特征缺失，请检查日志和标注")
        return dict(path=str(exp), done=status())
    check(all(status()), "训练集不完整或标注已更改，请重新格式化")
    if check_only:
        check(o.get("kind") in ("GPT", "SoVITS"), "无效训练类型")
        check(Path(s2).is_file(), "未找到预训练 S2G，请检查模型路径")
        if o["kind"] == "GPT":
            check(Path(o.get("s1") or m["pretrained_gpt_name"][v]).is_file(), "未找到预训练 GPT")
        return {"ready": True}
    import yaml

    kind = o["kind"]
    check(kind in ["GPT", "SoVITS"], "无效训练类型")
    out = folder / (kind + "_weights_" + v)
    out.mkdir(parents=True, exist_ok=True)
    common = dict(
        batch_size=int(o["batch"]),
        epochs=int(o["epochs"]),
        if_save_latest=o["latest"],
        if_save_every_weights=o["save"],
    )
    progress("正在训练 " + kind)
    if kind == "GPT":
        d = yaml.safe_load(
            Path("GPT_SoVITS/configs/s1longer-v2.yaml").read_text(encoding="utf8")
        )
        d["train"].update(
            common,
            precision="16-mixed" if o["half"] else "32-true",
            save_every_n_epoch=o["interval"],
            if_dpo=o["dpo"],
            half_weights_save_dir=str(out),
            exp_name=name,
        )
        d["optimizer"]["lr"] = float(o["lr"])
        d["data"]["num_workers"] = 1
        d.update(
            pretrained_s1=o.get("s1") or m["pretrained_gpt_name"][v],
            train_semantic_path=str(sem),
            train_phoneme_path=str(txt),
            output_dir=str(exp / ("logs_s1_" + v)),
        )
        f = exp / "train_gpt.yaml"
        f.write_text(yaml.safe_dump(d), encoding="utf8")
        cmd = [HERE / "gpt_train.py", "--config_file", f]
    else:
        (exp / ("logs_s2_" + v)).mkdir(exist_ok=True)
        d = json.loads(cfg.read_text(encoding="utf8"))
        d["train"].update(
            common,
            fp16_run=o["half"],
            learning_rate=float(o["lr"]),
            text_low_lr_rate=o["textLR"],
            pretrained_s2G=s2,
            pretrained_s2D=""
            if v == "v4"
            else (o.get("s2d") or s2.replace("s2G", "s2D")),
            save_every_epoch=o["interval"],
            gpu_numbers="0",
            grad_ckpt=o["grad"],
            lora_rank=o["rank"],
            log_interval=1,
        )
        d["model"]["version"] = v
        d["data"]["exp_dir"] = str(exp)
        d.update(s2_ckpt_dir=str(exp), save_weight_dir=str(out), name=name, version=v)
        f = exp / "train_sovits.json"
        f.write_text(json.dumps(d), encoding="utf8")
        cmd = [
            "GPT_SoVITS/s2_train_v3_lora.py" if v == "v4" else "GPT_SoVITS/s2_train.py",
            "--config",
            f,
        ]
    run([sys.executable, "-I", "-B", "-X", "utf8", "-u", *cmd], env=env)
    return dict(path=str(out), weights=[p.name for p in out.glob(name + "*")])
