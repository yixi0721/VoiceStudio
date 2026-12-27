const { DatabaseSync } = require("node:sqlite");

const SCHEMA_VERSION = 2;

const CORE_EXCLUDED_KEYS = new Set([
  "voices",
  "history",
  "queue",
  "rows",
  "projects",
  "voiceoverProjects",
  "lexicon",
  "trainingRuns",
]);

function openStorage(dbPath) {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=NORMAL;
    CREATE TABLE IF NOT EXISTS settings(
      k TEXT PRIMARY KEY,
      v TEXT
    );
    CREATE TABLE IF NOT EXISTS voices(
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS history(
      id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      path TEXT,
      payload TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_history_created ON history(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_history_path ON history(path);
    CREATE TABLE IF NOT EXISTS queue_items(
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS dataset_rows(
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS dataset_projects(
      exp TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS voiceover_projects(
      id TEXT PRIMARY KEY,
      updated_at INTEGER NOT NULL,
      payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS lexicon_rules(
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL,
      payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS training_runs(
      id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      exp TEXT,
      payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS downloaded_files(
      norm_path TEXT PRIMARY KEY,
      raw_path TEXT NOT NULL,
      job_id TEXT,
      created_at INTEGER NOT NULL
    );
  `);

  const stmtGetSetting = db.prepare("SELECT v FROM settings WHERE k=?");
  const stmtPutSetting = db.prepare(
    "INSERT OR REPLACE INTO settings(k, v) VALUES (?, ?)",
  );
  const stmtDelSetting = db.prepare("DELETE FROM settings WHERE k=?");

  function rawGet(k, fallback = null) {
    const row = stmtGetSetting.get(k);
    if (!row || row.v == null) return fallback;
    try {
      return JSON.parse(row.v) ?? fallback;
    } catch {
      return fallback;
    }
  }

  function rawPut(k, v) {
    stmtPutSetting.run(k, JSON.stringify(v));
  }

  function inTx(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const res = fn();
      db.exec("COMMIT");
      return res;
    } catch (err) {
      try {
        db.exec("ROLLBACK");
      } catch {}
      throw err;
    }
  }

  function extractCore(state) {
    const core = {};
    for (const [k, v] of Object.entries(state || {})) {
      if (!CORE_EXCLUDED_KEYS.has(k)) core[k] = v;
    }
    return core;
  }

  function writeOrderedTable(table, keyCol, list, getKey) {
    db.exec(`DELETE FROM ${table}`);
    if (!Array.isArray(list) || !list.length) return;
    const ins = db.prepare(
      `INSERT OR REPLACE INTO ${table}(${keyCol}, sort_order, payload) VALUES (?, ?, ?)`,
    );
    list.forEach((item, idx) => {
      if (!item || typeof item !== "object") return;
      const key = String(getKey(item, idx));
      ins.run(key, idx, JSON.stringify(item));
    });
  }

  function writeHistory(list) {
    db.exec("DELETE FROM history");
    if (!Array.isArray(list) || !list.length) return;
    const ins = db.prepare(
      "INSERT OR REPLACE INTO history(id, created_at, path, payload) VALUES (?, ?, ?, ?)",
    );
    list.forEach((item, idx) => {
      if (!item || typeof item !== "object") return;
      const id = String(item.id || `h-${idx}`);
      const createdAt = Number.isFinite(Number(item.date))
        ? Number(item.date)
        : list.length - idx;
      ins.run(id, createdAt, item.path || "", JSON.stringify(item));
    });
  }

  function writeVoiceoverProjects(list) {
    db.exec("DELETE FROM voiceover_projects");
    if (!Array.isArray(list) || !list.length) return;
    const ins = db.prepare(
      "INSERT OR REPLACE INTO voiceover_projects(id, updated_at, payload) VALUES (?, ?, ?)",
    );
    list.forEach((item, idx) => {
      if (!item || typeof item !== "object") return;
      const id = String(item.id || `vp-${idx}`);
      const updated = Number.isFinite(Number(item.updatedAt))
        ? Number(item.updatedAt)
        : Date.now() - idx;
      ins.run(id, updated, JSON.stringify(item));
    });
  }

  function writeTrainingRuns(list) {
    db.exec("DELETE FROM training_runs");
    if (!Array.isArray(list) || !list.length) return;
    const ins = db.prepare(
      "INSERT OR REPLACE INTO training_runs(id, created_at, exp, payload) VALUES (?, ?, ?, ?)",
    );
    list.forEach((item, idx) => {
      if (!item || typeof item !== "object") return;
      const id = String(item.id || `tr-${idx}`);
      const created = Number.isFinite(Number(item.date))
        ? Number(item.date)
        : Date.now() - idx;
      ins.run(id, created, item.exp || "", JSON.stringify(item));
    });
  }

  function applySlicesNoTx(patch) {
    if (!patch || typeof patch !== "object") return;
    if (patch.core !== undefined) {
      rawPut("coreState", extractCore(patch.core));
    }
    if (patch.voices !== undefined) {
      writeOrderedTable(
        "voices",
        "id",
        patch.voices,
        (x, i) => x.id || `v-${i}`,
      );
    }
    if (patch.history !== undefined) {
      writeHistory(patch.history);
    }
    if (patch.queue !== undefined) {
      writeOrderedTable(
        "queue_items",
        "id",
        patch.queue,
        (x, i) => x.id || `q-${i}`,
      );
    }
    if (patch.rows !== undefined) {
      writeOrderedTable(
        "dataset_rows",
        "id",
        patch.rows,
        (x, i) => x.id || `r-${i}`,
      );
    }
    if (patch.projects !== undefined) {
      writeOrderedTable(
        "dataset_projects",
        "exp",
        patch.projects,
        (x, i) => x.train?.exp || x.exp || `p-${i}`,
      );
    }
    if (patch.voiceoverProjects !== undefined) {
      writeVoiceoverProjects(patch.voiceoverProjects);
    }
    if (patch.lexicon !== undefined) {
      writeOrderedTable(
        "lexicon_rules",
        "id",
        patch.lexicon,
        (x, i) => x.id || `lex-${i}`,
      );
    }
    if (patch.trainingRuns !== undefined) {
      writeTrainingRuns(patch.trainingRuns);
    }
    rawPut("schemaVersion", SCHEMA_VERSION);
    stmtDelSetting.run("state");
  }

  function saveSlices(patch) {
    return inTx(() => {
      // Ensure coreState exists if only a sub-slice was written on an already initialized DB.
      if (patch.core === undefined && rawGet("coreState", null) === null) {
        const legacy = rawGet("state", null);
        if (legacy && typeof legacy === "object") {
          applySlicesNoTx({
            core: legacy,
            voices: legacy.voices || [],
            history: legacy.history || [],
            queue: legacy.queue || [],
            rows: legacy.rows || [],
            projects: legacy.projects || [],
            voiceoverProjects: legacy.voiceoverProjects || [],
            lexicon: legacy.lexicon || [],
            trainingRuns: legacy.trainingRuns || [],
          });
        } else {
          rawPut("coreState", {});
        }
      }
      applySlicesNoTx(patch);
      return true;
    });
  }

  function saveFull(state) {
    if (state == null) {
      return inTx(() => {
        stmtDelSetting.run("state");
        stmtDelSetting.run("coreState");
        for (const t of [
          "voices",
          "history",
          "queue_items",
          "dataset_rows",
          "dataset_projects",
          "voiceover_projects",
          "lexicon_rules",
          "training_runs",
        ]) {
          db.exec(`DELETE FROM ${t}`);
        }
      });
    }
    return inTx(() => {
      applySlicesNoTx({
        core: state,
        voices: state.voices || [],
        history: state.history || [],
        queue: state.queue || [],
        rows: state.rows || [],
        projects: state.projects || [],
        voiceoverProjects: state.voiceoverProjects || [],
        lexicon: state.lexicon || [],
        trainingRuns: state.trainingRuns || [],
      });
      return true;
    });
  }

  function migrateIfNeeded() {
    const legacy = rawGet("state", null);
    if (legacy && typeof legacy === "object") {
      saveFull(legacy);
    }
  }

  migrateIfNeeded();

  function readPayloads(sql) {
    const rows = db.prepare(sql).all();
    const out = [];
    for (const r of rows) {
      try {
        out.push(JSON.parse(r.payload));
      } catch {}
    }
    return out;
  }

  function loadState(fallback = null) {
    // Handle external writes to settings('state') (e.g. seed.cjs) transparently.
    if (stmtGetSetting.get("state")) {
      migrateIfNeeded();
    }
    const core = rawGet("coreState", null);
    if (core === null) return fallback;
    return {
      ...core,
      voices: readPayloads(
        "SELECT payload FROM voices ORDER BY sort_order ASC",
      ),
      history: readPayloads(
        "SELECT payload FROM history ORDER BY created_at DESC, rowid ASC",
      ),
      queue: readPayloads(
        "SELECT payload FROM queue_items ORDER BY sort_order ASC",
      ),
      rows: readPayloads(
        "SELECT payload FROM dataset_rows ORDER BY sort_order ASC",
      ),
      projects: readPayloads(
        "SELECT payload FROM dataset_projects ORDER BY sort_order ASC",
      ),
      voiceoverProjects: readPayloads(
        "SELECT payload FROM voiceover_projects ORDER BY updated_at DESC, rowid ASC",
      ),
      lexicon: readPayloads(
        "SELECT payload FROM lexicon_rules ORDER BY sort_order ASC",
      ),
      trainingRuns: readPayloads(
        "SELECT payload FROM training_runs ORDER BY created_at DESC, rowid ASC",
      ),
    };
  }

  function get(k, fallback = null) {
    if (k === "state") return loadState(fallback);
    if (k === "coreState") {
      if (stmtGetSetting.get("state")) migrateIfNeeded();
      return rawGet("coreState", fallback);
    }
    return rawGet(k, fallback);
  }

  function put(k, v) {
    if (k === "state") return saveFull(v);
    rawPut(k, v);
  }

  function replacePaths(oldPrefix, newPrefix) {
    const oldEsc = JSON.stringify(oldPrefix).slice(1, -1);
    const newEsc = JSON.stringify(newPrefix).slice(1, -1);
    inTx(() => {
      db.prepare("UPDATE settings SET v = replace(v, ?, ?)").run(
        oldEsc,
        newEsc,
      );
      db.prepare(
        "UPDATE history SET path = replace(path, ?, ?), payload = replace(payload, ?, ?)",
      ).run(oldPrefix, newPrefix, oldEsc, newEsc);
      for (const table of [
        "voices",
        "queue_items",
        "dataset_rows",
        "dataset_projects",
        "voiceover_projects",
        "training_runs",
      ]) {
        db.prepare(`UPDATE ${table} SET payload = replace(payload, ?, ?)`).run(
          oldEsc,
          newEsc,
        );
      }
      db.prepare(
        "UPDATE downloaded_files SET raw_path = replace(raw_path, ?, ?), norm_path = lower(replace(raw_path, ?, ?))",
      ).run(oldPrefix, newPrefix, oldPrefix, newPrefix);
    });
  }

  function normFileKey(filePath) {
    return String(filePath || "").trim().replace(/\//g, "\\").toLowerCase();
  }

  function recordDownloadedFiles(paths, jobId = "") {
    if (!Array.isArray(paths) || !paths.length) return;
    const now = Date.now();
    const ins = db.prepare(
      "INSERT OR REPLACE INTO downloaded_files(norm_path, raw_path, job_id, created_at) VALUES (?, ?, ?, ?)",
    );
    inTx(() => {
      for (const f of paths) {
        if (typeof f !== "string" || !f.trim()) continue;
        ins.run(normFileKey(f), f, String(jobId || ""), now);
      }
    });
  }

  function isDownloadedFile(filePath) {
    if (typeof filePath !== "string" || !filePath.trim()) return false;
    return !!db
      .prepare("SELECT 1 FROM downloaded_files WHERE norm_path = ?")
      .get(normFileKey(filePath));
  }

  function removeDownloadedFile(filePath) {
    if (typeof filePath !== "string" || !filePath.trim()) return;
    db.prepare("DELETE FROM downloaded_files WHERE norm_path = ?").run(
      normFileKey(filePath),
    );
  }

  function checkpoint() {
    db.exec("PRAGMA wal_checkpoint(FULL)");
  }

  function close() {
    db.close();
  }

  return {
    db,
    get,
    put,
    loadState,
    saveFull,
    saveSlices,
    replacePaths,
    recordDownloadedFiles,
    isDownloadedFile,
    removeDownloadedFile,
    checkpoint,
    close,
  };
}

module.exports = { openStorage, SCHEMA_VERSION };
