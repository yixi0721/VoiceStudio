import { useSyncExternalStore } from "react";
import { marked, spoken } from "./cues";
import {
  likelyChineseForJapanese,
  normalizeReferenceLanguage,
} from "./voice-language";
export const bridge = (window as any).studio,
  call = (op: string, a?: any) => bridge.call(op, a);
export const uid = () => crypto.randomUUID(),
  clone = <T>(o: T): T => structuredClone(o),
  fileName = (f: string) => f?.split(/[\\/]/).pop() || "",
  sec = (t = 0) =>
    Math.floor((t || 0) / 60) +
    ":" +
    String(Math.floor((t || 0) % 60)).padStart(2, "0");
export const langs = [
  "中文",
  "英文",
  "日文",
  "粤语",
  "韩文",
  "中英混合",
  "日英混合",
  "粤英混合",
  "韩英混合",
  "多语种混合",
  "多语种混合(粤语)",
];
export const cuts = [
  "不切",
  "凑四句一切",
  "凑50字一切",
  "按中文句号。切",
  "按英文句号.切",
  "按标点符号切",
];
export const versions = [
  "v5turbo",
  "v5dev",
  "v2ProPlus",
  "v2Pro",
  "v2",
  "v4",
  "v3",
  "v1",
];
export const trainable = ["v2", "v2Pro", "v2ProPlus", "v4"];
export const title = (v: string) =>
  ({
    v5turbo: "V5 Turbo",
    v5dev: "V5 Dev",
    v2ProPlus: "V2 ProPlus",
    v2Pro: "V2 Pro",
  })[v] || v?.toUpperCase();
export const initial = {
  version: "v5turbo",
  sovits: "",
  gpt: "",
  lang: "中文",
  refLang: "",
  speed: 1,
  pause: 0.3,
  k: 15,
  p: 1,
  temp: 1,
  steps: 4,
  cfg: 0,
  cut: cuts[1],
  graph: true,
  flash: true,
  freeze: false,
  free: false,
  seed: -1,
  penalty: 1.35,
  bucket: true,
  batchSize: 2,
  voice: "sys",
  emotion: "",
  takes: 1,
  verifyAsr: false,
  verifyRetries: 2,
  cache: false,
  sr: false,
};
export const training = {
  exp: "我的数据集",
  version: "v2",
  steps: [true, true, true],
  half: true,
  kind: "GPT",
  batch: 2,
  epochs: 4,
  interval: 1,
  dpo: false,
  save: true,
  latest: true,
  rank: 32,
  textLR: 0.4,
  grad: true,
  lr: 0.01,
  language: "ZH",
};
export const expDefaults = {
  fmt: "wav",
  kbps: 192,
  pattern: "{name}",
  ch: 0,
  rate: 0,
  gain: 0,
  gap: 0.3,
  norm: false,
  highpass: false,
  deess: false,
  comp: false,
  room: false,
  levelSegments: false,
};
export const s: any = {
  page: 0,
  groups: [false, false, true],
  voices: [],
  history: [],
  queue: [],
  rows: [],
  projects: [],
  voiceoverProjects: [],
  activeProjectId: "default",
  projectName: "默认工程",
  lexicon: [],
  lexiconOpt: {
    enabled: true,
    cleanMarkdown: false,
    cleanStage: false,
    normalizeNumbers: false,
  },
  trainingRuns: [],
  draft: "",
  tts: clone(initial),
  train: clone(training),
  models: [],
  stars: [],
  media: {
    ...expDefaults,
    mode: "HP2_all_vocals",
    agg: 10,
    noise: 12,
    stem: "全部",
  },
  slice: {
    workers: 2,
    threshold: -34,
    minLen: 4000,
    minGap: 300,
    hop: 10,
    maxSil: 500,
    peak: 0.9,
    alpha: 0.25,
    points: [],
    zoom: 1,
  },
  asr: {
    asr: "达摩",
    language: "zh",
    device: "cpu",
    precision: "float32",
    size: "large-v3-turbo",
  },
  inputs: { 4: [], 5: [], 6: [] },
  results: { 4: [], 5: [], 6: [] },
  opt: {
    theme: "light",
    zoom: 1,
    size: 14,
    glass: true,
    motion: true,
    followMotion: true,
    lowPower: false,
    auto: true,
    port: 9872,
    backendType: "gradio",
    externalModel: "tts-1",
    localApiEnabled: false,
    localApiPort: 9882,
    groupBatchWeights: true,
    release: true,
    fmt: "wav",
    autoAsr: true,
    downloadDir: "",
    audioDownloadDir: "",
    hfMirror: true,
    hfMirrorUrl: "https://hf-mirror.com",
    downloadProxy: "",
    frcrnDir: "",
  },
  batchText: "",
};
export const u: any = {
  service: {},
  gpu: [],
  logs: [],
  err: "",
  notice: "",
  busy: "",
  active: "",
  job: "",
  busyStart: 0,
  modal: "",
  qIndex: 0,
  chosen: [],
  checks: [],
  filters: {},
  cursor: 0,
  models: [],
  mainTab: 0,
  undo: [],
  redo: [],
  loss: [],
  vol: 0.8,
  playing: false,
  progress: 0,
  duration: 0,
  peaks: {},
  focus: false,
  recentPages: {},
  reduced: false,
  hidden: false,
  ready: false,
  stage: "idle",
  downloads: [],
  presets: [],
  audioModels: {},
  defaultDownloadDir: "",
};
let version = 0,
  listeners = new Set<() => void>(),
  saveTimer,
  noticeTimer;
export function view() {
  version++;
  listeners.forEach((f) => f());
}
export function useView() {
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => version,
  );
}
const SLICE_KEYS = [
  "voices",
  "history",
  "queue",
  "rows",
  "projects",
  "voiceoverProjects",
  "lexicon",
  "trainingRuns",
] as const;
type SliceKey = (typeof SLICE_KEYS)[number];
const SLICE_SET = new Set<string>(SLICE_KEYS);
let dirtyCore = false;
let dirtySlices = new Set<SliceKey>();
let unknownMutation = false;
const lastSliceJson: Partial<Record<SliceKey, string>> = {};

