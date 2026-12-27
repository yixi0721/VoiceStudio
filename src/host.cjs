const { app, dialog, shell } = require("electron"),
  fs = require("node:fs"),
  p = require("node:path"),
  { spawn, execFile } = require("node:child_process"),
  { openStorage } = require("./storage.cjs"),
  { createLocalApiController } = require("./local-api.cjs"),
  { unpackSafeZip } = require("./zip-safe.cjs"),
  {
    PRESET_AUDIO_MODELS,
    inspectManifest,
    getDiskSpace,
    createDownloadManager,
    quickClassifyWeight,
    parseReferenceAudioHints,
  } = require("./downloader.cjs");
const { randomUUID, randomBytes, createHash } = require("crypto");
const root = p.dirname(process.execPath),
  loc = p.join(root, "location.json");
function read(f, d) {
  try {
    return JSON.parse(fs.readFileSync(f, "utf8"));
  } catch {
    return d;
  }
}
const data = read(loc, {}).data || p.join(root, "Data");
for (const name of [
  "Config",
  "Database",
  "Backups",
  "Voices",
  "Covers",
  "Cache",
  "Training",
  "Datasets",
  "Models",
  "Outputs",
  "Logs",
])
  fs.mkdirSync(p.join(data, name), { recursive: true });
fs.mkdirSync(p.join(data, "Models", "Downloads"), { recursive: true });
const logPath = p.join(data, "Logs", "studio.log");
function log(s) {
  fs.appendFileSync(logPath, s + "\n");
}
function assert(b, m) {
  if (!b) throw Error(m);
}
const storage = openStorage(p.join(data, "Database", "studio.db"));
const get = (k, d) => storage.get(k, d);
const put = (k, v) => storage.put(k, v);
const options = () => get("coreState", null)?.opt || get("state", {})?.opt || {};

function candidateEngineRoots() {
  const opt = options();
  const parent = p.dirname(root);
  const list = [
    opt.engine,
    process.env.STUDIO_ENGINE,
    p.join(parent, "GPT-SoVITS-V"),
    p.join(parent, "GPT-SoVITS-V5"),
    p.join(parent, "GPT-SoVITS"),
  ];
  for (const drive of ["D:", "E:", "C:", "F:"]) {
    list.push(
      p.join(drive + "\\", "Audio", "GPT-SoVITS-V"),
      p.join(drive + "\\", "Audio", "GPT-SoVITS-V5"),
      p.join(drive + "\\", "AI-Tools", "GPT-SoVITS-V5"),
      p.join(drive + "\\", "GPT-SoVITS-V5"),
      p.join(drive + "\\", "GPT-SoVITS"),
    );
  }
  return list.filter(Boolean);
}

function resolveEngineDir(d) {
  if (!d) return "";
  if (fs.existsSync(p.join(d, "runtime", "python.exe"))) return d;
  if (fs.existsSync(d)) {
    try {
      const sub = fs
        .readdirSync(d)
        .find((x) => fs.existsSync(p.join(d, x, "runtime", "python.exe")));
      if (sub) return p.join(d, sub);
    } catch {}
  }
  return "";
}

function engine() {
  for (const cand of candidateEngineRoots()) {
    const found = resolveEngineDir(cand);
    if (found) return found;
  }
  return options().engine || p.join("E:\\AI-Tools", "GPT-SoVITS-V5");
}

function ffmpegSearchDirs(engineDir) {
  const opt = options();
  const parent = p.dirname(root);
  const candidates = [
    opt.ffmpeg,
    process.env.STUDIO_FFMPEG,
    p.join(root, "ffmpeg"),
    p.join(root, "ffmpeg", "bin"),
    p.join(parent, "ffmpeg"),
    p.join(parent, "ffmpeg", "bin"),
    "D:\\Audio\\ffmpeg",
    "D:\\Audio\\ffmpeg\\bin",
    engineDir,
    engineDir && p.join(engineDir, "ffmpeg"),
    engineDir && p.join(engineDir, "ffmpeg", "bin"),
    engineDir && p.join(engineDir, "runtime"),
    engineDir && p.join(engineDir, "runtime", "Library", "bin"),
    "E:\\Codex\\Tools\\apps\\ffmpeg\\9.0.2\\bin",
  ].filter(Boolean);
  return candidates.filter((dir) => {
    try {
      return fs.existsSync(p.join(dir, "ffmpeg.exe"));
    } catch {
      return false;
    }
  });
}

function resolveFfmpegDir(extraDirs = []) {
  if (extraDirs.length > 0) return extraDirs[0];
  const pathDirs = (process.env.PATH || "").split(";").filter(Boolean);
  return pathDirs.find((dir) => {
    try {
      return fs.existsSync(p.join(dir, "ffmpeg.exe"));
    } catch {
      return false;
    }
  }) || "";
}

function workerEnv(dir, py) {
  const ffDirs = ffmpegSearchDirs(dir);
  const env = {
    ...process.env,
    STUDIO_DATA: data,
    PYTHONUTF8: "1",
    PYTHONDONTWRITEBYTECODE: "1",
    PATH: [...ffDirs, p.dirname(py), process.env.PATH].filter(Boolean).join(";"),
  };
  delete env.PYTHONPATH;
  delete env.PYTHONHOME;
  return env;
}

function attachStudioStreams(proc, cb) {
  for (const stream of [proc.stdout, proc.stderr].filter(Boolean)) {
    let partial = "";
    stream.setEncoding("utf8");
    stream.on("data", (s) => {
      let lines = (partial + s).split(/[\n\r]/);
      partial = lines.pop();
      for (const line of lines.filter(Boolean)) {
        if (line.startsWith("@studio ")) {
          try {
            cb?.(JSON.parse(line.slice(8)));
          } catch (err) {
            log(String(err));
          }
        } else {
          log(line);
          cb?.({ line: line.slice(-600) });
        }
      }
    });
  }
  proc.on("error", (err) => log(String(err)));
}

function launch(file, args, info, cb) {
  const dir = engine(),
    py = p.join(dir, "runtime", "python.exe");
  assert(fs.existsSync(py), "未找到 GPT-SoVITS 运行环境，请检查安装目录");
  const env = workerEnv(dir, py);
  const fd = file === "service" ? fs.openSync(logPath, "a") : null;
  const proc = spawn(
    py,
    [
      "-I",
      "-B",
      "-X",
      "utf8",
      "-u",
      p.join(root, "Backend", file + ".py"),
      ...args,
    ],
    {
      cwd: dir,
      env,
      windowsHide: true,
      stdio: fd === null ? "pipe" : ["pipe", fd, fd],
    },
  );
  if (fd !== null) fs.closeSync(fd);
  proc.stdin.on("error", () => {});
  if (info !== undefined) proc.stdin.end(JSON.stringify(info));
  attachStudioStreams(proc, cb);
  return proc;
}

let daemon = null;
const DAEMON_OPS = new Set([
  "ping",
  "cuePreview",
  "lexiconPreview",
  "splitText",
  "info",
  "preview",
  "models",
  "inspect",
  "tts",
  "qualityCheck",
]);

async function stopDaemon() {
  const cur = daemon;
  daemon = null;
  if (!cur) return;
  for (const [, entry] of cur.pending) {
    entry.onClose();
  }
  cur.pending.clear();
  try {
    cur.proc.stdin.end();
  } catch {}
  await kill(cur.proc);
}

