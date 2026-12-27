const assert = require("node:assert/strict");
const test = require("node:test");
const path = require("node:path");
const { buildSync } = require("esbuild");
const { loadStore } = require("./renderer-store.cjs");

const code = buildSync({
  entryPoints: [path.join(__dirname, "../src/voice-language.ts")],
  bundle: true,
  platform: "node",
  format: "cjs",
  write: false,
}).outputFiles[0].text;
const mod = { exports: {} };
new Function("require", "module", "exports", code)(require, mod, mod.exports);
const {
  likelyChineseForJapanese,
  normalizeReferenceLanguage,
  referenceAsr,
  referenceLanguage,
} = mod.exports;

test("kana outranks a Chinese ASR result for Japanese reference text", () => {
  assert.equal(referenceLanguage("こんにちは", "ZH"), "日文");
  assert.equal(normalizeReferenceLanguage("こんにちは", "中文"), "日文");
});

test("manual reference-language choices are preserved", () => {
  assert.equal(normalizeReferenceLanguage("こんにちは", "中文", true), "中文");
  assert.equal(referenceAsr({ asr: "达摩", SenseVoice: "sense" }, "日文").asr, "SenseVoice");
});

test("Chinese-only simplified characters flag the known Japanese target mismatch", () => {
  assert.equal(likelyChineseForJapanese("你好哦"), true);
  assert.equal(likelyChineseForJapanese("こんにちは"), false);
  assert.equal(likelyChineseForJapanese("学校へ行く"), false);
  assert.equal(likelyChineseForJapanese("国会で話す"), false);
});

test("startup repairs an old voice label and keeps a manual override", async () => {
  const ipc = new Proxy({
    boot: async () => ({
      s: {
        voices: [
          { id: "auto", text: "こんにちは", lang: "中文" },
          { id: "manual", text: "こんにちは", lang: "中文", langManual: true },
        ],
      },
      service: {},
      diagnostics: {},
      audioModels: {},
      keepOffline: true,
    }),
    service: async () => ({}),
    gpu: async () => [],
    zoom: async () => ({}),
    saveSlice: async () => ({}),
  }, {
    get(target, key) {
      return target[key] || (async () => ({}));
    },
  });
  const store = loadStore(ipc);
  store.bridge.on = () => {};
  await store.init();
  await store.save();
  assert.equal(store.s.voices[0].lang, "日文");
  assert.equal(store.s.voices[1].lang, "中文");
});

test("Chinese text with Japanese target language is stopped with a clear prompt", async () => {
  const store = loadStore({});
  store.s.voices = [{ id: "jp", name: "日语参考", text: "こんにちは" }];
  store.u.service = { online: true };
  await store.generate("你好哦", { ...store.s.tts, voice: "jp", lang: "日文" });
  assert.match(store.u.notice, /简体中文用字/);
});