function snapshotCore() {
  const core: any = {};
  for (const k of Object.keys(s)) {
    if (!SLICE_SET.has(k)) core[k] = s[k];
  }
  return core;
}

function syncSliceBaseline(keys: readonly SliceKey[] = SLICE_KEYS) {
  for (const k of keys) {
    lastSliceJson[k] = JSON.stringify(s[k] || []);
  }
}

export function save() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (!u.ready) return call("save", s);
  const patch: any = {};
  let hasPatch = false;
  if (dirtyCore || unknownMutation) {
    patch.core = snapshotCore();
    hasPatch = true;
  }
  const toCheck = unknownMutation ? SLICE_KEYS : Array.from(dirtySlices);
  for (const k of toCheck) {
    const serialized = JSON.stringify(s[k] || []);
    if (dirtySlices.has(k) || serialized !== lastSliceJson[k]) {
      patch[k] = s[k] || [];
      lastSliceJson[k] = serialized;
      hasPatch = true;
    }
  }
  dirtyCore = false;
  unknownMutation = false;
  dirtySlices.clear();
  if (!hasPatch) {
    patch.core = snapshotCore();
  }
  return call("saveSlice", patch);
}

export function update(...slices: Array<SliceKey | "core">) {
  view();
  if (slices.length === 0) {
    unknownMutation = true;
  } else {
    for (const sl of slices) {
      if (sl === "core") dirtyCore = true;
      else dirtySlices.add(sl);
    }
  }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 180);
}

export function set(obj, key, val) {
  obj[key] = val;
  if (obj === s) {
    if (SLICE_SET.has(key)) update(key as SliceKey);
    else update("core");
    return;
  }
  if (
    obj === s.tts ||
    obj === s.opt ||
    obj === s.train ||
    obj === s.media ||
    obj === s.slice ||
    obj === s.asr ||
    obj === s.lexiconOpt ||
    obj === u.filters
  ) {
    update("core");
    return;
  }
  update();
}

export function saveDatasetProject() {
  if (!s.train.exp.trim()) {
    toast("请填写当前实验名称");
    return false;
  }
  s.projects = [
    clone({ train: s.train, rows: s.rows }),
    ...s.projects.filter((p) => p.train.exp !== s.train.exp),
  ];
  update("projects", "core", "rows");
  return true;
}

function resetDatasetSelection() {
  Object.assign(u, {
    cursor: 0,
    checks: [],
    query: "",
    filter: "",
    limit: 80,
    selectedRunId: "",
    loss: [],
  });
  // 校对标注和数据集制作共用当前实验的标注。
  delete u.recentPages[7];
  delete u.recentPages[8];
}

function loadDatasetProject(project, exp = "") {
  s.train = clone({ ...training, exp, ...project?.train });
  s.rows = clone(project?.rows || []);
}

export function switchDatasetProject(project?) {
  if (u.busy) return toast("请等待当前任务结束");
  if ((s.train.exp.trim() || s.rows.length) && !saveDatasetProject()) return;
  loadDatasetProject(project, "实验-" + Date.now().toString().slice(-6));
  resetDatasetSelection();
  modal("");
  update("core", "rows");
}

export async function deleteDatasetProject(name: string) {
  const current = s.train.exp === name;
  if (current && u.busy) throw Error("请等待当前任务结束再删除当前实验");
  const previous = { projects: s.projects, train: s.train, rows: s.rows };
  // The working dataset may have an older saved copy under the same name.
  s.projects = s.projects.filter((p) => p.train.exp !== name);
  if (current) {
    loadDatasetProject(s.projects[0]);
    update("projects", "core", "rows");
  } else update("projects");
  try {
    await save();
  } catch (e) {
    Object.assign(s, previous);
    update("projects", "core", "rows");
    throw e;
  }
  if (current) resetDatasetSelection();
  view();
}

export function saveVoiceoverProject(customName?: string) {
  const id = s.activeProjectId || "default";
  const name = (customName ?? s.projectName ?? "默认工程").trim() || "默认工程";
  s.activeProjectId = id;
  s.projectName = name;
  const entry = {
    id,
    name,
    draft: s.draft || "",
    tts: clone(s.tts),
    queue: clone(s.queue || []),
    batchText: s.batchText || "",
    updatedAt: Date.now(),
  };
  s.voiceoverProjects = [
    entry,
    ...(s.voiceoverProjects || []).filter((x) => x.id !== id),
  ];
  update("core", "voiceoverProjects");
  return entry;
}

export function createVoiceoverProject(name?: string) {
  saveVoiceoverProject();
  const id = uid();
  const nextName =
    (name || "").trim() || "配音工程-" + Date.now().toString().slice(-4);
  s.activeProjectId = id;
  s.projectName = nextName;
  s.draft = "";
  s.queue = [];
  s.batchText = "";
  u.qIndex = 0;
  u.checks = [];
  saveVoiceoverProject(nextName);
  update("core", "queue", "voiceoverProjects");
}

export function switchVoiceoverProject(id: string) {
  if (id === s.activeProjectId) return;
  saveVoiceoverProject();
  const target = (s.voiceoverProjects || []).find((x) => x.id === id);
  if (!target) return;
  s.activeProjectId = target.id;
  s.projectName = target.name || "未命名工程";
  s.draft = target.draft || "";
  if (target.tts) s.tts = { ...clone(initial), ...clone(target.tts) };
  s.queue = clone(target.queue || []);
  s.batchText = target.batchText || "";
  u.qIndex = 0;
  u.checks = [];
  update("core", "queue", "voiceoverProjects");
}

export function deleteVoiceoverProject(id: string) {
  s.voiceoverProjects = (s.voiceoverProjects || []).filter((x) => x.id !== id);
  if (s.activeProjectId === id) {
    const fallback = s.voiceoverProjects[0];
    if (fallback) {
      s.activeProjectId = fallback.id;
      s.projectName = fallback.name;
      s.draft = fallback.draft || "";
      s.tts = { ...clone(initial), ...clone(fallback.tts || {}) };
      s.queue = clone(fallback.queue || []);
      s.batchText = fallback.batchText || "";
    } else {
      s.activeProjectId = "default";
      s.projectName = "默认工程";
    }
  }
  update("core", "queue", "voiceoverProjects");
}