function ensureDaemon() {
  const dir = engine(),
    py = p.join(dir, "runtime", "python.exe");
  assert(fs.existsSync(py), "未找到 GPT-SoVITS 运行环境，请检查安装目录");
  if (
    daemon &&
    daemon.dir === dir &&
    daemon.proc.exitCode === null &&
    !daemon.proc.killed
  ) {
    return daemon;
  }
  if (daemon) {
    void stopDaemon();
  }
  const pending = new Map();
  const proc = spawn(
    py,
    [
      "-I",
      "-B",
      "-X",
      "utf8",
      "-u",
      p.join(root, "Backend", "worker.py"),
      "--daemon",
    ],
    {
      cwd: dir,
      env: workerEnv(dir, py),
      windowsHide: true,
      stdio: "pipe",
    },
  );
  proc.stdin.on("error", () => {});
  attachStudioStreams(proc, (msg) => {
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id).onMessage(msg);
      return;
    }
    if (pending.size === 1) {
      const only = pending.values().next().value;
      only.onMessage(msg);
    }
  });
  const stateObj = { dir, proc, pending, seq: 0 };
  proc.on("close", () => {
    if (daemon === stateObj) daemon = null;
    for (const [, entry] of pending) entry.onClose();
    pending.clear();
  });
  daemon = stateObj;
  return stateObj;
}

function resolveAlignmentDir() {
  const core = get("coreState", null) || get("state", {}) || {};
  const asr = core.asr || {};
  const candidates = [
    asr["large-v3-turbo"],
    p.join(data, "Models", "Audio", "faster-whisper-large-v3-turbo"),
    asr["large-v3"],
    asr["large-v2"],
    asr["medium"],
    asr["medium.en"],
    asr.asr === "Faster Whisper" ? asr.asrDir : "",
  ];
  for (const cand of candidates) {
    if (
      typeof cand === "string" &&
      /^[a-z]:[\\/]/i.test(cand) &&
      fs.existsSync(p.join(cand, "model.bin"))
    ) {
      return local(cand);
    }
  }
  return "";
}
const port = () =>
  Math.min(65535, Math.max(1024, Number(options().port) || 9872));
const url = () => "http://127.0.0.1:" + port();
const delay = (n) => new Promise((r) => setTimeout(r, n));
const label = (v) => "不训练直接推" + v + "底模！";
function targets(o) {
  return [
    o.sovits || label(o.version),
    o.gpt ||
      label(o.version === "v1" ? "v1" : o.version === "v2" ? "v2" : "v3"),
  ];
}
let ownerKey = "",
  owned,
  starting = false,
  active,
  loaded = [],
  epoch,
  send = () => {},
  fast = false,
  choices = [],
  lastError = "",
  online = false;
const backendType = () => String(options().backendType || "gradio");

function getOrCreateApiToken() {
  let tok = get("localApiToken", "");
  if (typeof tok !== "string" || tok.length < 24) {
    tok = randomBytes(24).toString("hex");
    put("localApiToken", tok);
  }
  return tok;
}

function rotateApiToken() {
  const tok = randomBytes(24).toString("hex");
  put("localApiToken", tok);
  return tok;
}

const localApi = createLocalApiController({
  dataDir: data,
  getToken: getOrCreateApiToken,
  getState: () => get("state", {}) || {},
  getServiceState: () => state(),
  synthesize: (job) => run(job),
  transcode: (job) => run(job),
});

