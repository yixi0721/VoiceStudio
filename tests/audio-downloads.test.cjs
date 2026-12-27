const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { loadStore } = require("./renderer-store.cjs");
const { desktopHost } = require("./desktop-host.cjs");
const { PRESET_AUDIO_MODELS } = require("../src/downloader.cjs");

const voice = PRESET_AUDIO_MODELS.find((p) => p.toolKey === "SenseVoice");
const manifest = {
  title: voice.title,
  presetId: voice.id,
  toolKey: voice.toolKey,
  subfolderName: voice.id,
  files: [voice.marker, ...voice.supportFiles].map((relPath) => ({
    selected: true,
    relPath,
  })),
  disk: { freeBytes: 1 },
};

function fixture() {
  const ipc = {
    pick: () => ["E:\\新模型"],
    downloadDisk: (dir) => ({ dir, freeBytes: 100 }),
    downloadInspect: () => manifest,
    downloadStart: (job) => ({
      targetDir: path.win32.join(job.targetDir, job.subfolderName),
    }),
  };
  const store = loadStore(ipc);
  store.u.presets = PRESET_AUDIO_MODELS;
  store.s.opt.downloadDir = "D:\\通用";
  return { ...store, ipc };
}

function installedModels(t) {
  const { files, command, storage } = desktopHost(t);
  const dirs = {};
  for (const p of PRESET_AUDIO_MODELS) {
    const dir = path.win32.join("E:\\模型", p.id);
    dirs[p.toolKey] = dir;
    const paths = [p.marker, ...p.supportFiles].map((f) =>
      path.win32.join(dir, f),
    );
    paths.forEach((file) => files.add(file));
    storage.recordDownloadedFiles(paths, p.id);
  }
  storage.put("state", { opt: { auto: false, audioDownloadDir: "E:\\模型" } });
  const start = async () => {
    const store = loadStore({
      boot: () => command("boot"),
      saveSlice: (patch) => command("saveSlice", patch),
      checkAudioModel: (args) => command("checkAudioModel", args),
      audioModels: () => command("audioModels"),
      run: () => [],
      gpu: () => [],
      service: () => ({}),
      zoom: () => {},
    });
    store.bridge.on = () => {};
    await store.init();
    return store;
  };
  return { start, files, dirs, storage };
}

test("official models can be selected independently of synthesis and survive restart", async (t) => {
  const { start, dirs } = installedModels(t);
  const {
    s,
    u,
    selectAudioModel,
    audioModelSelected,
    selectAsrDevice,
    selectAsrEngine,
  } = await start();
  const originalTts = structuredClone(s.tts);
  assert.deepEqual(u.audioModels, dirs);
  assert.equal(s.asr.asr, "达摩");
  for (const key of ["SenseVoice", "Fun-ASR-Nano"]) {
    await selectAudioModel(key, dirs[key]);
    assert.equal(s.asr.asr, key);
    assert.equal(s.asr.asrDir, dirs[key]);
    assert.equal(s.asr.language, "auto");
    assert.ok(audioModelSelected(key, dirs[key]));
  }
  const whisper = "large-v3-turbo";
  s.asr.size = "medium";
  s.asr.precision = "float16";
  await selectAudioModel(whisper, dirs[whisper]);
  assert.equal(s.asr.size, whisper);
  assert.equal(s.asr.precision, "float32");
  assert.equal(s.asr.asrDir, dirs[whisper]);
  assert.equal(u.diagnostics.alignmentDir, dirs[whisper]);
  assert.equal(audioModelSelected("SenseVoice", dirs.SenseVoice), false);
  assert.equal(u.audioModels.SenseVoice, dirs.SenseVoice);
  assert.equal(s.asr.SenseVoice, dirs.SenseVoice);
  selectAsrDevice("cuda");
  s.asr.precision = "float16";
  selectAsrDevice("cpu");
  assert.equal(s.asr.precision, "float32");
  await selectAudioModel("FRCRN", dirs.FRCRN);
  assert.equal(s.media.mode, "FRCRN");
  assert.equal(s.media.audioRoot, "E:\\模型\\");
  assert.equal(s.asr.asr, "Faster Whisper");
  assert.deepEqual(s.tts, originalTts);
  const restored = await start();
  assert.ok(restored.audioModelSelected("FRCRN", dirs.FRCRN));
  assert.ok(restored.audioModelSelected(whisper, dirs[whisper]));
  selectAsrEngine("达摩");
  assert.equal(s.asr.asrDir, "");
  selectAsrEngine("SenseVoice");
  assert.equal(s.asr.asrDir, dirs.SenseVoice);
  assert.ok(audioModelSelected("SenseVoice", dirs.SenseVoice));
  assert.equal(audioModelSelected(whisper, dirs[whisper]), false);
  assert.equal(u.audioModels[whisper], dirs[whisper]);
  assert.ok(audioModelSelected("FRCRN", dirs.FRCRN));
});

test("an incomplete download cannot replace the selected model and refresh can recover it", async (t) => {
  const { start, dirs, files } = installedModels(t);
  const { s, u, selectAudioModel, refreshAudioModels } = await start();
  const config = path.win32.join(dirs.SenseVoice, "config.yaml");
  files.delete(config);
  await assert.rejects(
    selectAudioModel("SenseVoice", dirs.SenseVoice),
    /config\.yaml/,
  );
  assert.equal(s.asr.asr, "达摩");
  assert.equal(u.audioModels.SenseVoice, undefined);
  files.add(config);
  await refreshAudioModels();
  assert.equal(u.audioModels.SenseVoice, dirs.SenseVoice);
  await selectAudioModel("SenseVoice", dirs.SenseVoice);
  files.delete(config);
  await refreshAudioModels();
  assert.equal(s.asr.asrDir, "");
  assert.equal(u.audioModels.SenseVoice, undefined);
});