export async function exportVoiceoverProject() {
  const entry = saveVoiceoverProject();
  const payload = {
    format: "studio-project-1",
    version: "1.3.0",
    exportedAt: Date.now(),
    project: entry,
  };
  const saved = await call("saveText", {
    text: JSON.stringify(payload, null, 2),
    ext: "json",
  });
  if (saved) toast("已导出配音工程");
}

export async function importVoiceoverProject(filePath?: string) {
  const f = filePath || (await pick("text"));
  if (!f) return;
  const raw = JSON.parse(await call("read", f));
  if (raw?.format !== "studio-project-1" || !raw.project) {
    throw Error("请选择声屿导出的配音工程文件");
  }
  saveVoiceoverProject();
  const p = raw.project;
  const id = uid();
  s.activeProjectId = id;
  s.projectName = (p.name || "导入工程") + "";
  s.draft = typeof p.draft === "string" ? p.draft : "";
  s.tts = { ...clone(initial), ...(p.tts || {}) };
  s.queue = Array.isArray(p.queue)
    ? p.queue.map((r) => ({
        ...r,
        id: r.id || uid(),
        params: { ...clone(s.tts), ...(r.params || {}) },
        status: r.result ? r.status || "完成" : "等待",
      }))
    : [];
  s.batchText = typeof p.batchText === "string" ? p.batchText : "";
  u.qIndex = 0;
  u.checks = [];
  saveVoiceoverProject(s.projectName);
  update("core", "queue", "voiceoverProjects");
  toast("已导入工程：" + s.projectName);
}
export function toast(t, undo = null) {
  u.undoAction = undo;
  u.notice = t;
  view();
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(
    () => {
      u.notice = "";
      view();
      u.undoAction = null;
    },
    undo ? 5000 : 2550,
  );
}
export function error(e) {
  const details = String(e?.message || e).replace(
    /^Error invoking remote method 'studio': (Error: )?/,
    "",
  );
  u.detail = details;
  u.err = /out of memory|显存不足/i.test(details)
    ? "显存不足，请降低批大小或释放其他模型"
    : /ENOENT|not found|不存在/i.test(details)
      ? "文件或模型未找到，请检查保存位置"
      : /ECONNREFUSED|fetch failed|connection refused/i.test(details)
        ? "引擎未连接，请到服务设置重新连接"
        : details.length < 90 &&
            /[\u4e00-\u9fa5]/.test(details) &&
            !details.includes("\n")
          ? details
          : "任务未能完成，请检查素材与模型配置";
  view();
}
export function page(n) {
  if (n === s.page && !u.modal) return;
  document.dispatchEvent(new Event("studio-leave"));
  u.recentPages[s.page] = {
    cursor: u.cursor,
    query: u.query,
    checks: u.checks,
    limit: u.limit,
  };
  Object.assign(
    u,
    { cursor: 0, query: "", checks: [], limit: 80 },
    u.recentPages[n] || {},
  );
  s.page = n;
  u.modal = "";
  u.focus = false;
  u.side = false;
  u.find = false;
  update();
}
export function modal(n, a = {}) {
  const d = document.querySelector<HTMLDialogElement>("dialog[open]");
  if (!n && d && !u.reduced && !u.hidden && !document.hidden && !u.closing) {
    const effect = d.animate(
      [
        { opacity: 1, transform: "scale(1)" },
        { opacity: 0, transform: "translateY(4px) scale(.982)" },
      ],
      { duration: 145, easing: "ease-out", fill: "forwards" },
    );
    u.closing = effect;
    effect.finished
      .catch(() => {})
      .then(() => {
        u.closing = null;
        if (d.isConnected) {
          u.modal = "";
          view();
        }
      });
    return;
  }
  if (!n && u.closing) return;
  Object.assign(u, a, { modal: n });
  view();
}
export function chooseVoice(v, o = s.tts) {
  s.recent = [v.id, ...(s.recent || []).filter((x) => x !== v.id)].slice(0, 8);
  o.voice = v.id;
  o.refLang = "";
  if (
    o.emotion &&
    !(v.emotions || []).some(
      (em: any) => em.label?.toLowerCase() === String(o.emotion).toLowerCase(),
    )
  ) {
    o.emotion = "";
  }
  if (v.model) {
    changeVersion(o, v.model);
    if (!v.text?.trim() && /^v[12]/.test(v.model)) o.free = true;
  }
  update();
}
export function changeVersion(o, v) {
  if (v === "v1") {
    if (/[粤韩]/.test(o.lang)) o.lang = "中文";
    o.refLang = "";
  }
  Object.assign(o, {
    version: v,
    sovits: "",
    gpt: "",
    steps: v === "v5dev" || v === "v3" ? 32 : v === "v5turbo" ? 4 : 8,
    cfg: v === "v5dev" ? 1.3 : 0,
    free: false,
    freeze: false,
    sr: false,
  });
  update();
}
export function parentDirectory(path = "") {
  if (typeof path !== "string") return "";
  const separator = Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/"));
  return path.slice(0, separator + 1);
}
export const choose = (
  type = "audio",
  multi = false,
  defaultPath?: string,
  fallbackPath?: string,
) => call("pick", { type, multi, defaultPath, fallbackPath });
export const pick = async (
  type = "audio",
  defaultPath?: string,
  fallbackPath?: string,
) => (await choose(type, false, defaultPath, fallbackPath))[0];
export async function gpu() {
  if (document.hidden && u.ready) return;
  u.gpu = await call("gpu");
  view();
}
export function extraWeights() {
  return [
    ...new Set(
      [...s.models, ...u.models.filter((m) => m.origin === "微调")].map(
        (x) => x.path,
      ),
    ),
  ];
}
export async function service(action = "probe", token?: string) {
  if (action === "probe" && (u.engineAction || u.service.phase)) return;
  if (action !== "probe") {
    if (u.engineAction || u.service.phase) throw Error("请等待当前操作完成");
    u.engineAction = action;
    u.modelWarning = "";
    view();
  }
  try {
    if (action !== "probe") await save();
    const result = await call("service", {
      action,
      token,
      fast: s.opt.fast,
      extra: action === "start" || action === "restart" ? extraWeights() : [],
    });
    if (action !== "probe" || (!u.engineAction && !u.service.phase))
      u.service = result;
  } finally {
    if (action !== "probe") u.engineAction = "";
    view();
  }
}
export async function task(o, label, fn?, retry?: () => unknown) {
  if (u.busy || u.engineAction || u.service.phase) {
    toast("请等待当前任务结束");
    return;
  }
  u.err = "";
  if (o.op === "tts" && !o.loadOnly && !u.running) {
    u.stage = "prepare";
    clearTimeout(u.stageTimer);
  }
  u.busy = label;
  u.job = o.op;
  u.progressText = "";
  u.busyStart = Date.now();
  u.retry = retry ?? (() => task(o, label, fn));
  u.cancelled = false;
  view();
  try {
    await save();
    if (["format", "train"].includes(o.op) || (o.op === "tts" && o.loadOnly)) {
      u.gpu = await call("gpu");
      if (!u.gpu[0]) throw Error("未检测到 NVIDIA 显卡，请检查显卡驱动后重试");
      if (+u.gpu[2] - +u.gpu[1] < 1000)
        toast("可用显存不足 1 GB，请关注显存占用");
    }
    if (u.cancelled) return;
    const result = await call("run", o);
    if (u.cancelled) return;
    await fn?.(result);
    u.retry = null;
    return result;
  } catch (e) {
    if (!u.cancelled) error(e);
    else toast("已取消");
  } finally {
    if (o.op === "tts" && !o.loadOnly && !u.running) {
      u.stage = u.cancelled ? "cancel" : u.err ? "failure" : "success";
      if (u.stage !== "failure")
        u.stageTimer = setTimeout(() => {
          u.stage = "idle";
          view();
        }, 1400);
    }
    u.busy = "";
    u.progressText = "";
    u.job = "";
    update();
  }
}
export function cancel() {
  if (u.service.phase === "restoring" || u.cancelled) return;
  u.cancelled = true;
  u.abort = true;
  u.paused = false;
  u.progressText = "正在取消";
  call("cancel");
  view();
}
export async function refresh() {
  await save();
  u.models = await call("run", { op: "models" });
  view();
}
export function selectCandidateTake(rec: any, cand: any, row?: any) {
  if (!rec || !cand?.path) return;
  Object.assign(rec, {
    path: cand.path,
    name: cand.name || rec.name,
    duration: cand.duration,
    usedSeed: cand.usedSeed,
    verification: cand.verification,
    timing: cand.timing,
  });
  if (row) row.result = rec;
  update("history", ...(row ? (["queue"] as const) : []));
  void play(rec, true);
}
export const voices = (o = s.tts) => s.voices.find((x) => x.id === o.voice);
export const audio = new Audio();
audio.hidden = true;
document.body.append(audio);
let playingUrl = "",
  context: AudioContext;