function state() {
  return {
    ...lifecycle.status(),
    owned: !!owned,
    starting,
    online,
    fast,
    backendType: backendType(),
    localApi: localApi.status(),
    url: url(),
    loaded,
    choices,
    error: lastError,
    dir: engine(),
    data,
    logPath,
    task: active?.op,
  };
}
async function probe() {
  const bType = backendType();
  try {
    if (bType === "gsv-api-v2") {
      const r = await fetch(url() + "/openapi.json", {
        signal: AbortSignal.timeout(2200),
        headers: { connection: "close" },
        redirect: "error",
      });
      assert(r.ok, "api_v2 服务未响应");
      const spec = await r.json();
      assert(spec?.paths?.["/tts"], "端口不是 GPT-SoVITS api_v2 服务");
      fast = true;
      online = true;
      lastError = "";
      return state();
    }
    if (bType === "openai-tts") {
      let ok = false;
      for (const ep of ["/v1/models", "/health", "/openapi.json"]) {
        try {
          const r = await fetch(url() + ep, {
            signal: AbortSignal.timeout(2000),
            headers: {
              connection: "close",
              ...(options().externalApiKey
                ? { Authorization: "Bearer " + options().externalApiKey }
                : {}),
            },
            redirect: "error",
          });
          if (r.ok || r.status === 401 || r.status === 404) {
            if (r.ok) {
              ok = true;
              break;
            }
          }
        } catch {}
      }
      if (!ok) {
        // Some minimal local OpenAI TTS wrappers only implement POST /v1/audio/speech (returning 405 on GET)
        const r = await fetch(url() + "/v1/audio/speech", {
          signal: AbortSignal.timeout(2000),
          headers: { connection: "close" },
          redirect: "error",
        });
        assert([200, 400, 405, 422].includes(r.status), "未检测到兼容的本地 TTS 服务");
      }
      fast = true;
      online = true;
      lastError = "";
      return state();
    }
    const r = await fetch(url() + "/config", {
      signal: AbortSignal.timeout(2200),
      headers: { connection: "close" },
      redirect: "error",
    });
    assert(r.ok, "服务不兼容");
    const c = await r.json();
    const api = c.dependencies.find(
      (d) =>
        (d.api_name === "get_tts_wav" &&
          d.inputs.length >= 17 &&
          d.inputs.length <= 23) ||
        (d.api_name === "inference" &&
          d.inputs.length >= 20 &&
          d.inputs.length <= 27),
    );
    assert(
      api && c.dependencies.some((x) => x.api_name === "change_sovits_weights"),
      "端口被其他程序占用",
    );
    fast = api.api_name === "inference";
    const boxes = c.components
      .filter(
        (x) => x.type === "dropdown" && x.props.label?.includes("模型列表"),
      )
      .reverse();
    assert(boxes.length === 2, "服务缺少模型配置");
    if (epoch !== c.app_id || !online) {
      loaded = boxes.map((x) => x.props.value);
      epoch = c.app_id;
    }
    choices = boxes.map((x) => x.props.choices.map((y) => y[1]));
    if (!owned && !starting) {
      const previous = get("service", {});
      if (
        previous.appId === c.app_id &&
        previous.port === port() &&
        previous.key
      ) {
        ownerKey = previous.key;
        owned = { restored: true };
        loaded = previous.loaded || loaded;
      }
    }
    online = true;
    lastError = "";
  } catch (e) {
    if (owned?.restored) owned = null;
    online = false;
    loaded = [];
    lastError =
      e.cause?.code === "ECONNREFUSED"
        ? ""
        : "端口不可用或服务不兼容，请检查设置";
  }
  return state();
}
function kill(proc) {
  if (!proc?.pid || proc.exitCode !== null) return Promise.resolve();
  return new Promise((resolve) =>
    execFile(
      "taskkill.exe",
      ["/PID", String(proc.pid), "/T", "/F"],
      { windowsHide: true },
      () => resolve(),
    ),
  );
}
async function stop() {
  assert(!active, "请先取消当前任务");
  assert(owned || !online, "此服务由外部启动，请使用原版停止脚本");
  const proc = owned;
  owned = null;
  starting = false;
  online = false;
  loaded = [];
  if (proc?.restored) {
    fs.writeFileSync(p.join(data, "Config", ownerKey + ".stop"), "stop");
    for (let i = 0; i < 35; i++) {
      await delay(200);
      try {
        await fetch(url() + "/config", { signal: AbortSignal.timeout(500) });
      } catch {
        break;
      }
    }
  } else if (proc) {
    await kill(proc);
    for (
      let n = 0;
      n < 40 && proc.exitCode === null && proc.signalCode === null;
      n++
    )
      await delay(100);
    if (proc.exitCode === null && proc.signalCode === null) {
      owned = proc;
      await probe();
      throw Error("引擎仍在运行，请检查日志");
    }
  }
  put("service", {});
  return state();
}
async function service(action = "probe", mode = false, extra = []) {
  if (action === "probe" || starting) return probe();
  if (action === "stop") return stop();
  if (action === "restart") await stop();
  if ((await probe()).online) return state();
  assert(!lastError, lastError);
  assert(!active, "其他任务正在运行");
  starting = true;
  lastError = "";
  try {
    ownerKey = randomUUID();
    const proc = (owned = launch(
      "service",
      [String(port()), mode ? "fast" : "normal", ownerKey],
      extra,
    ));
    proc.once("exit", () => {
      if (owned === proc) {
        owned = null;
        online = false;
        loaded = [];
        lastError = "引擎已退出，请查看日志";
        send({ service: state() });
      }
    });
    for (let i = 0; i < 150 && owned === proc; i++) {
      await delay(1000);
      if ((await probe()).online) {
        put("service", { appId: epoch, key: ownerKey, port: port(), loaded });
        break;
      }
    }
    if (!online && owned === proc) {
      await stop();
      lastError = "引擎启动超时，请查看日志";
    }
  } finally {
    starting = false;
    send({ service: state() });
  }
  return state();
}
const audio = [
  "wav",
  "flac",
  "ogg",
  "mp3",
  "aac",
  "m4a",
  "opus",
  "webm",
  "wma",
  "mp4",
];
const types = {
  audio,
  text: ["txt", "csv", "srt", "list", "json", "jsonl"],
  image: ["png", "jpg", "jpeg", "webp"],
  weight: ["pth", "ckpt"],
  pack: ["zip", "pth", "ckpt"],
};
const ext = (f) => p.extname(f).toLowerCase().slice(1);
function local(f) {
  assert(
    typeof f === "string" &&
      /^[a-z]:[\\/]/i.test(f) &&
      !f.includes("\0") &&
      !f.slice(2).includes(":"),
    "请选择本机文件",
  );
  return p.resolve(f);
}
function pickDirectory(...candidates) {
  for (const candidate of candidates) {
    if (typeof candidate !== "string" || !candidate.trim()) continue;
    try {
      const dir = local(candidate);
      if (fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return dir;
    } catch {
      // An old setting may refer to a disconnected drive or an inaccessible folder.
    }
  }
}
const within = (d, f) => {
  let r = p.relative(d, f);
  return r && !r.startsWith("..") && !p.isAbsolute(r);
};
function checkFile(f, list) {
  f = local(f);
  assert(
    list.includes(ext(f)) && fs.statSync(f).isFile(),
    "文件不存在或类型不匹配",
  );
  return f;
}
function audioFile(f) {
  return checkFile(f, audio);
}
// A missing or externally stored file must never block removing its history entry.
const outputs = p.join(data, "Outputs");
// Removing a history row must not invalidate a dataset or a reference voice.
function retainedAudio(state) {
  const retained = new Set();
  const add = (file) => {
    if (typeof file === "string" && file)
      retained.add(p.resolve(file).toLowerCase());
  };
  for (const row of state.rows || []) add(row.path);
  for (const project of state.projects || [])
    for (const row of project.rows || []) add(row.path);
  for (const vp of state.voiceoverProjects || [])
    for (const q of vp.queue || []) if (q.result?.path) add(q.result.path);
  for (const voice of state.voices || []) {
    add(voice.path);
    for (const ref of voice.extra || []) add(ref);
    for (const em of voice.emotions || []) add(em.path);
  }
  return retained;
}

async function historyFileState(file, retained) {
  try {
    const f = local(file);
    if (!audio.includes(ext(f))) return "unavailable";
    const stat = await fs.promises.stat(f);
    if (!stat.isFile()) return "unavailable";
    if (!within(outputs, f)) return "external";
    const real = await fs.promises.realpath(f);
    if (
      !within(await fs.promises.realpath(outputs), real) ||
      (await fs.promises.lstat(f)).isSymbolicLink()
    )
      return "external";
    if (retained?.has(p.resolve(f).toLowerCase())) return "referenced";
    return "internal";
  } catch (err) {
    return ["ENOENT", "ENOTDIR"].includes(err.code) ? "missing" : "unavailable";
  }
}

async function recycleHistory(requests) {
  // Never accept a path alone as authorization to move a file.
  const requested = new Map(requests.map(({ id, path }) => [id, path]));
  const saved = get("state", {});
  const history = saved.history || [];
  const retained = retainedAudio(saved);
  const recorded = new Map(history.map((row) => [row.id, row.path]));
  const shared = new Set(
    history
      .filter((row) => requested.get(row.id) !== row.path)
      .map((row) => row.path?.toLowerCase()),
  );
  const moved = new Set(),
    failed = new Set();
  for (const [id, file] of requested) {
    if (typeof file !== "string") continue;
    const key = file.toLowerCase();
    if (moved.has(key) || failed.has(key)) continue;
    try {
      if (!id || recorded.get(id) !== file || shared.has(key)) {
        failed.add(key);
        continue;
      }
      const state = await historyFileState(file, retained);
      if (state === "missing") continue;
      if (state !== "internal") {
        failed.add(key);
        continue;
      }
      await shell.trashItem(local(file));
      moved.add(key);
    } catch {
      failed.add(key);
    }
  }
  return { moved: moved.size, failed: failed.size };
}

// Only the loaded work needs live invalidation. Other rows refresh on focus.
let playbackWatcher;
function watchPlayback(file) {
  playbackWatcher?.close();
  playbackWatcher = null;
  if (!file) return;
  const recheck = () => send({ checkPlayback: file });
  try {
    const watcher = fs.watch(audioFile(file), { persistent: false }, recheck);
    watcher.once("error", () => {
      watcher.close();
      recheck();
    });
    playbackWatcher = watcher;
  } catch {
    recheck();
  }
}

// The renderer receives an opaque, short-lived ticket, never a PID or command line.
function originalGuard(action, portNumber, identity) {
  return new Promise((resolve, reject) => {
    const dir = engine();
    const args = [
      "-I",
      "-B",
      "-X",
      "utf8",
      p.join(root, "Backend", "engine_guard.py"),
      action,
      String(portNumber),
    ];
    if (identity) args.push(identity);
    execFile(
      p.join(dir, "runtime", "python.exe"),
      args,
      { cwd: dir, windowsHide: true, timeout: 19000, encoding: "utf8" },
      (err, out) => {
        if (err) {
          log("服务核验失败 " + err.message);
          reject(Error("无法核验原版服务，请检查安装路径和运行日志。"));
          return;
        }
        try {
          const result = JSON.parse(out);
          if (result.error) throw Error(result.error);
          resolve(result);
        } catch (e) {
          reject(e);
        }
      },
    );
  });
}

function instance() {
  return { port: port(), engine: engine() };
}
async function inspectEngine() {
  const before = instance();
  const current = await probe();
  send({ service: current });
  assert(!current.starting, "正在启动引擎，请稍候");
  assert(!current.error, current.error);
  const kind = current.online
    ? current.owned
      ? "owned"
      : "original"
    : "offline";
  assert(current.online || !current.owned, "引擎未就绪，请先检查服务状态");
  const identity =
    kind === "original"
      ? (await originalGuard("inspect", before.port)).identity
      : kind === "owned"
        ? ownerKey
        : "";
  assert(
    kind !== "original" || (!current.fast && identity),
    "无法核验原版服务，未停止。",
  );
  assert(
    before.engine === engine() && before.port === port(),
    "设置已变更，请重试",
  );
  return {
    ...before,
    kind,
    id: current.online ? String(epoch) : "",
    identity,
    fast: current.fast,
    loaded: [...current.loaded],
  };
}

function endpointCheck(previous) {
  assert(
    previous.port === port() && previous.engine === engine(),
    "引擎路径或端口已变更，请检查服务设置。",
  );
}
async function releaseEngine(previous) {
  endpointCheck(previous);
  if (previous.kind === "owned") {
    assert(
      owned && ownerKey === previous.identity,
      "声屿引擎已更换，请重新确认",
    );
    await stop();
  } else {
    assert(!owned && previous.kind === "original", "服务归属已变化");
    await originalGuard("release", previous.port, previous.identity);
    online = false;
    loaded = [];
  }
  send({ service: state() });
}

async function ensureStopped(previous) {
  endpointCheck(previous);
  for (let i = 0; i < 20; i++) {
    if (!(await probe()).online && !lastError) {
      send({ service: state() });
      return;
    }
    if (online && String(epoch) !== previous.id) break;
    await delay(220);
  }
  throw Error("原推理端口仍有服务，已取消本次操作。");
}

async function startOriginal(snapshot) {
  await originalGuard("check", snapshot.port);
  endpointCheck(snapshot);
  if ((await probe()).online || lastError)
    throw Error("原端口已被占用，未重复启动");
  const dir = snapshot.engine,
    runtime = p.join(dir, "runtime"),
    temp = p.join(dir, "TEMP");
  const env = {
    ...process.env,
    GSV_OPEN: "0",
    infer_ttswebui: String(snapshot.port),
    PYTHONUTF8: "1",
    PYTHONNOUSERSITE: "1",
    PYTHONDONTWRITEBYTECODE: "1",
    PATH: [runtime, p.join(runtime, "Scripts"), dir, process.env.PATH].join(
      ";",
    ),
  };
  delete env.PYTHONPATH;
  delete env.PYTHONHOME;
  if (fs.existsSync(temp)) env.TMP = env.TEMP = temp;
  const fd = fs.openSync(logPath, "a");
  let proc;
  try {
    proc = spawn(p.join(runtime, "python.exe"), ["-u", "local_tts.py"], {
      cwd: dir,
      env,
      windowsHide: true,
      stdio: ["ignore", fd, fd],
    });
  } finally {
    fs.closeSync(fd);
  }
  let died = false;
  proc.on("error", (e) => {
    died = true;
    log(e.message);
  });
  proc.once("exit", () => {
    died = true;
  });
  proc.unref();
  starting = true;
  try {
    for (let i = 0; i < 150 && !died; i++) {
      await delay(1000);
      if (!(await probe()).online) continue;
      const { identity } = await originalGuard("inspect", snapshot.port);
      assert(
        identity.startsWith(String(proc.pid) + ":"),
        "端口服务已变化，未接管其他进程。",
      );
      return;
    }
    throw Error(died ? "原版服务未能启动，请查看日志" : "原版服务启动超时");
  } catch (e) {
    // Only our just-started, unverified child could have failed here.
    if (!died && proc.pid) await kill(proc);
    throw e;
  } finally {
    starting = false;
    send({ service: state() });
  }
}

let latestTrained = [];
async function refreshWeights() {
  const models = await run({ op: "models" }, true);
  latestTrained = models.filter((m) => m.origin === "微调").map((m) => m.path);
  send({ models });
}
function available(paths) {
  return [
    ...new Set(
      paths
        .filter(
          (f) =>
            typeof f === "string" &&
            types.weight.includes(ext(f)) &&
            fs.existsSync(f) &&
            fs.statSync(f).isFile(),
        )
        .map((f) => checkFile(f, types.weight)),
    ),
  ];
}
async function restoreEngine(previous) {
  endpointCheck(previous);
  const current = await probe();
  assert(!current.error, current.error);
  if (current.online) {
    // A new process may have taken the port. Don't change its weights.
    assert(
      previous.kind === (owned ? "owned" : "original") &&
        previous.fast === fast,
      "已有其他推理服务在线，未接管。",
    );
    if (!owned) await originalGuard("inspect", previous.port);
    return;
  }
  if (previous.kind === "original") {
    await startOriginal(previous);
  } else {
    assert(previous.kind === "owned", "恢复记录无效");
    const paths = (get("state", {}).models || []).map((m) => m.path);
    if (!latestTrained.length)
      await refreshWeights().catch((e) => log(e.message));
    await service(
      "start",
      previous.fast,
      available([...paths, ...latestTrained, ...previous.loaded]),
    );
  }
  assert(
    online && !!owned === (previous.kind === "owned") && fast === previous.fast,
    lastError || "引擎未就绪，请稍后重试",
  );
  const pair = previous.loaded;
  if (
    pair.length === 2 &&
    pair.every(Boolean) &&
    pair.some((x, i) => x !== loaded[i])
  ) {
    if (pair.every((x, i) => choices[i]?.includes(x))) {
      await run(
        {
          op: "tts",
          loadOnly: true,
          version: "v5turbo",
          sovits: pair[0],
          gpt: pair[1],
        },
        true,
      );
    } else {
      log("原权重不可用，保留默认模型");
      send({ modelWarning: "引擎已恢复，原权重不可用，请重新选用模型。" });
    }
  }
  send({ service: state() });
}

let serviceLock = false;
const lifecycle = require("./engine-lifecycle.cjs").lifecycle({
  read: () => get("inferenceRecovery", null),
  write: (value) => put("inferenceRecovery", value),
  busy: () => !!(active || starting || serviceLock),
  changed: () => send({ service: state() }),
  log: (line) => log(new Date().toISOString() + " [显存] " + line),
  inspect: inspectEngine,
  stop: releaseEngine,
  ensureStopped,
  restore: restoreEngine,
  refresh: refreshWeights,
  releaseOnExit: () => options().release !== false,
});
async function handleService(a) {
  if (a.action === "probe") {
    if (lifecycle.locked || starting || serviceLock) return state();
    return probe();
  }
  assert(
    !serviceLock && !active && !starting && !lifecycle.locked,
    "请等待当前任务结束",
  );
  if (a.action === "retryRestore") await lifecycle.retry();
  else if (a.action === "release" || a.action === "restartOriginal") {
    await lifecycle.execute(
      a.action === "release" ? "release" : "restart",
      a.token,
    );
  } else {
    assert(["start", "stop", "restart"].includes(a.action), "未知服务操作");
    serviceLock = true;
    try {
      const extras = a.action === "stop" ? [] : available(a.extra || []);
      await service(a.action, a.fast, extras);
      if (a.action === "stop" || online) lifecycle.clear();
    } finally {
      serviceLock = false;
    }
  }
  return state();
}

async function run(o, internal = false) {
  if (o.op === "train" && !internal) {
    const { ticket, ...job } = o;
    return lifecycle.execute("train", ticket, {
      check: () => run({ ...job, op: "trainCheck" }, true),
      run: () => run(job, true),
    });
  }
  if (o.op === "trainCheck" && !internal)
    throw Error("请通过模型微调页面启动训练");

  const light = [
    "info",
    "preview",
    "models",
    "inspect",
    "splitText",
    "cuePreview",
    "lexiconPreview",
    "qualityCheck",
    "trainCheck",
  ].includes(o.op);
  if (!light)
    assert(
      !active && !starting && (internal || (!serviceLock && !lifecycle.locked)),
      "请等待当前任务结束",
    );
  const opt = options();
  if (o.output) o.output = local(o.output);
  if (o.otherOutput) o.otherOutput = local(o.otherOutput);
  if (o.files) o.files = o.files.map(audioFile);
  if (o.rows) o.rows.forEach((x) => audioFile(x.path));
  for (const key of ["output", "otherOutput", "training", "modelDir"])
    if (o[key]) {
      const f = local(o[key]),
        base = p.join(data, "Cache");
      assert(f !== base && !within(base, f), "不能将正式文件写入临时缓存");
    }
  if (o.op === "inspect") checkFile(o.path, types.weight);
  if (o.op === "train" || o.op === "trainCheck" || o.op === "format") {
    for (let k of ["s1", "s2", "s2d"])
      if (o[k]) checkFile(o[k], k === "s1" ? ["ckpt"] : ["pth"]);
  }
  if (o.asrDir) local(o.asrDir);
  if (
    o.op === "tts" &&
    o.version === "v1" &&
    /[粤韩]/.test((o.refLang || o.voice?.lang || "") + o.lang)
  )
    throw Error("V1 不支持粤语和韩文，请切换音色或模型");
  if (o.op === "train" && online) throw Error("训练前请停止推理服务");
  if (o.op === "tts" && !o.loadOnly && o.voice?.extra?.length)
    o.voice.extra.forEach(audioFile);
  if (o.op === "tts" && o.freeze && !fast && loaded[0] !== targets(o)[0])
    throw Error("变更权重后请先关闭语义复用并合成一次");
  o.modelDir = opt.models || p.join(data, "Models");
  o.training = opt.training || p.join(data, "Training");
  let pair;
  if (o.op === "tts") {
    assert((await probe()).online, "服务未连接，请进入设置重试");
    const bType = o.backendType || backendType();
    o.backendType = bType;
    o.externalModel = opt.externalModel || "tts-1";
    o.externalApiKey = opt.externalApiKey || "";
    pair = targets(o);
    if (bType === "gradio") {
      assert(
        choices.every((c, i) => c.includes(pair[i])),
        "当前服务未注册该权重。请用声屿启动或重启引擎以加载新增模型",
      );
    }
    if (!o.loadOnly) {
      // Pick any configured offline Whisper model for natural pause alignment or ASR verification.
      const whisperDir = resolveAlignmentDir();
      o.alignmentDir =
        o.pauseMode === "natural" && /[【\[]/.test(o.text) ? whisperDir : "";
      o.verifyWhisperDir = whisperDir;
      audioFile(o.voice.path);
      o.voice.extra?.forEach(audioFile);
      o.voice.emotions?.forEach((em) => em?.path && audioFile(em.path));
    }
    o.port = port();
    o.fast = fast;
    o.switchS = bType !== "openai-tts" && pair[0] !== loaded[0];
    o.switchG = bType !== "openai-tts" && pair[1] !== loaded[1];
    o.output = o.output || opt.output || p.join(data, "Outputs");
  }
  if (!light)
    assert(
      !active && (internal || (!serviceLock && !lifecycle.locked)),
      "有任务在运行",
    );
  const job = { op: o.op, cancelled: false, viaDaemon: DAEMON_OPS.has(o.op) };
  if (job.viaDaemon) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let d;
      try {
        d = ensureDaemon();
      } catch (err) {
        reject(err);
        return;
      }
      const reqId = `req-${++d.seq}-${Date.now()}`;
      job.proc = d.proc;
      if (!light) active = job;
      const finish = (ok, val) => {
        if (settled) return;
        settled = true;
        d.pending.delete(reqId);
        if (active === job) active = null;
        if (pair) {
          loaded = !ok || job.cancelled ? ["", ""] : pair;
          if (owned)
            put("service", {
              appId: epoch,
              key: ownerKey,
              port: port(),
              loaded,
            });
          send({ service: state() });
        }
        if (job.cancelled) resolve(null);
        else if (ok) resolve(val);
        else reject(val);
      };
      d.pending.set(reqId, {
        onMessage(msg) {
          if (msg.result !== undefined) finish(true, msg.result);
          else if (msg.error) finish(false, Error(msg.error));
          else if (!light) {
            const { id, ...rest } = msg;
            send(rest);
          }
        },
        onClose() {
          finish(false, Error("任务异常退出，请查看日志"));
        },
      });
      try {
        d.proc.stdin.write(
          JSON.stringify({ id: reqId, payload: o }) + "\n",
          "utf8",
        );
      } catch (err) {
        finish(false, err);
      }
    });
  }
  return new Promise((resolve, reject) => {
    let result, err;
    const proc = (job.proc = launch("worker", [], o, (msg) => {
      if (msg.result !== undefined) result = msg.result;
      else if (msg.error) err = msg.error;
      else if (!light) send(msg);
    }));
    if (!light) active = job;
    proc.on("close", (code) => {
      if (active === job) active = null;
      if (pair) {
        loaded = code || job.cancelled ? ["", ""] : pair;
        if (owned)
          put("service", { appId: epoch, key: ownerKey, port: port(), loaded });
        send({ service: state() });
      }
      if (job.cancelled) resolve(null);
      else if (code || err || result === undefined)
        reject(Error(err || "任务异常退出，请查看日志"));
      else resolve(result);
    });
  });
}
async function cancel() {
  if (!active) return;
  const job = active;
  job.cancelled = true;
  if (job.op === "tts" && fast)
    fetch(url() + "/api/stop", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"data":[]}',
    }).catch(() => {});
  if (job.viaDaemon) await stopDaemon();
  else await kill(job.proc);
}
function size(d) {
  let n = 0;
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    if (f.isSymbolicLink()) continue;
    const x = p.join(d, f.name);
    try {
      n += f.isDirectory() ? size(x) : fs.statSync(x).size;
    } catch {}
  }
  return n;
}
function decode(file) {
  const b = fs.readFileSync(checkFile(file, types.text));
  if (b[0] === 255 && b[1] === 254) return b.toString("utf16le").slice(1);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return new TextDecoder("gb18030").decode(b);
  }
}
function sample() {
  const base = p.dirname(engine()),
    f = p.join(base, "参考音频.wav"),
    t = p.join(base, "参考音频.txt");
  if (!fs.existsSync(f) || !fs.existsSync(t)) return [];
  const path = p.join(data, "Voices", "system.wav");
  if (!fs.existsSync(path)) fs.copyFileSync(f, path);
  return [
    {
      id: "sys",
      name: "慧慧 · 示例",
      path,
      text: decode(t).trim(),
      lang: "中文",
      fav: true,
      category: "示例",
      tags: "系统合成",
    },
  ];
}
function readWavDurationFast(filePath) {
  try {
    const fd = fs.openSync(filePath, "r");
    try {
      const header = Buffer.alloc(64);
      const bytesRead = fs.readSync(fd, header, 0, 64, 0);
      if (
        bytesRead < 44 ||
        header.toString("ascii", 0, 4) !== "RIFF" ||
        header.toString("ascii", 8, 12) !== "WAVE"
      ) {
        return 0;
      }
      let offset = 12;
      let byteRate = 0;
      let dataBytes = 0;
      const statSize = fs.fstatSync(fd).size;
      while (offset + 8 <= bytesRead) {
        const id = header.toString("ascii", offset, offset + 4);
        const chunkSize = header.readUInt32LE(offset + 4);
        if (id === "fmt " && offset + 20 <= bytesRead) {
          byteRate = header.readUInt32LE(offset + 16);
        } else if (id === "data") {
          dataBytes = chunkSize || Math.max(0, statSize - (offset + 8));
          break;
        }
        offset += 8 + chunkSize + (chunkSize % 2);
      }
      if (byteRate > 0 && dataBytes > 0) {
        return dataBytes / byteRate;
      }
    } finally {
      fs.closeSync(fd);
    }
  } catch {}
  return 0;
}

