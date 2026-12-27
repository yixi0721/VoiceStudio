import React, { useState, useEffect, useRef } from "react";
import {
  blocked,
  prepareRelease,
  ReleaseButton,
  Recovery,
  useGpuMeter,
} from "./engine-controls";
import {
  Folder,
  FolderOpen,
  Plus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Scissors,
  Upload,
  Download,
  Play,
  Star,
  FileAudio,
  AudioLines,
  Trash2,
  RotateCcw,
  RotateCw,
  RefreshCw,
  Pencil,
  Save,
  Undo2,
  Redo2,
  Search,
  Repeat,
  Settings,
  PanelTop,
  Power,
  Monitor,
  Palette,
  HardDrive,
  Cpu,
  Info,
  Server,
  Ellipsis,
  ArrowRight,
  FileText,
  Square,
  TriangleAlert,
} from "lucide-react";
import {
  s,
  u,
  call,
  view,
  update,
  set,
  choose,
  page,
  modal,
  task,
  sec,
  play,
  peaks,
  audio,
  jump,
  clone,
  pick,
  parentDirectory,
  uid,
  fileName,
  title,
  versions,
  trainable,
  training,
  initial,
  langs,
  changeVersion,
  service,
  gpu,
  refresh,
  toast,
  save,
  exportBox,
  cancel,
  extraWeights,
  openModelDownloader,
  selectAsrEngine,
  selectAsrDevice,
} from "./store";
import {
  Icon,
  Box,
  Actions,
  Wave,
  Field,
  Fold,
  Row,
  Listen,
  Output,
  confirmAction,
} from "./widgets";
import { createVoice } from "./library";
export { SettingsPage, Models, ModelsSide, ExtraDialogs } from "./settings";
const languages = [
  ["ZH", "中文"],
  ["EN", "英文"],
  ["JA", "日文"],
  ["YUE", "粤语"],
  ["KO", "韩文"],
];
const listText = (rows) =>
  rows
    .map((r) =>
      [r.path, r.speaker, r.language, r.text.replace(/[|\r\n]/g, " ")].join(
        "|",
      ),
    )
    .join("\n");
const saveFile = (text, ext) => call("saveText", { text, ext });
const withLabels = (files) =>
  files.map((x) => ({
    id: uid(),
    text: "",
    speaker: "speaker",
    language: s.train.language,
    ...x,
  }));