export function blob(b, f) {
  const ext = f.split(".").pop().toLowerCase();
  return URL.createObjectURL(
    new Blob([b], {
      type:
        {
          mp3: "audio/mpeg",
          m4a: "audio/mp4",
          png: "image/png",
          jpg: "image/jpeg",
          jpeg: "image/jpeg",
          webp: "image/webp",
        }[ext] || "audio/" + ext,
    }),
  );
}
const pending = new Map();
let meter: Worker;
let jobs = new Map();
function summarize(buffer: AudioBuffer): Promise<any> {
  if (!meter) {
    meter = new Worker("samples.js");
    meter.onmessage = (e) => {
      const { key, ...result } = e.data;
      jobs.get(key)?.resolve(result);
      jobs.delete(key);
    };
    meter.onerror = () => {
      for (const job of jobs.values()) job.reject(Error("波形读取失败"));
      jobs.clear();
      meter.terminate();
      meter = null;
    };
  }
  const key = uid(),
    samples = buffer.getChannelData(0);
  return new Promise((resolve, reject) => {
    jobs.set(key, { resolve, reject });
    meter.postMessage({ samples, key, duration: buffer.duration }, [
      samples.buffer,
    ]);
  });
}
export async function peaks(path, bytes?) {
  if (!path || u.peaks[path]) return u.peaks[path];
  if (pending.has(path)) return pending.get(path);
  let promise = (async () => {
    context ??= new AudioContext();
    const b = bytes || (await call("bytes", path));
    const a = await context.decodeAudioData(
      b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    );
    const result = await summarize(a);
    if (Object.keys(u.peaks).length > 128) {
      const stale = Object.keys(u.peaks).find(
        (k) =>
          k !== u.track?.path &&
          !Array.from(document.querySelectorAll<HTMLElement>(".wave")).some(
            (el) => el.dataset.src === k,
          ),
      );
      if (stale) delete u.peaks[stale];
    }
    if (pending.get(path) === promise) u.peaks[path] = result;
    view();
    return result;
  })();
  pending.set(path, promise);
  try {
    return await promise;
  } finally {
    if (pending.get(path) === promise) pending.delete(path);
  }
}
let seq = 0,
  loadingPath = "",
  endTime = 0;
export const historyIssues = new Map<string, string>();
const isWork = (item) =>
  !!item &&
  (!!item.signature || s.history.some((row) => row.path === item.path));

export function releaseHistoryAudio(paths: Set<string>) {
  for (const path of paths) {
    delete u.peaks[path];
    pending.delete(path);
  }
  if (paths.has(loadingPath)) {
    seq++;
    loadingPath = "";
  }
  if (paths.has(s.last?.path)) s.last = null;
  if (!paths.has(u.track?.path)) return;
  void call("watchPlayback", null);
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  if (playingUrl) URL.revokeObjectURL(playingUrl);
  playingUrl = "";
  endTime = 0;
  cancelAnimationFrame(frame);
  frame = 0;
  u.track = null;
  u.playing = false;
  u.duration = u.progress = 0;
  if (["正在播放", "播放选项"].includes(u.modal)) u.modal = "";
}