function missingAudioModelFile(targetDir, preset) {
  return [preset.marker, ...preset.supportFiles].find((file) => {
    const stat = fs.statSync(p.join(targetDir, file), { throwIfNoEntry: false });
    return !stat?.isFile() || stat.size === 0;
  });
}

function detectAudioToolFromDir(targetDir, explicitToolKey = "") {
  if (explicitToolKey) {
    const preset = PRESET_AUDIO_MODELS.find((item) => item.toolKey === explicitToolKey);
    assert(preset, "未知的增强音频模型");
    const missing = missingAudioModelFile(targetDir, preset);
    assert(!missing, "缺少模型文件 " + missing + "，请重新获取");
    return { toolKey: explicitToolKey, dir: targetDir };
  }
  const lowerDir = p.basename(targetDir).toLowerCase();
  if (
    fs.existsSync(p.join(targetDir, "pytorch_model.bin")) &&
    (lowerDir.includes("frcrn") ||
      (fs.existsSync(p.join(targetDir, "configuration.json")) &&
        fs
          .readFileSync(p.join(targetDir, "configuration.json"), "utf8")
          .toLowerCase()
          .includes("frcrn")))
  ) {
    return { toolKey: "FRCRN", dir: targetDir };
  }
  if (
    fs.existsSync(p.join(targetDir, "model.bin")) &&
    (fs.existsSync(p.join(targetDir, "config.json")) ||
      fs.existsSync(p.join(targetDir, "tokenizer.json")))
  ) {
    return { toolKey: "large-v3-turbo", dir: targetDir };
  }
  if (fs.existsSync(p.join(targetDir, "model.pt"))) {
    if (lowerDir.includes("nano")) return { toolKey: "Fun-ASR-Nano", dir: targetDir };
    if (lowerDir.includes("sensevoice")) return { toolKey: "SenseVoice", dir: targetDir };
  }
  return null;
}

