const fs = require("fs"),
  p = require("path"),
  { DatabaseSync } = require("node:sqlite");
const base = p.resolve(process.argv[2] || "dist");
const dest = fs.realpathSync(base);
const work = fs.realpathSync("work");
if (
  !(dest === p.resolve("dist") || dest.startsWith(work + p.sep)) ||
  fs.existsSync(p.join(dest, "location.json"))
)
  throw Error("只允许为项目内的测试副本准备数据");
const data = p.join(dest, "Data");
if (fs.existsSync(data) && fs.realpathSync(data) !== data)
  throw Error("禁止使用重定向的数据目录");
fs.mkdirSync(p.join(data, "Database"), { recursive: true });
const db = new DatabaseSync(p.join(data, "Database/studio.db"));
db.exec("CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY,v TEXT)");
const get = (n) =>
  JSON.parse(fs.readFileSync("work/QA/" + n + ".json", "utf8")).result;
const v = {
  name: "慧慧 · 示例",
  category: "系统示例",
  id: "sys",
  fav: true,
  lang: "中文",
  text: get("asr")[0].text,
  path: get("asr")[0].path,
};
const text =
  "清晨，第一缕阳光越过山脊，落在安静的海面上。\n远处的灯塔渐渐隐去，海风带来了夏天的气息。\n闭上眼睛，听一听海浪的声音。";
const params = {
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
  cut: "凑四句一切",
  graph: true,
  flash: true,
  freeze: false,
  free: false,
  seed: -1,
  penalty: 1.35,
  bucket: true,
  batchSize: 2,
  voice: "sys",
  cache: false,
  sr: false,
};
const history = ["hot", "dev", "turbo", "fast"].map((x, i) => ({
  ...get(x),
  voiceName: v.name,
  name: i === 0 ? "清晨的海面" : "声音测试 · " + x,
  params: { ...params, version: i === 1 ? "v5dev" : "v5turbo" },
  text,
  date: fs.statSync(get(x).path).mtimeMs,
  id: x,
}));
const rows = fs.existsSync("work/QA/clips.json")
  ? get("clips").map((x, i) => ({
      ...x,
      id: String(i),
      speaker: "sys",
      language: "ZH",
    }))
  : get("asr").map((r) => ({ ...r, id: "sys" }));
const state = {
  page: 0,
  draft: text,
  voices: [v],
  tts: params,
  groups: [false, false, true],
  opt: {
    theme: "light",
    zoom: 1,
    size: 14,
    glass: true,
    motion: true,
    auto: true,
    port: 9872,
    release: true,
    fmt: "wav",
    autoAsr: true,
  },
  last: history[0],
  history,
  rows,
  queue: text
    .split("\n")
    .map((t, i) => ({ id: String(i), text: t, params, status: "等待" })),
  inputs: { 4: get("asr"), 5: [get("hot")], 6: get("asr") },
  results: { 4: get("HP2_all_vocals"), 5: get("切分"), 6: get("asr") },
  train: {
    exp: "清晨旁白",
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
  },
};
if (process.argv[3] === "recovery") {
  const path = p.resolve("work/QA/005.wav");
  if (!fs.existsSync(path)) throw Error("缺少短片段 005.wav");
  state.voices.push({
    ...v,
    id: "short",
    name: "过短测试片段",
    path,
    fav: false,
  });
}
db.prepare("INSERT OR REPLACE INTO settings VALUES (?,?)").run(
  "state",
  JSON.stringify(state),
);
db.close();