export async function checkHistoryFiles(paths: string[], forRemoval = false) {
  const unique = [...new Set(paths)];
  const result = new Map<string, string>();
  if (!unique.length) return result;
  if (forRemoval) await save();
  const states: string[] = await call(
    forRemoval ? "historyRemovalFiles" : "historyFiles",
    unique,
  );
  let changed = false;
  const absent = new Set<string>();
  unique.forEach((file, i) => {
    const state = states[i];
    result.set(file, state);
    const issue =
      state === "missing"
        ? "文件缺失"
        : state === "unavailable"
          ? "文件不可用"
          : "";
    if (issue) absent.add(file);
    if ((historyIssues.get(file) || "") === issue) return;
    changed = true;
    if (issue) historyIssues.set(file, issue);
    else historyIssues.delete(file);
  });
  const wasLoaded = absent.has(u.track?.path) || absent.has(s.last?.path);
  if (absent.size) releaseHistoryAudio(absent);
  if (wasLoaded) update();
  else if (changed) view();
  return result;
}

export async function play(item, autoplay = true, start = 0, end = 0) {
  if (!item?.path) return;
  const id = ++seq;
  loadingPath = item.path;
  audio.pause();
  let b;
  try {
    b = await call("bytes", item.path);
  } catch (e) {
    if (id !== seq) return;
    if (isWork(item)) {
      await checkHistoryFiles([item.path]);
      const issue = historyIssues.get(item.path);
      if (issue) {
        if (autoplay) toast(issue + "，可以重新生成配音");
        return;
      }
    }
    throw e;
  } finally {
    if (id === seq) loadingPath = "";
  }
  if (id !== seq) return;
  historyIssues.delete(item.path);
  void call("watchPlayback", isWork(item) ? item.path : null);
  if (playingUrl) URL.revokeObjectURL(playingUrl);
  playingUrl = blob(b, item.path);
  audio.src = playingUrl;
  audio.volume = u.vol;
  audio.currentTime = start;
  endTime = end;
  u.track = item;
  s.last = item;
  u.progress = start;
  u.duration = item.duration || 0;
  update();
  peaks(item.path, b).catch(() => {});
  if (autoplay) {
    try {
      await audio.play();
    } catch (e) {
      if (u.track === item && seq === id && e.name !== "AbortError") throw e;
    }
  }
}
export async function toggle() {
  const item = u.track;
  if (!item) return;
  if (audio.paused) {
    if (isWork(item)) {
      const id = seq;
      await checkHistoryFiles([item.path]);
      if (id !== seq || u.track !== item || !audio.paused) return;
    }
    endTime = 0;
    audio.play().catch(error);
  } else audio.pause();
}
let frame = 0,
  lastDraw = 0;
export function syncPlayer() {
  const t = audio.currentTime,
    percent = 100 * Math.min(1, t / (u.duration || 1));
  u.progress = t;
  for (const el of document.querySelectorAll<HTMLElement>("[data-progress]")) {
    el.style.setProperty("--progress", percent + "%");
    el.setAttribute("aria-valuenow", t.toFixed(1));
  }
  for (const el of document.querySelectorAll("[data-clock]"))
    if (el.textContent !== sec(t)) el.textContent = sec(t);
}
function draw(t = 0) {
  frame = 0;
  if (document.hidden || u.hidden) return;
  if (endTime && audio.currentTime >= endTime) {
    audio.pause();
    endTime = 0;
  }
  if (!s.opt.lowPower || t - lastDraw > 48) {
    syncPlayer();
    lastDraw = t;
  }
  if (!audio.paused) frame = requestAnimationFrame(draw);
}
export function playbackState() {
  cancelAnimationFrame(frame);
  frame = 0;
  if (!document.hidden && !u.hidden) {
    syncPlayer();
    if (!audio.paused) frame = requestAnimationFrame(draw);
  }
}
document.addEventListener("visibilitychange", playbackState);
audio.onseeked = syncPlayer;
audio.ontimeupdate = () => {
  if (endTime && audio.currentTime >= endTime) {
    audio.pause();
    endTime = 0;
  }
};
export function jump(t) {
  if (!u.track) return;
  endTime = 0;
  audio.currentTime = Math.max(0, Math.min(t, u.duration));
  syncPlayer();
}
audio.onloadedmetadata = () => {
  u.duration = audio.duration;
  view();
};
audio.onpause = audio.onplay = () => {
  u.playing = !audio.paused;
  playbackState();
  view();
};
export async function generate(text = s.draft, o = s.tts, row = null) {
  if (u.busy || (!row && u.running)) return;
  const voice = voices(o);
  if (!text.trim() || !voice) {
    toast("请输入文案并选择音色");
    return;
  }
  if (!u.service.online) {
    toast("请先连接推理服务");
    return;
  }
  if (o.lang === "日文" && likelyChineseForJapanese(text)) {
    toast("文案含有简体中文用字，当前配音语言为日文。请将配音语言改为中文后再生成");
    return;
  }
  const params = clone(o);
  if (params.freeze && text.length > 260) {
    toast("长文分段时不能冻结语义，请关闭复用上次语义");
    return;
  }
  if (marked(text)) {
    params.pauseMode ??= "natural";
    if (params.freeze) {
      toast("请先关闭复用上次语义，再使用节奏标记");
      return;
    }
  }
  const activeLexicon =
    s.lexiconOpt?.enabled !== false
      ? (s.lexicon || []).filter((r) => r?.enabled !== false && r?.from)
      : [];
  const lexOpt = s.lexiconOpt || {};
  const signature = JSON.stringify([
    text,
    params,
    voice,
    u.service.fast,
    activeLexicon,
    lexOpt,
  ]);
  const hit = o.cache && s.history.find((x) => x.signature === signature);
  if (hit) await checkHistoryFiles([hit.path]);
  if (u.busy || (!row && u.running)) return;
  if (hit && !historyIssues.has(hit.path) && s.history.includes(hit)) {
    if (row) {
      row.result = hit;
      row.status = "完成";
    }
    await play(hit, false);
    toast("已复用历史音频");
    u.stage = "idle";
    return hit;
  }
  return task(
    {
      op: "tts",
      ...params,
      text,
      voice: clone(voice),
      lexiconRules: activeLexicon,
      lexiconOpt: clone(lexOpt),
    },
    "生成语音",
    async (r) => {
      const rec = {
        ...r,
        params,
        text,
        voiceName: voice.name,
        name: spoken(text).slice(0, 14),
        date: Date.now(),
        id: uid(),
        signature,
      };
      s.history.unshift(rec);
      if (row) {
        row.result = rec;
        row.status = "完成";
      }
      await save();
      await play(rec, false);
      toast(
        r.timing?.fallback
          ? "已生成 · 无可靠对齐位置的片段已分段合成"
          : "配音已生成",
      );
    },
    !row && o === s.tts ? () => generate() : undefined,
  );
}
export function formatBytes(bytes = 0) {
  const n = Number(bytes) || 0;
  if (n >= 1073741824) return (n / 1073741824).toFixed(2) + " GB";
  if (n >= 1048576) return (n / 1048576).toFixed(1) + " MB";
  if (n >= 1024) return Math.round(n / 1024) + " KB";
  return n + " B";
}