async function inspectWeightSafe(filePath, fallbackVersion = "v2") {
  const quick = quickClassifyWeight(filePath);
  if (!quick) return null;
  const engDir = engine();
  const hasPy = fs.existsSync(p.join(engDir, "runtime", "python.exe"));
  const guessed = quick.guessedVersion || fallbackVersion || "v2";
  if (hasPy) {
    try {
      const res = await run(
        { op: "inspect", path: filePath, version: guessed },
        true,
      );
      if (res && res.path) {
        return {
          ...res,
          origin: "下载",
          downloadedByStudio: true,
        };
      }
    } catch (e) {
      log("权重深度检查回退: " + (e?.message || e));
    }
  }
  // Pure-Node structural check when Python runtime isn't configured yet
  if (quick.kind === "GPT") {
    const fd = fs.openSync(filePath, "r");
    try {
      const sig = Buffer.alloc(4);
      fs.readSync(fd, sig, 0, 4, 0);
      assert(sig[0] === 0x50 && sig[1] === 0x4b, "不是有效的 PyTorch GPT 权重归档");
    } finally {
      fs.closeSync(fd);
    }
  }
  return {
    path: filePath,
    name: quick.name,
    kind: quick.kind,
    version: guessed,
    size: quick.size,
    origin: "下载",
    downloadedByStudio: true,
  };
}

