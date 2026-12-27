const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path").win32;
const { randomUUID } = require("node:crypto");
const { compileFunction } = require("node:vm");
const { transformSync } = require("esbuild");
const { desktopHost: fixture } = require("./desktop-host.cjs");
const { loadStore } = require("./renderer-store.cjs");

test("first voice, dataset and folder selections never pass null to Electron", async (t) => {
  const { storage, dialogs, dialog, choose, dirs } = fixture(t);
  assert.deepEqual(await choose(), []);
  assert.equal(storage.get("lastPick-audio"), null);
  assert.deepEqual(dialogs[0].properties, ["openFile"]);
  assert.ok(dialogs[0].filters[0].extensions.includes("wav"));

  const dir = "D:\\测试音频";
  dirs.add(dir);
  dialog.selection = [path.join(dir, "1.wav"), path.join(dir, "2.flac")];
  assert.deepEqual(await choose("audio", true), dialog.selection);
  assert.deepEqual(dialogs[1].properties, ["openFile", "multiSelections"]);
  dialog.selection = [];
  await choose();
  assert.equal(dialogs[2].defaultPath, dir);
  assert.equal(storage.get("lastPick-audio"), dir);

  dialog.selection = [dir];
  await choose("folder");
  assert.deepEqual(dialogs[3].properties, ["openDirectory"]);
  assert.equal(storage.get("lastPick-folder"), dir);
  dialog.selection = [];
  storage.put("lastPick-audio", {});
  await choose();
  assert.equal(dialogs.length, 5);
});

test("the selected directory takes priority over detection and unrelated history", async (t) => {
  const { storage, dialogs, dirs, command } = fixture(t);
  const history = "C:\\Users\\Test\\Downloads";
  const selected = "F:\\手动选择";
  dirs.add(history);
  dirs.add(selected);
  storage.put("state", { voices: [] });
  storage.put("lastPick-folder", history);
  const { service, diagnostics } = await command("boot");
  assert.equal(service.dir, "D:\\Audio\\GPT-SoVITS-V");
  assert.equal(diagnostics.ffmpegDir, "D:\\Audio\\ffmpeg");
  const { pick } = loadStore({ pick: (args) => command("pick", args) });
  await pick("folder", selected, service.dir);
  await pick("folder", "Z:\\removed", service.dir);
  await pick("folder", "", diagnostics.ffmpegDir);
  await pick("folder", "Z:\\gone");
  assert.deepEqual(
    dialogs.map((d) => d.defaultPath),
    [selected, service.dir, diagnostics.ffmpegDir, history],
  );
  assert.equal(storage.get("lastPick-folder"), history);
  dirs.delete(history);
  await pick("folder", null);
  assert.equal("defaultPath" in dialogs.at(-1), false);
});

test("older output settings migrate without replacing explicit output folders", async (t) => {
  const { storage, command } = fixture(t);
  storage.put("state", {
    media: { undefined: "D:\\旧音频输出" },
    slice: { undefined: "E:\\旧切分", output: "F:\\新切分" },
    opt: { auto: false },
  });
  const store = loadStore({
    boot: () => command("boot"),
    saveSlice: storage.saveSlices,
    service: () => ({}),
    run: () => [],
    gpu: () => [],
    zoom: () => {},
  });
  store.bridge.on = () => {};
  await store.init();
  await store.save();
  const { media, slice } = storage.loadState();
  assert.deepEqual(media, { output: "D:\\旧音频输出" });
  assert.deepEqual(slice, { output: "F:\\新切分" });
});

test("dataset import reads selected files once, skips cancellation and accepts drops", async (t) => {
  const { dialog, dialogs, choose } = fixture(t);
  const tasks = [];
  const s = { page: 8, rows: [], train: { language: "ZH", done: [true] } };
  const store = {
    s,
    choose,
    uid: randomUUID,
    update() {},
    async task(job) {
      tasks.push(job);
      return job.files.map((path) => ({ path, duration: 4 }));
    },
  };
  const src = fs.readFileSync(require.resolve("../src/tools.tsx"), "utf8");
  const { code } = transformSync(src, { loader: "tsx", format: "cjs" });
  const mod = {};
  compileFunction(code, ["module", "require"])(mod, (id) =>
    id === "./store" ? store : {},
  );
  const { importAudio } = mod.exports;
  await importAudio();
  assert.equal(tasks.length, 0);
  dialog.selection = ["a.wav", "b.mp3"];
  await importAudio();
  assert.deepEqual(tasks[0], { op: "info", files: dialog.selection });
  assert.deepEqual(s.train.done, []);
  await importAudio(["c.wav"]);
  assert.equal(dialogs.length, 2);
  assert.equal(tasks.length, 2);
  assert.deepEqual(
    s.rows.map((r) => r.path),
    ["a.wav", "b.mp3", "c.wav"],
  );
});