function asrModelKey() {
  return s.asr.asr === "Faster Whisper" ? s.asr.size : s.asr.asr;
}

function normalizeAsrPrecision() {
  const a = s.asr;
  if (
    a.asr === "Faster Whisper" &&
    a.device === "cpu" &&
    a.precision === "float16"
  )
    a.precision = "float32";
}

export function selectAsrDevice(device: string) {
  s.asr.device = device;
  normalizeAsrPrecision();
  update("core");
}

export function selectAsrEngine(engine: string, size = s.asr.size) {
  const a = s.asr;
  if (a.asr !== engine) a.language = engine === "达摩" ? "zh" : "auto";
  a.asr = engine;
  if (engine === "Faster Whisper") a.size = size;
  normalizeAsrPrecision();
  a.asrDir = a[asrModelKey()] || "";
  update("core");
}

export function audioModelSelected(toolKey: string, dir: string) {
  if (!dir || u.audioModels[toolKey] !== dir) return false;
  return toolKey === "FRCRN"
    ? s.media.mode === "FRCRN" && s.opt.frcrnDir === dir
    : asrModelKey() === toolKey && s.asr.asrDir === dir;
}

function bindAudioModel(toolKey: string, targetDir: string) {
  if (toolKey === "FRCRN") {
    s.opt.frcrnDir = targetDir;
    // The denoiser expects the parent. Keep the separator in drive roots (D:\).
    s.media.audioRoot = targetDir.replace(/[^\\/]+$/, "");
    delete s.asr.FRCRN;
    return;
  }
  s.asr[toolKey] = targetDir;
  if (asrModelKey() === toolKey) s.asr.asrDir = targetDir;
  if (toolKey === "large-v3-turbo")
    u.diagnostics = { ...u.diagnostics, alignmentDir: targetDir };
}

function markAudioModelUnavailable(key: string, dir: string) {
  if (u.audioModels[key] !== dir) return;
  delete u.audioModels[key];
  if (key === "FRCRN" || s.asr[key] !== dir) return;
  // Leave manually selected alternatives alone when a download disappears.
  delete s.asr[key];
  if (asrModelKey() === key && s.asr.asrDir === dir) s.asr.asrDir = "";
  if (key === "large-v3-turbo" && u.diagnostics?.alignmentDir === dir)
    u.diagnostics.alignmentDir = "";
}

function bindAudioModels(models: Record<string, string>) {
  for (const key of Object.keys(u.audioModels)) {
    if (!models[key]) markAudioModelUnavailable(key, u.audioModels[key]);
  }
  u.audioModels = models;
  for (const [key, path] of Object.entries(models)) bindAudioModel(key, path);
}

export async function refreshAudioModels() {
  bindAudioModels(await call("audioModels"));
  update("core");
}

export async function selectAudioModel(toolKey: string, dir: string) {
  const preset = u.presets.find((p) => p.toolKey === toolKey);
  if (!preset || !dir) throw Error("请先获取增强音频模型");
  try {
    await call("checkAudioModel", { toolKey, dir });
  } catch (e) {
    markAudioModelUnavailable(toolKey, dir);
    update("core");
    throw e;
  }
  u.audioModels[toolKey] = dir;
  bindAudioModel(toolKey, dir);
  if (toolKey === "FRCRN") set(s.media, "mode", "FRCRN");
  else if (toolKey === "large-v3-turbo")
    selectAsrEngine("Faster Whisper", toolKey);
  else selectAsrEngine(toolKey);
  await save();
  u.err = "";
  const tool = toolKey === "FRCRN" ? "音频处理" : "语音识别";
  toast(`已选用 ${preset.title}，可前往「${tool}」使用`);
}

export function applyDownloadCompletion(summary: any) {
  if (!summary) return;
  if (summary.kind === "audioTool" && summary.toolKey && summary.targetDir) {
    const { toolKey, targetDir, title } = summary;
    u.audioModels[toolKey] = targetDir;
    bindAudioModel(toolKey, targetDir);
    update("core");
    const usage = audioModelSelected(toolKey, targetDir)
      ? "已选用"
      : "可在模型管理中选用";
    toast(`${title || toolKey} 下载完成，${usage}`);
    return;
  }

  if (Array.isArray(summary.weights) && summary.weights.length > 0) {
    const existingPaths = new Set((s.models || []).map((x: any) => x.path));
    for (const w of summary.weights) {
      if (!existingPaths.has(w.path)) {
        s.models.unshift(w);
        existingPaths.add(w.path);
      }
    }
    u.model = summary.weights[0];
    update("core");
    toast(
      `已下载并登记 ${summary.weights.length} 个权重` +
        (summary.characterPack?.refs?.length ? "（含参考音频，可一键建音色）" : ""),
    );
  } else if (summary.characterPack?.refs?.length) {
    toast(`已解包角色参考音频：${summary.title}`);
  }
}