async function finalizeDownloadedPackage(jobMeta, producedFiles, signal) {
  function publish(summary) {
    // Weight and reference inspection can finish after the user cancels.
    signal?.throwIfAborted();
    storage.recordDownloadedFiles(producedFiles, jobMeta.id || "");
    send({ downloadCompleted: { jobId: jobMeta.id, ...summary } });
    return summary;
  }
  const detectedTool = detectAudioToolFromDir(
    jobMeta.targetDir,
    jobMeta.toolKey || "",
  );
  if (detectedTool) {
    return publish({
      kind: "audioTool",
      title: jobMeta.title,
      toolKey: detectedTool.toolKey,
      targetDir: detectedTool.dir,
      weights: [],
      characterPack: null,
    });
  }

  const pths = producedFiles.filter((f) => ext(f) === "pth" && fs.existsSync(f));
  const ckpts = producedFiles.filter((f) => ext(f) === "ckpt" && fs.existsSync(f));
  const weights = [];

  // 1. Inspect SoVITS (.pth) weights first so paired GPT (.ckpt) inherits authoritative version
  let pairedVersion = "";
  for (const pthFile of pths) {
    signal?.throwIfAborted();
    const info = await inspectWeightSafe(pthFile, "v2");
    if (info) {
      weights.push(info);
      if (!pairedVersion && info.version) pairedVersion = info.version;
    }
  }

  // 2. Inspect GPT (.ckpt) weights, inheriting paired SoVITS version automatically
  for (const ckptFile of ckpts) {
    signal?.throwIfAborted();
    const quick = quickClassifyWeight(ckptFile);
    const inherited = pairedVersion || quick?.guessedVersion || "v2";
    const info = await inspectWeightSafe(ckptFile, inherited);
    if (info) {
      if (pairedVersion) info.version = pairedVersion;
      weights.push(info);
    }
  }

  // 3. Discover reference audios for 1-click character voice & emotion creation
  const audioCandidates = producedFiles.filter(
    (f) =>
      ["wav", "flac", "mp3", "ogg", "m4a"].includes(ext(f)) && fs.existsSync(f),
  );
  const refs = [];
  for (const af of audioCandidates) {
    signal?.throwIfAborted();
    let dur = ext(af) === "wav" ? readWavDurationFast(af) : 0;
    if (!dur) {
      const engDir = engine();
      if (fs.existsSync(p.join(engDir, "runtime", "python.exe"))) {
        try {
          const inf = await run({ op: "info", files: [af] }, true);
          dur = inf?.[0]?.duration || 0;
        } catch {}
      }
    }
    // Keep 2.8-10.5s reference clips (or unknown duration if non-wav offline)
    if (dur === 0 || (dur >= 2.8 && dur <= 10.5)) {
      const hints = parseReferenceAudioHints(af);
      refs.push({
        ...hints,
        duration: dur ? Number(dur.toFixed(2)) : 0,
      });
    }
  }

  let characterPack = null;
  if (refs.length > 0 || weights.length > 0) {
    const bestSovits = weights.find((w) => w.kind === "SoVITS");
    const bestGpt = weights.find((w) => w.kind === "GPT");
    if (refs.length > 0) {
      const cleanName = String(jobMeta.title || "新角色")
        .replace(/\.(zip|pth|ckpt)$/i, "")
        .replace(/[_-]+/g, " ")
        .trim();
      characterPack = {
        suggestedName: cleanName || "下载音色",
        version: pairedVersion || weights[0]?.version || "v5turbo",
        sovits: bestSovits?.path || "",
        gpt: bestGpt?.path || "",
        refs,
      };
    }
  }

  return publish({
    kind: "weights",
    title: jobMeta.title,
    targetDir: jobMeta.targetDir,
    weights,
    characterPack,
    audioTool: null,
  });
}

const downloadManager = createDownloadManager({
  onUpdate: (jobs) => send({ downloads: jobs }),
  onComplete: finalizeDownloadedPackage,
});

function defaultDownloadDir() {
  const opt = options();
  return opt.downloadDir || opt.models || p.join(data, "Models", "Downloads");
}

function downloadRoot(dir) {
  const target = local(dir || defaultDownloadDir());
  const cache = p.join(data, "Cache");
  assert(
    p.relative(cache, target) && !within(cache, target),
    "下载目录不能选在临时缓存目录内",
  );
  return target;
}

