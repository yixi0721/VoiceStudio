const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { openStorage, SCHEMA_VERSION } = require("../src/storage.cjs");

function withTempDb(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vs-storage-"));
  const dbPath = path.join(dir, "studio.db");
  try {
    return fn(dbPath, dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("brand new database returns fallback null for state", () => {
  withTempDb((dbPath) => {
    const store = openStorage(dbPath);
    assert.equal(store.get("state", null), null);
    store.close();
  });
});

test("auto-migrates legacy settings('state') blob into normalized tables", () => {
  withTempDb((dbPath) => {
    const raw = new DatabaseSync(dbPath);
    raw.exec("CREATE TABLE settings(k TEXT PRIMARY KEY, v TEXT)");
    const legacyState = {
      page: 1,
      draft: "测试文案",
      opt: { port: 9872, theme: "dark" },
      voices: [
        { id: "v1", name: "旁白", path: "D:\\Data\\Voices\\v1.wav", text: "你好" },
        { id: "v2", name: "角色B", path: "D:\\Data\\Voices\\v2.wav", text: "世界" },
      ],
      history: [
        { id: "h1", name: "第一条", path: "D:\\Data\\Outputs\\1.wav", date: 100 },
        { id: "h2", name: "第二条", path: "D:\\Data\\Outputs\\2.wav", date: 200 },
      ],
      queue: [{ id: "q1", text: "队列1", status: "等待" }],
      rows: [{ id: "r1", path: "D:\\Data\\Datasets\\a.wav", text: "标注1" }],
      projects: [{ train: { exp: "实验A" }, rows: [{ id: "r1" }] }],
    };
    raw
      .prepare("INSERT INTO settings VALUES ('state', ?)")
      .run(JSON.stringify(legacyState));
    raw.close();

    const store = openStorage(dbPath);
    assert.equal(store.get("schemaVersion"), SCHEMA_VERSION);
    // Legacy monolithic 'state' row is removed from settings table
    const legacyRow = store.db
      .prepare("SELECT v FROM settings WHERE k='state'")
      .get();
    assert.equal(legacyRow, undefined);

    const loaded = store.get("state");
    assert.equal(loaded.page, 1);
    assert.equal(loaded.draft, "测试文案");
    assert.equal(loaded.opt.theme, "dark");
    assert.deepEqual(
      loaded.voices.map((v) => v.id),
      ["v1", "v2"],
    );
    // History sorted by date DESC
    assert.deepEqual(
      loaded.history.map((h) => h.id),
      ["h2", "h1"],
    );
    assert.equal(loaded.queue.length, 1);
    assert.equal(loaded.rows.length, 1);
    assert.equal(loaded.projects[0].train.exp, "实验A");
    store.close();
  });
});

test("incremental saveSlices updates only dirty slice and preserves collections", () => {
  withTempDb((dbPath) => {
    const store = openStorage(dbPath);
    store.put("state", {
      page: 0,
      draft: "初稿",
      voices: [{ id: "sys", name: "示例" }],
      history: [{ id: "h1", date: 1000, path: "D:\\out\\1.wav" }],
      queue: [],
      rows: [{ id: "r1", text: "原始标注" }],
      projects: [],
      voiceoverProjects: [{ id: "vp1", name: "工程1", updatedAt: 500 }],
      lexicon: [{ id: "l1", from: "银行", to: "银航", enabled: true }],
      trainingRuns: [{ id: "t1", exp: "exp1", date: 900, loss: [1.2, 0.8] }],
    });

    // Only update core draft (simulating keystroke)
    store.saveSlices({ core: { page: 0, draft: "修改后草稿" } });

    const afterCore = store.get("state");
    assert.equal(afterCore.draft, "修改后草稿");
    assert.equal(afterCore.voices.length, 1);
    assert.equal(afterCore.history.length, 1);
    assert.equal(afterCore.rows[0].text, "原始标注");
    assert.equal(afterCore.lexicon[0].from, "银行");
    assert.deepEqual(afterCore.trainingRuns[0].loss, [1.2, 0.8]);

    // Update only lexicon slice
    store.saveSlices({
      lexicon: [
        { id: "l1", from: "银行", to: "银航", enabled: true },
        { id: "l2", from: "行走", to: "刑走", enabled: true },
      ],
    });
    const afterLex = store.get("state");
    assert.equal(afterLex.draft, "修改后草稿");
    assert.equal(afterLex.lexicon.length, 2);
    store.close();
  });
});

test("replacePaths updates paths across all normalized tables", () => {
  withTempDb((dbPath) => {
    const store = openStorage(dbPath);
    store.put("state", {
      opt: { output: "D:\\OldData\\Outputs" },
      voices: [{ id: "v1", path: "D:\\OldData\\Voices\\a.wav" }],
      history: [{ id: "h1", date: 1, path: "D:\\OldData\\Outputs\\h1.wav" }],
      queue: [],
      rows: [{ id: "r1", path: "D:\\OldData\\Datasets\\d1.wav" }],
      projects: [],
    });
    store.replacePaths("D:\\OldData", "E:\\NewData");
    const migrated = store.get("state");
    assert.equal(migrated.opt.output, "E:\\NewData\\Outputs");
    assert.equal(migrated.voices[0].path, "E:\\NewData\\Voices\\a.wav");
    assert.equal(migrated.history[0].path, "E:\\NewData\\Outputs\\h1.wav");
    assert.equal(migrated.rows[0].path, "E:\\NewData\\Datasets\\d1.wav");
    store.close();
  });
});