export function audioDownloadDir() {
  return s.opt.audioDownloadDir || s.opt.downloadDir || u.defaultDownloadDir;
}

export function audioPreset(input: string) {
  return u.presets.find((p) => [p.id, p.repo, p.url].includes(input.trim()));
}

function downloadDirFor(input: string) {
  return audioPreset(input)
    ? audioDownloadDir()
    : s.opt.downloadDir || u.defaultDownloadDir;
}

export async function chooseDownloadDir(forDialog = false) {
  const picked = await pick(
    "folder",
    forDialog ? u.dlDir : audioDownloadDir(),
    s.opt.downloadDir || u.defaultDownloadDir,
  );
  if (!picked) return;
  const disk = await call("downloadDisk", picked);
  if (forDialog) {
    u.dlDir = disk.dir;
    u.dlPicked = true;
    u.dlDisk = disk;
    view();
  } else {
    set(s.opt, "audioDownloadDir", disk.dir);
  }
}

let manifestRequest = 0;
export function editDownloadUrl(input: string) {
  manifestRequest++;
  u.dlUrl = input;
  u.dlError = "";
  u.dlManifest = null;
  u.dlInspecting = false;
  if (!u.dlPicked) u.dlDir = downloadDirFor(input);
  view();
}

export async function inspectDownloadUrl() {
  const rawUrl = u.dlUrl.trim();
  if (!rawUrl || u.dlInspecting) return;
  const request = ++manifestRequest;
  u.dlInspecting = true;
  u.dlError = "";
  u.dlManifest = null;
  view();
  try {
    const targetDir = u.dlDir;
    const manifest = await call("downloadInspect", {
      url: rawUrl,
      targetDir,
      hfMirror: !!s.opt.hfMirror,
      hfMirrorUrl: s.opt.hfMirrorUrl || "https://hf-mirror.com",
      proxy: s.opt.downloadProxy || "",
      token: u.dlToken || "",
    });
    if (request !== manifestRequest) return;
    u.dlManifest = manifest;
    if (manifest.disk && u.dlDir === targetDir)
      u.dlDisk = { dir: targetDir, ...manifest.disk };
  } catch (e: any) {
    if (request !== manifestRequest) return;
    u.dlError = String(e?.message || e).replace(
      /^Error invoking remote method 'studio': (Error: )?/,
      "",
    );
  } finally {
    if (request === manifestRequest) {
      u.dlInspecting = false;
      view();
    }
  }
}

export function openModelDownloader(presetUrlOrId = "") {
  manifestRequest++;
  const dir = downloadDirFor(presetUrlOrId);
  if (s.page !== 10) page(10);
  modal("下载模型", {
    dlUrl: presetUrlOrId,
    dlDir: dir,
    dlPicked: false,
    dlDisk: null,
    dlRememberDir: true,
    dlManifest: null,
    dlError: "",
    dlInspecting: false,
  });
  if (presetUrlOrId) void inspectDownloadUrl();
  else if (dir)
    call("downloadDisk", dir)
      .then((disk) => {
        if (dir === u.dlDir) {
          u.dlDisk = disk;
          view();
        }
      })
      .catch(error);
}

export async function startModelDownload() {
  const { dlManifest: manifest, dlDir: targetDir, dlRememberDir, dlPicked } = u;
  const job = await call("downloadStart", {
    title: manifest.title,
    targetDir,
    subfolderName: manifest.subfolderName || "",
    files: manifest.files.filter((f) => f.selected),
    presetId: manifest.presetId || "",
    toolKey: manifest.toolKey || "",
    autoUnpack: true,
    token: u.dlToken || "",
    proxy: s.opt.downloadProxy || "",
  });
  // Only commit a chosen destination after the host accepts the job.
  if (dlRememberDir && dlPicked) {
    set(s.opt, manifest.presetId ? "audioDownloadDir" : "downloadDir", targetDir);
  }
  modal("");
  toast("已加入下载队列 · " + job.targetDir);
}

export async function dismissDownload(job) {
  const completed = job.status === "completed";
  const remaining = await call("downloadControl", {
    action: completed ? "remove" : "cancel",
    id: job.id,
  });
  if (remaining.some((item) => item.id === job.id))
    throw Error("下载记录移除失败，请重试");
  // Preserve progress and new jobs that arrived while the request was in flight.
  u.downloads = u.downloads.filter((item) => item.id !== job.id);
  toast(completed ? "已移除下载记录" : "已取消下载并移除记录");
}

export async function importLocalCharacterPack(zipPath?: string) {
  const f = zipPath || (await pick("pack"));
  if (!f) return;
  if (!/\.zip$/i.test(f)) {
    modal("导入权重", { importPath: f, modelV: "v2" });
    return;
  }
  try {
    const targetDir = s.opt.downloadDir || u.defaultDownloadDir || "";
    const summary = await call("importLocalPack", { path: f, targetDir });
    applyDownloadCompletion(summary);
    if (summary?.characterPack?.refs?.length) {
      await createVoiceFromCharacterPack(summary.characterPack);
    }
  } catch (e) {
    error(e);
  }
}

export async function createVoiceFromCharacterPack(pack: any) {
  if (!pack?.refs?.length) return toast("包内未找到可用的参考音频");
  const primary =
    pack.refs.find((r: any) => r.isDefault) || pack.refs[0];
  const rest = pack.refs.filter((r: any) => r !== primary);
  const newVoice: any = {
    id: uid(),
    name: pack.suggestedName || "新角色",
    path: primary.path,
    duration: primary.duration || 5,
    text: primary.text || "",
    lang: "中文",
    category: "下载角色",
    tags: pack.version ? title(pack.version) : "",
    memo: "",
    model: pack.version || "",
    extra: [],
    emotions: rest.map((r: any, idx: number) => ({
      id: uid(),
      label: r.label || `情绪${idx + 1}`,
      path: r.path,
      text: r.text || primary.text || "",
      lang: "中文",
    })),
    fav: true,
  };
  s.voices = [newVoice, ...(s.voices || [])];
  chooseVoice(newVoice, s.tts);
  if (pack.version) s.tts.version = pack.version;
  if (pack.sovits) s.tts.sovits = pack.sovits;
  if (pack.gpt) s.tts.gpt = pack.gpt;
  update("core", "voices");
  toast(`已创建角色音色「${newVoice.name}」` + (newVoice.emotions.length ? `（含 ${newVoice.emotions.length} 个情绪槽位）` : ""));
}