function findAudioModels(s) {
  const audioModels = {};
  const downloadDir = defaultDownloadDir();
  const downloadRoots = new Set([
    s.opt?.audioDownloadDir,
    downloadDir,
    p.join(data, "Models", "Downloads"),
  ]);
  for (const preset of PRESET_AUDIO_MODELS) {
    const { toolKey: key, id: name, marker: file } = preset;
    const candidates = [
      key === "FRCRN" && s.opt?.frcrnDir,
      key === "FRCRN" &&
        s.media?.audioRoot &&
        p.join(s.media.audioRoot, name),
      s.asr?.[key],
      p.join(data, "Models", "Audio", name),
    ].filter(Boolean);
    // Recover a completed download even if the UI closed before saving its binding.
    for (const base of downloadRoots) {
      if (!base || typeof base !== "string") continue;
      const dir = p.join(base, name);
      if (storage.isDownloadedFile(p.join(dir, file))) candidates.push(dir);
    }
    for (const dir of candidates) {
      try {
        if (!missingAudioModelFile(local(dir), preset)) {
          audioModels[key] = dir;
          break;
        }
      } catch {}
    }
  }
  return audioModels;
}

function bootstrap() {
  const s = get("state", null) || { voices: sample() };
  const audioModels = findAudioModels(s);
  // Annotate previously downloaded models with downloadedByStudio flag
  if (Array.isArray(s.models)) {
    for (const m of s.models) {
      if (m?.path && storage.isDownloadedFile(m.path)) {
        m.downloadedByStudio = true;
      }
    }
  }
  const engDir = engine();
  const ffmpegDir = resolveFfmpegDir(ffmpegSearchDirs(engDir));
  const bootOpt = s.opt || {};
  if (bootOpt.localApiEnabled) {
    localApi.start(bootOpt.localApiPort || 9882).catch((e) => log(e.message));
  }
  return {
    s,
    service: state(),
    localApiToken: getOrCreateApiToken(),
    audioModels,
    presets: PRESET_AUDIO_MODELS,
    downloads: downloadManager.listJobs(),
    defaultDownloadDir: defaultDownloadDir(),
    diagnostics: {
      hasEngine: fs.existsSync(p.join(engDir, "runtime", "python.exe")),
      hasFfmpeg: !!ffmpegDir,
      ffmpegDir,
      alignmentDir: resolveAlignmentDir(),
    },
    // Used when reopening an idle, manually stopped session after an upgrade.
    keepOffline: process.argv.includes("--keep-inference-offline"),
    uvr: fs.existsSync(p.join(engDir, "tools/uvr5/uvr5_weights"))
      ? fs
          .readdirSync(p.join(engDir, "tools/uvr5/uvr5_weights"))
          .filter((x) => /\.(pth|ckpt)$|^onnx/.test(x))
          .map((x) => x.replace(/\.(pth|ckpt)$/, ""))
      : [],
  };
}
const gpu = () =>
  new Promise((res) =>
    execFile(
      "nvidia-smi",
      [
        "--query-gpu=name,memory.used,memory.total,utilization.gpu",
        "--format=csv,noheader,nounits",
      ],
      { windowsHide: true },
      (_, s) => res(s.trim().split(", ")),
    ),
  );