function add(rows) {
  s.rows.push(...withLabels(rows));
  s.train.done = [];
  update();
}
export async function importAudio(files = null, n = s.page) {
  files = files || (await choose("audio", true));
  if (!files.length) return;
  let r = await task({ op: "info", files }, "读取音频信息");
  if (!r) return;
  if (n === 7 || n === 8) add(r);
  else {
    s.inputs[n].push(...r);
    update();
  }
}
async function folder() {
  const inputs = s.page === 7 || s.page === 8 ? s.rows : s.inputs[s.page];
  const selected = inputs?.[u.cursor] || inputs?.[0];
  const f = await pick("folder", parentDirectory(selected?.path));
  if (f) importAudio(await call("files", f));
}
function chooseInputs() {
  return (
    <div className="inline">
      <Icon i={FolderOpen} label="导入文件夹" on={folder} />
      <button className="outline" onClick={() => importAudio()}>
        <Plus />
        导入音频
      </button>
    </div>
  );
}
function toProject(rows, n) {
  if (n < 7) s.inputs[n].push(...rows);
  else add(rows);
  page(n);
}
function changePoints(points) {
  u.undo.push(s.slice.points);
  u.redo = [];
  s.slice.points = points;
  update();
}
function Timeline({ item, cutting = false }: any) {
  const container = useRef<HTMLDivElement>(null),
    scrub = useRef<HTMLDivElement>(null);
  const d = item.duration,
    active = u.track?.path === item.path;
  const [zoom, z] = useState(cutting ? s.slice.zoom : 1);
  const [region, select] = useState<[number, number]>(
    u.regions?.[item.path] || [0, 0],
  );
  const [start, end] = region,
    points = cutting ? s.slice.points : [];
  function changeZoom(scale, ax = 0.5) {
    const el = container.current;
    const anchor =
      (el.scrollLeft + el.clientWidth * ax) / (el.scrollWidth || 1);
    scale = Math.max(1, Math.min(14, scale));
    z(scale);
    if (cutting) s.slice.zoom = scale;
    requestAnimationFrame(() => {
      el.scrollLeft = anchor * el.scrollWidth - el.clientWidth * ax;
    });
  }
  useEffect(() => {
    const el = container.current;
    function wheel(e: WheelEvent) {
      if (!e.deltaY || e.shiftKey) return;
      e.preventDefault();
      changeZoom(
        zoom * Math.exp(-Math.sign(e.deltaY) * 0.2),
        (e.clientX - el.getBoundingClientRect().x) / el.clientWidth,
      );
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoom]);
  function coord(e) {
    const r = scrub.current.getBoundingClientRect(),
      t = ((e.clientX - r.x) / r.width) * d;
    const n = [0, d, ...points.filter((_, i) => i !== u.moving)].find(
      (x) => Math.abs(t - x) < (d * 5) / r.width,
    );
    return Math.max(0, Math.min(d, n ?? Math.round(t * 100) / 100));
  }
  function mark(t) {
    if (t > 0 && t < d)
      changePoints([...new Set<number>([...points, t])].sort((a, b) => a - b));
  }
  const setRegion = (a, b) => {
    u.regions ??= {};
    u.regions[item.path] = [a, b];
    select([a, b]);
  };
  function endDrag() {
    if (u.moving != null) {
      u.moving = null;
      s.slice.points = [...new Set<number>(points)]
        .sort((a, b) => a - b)
        .filter((x) => x > 0 && x < d);
      update();
    }
  }
  return (
    <div className="audioTimeline">
      <div ref={container} className="scroll timelineViewport">
        <div style={{ width: zoom * 100 + "%" }} className="timeline">
          <div
            ref={scrub}
            className="axis"
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              const x = coord(e);
              e.currentTarget.setPointerCapture(e.pointerId);
              if (u.moving != null) return;
              if (active) jump(x);
              else play(item, false, x);
              setRegion(x, x);
            }}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const x = coord(e);
              if (u.moving != null) {
                points[u.moving] = x;
                view();
              } else setRegion(start, x);
            }}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <Wave path={item.path} solid={!cutting} height={74}>
              {active && <i className="needle" />}
            </Wave>
            <div
              className="selection"
              style={{
                left: (Math.min(start, end) / d) * 100 + "%",
                width: (Math.abs(start - end) / d) * 100 + "%",
              }}
            />
            {points.map((t, i) => (
              <button
                key={i}
                className="cutMark"
                title="拖动调整，双击合并"
                style={{ left: (t / d) * 100 + "%" }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (e.button !== 0) return;
                  u.undo.push([...points]);
                  u.redo = [];
                  u.moving = i;
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (
                    e.currentTarget.hasPointerCapture(e.pointerId) &&
                    u.moving === i
                  ) {
                    points[i] = coord(e);
                    view();
                  }
                }}
                onDoubleClick={() =>
                  changePoints(points.filter((p) => p !== t))
                }
                onKeyDown={(e) => {
                  if (e.key === "Delete")
                    changePoints(points.filter((p) => p !== t));
                }}
              />
            ))}
          </div>
          <Row>
            {Array.from({ length: Math.floor(zoom * 5) + 1 }, (_, i) => (
              <small key={i}>{sec((d * i) / Math.floor(zoom * 5))}</small>
            ))}
          </Row>
        </div>
      </div>
      <Row>
        <div className="inline">
          {cutting && (
            <>
              <button
                onClick={() => mark(start)}
                disabled={start <= 0 || start >= d}
              >
                <Scissors />
                添加切分点
              </button>
              <Icon
                i={Undo2}
                label="撤销"
                disabled={!u.undo.length}
                on={() => {
                  u.redo.push(points);
                  set(s.slice, "points", u.undo.pop());
                }}
              />
              <Icon
                i={Redo2}
                label="重做"
                disabled={!u.redo.length}
                on={() => {
                  u.undo.push(points);
                  set(s.slice, "points", u.redo.pop());
                }}
              />
            </>
          )}
          <button
            onClick={() =>
              play(
                item,
                true,
                Math.min(start, end),
                start === end
                  ? points.find((p) => p > start) || d
                  : Math.max(start, end),
              )
            }
          >
            <Play />
            试听选区
          </button>
          <small>
            {Math.min(start, end).toFixed(2)} –{" "}
            {Math.max(start, end).toFixed(2)} s
          </small>
        </div>
        <input
          aria-label="缩放"
          type="range"
          min="1"
          max="14"
          step=".1"
          value={zoom}
          onChange={(e) => changeZoom(+e.target.value)}
        />
      </Row>
    </div>
  );
}
function stamp(t) {
  return new Date(t * 1000).toISOString().slice(11, 23).replace(".", ",");
}
function srt(rows) {
  let n = 0,
    offset = 0,
    lines = [];
  for (let r of rows) {
    for (let [a, b, t] of r.stamps)
      lines.push(
        ++n +
          "\n" +
          stamp(a + offset) +
          " --> " +
          stamp(b + offset) +
          "\n" +
          (r.stamps.length === 1 ? r.text : t) +
          "\n",
      );
    offset += r.duration;
  }
  return lines.join("\n");
}
async function process(n) {
  let o =
    n === 4
      ? s.media
      : n === 5
        ? { ...s.slice, mode: "切分", fmt: "wav" }
        : s.asr;
  const src = s.inputs[n],
    files = src.map((x) => x.path);
  if (!files.length) return;
  if (n === 4 && o.mode === "FRCRN" && !u.audioModels.FRCRN)
    return toast("FRCRN 降噪模型不可用，请重新获取或选择其他处理方式");
  if (n === 6 && o.asr !== "达摩" && !o.asrDir)
    throw Error("尚未配置本地识别权重，请选择模型文件夹");
  if (n === 5 && o.points.length && files.length > 1) {
    toast("手动切分仅处理选中音频");
    files.splice(0, files.length, src[u.cursor]?.path || src[0].path);
  }
  await task(
    { ...o, op: n === 6 ? "asr" : "process", files },
    n === 6 ? "语音识别" : "音频处理",
    (r) => {
      s.results[n] = r;
      toast("完成 " + r.length + " 条");
    },
  );
}
export function Tools() {
  const n = s.page,
    inputs = s.inputs[n],
    out = s.results[n],
    cur = inputs[u.cursor] || inputs[0];
  return (
    <div className="pad stack">
      <Row>
        <h2>{inputs.length ? "源音频 · " + inputs.length : "源音频"}</h2>
        {chooseInputs()}
      </Row>
      <div className="scroll flex">
        {cur && <Timeline key={cur.path} item={cur} cutting={n === 5} />}
        {inputs.slice(0, u.limit).map((r, i) => (
          <div
            key={i}
            className={"line " + (r === cur ? "active" : "")}
            onClick={() => {
              if (i !== u.cursor && n === 5) {
                s.slice.points = [];
                u.undo = [];
                u.redo = [];
              }
              set(u, "cursor", i);
            }}
          >
            <Listen item={r} />
            <span className="flex">{r.name}</span>
            <time>{sec(r.duration)}</time>
            <Icon
              i={Trash2}
              label="移除"
              on={() => {
                inputs.splice(i, 1);
                update();
              }}
            />
          </div>
        ))}
        {!inputs.length && (
          <div className="drop">
            <AudioLines />
            <b>拖入音频文件</b>
            <small>WAV、MP3、M4A、FLAC、AAC、OGG</small>
          </div>
        )}
        {!!out.length && (
          <>
            <Row>
              <h3>
                {n === 6 ? "识别文本" : "处理结果"} · {out.length}
              </h3>
              <div className="inline">
                {n === 6 ? (
                  <>
                    <button
                      onClick={() =>
                        saveFile(out.map((r) => r.text).join("\n"), "txt")
                      }
                    >
                      TXT
                    </button>
                    <button onClick={() => saveFile(listText(out), "list")}>
                      LIST
                    </button>
                    <button
                      disabled={!out.every((r) => r.stamps?.length)}
                      onClick={() => saveFile(srt(out), "srt")}
                    >
                      SRT
                    </button>
                  </>
                ) : (
                  <button onClick={() => exportBox(out)}>导出</button>
                )}
              </div>
            </Row>
            {out.slice(0, u.limit).map((r, i) => (
              <div className="line" key={i}>
                <Listen item={r} />
                <span className="flex" title={r.name}>
                  {r.name}
                </span>
                {n === 6 ? (
                  <input
                    className="flex"
                    value={r.text}
                    onChange={(e) => set(r, "text", e.target.value)}
                  />
                ) : (
                  <Wave
                    path={r.path}
                    solid
                    onSeek={(x) => play(r, true, x * r.duration)}
                  />
                )}
                <time>{sec(r.duration)}</time>
                <Icon
                  i={Plus}
                  label="创建音色"
                  on={() => createVoice(null, r.path)}
                />
                <Icon
                  i={FolderOpen}
                  label="打开目录"
                  on={() => call("open", r.path)}
                />
              </div>
            ))}
            <div className="inline">
              {n === 4 && (
                <button
                  onClick={() => {
                    s.inputs[4] = clone(out);
                    s.results[4] = [];
                    u.cursor = 0;
                    update();
                  }}
                >
                  继续处理
                </button>
              )}
              {n === 4 && (
                <button onClick={() => toProject(out, 5)}>发送至切分</button>
              )}
              {n !== 6 && (
                <button onClick={() => toProject(out, 6)}>语音识别</button>
              )}
              {n === 6 && (
                <button onClick={() => toProject(out, 7)}>校对标注</button>
              )}
              <button onClick={() => toProject(out, 8)}>添加至数据集</button>
            </div>
          </>
        )}
        {Math.max(inputs.length, out.length) > u.limit && (
          <button onClick={() => set(u, "limit", u.limit + 80)}>
            加载更多
          </button>
        )}
      </div>
      <Actions>
        <button
          onClick={() => {
            s.inputs[n] = [];
            s.results[n] = [];
            s.slice.points = [];
            update();
          }}
        >
          清空列表
        </button>
        <button
          className="primary"
          disabled={!inputs.length || !!u.busy}
          onClick={() => process(n)}
        >
          <Play />
          {["开始处理", "开始切分", "开始识别"][n - 4]}
        </button>
      </Actions>
    </div>
  );
}
const asrs = ["达摩", "Fun-ASR-Nano", "SenseVoice", "Faster Whisper"];
export function ToolSide() {
  let o = s.media,
    a = s.asr;
  const names = {
    HP2_all_vocals: "HP2 · 人声分离",
    HP5_only_main_vocal: "HP5 · 主唱分离",
    VR_DeEcho: "去延迟",
    "VR-DeEchoNormal": "去延迟 · 常规",
    "VR-DeEchoAggressive": "去延迟 · 强力",
    "VR-DeEchoDeReverb": "去延迟与混响",
    onnx_dereverb_By_FoxJoy: "ONNX · 去混响",
  };
  if (s.page === 4)
    return (
      <>
        <h3>处理设置</h3>
        <Box>
          <Field
            name="模型"
            o={o}
            k="mode"
            list={[
              ...u.uvr.map((x) => [x, names[x] || x]),
              ...(u.audioModels?.FRCRN
                ? [["FRCRN", "FRCRN · 语音降噪"]]
                : o.mode === "FRCRN"
                  ? [["FRCRN", "FRCRN · 模型缺失"]]
                  : []),
              ["降噪", "频谱降噪"],
              "转码",
            ]}
          />
          {o.mode === "降噪" ? (
            <Field
              o={o}
              k="noise"
              name="降噪强度"
              min={1}
              max={40}
              range
              step={1}
            />
          ) : (
            !["转码", "FRCRN"].includes(o.mode) && (
              <>
                {!/onnx|roformer/.test(o.mode) && (
                  <Field
                    name="Agg"
                    o={o}
                    k="agg"
                    min={0}
                    max={20}
                    range
                    step={1}
                  />
                )}
                <Field
                  o={o}
                  k="stem"
                  name="保留"
                  list={["全部", "人声", "伴奏"]}
                />
              </>
            )
          )}
        </Box>
      {!u.audioModels?.FRCRN && (
        <button
          className="outline"
          onClick={() => openModelDownloader("speech_frcrn_ans_cirm_16k")}
        >
          <Download />
          一键获取 FRCRN 神经网络降噪模型
        </button>
      )}
        <h3>音频输出</h3>
        <Box>
          <Output o={o} />
          {!["转码", "降噪", "FRCRN"].includes(o.mode) && o.stem !== "人声" && (
            <Dir
              name="伴奏目录"
              o={o}
              k="otherOutput"
              fallbackPath={o.output || u.service.data + "\\Outputs"}
            />
          )}
        </Box>
      </>
    );
  if (s.page === 5)
    return (
      <>
        <h3>静音检测</h3>
        <Box>
          {[
            ["workers", "批量切分进程", 1, 8],
            ["threshold", "阈值 dB", -90, 0],
            ["minLen", "最小片长 ms", 1],
            ["minGap", "最小间隔 ms", 1],
            ["hop", "检测步长 ms", 1],
            ["maxSil", "保留静音 ms", 1],
            ["peak", "归一化峰值", 0, 1],
            ["alpha", "混合比例", 0, 1],
          ].map(([k, n, m, z]) => (
            <Field key={k} name={n} o={s.slice} k={k} min={m} max={z} />
          ))}
        </Box>
        <Box>
          <Dir o={s.slice} />
        </Box>
        {s.slice.points.length > 0 && (
          <button onClick={() => changePoints([])}>
            清除手动切点，恢复自动检测
          </button>
        )}
      </>
    );
  return (
    <>
      <h3>识别设置</h3>
      <Box>
        <Field
          o={a}
          k="asr"
          name="引擎"
          list={asrs}
          on={selectAsrEngine}
        />
        <Field
          o={a}
          k="language"
          name="语言"
          list={
            a.asr === "达摩"
              ? ["zh", "yue"]
              : a.asr === "Faster Whisper"
                ? [
                    "auto",
                    "zh",
                    "en",
                    "ja",
                    "ko",
                    "yue",
                    "fr",
                    "es",
                    "de",
                    "it",
                    "ru",
                    "pt",
                    "ar",
                    "th",
                    "vi",
                    "id",
                    "nl",
                  ]
                : ["auto", "zh", "en", "ja", "ko", "yue"]
          }
        />
        <Field
          o={a}
          k="device"
          name="设备"
          list={["cpu", "cuda"]}
          on={selectAsrDevice}
        />
        {a.asr === "Faster Whisper" && (
          <>
            <Field
              o={a}
              k="size"
              name="尺寸"
              on={(v) => selectAsrEngine("Faster Whisper", v)}
              list={[
                "medium",
                "medium.en",
                "large-v2",
                "large-v3",
                "large-v3-turbo",
              ]}
            />
            <Field
              name="精度"
              o={a}
              k="precision"
              list={
                a.device === "cpu"
                  ? ["float32", "int8"]
                  : ["float32", "float16", "int8"]
              }
            />
          </>
        )}
        {a.asr !== "达摩" && (
          <button
            className="field"
            onClick={async () => {
              const dir = await pick("folder", a.asrDir);
              if (!dir) return;
              if (!(await call("checkAsr", { dir })))
                throw Error("目录中未找到识别权重");
              a[a.asr === "Faster Whisper" ? a.size : a.asr] = dir;
              set(a, "asrDir", dir);
            }}
          >
            本地模型<small>{fileName(a.asrDir) || "选择文件夹"}</small>
          </button>
        )}
      </Box>
      <small>
        {a.asr === "达摩"
          ? "使用整合包内的本地模型"
          : (a.asrDir ? "已配置本地模型 · " : "未配置，不会自动下载。") +
            {
              "Fun-ASR-Nano": "FunAudioLLM/Fun-ASR-Nano-2512 · 2.15 GB",
              SenseVoice: "FunAudioLLM/SenseVoiceSmall · 0.94 GB",
              "Faster Whisper":
                "Hugging Face / " +
                (a.size === "large-v3-turbo" ? "mobiuslabsgmbh" : "Systran") +
                "/faster-whisper-" +
                a.size +
                (a.size === "large-v3-turbo" ? " · 1.62 GB" : " · 预留 4 GB"),
            }[a.asr]}
      </small>
      {a.asr !== "达摩" && !a.asrDir && (
        <button
          className="outline"
          onClick={() =>
            openModelDownloader(
              a.asr === "SenseVoice"
                ? "SenseVoiceSmall"
                : a.asr === "Fun-ASR-Nano"
                  ? "Fun-ASR-Nano-2512"
                  : "faster-whisper-large-v3-turbo",
            )
          }
        >
          <Download />
          去下载器一键获取该识别模型
        </button>
      )}
    </>
  );
}
import { Dir } from "./widgets";
export function parseLabels(path: string, raw: string, keys: any = {}) {
  const rows = /\.jsonl?$/i.test(path)
    ? (raw.trim().startsWith("[")
        ? JSON.parse(raw)
        : raw
            .trim()
            .split(/\r?\n/)
            .filter(Boolean)
            .map((line) => JSON.parse(line))
      ).map((r) => ({
        path: r[keys.fileKey || "wav_path"] || r.path,
        speaker: r.speaker_name || r.speaker || "speaker",
        language: r.language || "ZH",
        text: r[keys.textKey || "text"],
        ok: !!r.ok,
        bad: !!r.bad,
      }))
    : raw
        .trim()
        .split(/\r?\n/)
        .map((line) => {
          const [path, speaker, language, ...rest] = line.split("|");
          return {
            path,
            speaker,
            language,
            text: rest.length ? rest.join("|") : null,
          };
        });
  for (const r of rows) {
    if (
      typeof r.path !== "string" ||
      !r.path ||
      typeof r.text !== "string" ||
      !r.speaker ||
      !r.language
    )
      throw Error("请检查文件、说话人、语种及文本字段");
    if (!/^[A-Z]:/i.test(r.path))
      r.path = path.slice(0, path.lastIndexOf("\\") + 1) + r.path;
  }
  return rows;
}
function exportEntries() {
  const pathKey = s.fileKey || "wav_path",
    textKey = s.textKey || "text";
  return saveFile(
    s.rows
      .map((x) =>
        JSON.stringify({
          [pathKey]: x.path,
          speaker_name: x.speaker,
          language: x.language,
          [textKey]: x.text,
          ok: x.ok,
          bad: x.bad,
        }),
      )
      .join("\n"),
    "json",
  );
}
export async function loadLabels(file?: any) {
  const path = typeof file === "string" ? file : await pick("text");
  if (!path) return;
  const raw = await call("read", path);
  const rows = parseLabels(path, raw, s);
  const infos = await call("run", {
    op: "info",
    files: rows.map((x) => x.path),
  });
  add(rows.map((r, i) => ({ ...r, ...infos[i], id: uid() })));
}
export async function auditDataset() {
  if (!s.rows.length || u.busy) return;
  await task(
    {
      op: "qualityCheck",
      rows: s.rows.map((r: any) => ({
        id: r.id,
        path: r.path,
        text: r.text,
        language: r.language,
      })),
    },
    "数据集音频体检",
    (res) => {
      if (!res?.items) return;
      const byId = new Map<string, any>(
        res.items.map((it: any) => [String(it.id), it]),
      );
      for (const row of s.rows) {
        const hit = byId.get(String(row.id));
        if (hit) {
          row.issues = hit.issues || [];
          row.metrics = hit.metrics || {};
        }
      }
      update("rows");
      toast(
        res.flagged
          ? `体检完成：检出 ${res.flagged} / ${res.total} 条需复核片段`
          : `体检通过：全部 ${res.total} 条片段指标正常`,
      );
    },
  );
}