test("cancelling removes just that record even without a queue notification", async () => {
  const { u, ipc, dismissDownload } = fixture();
  const job = { id: "a", status: "downloading" };
  const next = { id: "b", status: "queued" };
  u.downloads = [job, next];
  const pending = Promise.withResolvers();
  ipc.downloadControl = (request) => {
    assert.deepEqual(request, { action: "cancel", id: "a" });
    return pending.promise;
  };
  const cancelling = dismissDownload(job);
  const done = { ...next, status: "completed" };
  u.downloads = [job, done];
  pending.resolve([next]);
  await cancelling;
  assert.deepEqual(u.downloads, [done]);
  ipc.downloadControl = (request) => {
    assert.deepEqual(request, { action: "remove", id: "b" });
    return [];
  };
  await dismissDownload(done);
  assert.deepEqual(u.downloads, []);
});

test("a rejected cancellation keeps the job visible for retry", async () => {
  const { u, ipc, dismissDownload } = fixture();
  const job = { id: "a", status: "paused" };
  u.downloads = [job];
  ipc.downloadControl = () => [job];
  await assert.rejects(dismissDownload(job), /移除失败/);
  assert.deepEqual(u.downloads, [job]);
});

test("official downloads follow the general folder until a separate folder is set", async () => {
  const store = fixture();
  const { s, u, ipc } = store;
  store.openModelDownloader(voice.id);
  assert.equal(u.dlDir, s.opt.downloadDir);
  await store.chooseDownloadDir();
  store.openModelDownloader();
  assert.equal(u.dlDir, "D:\\通用");
  for (const input of [voice.id, voice.repo, voice.url]) {
    store.editDownloadUrl(input);
    assert.equal(u.dlDir, "E:\\新模型");
  }
  store.editDownloadUrl("owner/custom");
  assert.equal(u.dlDir, "D:\\通用");
  ipc.downloadInspect = () => ({
    files: [{ selected: true }],
    title: "custom",
  });
  ipc.pick = () => ["F:\\角色"];
  await store.inspectDownloadUrl();
  await store.chooseDownloadDir(true);
  await store.startModelDownload();
  assert.equal(s.opt.downloadDir, "F:\\角色");
  assert.equal(s.opt.audioDownloadDir, "E:\\新模型");
});

test("cancelled, rejected and one-time choices leave the default folders intact", async () => {
  const {
    s,
    u,
    ipc,
    openModelDownloader,
    chooseDownloadDir,
    startModelDownload,
    modal,
  } = fixture();
  openModelDownloader(voice.id);
  await chooseDownloadDir(true);
  modal("");
  openModelDownloader(voice.id);
  assert.equal(u.dlDir, "D:\\通用");
  await chooseDownloadDir(true);
  const start = ipc.downloadStart;
  ipc.downloadStart = () => {
    throw Error("空间不足");
  };
  await assert.rejects(startModelDownload(), /空间不足/);
  assert.equal(s.opt.audioDownloadDir, "");
  ipc.downloadStart = start;
  u.dlRememberDir = false;
  await startModelDownload();
  assert.ok(u.notice.includes("E:\\新模型\\" + voice.id));
  assert.equal(s.opt.audioDownloadDir, "");
  assert.equal(s.opt.downloadDir, "D:\\通用");
});

test("a slow manifest cannot overwrite disk info after switching folders", async () => {
  const {
    s,
    u,
    ipc,
    openModelDownloader,
    editDownloadUrl,
    inspectDownloadUrl,
    chooseDownloadDir,
    startModelDownload,
  } = fixture();
  const pending = Promise.withResolvers();
  ipc.downloadInspect = () => pending.promise;
  openModelDownloader();
  editDownloadUrl(voice.url);
  const reading = inspectDownloadUrl();
  await chooseDownloadDir(true);
  pending.resolve(manifest);
  await reading;
  assert.deepEqual(u.dlDisk, { dir: "E:\\新模型", freeBytes: 100 });
  await startModelDownload();
  assert.ok(u.notice.includes("E:\\新模型\\" + voice.id));
  assert.equal(s.opt.audioDownloadDir, "E:\\新模型");
  assert.equal(s.opt.downloadDir, "D:\\通用");
});

test("completed tools bind the active ASR, alignment and drive-root denoiser paths", () => {
  const { s, u, applyDownloadCompletion } = fixture();
  const complete = (toolKey, targetDir) =>
    applyDownloadCompletion({ kind: "audioTool", toolKey, targetDir });
  s.asr.asr = "SenseVoice";
  complete(voice.toolKey, "F:\\SenseVoiceSmall");
  complete("large-v3-turbo", "F:\\Whisper");
  assert.equal(s.asr.asrDir, "F:\\SenseVoiceSmall");
  assert.equal(s.asr.SenseVoice, s.asr.asrDir);
  assert.equal(u.diagnostics.alignmentDir, "F:\\Whisper");
  s.asr.asr = "Faster Whisper";
  complete("large-v3-turbo", "G:\\Whisper");
  assert.equal(s.asr.asrDir, "G:\\Whisper");
  s.asr.FRCRN = "D:\\旧模型";
  complete("FRCRN", "E:\\speech_frcrn_ans_cirm_16k");
  assert.equal(s.media.audioRoot, "E:\\");
  assert.equal(s.opt.frcrnDir, "E:\\speech_frcrn_ans_cirm_16k");
  assert.equal(u.audioModels.FRCRN, s.opt.frcrnDir);
  assert.equal(s.asr.FRCRN, undefined);
});
