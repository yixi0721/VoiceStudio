const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const esbuild = require("esbuild");

function loadTsModule(entryRel) {
  const result = esbuild.buildSync({
    entryPoints: [path.join(__dirname, "..", entryRel)],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
  });
  const code = result.outputFiles[0].text;
  const mod = { exports: {} };
  const fn = new Function("require", "module", "exports", code);
  fn(require, mod, mod.exports);
  return mod.exports;
}

test("cues.ts parses pause, speed, and inline emotion markers accurately", () => {
  const cues = loadTsModule("src/cues.ts");
  const list = cues.findCues(
    "你好【停顿0.4秒】【情绪:愤怒】站住！【语速1.2】快跑【默认情绪】【恢复默认】",
  );
  assert.deepEqual(
    list.map((c) => [c.kind, c.value, c.label, c.invalid]),
    [
      ["pause", 0.4, "", false],
      ["emotion", 0, "愤怒", false],
      ["speed", 1.2, "", false],
      ["emotionReset", 0, "", false],
      ["reset", 0, "", false],
    ],
  );
  assert.equal(
    cues.spoken("你好【停顿0.4秒】【情绪:开心】世界！"),
    "你好世界！",
  );
  // Selection wrap preserves outer emotion
  const srcText = "【情绪:平静】第一句，第二句。";
  const idx = srcText.indexOf("第二句");
  const wrapped = cues.replacement(srcText, idx, idx + 3, "emotion", 0, "激动");
  assert.equal(wrapped, "【情绪:激动】第二句【情绪:平静】");
});

test("lexicon.ts previews replacements while keeping cue tags untouched", () => {
  const lex = loadTsModule("src/lexicon.ts");
  const res = lex.previewLexicon(
    "（低声）2026年去银行【停顿0.5秒】【情绪:开心】存100元",
    [{ id: "1", from: "银行", to: "银航", enabled: true }],
    {
      enabled: true,
      cleanStage: true,
      normalizeNumbers: true,
    },
    "中文",
  );
  assert.equal(res.changed, true);
  assert.ok(res.text.includes("二零二六年去银航【停顿0.5秒】【情绪:开心】存一百元"));
});

test("subtitles.ts generates accurate reverse SRT for rhythm-timed and batch works", () => {
  const sub = loadTsModule("src/subtitles.ts");
  assert.equal(sub.formatSrtTime(65.432), "00:01:05,432");

  // Sample-accurate rhythm timing parts (32kHz)
  const rhythmSrt = sub.buildExportSrt([
    {
      text: "第一句【停顿0.5秒】第二句",
      duration: 2.5,
      timing: {
        rate: 32000,
        parts: [
          { start: 0, frames: 32000, text: "第一句" },
          { start: 48000, frames: 32000, text: "第二句" },
        ],
      },
    },
  ]);
  assert.ok(rhythmSrt.includes("00:00:00,000 --> 00:00:01,000\n第一句"));
  assert.ok(rhythmSrt.includes("00:00:01,500 --> 00:00:02,500\n第二句"));

  // Multi-item batch merge with 0.3s gap
  const batchSrt = sub.buildExportSrt(
    [
      { text: "【情绪:开心】早上好！", duration: 1.2 },
      { text: "欢迎来到声屿。", duration: 1.8 },
    ],
    { gap: 0.3, merge: true },
  );
  assert.ok(batchSrt.includes("1\n00:00:00,000 --> 00:00:01,200\n早上好！"));
  assert.ok(batchSrt.includes("2\n00:00:01,500 --> 00:00:03,300\n欢迎来到声屿。"));
});

test("full React application bundles cleanly in production mode via esbuild", () => {
  const r = esbuild.buildSync({
    entryPoints: [path.join(__dirname, "..", "src/index.tsx")],
    bundle: true,
    minify: true,
    write: false,
    outdir: path.join(__dirname, "..", "dist-check"),
    loader: { ".svg": "dataurl" },
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const js = r.outputFiles.find((f) => f.path.endsWith(".js"));
  const css = r.outputFiles.find((f) => f.path.endsWith(".css"));
  assert.ok(js && js.text.length > 50000);
  assert.ok(css && css.text.length > 20000);
  assert.ok(js.text.includes("historyRemovalFiles"));
});