async function command(op, a, win) {
  switch (op) {
    case "downloadDisk": {
      const target = downloadRoot(a);
      return { dir: target, ...getDiskSpace(target) };
    }
    case "downloadInspect": {
      const target = downloadRoot(a?.targetDir);
      return inspectManifest(a.url, {
        hfMirror: !!a.hfMirror,
        hfMirrorUrl: a.hfMirrorUrl || "",
        proxy: a.proxy || "",
        token: a.token || "",
        targetDir: target,
      });
    }
    case "downloadStart": {
      const target = downloadRoot(a?.targetDir);
      return downloadManager.enqueueJob({
        title: a.title,
        targetDir: target,
        subfolderName: a.subfolderName || "",
        files: a.files || [],
        presetId: a.presetId || "",
        toolKey: a.toolKey || "",
        autoUnpack: a.autoUnpack !== false,
        token: a.token || "",
        proxy: a.proxy || "",
      });
    }
    case "downloadControl": {
      const act = a?.action;
      if (act === "pause") downloadManager.pauseJob(a.id);
      else if (act === "resume") downloadManager.resumeJob(a.id);
      else if (act === "cancel") downloadManager.cancelJob(a.id, true);
      else if (act === "remove") downloadManager.removeFinishedJob(a.id);
      return downloadManager.listJobs();
    }
    case "importLocalPack": {
      const zipFile = checkFile(a.path, ["zip"]);
      const destRoot = a.targetDir ? local(a.targetDir) : defaultDownloadDir();
      const cacheBase = p.join(data, "Cache");
      assert(
        destRoot !== cacheBase && !within(cacheBase, destRoot),
        "目标目录不能位于临时缓存内",
      );
      const packName = p
        .basename(zipFile, ".zip")
        .replace(/[\\/:*?"<>|\x00-\x1f]+/g, "_")
        .trim();
      let unpackDir = p.join(destRoot, packName || "CharacterPack");
      let idx = 1;
      while (fs.existsSync(unpackDir)) {
        idx++;
        unpackDir = p.join(destRoot, `${packName || "CharacterPack"} (${idx})`);
      }
      const { extracted } = unpackSafeZip(zipFile, unpackDir);
      assert(extracted.length > 0, "压缩包内未找到受支持的模型权重或参考音频");
      return finalizeDownloadedPackage(
        {
          id: "local-" + randomUUID(),
          title: packName || p.basename(zipFile),
          targetDir: unpackDir,
        },
        extracted.map((x) => x.path),
      );
    }
    case "localApi": {
      if (a.action === "rotateToken") {
        return { token: rotateApiToken(), status: localApi.status() };
      }
      if (a.enabled) {
        const st = await localApi.start(a.port || 9882);
        return { token: getOrCreateApiToken(), status: st, service: state() };
      }
      const st = await localApi.stop();
      return { token: getOrCreateApiToken(), status: st, service: state() };
    }
    case "boot":
      return bootstrap();
    case "save":
      put("state", a);
      return true;
    case "saveSlice":
      storage.saveSlices(a);
      return true;
    case "status":
      return state();
    case "gpu":
      return gpu();
    case "planRelease":
      return lifecycle.prepare(a.purpose);
    case "service":
      return handleService(a);
    case "run":
      return run(a);
    case "cancel":
      if (lifecycle.restoring) return;
      lifecycle.cancel();
      return cancel();
    case "pick": {
      const folder = a.type === "folder";
      const key = "lastPick-" + a.type;
      // Each field has its own directory. History is only a fallback.
      const defaultPath = pickDirectory(a.defaultPath, a.fallbackPath, get(key));
      const r = await dialog.showOpenDialog(win, {
        ...(defaultPath ? { defaultPath } : {}),
        properties: [
          folder ? "openDirectory" : "openFile",
          ...(a.multi ? ["multiSelections"] : []),
        ],
        filters: folder
          ? []
          : [{ name: "本地文件", extensions: types[a.type] }],
      });
      if (r.filePaths.length)
        put(key, folder ? r.filePaths[0] : p.dirname(r.filePaths[0]));
      return r.filePaths;
    }
    case "files":
      return fs
        .readdirSync(local(a))
        .filter(
          (x) => audio.includes(ext(x)) && fs.statSync(p.join(a, x)).isFile(),
        )
        .map((x) => p.join(a, x));
    case "read":
      return decode(a);
    case "bytes":
      return fs.promises.readFile(checkFile(a, [...audio, ...types.image]));
    case "image": {
      const f = checkFile(a, types.image),
        d = p.join(data, "Covers", randomUUID() + "." + ext(f));
      fs.copyFileSync(f, d);
      return d;
    }
    case "audioModels":
      return findAudioModels(get("coreState", {}) || {});
    case "checkAudioModel": {
      const dir = local(a.dir);
      assert(a.toolKey, "请选择增强音频模型");
      return detectAudioToolFromDir(dir, a.toolKey);
    }
    case "checkAsr": {
      const dir = local(a.dir);
      return (
        fs.existsSync(dir) &&
        fs.readdirSync(dir).some((x) => /\.(pt|bin|safetensors|onnx)$/i.test(x))
      );
    }
    case "record": {
      const f = p.join(data, "Cache", randomUUID() + ".webm");
      fs.writeFileSync(f, Buffer.from(a));
      return f;
    }
    case "open": {
      let f = local(a || data);
      if (fs.existsSync(f) && fs.statSync(f).isDirectory())
        return shell.openPath(f);
      if (f === logPath) return shell.openPath(f);
      if (fs.existsSync(f)) shell.showItemInFolder(f);
      else throw Error("路径尚不存在");
      return;
    }
    case "voiceExport": {
      const payload = {
        ...a,
        format: "studio-voice-1",
        audio: fs.readFileSync(audioFile(a.path), "base64"),
        aux: (a.extra || []).map((x) =>
          fs.readFileSync(audioFile(x), "base64"),
        ),
        emotionsData: (a.emotions || [])
          .filter((em) => em && em.path && em.label)
          .map((em) => ({
            id: em.id,
            label: em.label,
            text: em.text || "",
            lang: em.lang || a.lang || "中文",
            audio: fs.readFileSync(audioFile(em.path), "base64"),
          })),
        coverData: a.cover
          ? fs.readFileSync(checkFile(a.cover, types.image), "base64")
          : "",
      };
      return command(
        "saveText",
        { text: JSON.stringify(payload), ext: "json" },
        win,
      );
    }
    case "voiceImport": {
      const v = JSON.parse(decode(a));
      assert(
        v.format === "studio-voice-1" &&
          typeof v.name === "string" &&
          typeof v.text === "string",
        "请选择声屿导出的音色配置",
      );
      const copy = (raw, format) => {
        assert(["wav", ...types.image].includes(format), "头像类型不支持");
        const dest = p.join(data, "Cache", randomUUID() + "." + format);
        fs.writeFileSync(dest, Buffer.from(raw, "base64"));
        return dest;
      };
      return {
        name: v.name,
        text: v.text,
        category: v.category,
        tags: v.tags,
        memo: v.memo,
        lang: v.lang,
        model: v.model,
        path: copy(v.audio, "wav"),
        extra: (v.aux || []).map((x) => copy(x, "wav")),
        emotions: Array.isArray(v.emotionsData)
          ? v.emotionsData
              .filter((em) => em && em.label && em.audio)
              .map((em) => ({
                id: em.id || randomUUID(),
                label: String(em.label),
                text: String(em.text || ""),
                lang: String(em.lang || v.lang || "中文"),
                path: copy(em.audio, "wav"),
              }))
          : [],
        cover: v.coverData ? copy(v.coverData, ext(v.cover)) : "",
      };
    }
    case "writeSidecarSrt": {
      const targetAudio = audioFile(a.audioPath);
      assert(typeof a.text === "string" && a.text.trim(), "字幕内容为空");
      const dir = p.dirname(targetAudio);
      const base = p.basename(targetAudio, p.extname(targetAudio));
      let srtPath = p.join(dir, base + ".srt");
      let n = 1;
      while (fs.existsSync(srtPath)) {
        n++;
        srtPath = p.join(dir, `${base} (${n}).srt`);
      }
      fs.writeFileSync(srtPath, a.text, { encoding: "utf8", flag: "wx" });
      return srtPath;
    }
    case "saveText": {
      assert(types.text.includes(a.ext), "不支持的文件类型");
      const { filePath } = await dialog.showSaveDialog(win, {
        defaultPath: p.join(
          get("lastSave", p.join(data, "Outputs")),
          "声屿-" + Date.now() + "." + a.ext,
        ),
        filters: [{ name: a.ext, extensions: [a.ext] }],
      });
      if (filePath) {
        put("lastSave", p.dirname(filePath));
        assert(ext(filePath) === a.ext, "扩展名不正确");
        fs.writeFileSync(filePath, a.text, { encoding: "utf8", flag: "wx" });
        return filePath;
      }
      return;
    }
    case "historyFiles":
      return Promise.all(a.map((file) => historyFileState(file)));
    case "historyRemovalFiles": {
      const retained = retainedAudio(get("state", {}));
      return Promise.all(a.map((file) => historyFileState(file, retained)));
    }
    case "watchPlayback":
      return watchPlayback(a);
    case "recycleHistory":
      return recycleHistory(a);
    case "trash": {
      const f = checkFile(a, types.weight);
      assert(
        within(p.join(data, "Outputs"), f) ||
          within(p.join(data, "Models"), f) ||
          storage.isDownloadedFile(f),
        "仅支持回收内置目录或由声屿下载器记录的模型文件",
      );
      await shell.trashItem(f);
      storage.removeDownloadedFile(f);
      return;
    }
    case "shortcut":
      return shell.writeShortcutLink(
        p.join(app.getPath("desktop"), "声屿.lnk"),
        "create",
        {
          target: process.execPath,
          cwd: root,
          icon: process.execPath,
          iconIndex: 0,
        },
      );
    case "login":
      app.setLoginItemSettings({
        openAtLogin: !!a,
        name: "VoiceStudio",
        path: process.execPath,
      });
      return;
    case "usage":
      return size(p.join(data, "Cache"));
    case "clear": {
      assert(!active && !owned, "请先结束任务并停止声屿引擎");
      let cache = p.join(data, "Cache");
      assert(!fs.lstatSync(cache).isSymbolicLink(), "缓存路径异常");
      for (let f of fs.readdirSync(cache))
        fs.rmSync(p.join(cache, f), { recursive: true, force: true });
      return;
    }
    case "backup": {
      let d = p.join(data, "Backups", "Studio-" + Date.now());
      fs.mkdirSync(d);
      fs.writeFileSync(
        p.join(d, "studio.json"),
        JSON.stringify(get("state", {})),
      );
      for (const k of [
        "Voices",
        "Outputs",
        "Covers",
        "Training",
        "Models",
        "Datasets",
      ])
        await fs.promises.cp(p.join(data, k), p.join(d, k), {
          recursive: true,
          filter: (f) => f !== p.join(data, "Models", "Audio"),
        });
      return d;
    }
    case "restore": {
      let d = local(a);
      assert(within(p.join(data, "Backups"), d), "请选择本机 Backups 内的备份");
      const s = read(p.join(d, "studio.json"), null);
      assert(s?.voices, "无效备份");
      for (const k of [
        "Voices",
        "Outputs",
        "Covers",
        "Training",
        "Models",
        "Datasets",
      ])
        await fs.promises.cp(p.join(d, k), p.join(data, k), {
          recursive: true,
          force: false,
        });
      return s;
    }
    case "move": {
      assert(!active && !owned, "请先停止声屿引擎");
      await stopDaemon();
      let d = p.join(local(a), "VoiceStudioData");
      assert(!within(data, d) && !fs.existsSync(d), "请选择其他空目录");
      storage.checkpoint();
      await fs.promises.cp(data, d, {
        recursive: true,
        filter: (f) =>
          !["Cache", "Chromium", "studio.db-shm", "studio.db-wal"].includes(
            p.basename(f),
          ),
      });
      let migrated = openStorage(p.join(d, "Database", "studio.db"));
      migrated.replacePaths(data, d);
      migrated.close();
      fs.writeFileSync(loc, JSON.stringify({ data: d }));
      return d;
    }
  }
}
module.exports = {
  get,
  put,
  data,
  options,
  log,
  command,
  setSend: (f) => (send = f),
  cleanup: async () => {
    watchPlayback(null);
    await downloadManager.shutdown().catch(() => {});
    await localApi.stop().catch(() => {});
    const finishing = lifecycle.shutdown();
    if (!lifecycle.restoring) await cancel();
    await finishing;
    await stopDaemon();
    if (owned && options().release !== false) {
      active = null;
      await stop();
    } else owned?.unref?.();
  },
};