export const exportBox = (items, merge = false) => {
  if (items.length)
    modal("导出音频", {
      exports: items,
      ex: {
        ...expDefaults,
        fmt: s.opt.fmt,
        output: s.lastExport || s.opt.output || "",
        pattern:
          items.length === 1
            ? fileName(items[0].name).replace(/\.(wav|mp3|flac)$/i, "")
            : "{n}_{name}",
        merge,
      },
    });
};
export async function init() {
  const b = await call("boot");
  const defaults = s.opt;
  const lexDefaults = s.lexiconOpt;
  Object.assign(s, b.s);
  let voiceLanguageChanged = false;
  for (const voice of s.voices || []) {
    const corrected = normalizeReferenceLanguage(
      voice.text || "",
      voice.lang || "",
      voice.langManual,
    );
    if (corrected && corrected !== voice.lang) {
      voice.lang = corrected;
      voiceLanguageChanged = true;
    }
  }
  if (voiceLanguageChanged) update("voices");
  s.opt = { ...defaults, ...s.opt };
  // Older output controls stored the directory under the missing key "undefined".
  for (const o of [s.media, s.slice]) {
    if (typeof o?.undefined === "string") {
      o.output ||= o.undefined;
      delete o.undefined;
    }
  }
  s.lexiconOpt = { ...lexDefaults, ...(s.lexiconOpt || {}) };
  s.voiceoverProjects ??= [];
  s.lexicon ??= [];
  s.trainingRuns ??= [];
  s.projectName ||= "默认工程";
  s.activeProjectId ||= "default";
  u.service = b.service;
  u.localApiToken = b.localApiToken || "";
  u.diagnostics = b.diagnostics || {};
  u.uvr = b.uvr;
  u.presets = b.presets || [];
  u.downloads = b.downloads || [];
  u.defaultDownloadDir = b.defaultDownloadDir || "";
  if (!s.opt.downloadDir && b.defaultDownloadDir) {
    s.opt.downloadDir = b.defaultDownloadDir;
  }
  bindAudioModels(b.audioModels || {});
  normalizeAsrPrecision();
  if (s.asr.asr !== "达摩" && !s.asr.asrDir)
    s.asr.asrDir = s.asr[asrModelKey()];
  u.limit = 80;
  for (let r of s.queue) if (r.status === "合成中") r.status = "等待";
  syncSliceBaseline();
  u.ready = true;
  u.vol = s.volume ?? 0.8;
  audio.volume = u.vol;
  view();
  window.addEventListener("focus", () => {
    if (isWork(u.track)) void checkHistoryFiles([u.track.path]);
  });
  bridge.on((m) => {
    if (m.checkPlayback) {
      if (u.track?.path === m.checkPlayback)
        void checkHistoryFiles([m.checkPlayback]);
      return;
    }
    if (m.hidden != null) {
      u.hidden = m.hidden;
      // Hidden windows may stop producing frames before the dialog has closed.
      if (u.hidden) u.closing?.finish();
      playbackState();
      document.documentElement.classList.toggle("hidden-window", u.hidden);
      view();
      return;
    }
    if (m.models) u.models = m.models;
    if (m.downloads) u.downloads = m.downloads;
    if (m.downloadCompleted) applyDownloadCompletion(m.downloadCompleted);
    if (m.modelWarning) u.modelWarning = m.modelWarning;
    if (m.service) {
      u.service = m.service;
      if (u.job === "train" && m.service.phase) {
        u.progressText =
          {
            checking: "检查训练数据和推理服务",
            releasing: "正在释放推理显存",
            training: "正在训练",
            restoring: "正在恢复推理服务",
          }[m.service.phase] || u.progressText;
      }
    }
    if (m.progress) {
      u.progressText = m.progress;
      if (u.job === "tts" && !u.running)
        u.stage = m.progress.includes("加载") ? "load" : "generate";
      if (u.active) {
        const r = s.queue.find((x) => x.id === u.active);
        if (r) r.status = m.progress;
      }
    }
    if (m.line) {
      if (!["train", "format"].includes(u.job)) return;
      u.logs.push(m.line);
      if (u.logs.length > 150) u.logs.shift();
      const match = m.line.match(/Epoch (\d+) Step (\d+) Loss ([-.\d]+)/);
      if (match) {
        u.progressText = m.line;
        u.loss.push(+match[3]);
      }
      const ep = m.line.match(/Train Epoch: (\d+)/);
      if (ep) u.epoch = ep[1];
      const metric = m.line.match(/INFO:.*?:\[([\d.e+, -]+)\]/);
      if (metric) {
        const values = metric[1].split(",").map(Number);
        u.loss.push(values[0]);
        u.progressText =
          "Epoch " +
          u.epoch +
          " · Step " +
          values.at(-2) +
          " · Loss " +
          values[0].toFixed(4);
      }
    }
    if (!u.hidden) view();
  });

  if (s.last)
    play(s.last, false).catch(() => {
      s.last = null;
    });
  refresh().catch(error);
  gpu();
  call("zoom", s.opt.zoom);
  await service();
  if (
    !b.keepOffline &&
    !u.service.online &&
    s.opt.auto &&
    !u.service.error &&
    !u.service.pending
  )
    await service("start");
}
window.addEventListener("unhandledrejection", (e) => {
  e.preventDefault();
  error(e.reason);
});
window.addEventListener("beforeunload", () => save());