export function Dataset() {
  const a = s.rows,
    edit = s.page === 7,
    total = a.reduce((n, r) => n + r.duration, 0),
    issueCount = a.filter((r) => r.issues?.length).length;
  let r = a[u.cursor];
  return (
    <div className="pad stack data">
      <Row>
        <div className="inline">
          <button title="切换数据集" onClick={() => modal("数据集管理")}>
            <Folder size={25} />
            <div>
              <strong>{s.train.exp.trim() || "未命名实验"}</strong>
              <small>
                {a.length} 个片段　·　{sec(total).padStart(5, "0")}
                {issueCount ? `　·　${issueCount} 条体检提示` : ""}
              </small>
            </div>
            <ChevronDown />
          </button>
        </div>
        <div className="inline">
          <button
            className="outline"
            disabled={!a.length || !!u.busy}
            onClick={auditDataset}
          >
            自动体检
          </button>
          {chooseInputs()}
        </div>
      </Row>
      {edit && (
        <Row>
          <div className="inline">
            <input
              placeholder="搜索标注"
              value={u.query || ""}
              onChange={(e) => set(u, "query", e.target.value)}
            />
            <select
              onChange={(e) => set(u, "filter", e.target.value)}
              value={u.filter || ""}
            >
              <option value="">全部</option>
              <option>待校对</option>
              <option>已校对</option>
              <option>异常</option>
              <option value="体检提示">体检提示</option>
            </select>
          </div>
          <button data-import onClick={loadLabels}>
            <Upload />
            导入标注
          </button>
        </Row>
      )}
      {a.length > 0 && (
        <div className="timeline">
          <div className="inline waves">
            {a.slice(0, 48).map((x, i) => (
              <div key={x.id} style={{ flex: x.duration }}>
                <Wave
                  path={x.path}
                  value={u.track?.path === x.path ? u.progress / x.duration : 0}
                  solid
                  height={72}
                  onSeek={(t) => {
                    u.cursor = i;
                    play(x, true, t * x.duration);
                  }}
                >
                  {u.track?.path === x.path && <i className="needle" />}
                </Wave>
              </div>
            ))}
          </div>
          <Row>
            {Array.from({ length: 7 }, (_, i) => (
              <small key={i}>{sec((total * i) / 6).padStart(5, "0")}</small>
            ))}
          </Row>
        </div>
      )}
      <div className="list scroll flex">
        <div className="dataRow legend">
          <span>音频片段</span>
          <span>标注文本</span>
          <span>时长</span>
          <span>状态</span>
        </div>
        {a
          .map((x, i) => ({ x, i }))
          .filter(
            ({ x }) =>
              !edit ||
              ((x.text + x.name + (x.issues || []).join(" ")).includes(
                u.query || "",
              ) &&
                (!u.filter ||
                  (u.filter === "体检提示"
                    ? !!x.issues?.length
                    : u.filter ===
                      (x.bad ? "异常" : x.ok ? "已校对" : "待校对")))),
          )
          .slice(0, u.limit)
          .map(({ x, i }) => (
            <div
              key={x.id}
              className={
                "dataRow " +
                (u.cursor === i ? "active" : "") +
                (u.playing && u.track?.path === x.path ? " nowPlaying" : "")
              }
              onClick={() => set(u, "cursor", i)}
            >
              <div className="inline">
                {edit && (
                  <input
                    aria-label={"选择 " + x.name}
                    type="checkbox"
                    checked={u.checks.includes(x.id)}
                    onChange={() =>
                      set(
                        u,
                        "checks",
                        u.checks.includes(x.id)
                          ? u.checks.filter((id) => id !== x.id)
                          : [...u.checks, x.id],
                      )
                    }
                  />
                )}
                <Listen item={x} />
                <span title={x.path}>{x.name}</span>
              </div>
              <input
                placeholder="输入标注"
                onFocus={() => {
                  u.cursor = i;
                  view();
                }}
                onKeyDown={(e) => {
                  if (
                    !e.nativeEvent.isComposing &&
                    ["Enter", "ArrowUp", "ArrowDown"].includes(e.key)
                  ) {
                    e.preventDefault();
                    if (e.key === "Enter" && x.text.trim()) {
                      x.ok = true;
                      x.bad = false;
                      update();
                    }
                    let row = e.currentTarget.closest(".dataRow"),
                      next =
                        e.key === "ArrowUp"
                          ? row.previousElementSibling
                          : row.nextElementSibling;
                    next
                      ?.querySelector<HTMLInputElement>(
                        "[placeholder=输入标注]",
                      )
                      ?.focus();
                  }
                }}
                value={x.text}
                onChange={(e) => {
                  x.ok = false;
                  s.train.done = [];
                  set(x, "text", e.target.value);
                }}
              />
              <time>{sec(x.duration).padStart(5, "0")}</time>
              <button
                disabled={!x.text}
                title={x.issues?.length ? x.issues.join(" · ") : undefined}
                onClick={() => {
                  x.bad = false;
                  set(x, "ok", !x.ok);
                }}
              >
                {x.bad || x.issues?.length ? (
                  <TriangleAlert />
                ) : x.ok ? (
                  <Check className="current" />
                ) : null}
                {x.bad
                  ? "异常"
                  : x.issues?.length
                    ? x.issues[0]
                    : x.ok
                      ? "已校对"
                      : "待校对"}
              </button>
            </div>
          ))}
        {a.length > u.limit && (
          <button onClick={() => set(u, "limit", u.limit + 80)}>
            加载更多
          </button>
        )}
        {!a.length && (
          <div className="empty">
            <FileAudio />
            <button className="outline" onClick={loadLabels}>
              导入已有标注
            </button>
          </div>
        )}
      </div>
      {edit ? (
        <Row>
          <div className="inline">
            <Icon
              i={ChevronLeft}
              label="上一条"
              disabled={!u.cursor}
              on={() => set(u, "cursor", u.cursor - 1)}
            />
            <Icon
              i={ChevronRight}
              label="下一条"
              disabled={u.cursor >= a.length - 1}
              on={() => set(u, "cursor", u.cursor + 1)}
            />
            <Icon
              i={Repeat}
              label="循环"
              cls={audio.loop ? "current" : ""}
              on={() => {
                audio.loop = !audio.loop;
                view();
              }}
            />
            <button
              onClick={() => {
                save();
                toast("已保存");
              }}
            >
              保存
            </button>
          </div>
          <div className="inline">
            <button onClick={() => saveFile(listText(a), "list")}>
              导出 LIST
            </button>
            <button className="primary" onClick={() => page(8)}>
              制作数据集
            </button>
          </div>
        </Row>
      ) : (
        <Actions>
          <button
            onClick={() =>
              call(
                "open",
                s.train.path || s.opt.training || u.service.data + "\\Training",
              )
            }
          >
            打开目录
          </button>
          <button
            className="primary"
            disabled={!a.length || !s.train.steps.some(Boolean) || !!u.busy}
            onClick={() => runTrain("format")}
          >
            {s.train.steps.every(Boolean) ? "一键格式化" : "执行所选步骤"}
          </button>
        </Actions>
      )}
    </div>
  );
}
async function mergeRows() {
  const rows = s.rows.filter((x) => u.checks.includes(x.id));
  if (rows.length < 2) return;
  const r = await task(
    {
      op: "merge",
      files: rows.map((x) => x.path),
      gap: s.joinGap || 0,
      output: u.service.data + "\\Datasets",
    },
    "合并音频",
  );
  if (!r) return;
  const i = s.rows.indexOf(rows[0]);
  s.rows = s.rows.filter((x) => !rows.includes(x));
  s.rows.splice(i, 0, {
    ...rows[0],
    ...r[0],
    text: rows.map((x) => x.text).join(""),
    ok: false,
  });
  u.cursor = i;
  u.checks = [];
  s.train.done = [];
  update();
}
async function splitRow(r) {
  if (audio.paused === false) audio.pause();
  const t = audio.currentTime;
  if (u.track?.path !== r.path || t <= 0 || t >= r.duration)
    return toast("请先在当前音频中定位切分点");
  const out = await task(
    {
      op: "process",
      mode: "切分",
      files: [r.path],
      points: [t],
      output: u.service.data + "\\Datasets",
    },
    "切分音频",
  );
  if (!out) return;
  const i = s.rows.indexOf(r);
  if (i < 0) return;
  s.rows.splice(
    i,
    1,
    ...out.map((v, j) => ({
      ...r,
      ...v,
      id: uid(),
      text: j ? "" : r.text,
      ok: false,
    })),
  );
  u.checks = [];
  s.train.done = [];
  update();
}
async function mergeNext() {
  const i = u.cursor,
    a = s.rows;
  const r = await task(
    {
      op: "merge",
      files: a.slice(i, i + 2).map((x) => x.path),
      gap: s.joinGap || 0,
      output: u.service.data + "\\Datasets",
    },
    "合并音频",
  );
  if (r) {
    a.splice(i, 2, {
      ...a[i],
      ...r[0],
      text: a[i].text + a[i + 1].text,
      ok: false,
    });
    s.train.done = [];
    update();
  }
}
export function DatasetSide() {
  let t = s.train,
    r = s.rows[u.cursor];
  if (s.page === 7)
    return (
      <>
        <h3>校对标注</h3>
        <Fold name="批量与导入设置">
          <Field
            name="JSON 音频字段"
            o={s}
            k="fileKey"
            placeholder="wav_path"
          />
          <Field name="JSON 文本字段" o={s} k="textKey" placeholder="text" />
          <Field
            name="合并间隔（秒）"
            o={s}
            k="joinGap"
            min={0}
            max={60}
            placeholder="0"
          />
          <Field name="每批显示" o={u} k="limit" min={1} max={1000} step={1} />
          <Row>
            <button
              onClick={() =>
                set(
                  u,
                  "checks",
                  s.rows.map((x) => x.id),
                )
              }
            >
              全选
            </button>
            <button
              onClick={() =>
                set(
                  u,
                  "checks",
                  s.rows
                    .filter((x) => !u.checks.includes(x.id))
                    .map((x) => x.id),
                )
              }
            >
              反选
            </button>
            <button onClick={() => set(u, "checks", [])}>清空</button>
          </Row>
          <button
            disabled={!u.checks.length}
            onClick={async () => {
              const ids = new Set(u.checks);
              if (
                await confirmAction({
                  title: "批量移除标注",
                  icon: <FileText />,
                  subject: "已选 " + ids.size + " 条标注",
                  meta: t.exp,
                  note: "将从当前数据集移除这些标注，保留原始音频。",
                  action: "移除标注",
                })
              ) {
                s.rows = s.rows.filter((x) => !ids.has(x.id));
                u.cursor = 0;
                u.checks = [];
                t.done = [];
                update();
              }
            }}
          >
            移除所选 {u.checks.length} 条
          </button>
          <button disabled={u.checks.length < 2} onClick={mergeRows}>
            按顺序合并所选
          </button>
        </Fold>
        {r && (
          <>
            <Box>
              <Field name="说话人" o={r} k="speaker" />
              <Field
                name="语言"
                o={r}
                k="language"
                list={languages}
                on={(v) => {
                  s.train.done = [];
                  set(r, "language", v);
                }}
              />
              <Field name="已校对" o={r} k="ok" type="check" />
              <Field name="异常片段" o={r} k="bad" type="check" />
            </Box>
            <button
              disabled={u.cursor >= s.rows.length - 1}
              onClick={mergeNext}
            >
              与下一条合并
            </button>
            <button onClick={() => splitRow(r)}>在播放位置切分</button>
            <button onClick={() => toProject([r], 5)}>发送至切分</button>
            <button
              onClick={async () => {
                if (
                  await confirmAction({
                    title: "移除标注",
                    icon: <FileAudio />,
                    subject: r.name || fileName(r.path),
                    hint: r.path,
                    meta: [r.speaker, sec(r.duration)]
                      .filter(Boolean)
                      .join(" · "),
                    note: "仅移除这条标注，原始音频会保留。",
                    action: "移除标注",
                  })
                ) {
                  const index = s.rows.indexOf(r);
                  if (index === -1) return;
                  s.rows.splice(index, 1);
                  u.checks = u.checks.filter((id) => id !== r.id);
                  u.cursor = Math.max(0, index - 1);
                  t.done = [];
                  update();
                }
              }}
            >
              移除条目
            </button>
            <button onClick={() => exportEntries()}>导出 JSON</button>
          </>
        )}
      </>
    );
  return (
    <>
      <h3>数据集设置</h3>
      <Box>
        <Field o={t} k="exp" name="实验名称" />
        <Field
          name="语言"
          o={t}
          k="language"
          list={languages}
          on={(v) => {
            t.language = v;
            s.rows.forEach((x) => (x.language = v));
            t.done = [];
            update();
          }}
        />
        <Row>
          <span>计算设备</span>
          <span>{u.gpu[0]?.replace("NVIDIA GeForce ", "") || "GPU 0"}</span>
        </Row>
      </Box>
      <h3>格式化步骤</h3>
      <Box cls="steps">
        {["文本分词与特征提取", "语音特征提取", "语义 Token 提取"].map(
          (x, i) => (
            <Field
              key={i}
              o={t.steps}
              k={i}
              name={x + (t.done?.[i] ? "　✓" : "")}
            />
          ),
        )}
      </Box>
      <Fold>
        <Field name="目标版本" o={t} k="version" list={trainable} />
        <Dir
          name="BERT"
          o={t}
          k="bert"
          fallbackPath={u.service.dir + "\\GPT_SoVITS\\pretrained_models\\chinese-roberta-wwm-ext-large"}
        />
        <Dir
          name="HuBERT"
          o={t}
          k="hubert"
          fallbackPath={u.service.dir + "\\GPT_SoVITS\\pretrained_models\\chinese-hubert-base"}
        />
        <Dir name="预训练 S2G" type="weight" o={t} k="s2" />
        <button data-import onClick={loadLabels}>
          导入标注
        </button>
        <button onClick={() => page(7)}>校对标注</button>
        <button onClick={() => call("open", u.service.logPath)}>
          运行日志
        </button>
      </Fold>
    </>
  );
}
async function runTrain(op) {
  if (!s.train.exp.trim()) return toast("请先填写实验名称");
  let ticket;
  const missing = s.rows.filter((r) => !r.text?.trim()).length;
  const flagged = s.rows.filter((r) => r.bad).length;
  if (missing || flagged) {
    const reasons = [
      missing && missing + " 条缺少台词",
      flagged && flagged + " 条标记为异常",
    ].filter(Boolean);
    u.err = reasons.join("，") + "，请先校对标注。";
    u.detail = u.err + " 未启动任务，当前推理服务保持原状。";
    u.retry = null;
    view();
    return;
  }
  if (op === "train") {
    ticket = await prepareRelease("train");
    if (!ticket) return;
    const original = ticket.kind === "original";
    const running = ticket.kind !== "offline";
    const { kind, version, epochs, exp } = s.train;
    const component =
      kind === "SoVITS" && version === "v4" ? "SoVITS LoRA" : kind;
    if (
      !(await confirmAction({
        title: original ? "训练前释放显存" : "开始训练",
        icon: <Cpu />,
        subject: exp || "当前实验",
        meta: [title(version), component, epochs + " 轮"].join(" · "),
        note:
          (original
            ? "将停止原版配音服务（端口 " +
              ticket.port +
              "）。请确认原版网页没有其他任务。"
            : running
              ? "将自动停止声屿引擎并释放显存。"
              : "当前推理服务已关闭。") +
          (running ? "训练结束或取消后自动恢复。" : "完成后保持关闭。") +
          "已有检查点时可能续训。",
        action: running ? "释放显存并开始训练" : "开始训练",
      }))
    )
      return;
    if (u.busy) return toast("请等待当前任务结束");
    u.modelWarning = "";
    u.loss = [];
    u.logs = [];
    u.progressText = "";
  }
  const recordTrainingRun = (weights: string[] = [], status = "完成") => {
    if (op !== "train" || !u.loss?.length) return;
    const entry = {
      id: uid(),
      exp: s.train.exp,
      kind: s.train.kind,
      version: s.train.version,
      epochs: s.train.epochs,
      batch: s.train.batch,
      lr: s.train.lr,
      loss: u.loss.slice(-1200),
      weights,
      status,
      date: Date.now(),
    };
    s.trainingRuns = [entry, ...(s.trainingRuns || [])].slice(0, 30);
    u.selectedRunId = entry.id;
    update("trainingRuns");
  };
  return task(
    { ...s.train, op, rows: clone(s.rows), ticket: ticket?.token },
    op === "train" ? "模型训练" : "数据集格式化",
    async (r) => {
      if (op === "format") {
        Object.assign(s.train, r);
        toast("所选步骤已完成");
      } else {
        recordTrainingRun(r?.weights || [], "完成");
        toast(
          "训练完成 · " +
            r.weights.length +
            " 个权重" +
            (u.service.recovery
              ? " · 需恢复服务"
              : u.service.online
                ? " · 推理已恢复"
                : ""),
        );
      }
    },
    () => runTrain(op),
  ).finally(() => {
    if (op === "train" && u.loss?.length) {
      const latest = s.trainingRuns?.[0];
      if (!latest || Date.now() - latest.date > 3000) {
        recordTrainingRun([], u.cancelled ? "已中止" : "结束");
      }
    }
  });
}
export function Train() {
  useGpuMeter();
  const savedRuns: any[] = s.trainingRuns || [];
  const activeSaved =
    u.job === "train" || u.loss.length
      ? null
      : savedRuns.find((r) => r.id === u.selectedRunId) ||
        savedRuns.find((r) => r.exp === s.train.exp) ||
        savedRuns[0] ||
        null;
  const sourceLoss: number[] =
    u.job === "train" || u.loss.length ? u.loss : activeSaved?.loss || [];
  const L = sourceLoss.slice(-1200),
    lo = L.length ? Math.min(...L) : 0,
    hi = L.length ? Math.max(...L) : 1;
  return (
    <div className="pad stack trainingPage">
      <Row>
        <h2>
          {s.train.exp.trim() || "未命名实验"} · {s.train.kind}
        </h2>
        <div className="inline">
          <button
            className="outline"
            disabled={blocked()}
            onClick={() =>
              modal("权重对比试听", {
                evalKind: s.train.kind === "GPT" ? "GPT" : "SoVITS",
                evalChecks: [],
                evalResults: [],
                evalText:
                  s.draft.trim() ||
                  "清晨，第一缕阳光越过山脊，落在安静的海面上。",
              })
            }
          >
            对比试听
          </button>
          <button className="outline" onClick={() => modal("数据集管理")}>
            <Folder />
            切换实验
          </button>
        </div>
      </Row>
      <Row>
        <span>{u.gpu[0]}</span>
        <small>
          {u.gpu[0]
            ? "显存 " +
              u.gpu[1] +
              " / " +
              u.gpu[2] +
              " MiB　可用 " +
              Math.max(0, Number(u.gpu[2]) - Number(u.gpu[1])) +
              " MiB　GPU " +
              u.gpu[3] +
              "%"
            : "正在读取显卡状态"}
        </small>
      </Row>
      <Recovery />
      <div className="timeline">
        <Row>
          <div className="inline">
            <b>Loss</b>
            {u.job !== "train" && savedRuns.length > 0 && (
              <select
                aria-label="历史训练记录"
                value={activeSaved?.id || ""}
                onChange={(e) => {
                  u.loss = [];
                  set(u, "selectedRunId", e.target.value);
                }}
              >
                {savedRuns.map((run) => (
                  <option key={run.id} value={run.id}>
                    {run.exp} · {run.kind} ({new Date(run.date).toLocaleDateString()})
                  </option>
                ))}
              </select>
            )}
          </div>
          <small>
            {L.length
              ? (u.job === "train" && u.progressText
                  ? u.progressText
                  : `最新 ${L.at(-1)?.toFixed(4)} · 最低 ${lo.toFixed(4)}（${L.length} 步）`)
              : "等待训练数据"}
          </small>
        </Row>
        <svg viewBox="0 0 700 115" width="100%" height="125">
          <polyline
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2"
            points={L.map((v, i) =>
              [
                (i * 695) / (L.length - 1 || 1),
                110 - ((v - lo) * 105) / (hi - lo || 1),
              ].join(","),
            ).join(" ")}
          />
        </svg>
      </div>
      <details className="trainLog">
        <summary>
          <FileText />
          实时日志
          <ChevronRight className="arrow" />
        </summary>
        <button onClick={() => call("open", u.service.logPath)}>
          完整日志
        </button>
        <pre
          className="scroll"
          ref={(el) => {
            if (el && u.job === "train") el.scrollTop = el.scrollHeight;
          }}
        >
          {u.logs.slice(-60).join("\n") || "暂无日志"}
        </pre>
      </details>
      <Actions>
        <button onClick={() => page(10)}>模型管理</button>
        {u.service.online && !u.job && <ReleaseButton />}
        {u.job === "train" ? (
          <button
            className="primary"
            disabled={u.service.phase === "restoring" || u.cancelled}
            onClick={cancel}
          >
            <Square />
            {u.service.phase === "restoring"
              ? "正在恢复推理"
              : u.cancelled
                ? "正在停止"
                : "停止训练"}
          </button>
        ) : (
          <button
            className="primary"
            disabled={blocked() || !s.rows.length}
            onClick={() => runTrain("train")}
          >
            开始训练
          </button>
        )}
      </Actions>
    </div>
  );
}
export function TrainSide() {
  const o = s.train,
    gpt = o.kind === "GPT";
  return (
    <>
      <h3>训练设置</h3>
      <Box>
        <Field name="实验名称" k="exp" o={o} />
        <Field
          name="版本"
          o={o}
          k="version"
          list={trainable}
          on={(v) => {
            o.s2 = o.s2d = o.s1 = "";
            o.done = [];
            set(o, "version", v);
          }}
        />
        <Field
          name="训练组件"
          o={o}
          k="kind"
          list={[
            "GPT",
            ["SoVITS", o.version === "v4" ? "SoVITS LoRA" : "SoVITS"],
          ]}
          on={(v) => {
            o.lr = v === "GPT" ? 0.01 : 0.0001;
            set(o, "kind", v);
          }}
        />
        <Field name="轮次" o={o} k="epochs" min={1} max={1000} />
        <Row>
          <span>计算设备</span>
          <span>{u.gpu[0]?.replace("NVIDIA GeForce ", "") || "GPU 0"}</span>
        </Row>
      </Box>
      <Fold>
        <Field name="Batch Size" o={o} k="batch" min={1} max={64} />
        <Field name="学习率" o={o} k="lr" min={0.000001} max={0.1} />
        <Field name="保存间隔" o={o} k="interval" min={1} max={1000} />
        <small>本机原版仅开放 V2 系列和 V4 训练</small>
        <Field o={o} k="half" name="混合精度" />
        <Field o={o} k="latest" name="仅保留最新检查点" />
        <Field o={o} k="save" name="导出推理权重" />
        {gpt ? (
          <>
            <Field o={o} k="dpo" name="DPO" />
            <Dir o={o} k="s1" name="预训练 GPT" type="weight" />
          </>
        ) : (
          <>
            <Dir o={o} k="s2" name="预训练 S2G" type="weight" />
            {o.version === "v4" ? (
              <>
                <Field name="LoRA 秩" o={o} k="rank" list={[16, 32, 64, 128]} />
                <Field o={o} k="grad" name="梯度检查点" />
              </>
            ) : (
              <>
                <Field o={o} k="textLR" min={0} max={1} name="文本学习率比例" />
                <Dir o={o} k="s2d" name="预训练 S2D" type="weight" />
              </>
            )}
          </>
        )}
      </Fold>
    </>
  );
}
