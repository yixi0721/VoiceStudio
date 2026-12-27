const { test } = require("node:test");
const assert = require("node:assert/strict");
const { openStorage } = require("../src/storage.cjs");
const { loadStore } = require("./renderer-store.cjs");

function fixture(t) {
  const db = openStorage(":memory:");
  t.after(() => db.close());
  const ipc = { saveSlice: db.saveSlices };
  const store = loadStore(ipc);
  const { s, u, training } = store;
  const project = (exp) => ({
    train: { ...training, exp },
    rows: [{ id: exp, text: exp + " 标注" }],
  });
  Object.assign(s, project("甲"), {
    projects: [project("甲"), project("乙"), project("丙")],
    trainingRuns: [{ id: "run", exp: "甲" }],
    voiceoverProjects: [{ id: "voiceover", name: "配音工程" }],
  });
  Object.assign(u, {
    ready: true,
    checks: ["甲"],
    query: "甲",
    recentPages: { 1: {}, 7: { cursor: 2 }, 8: { checks: ["甲"] } },
  });
  db.saveFull(s);
  return { ...store, db, ipc };
}

test("deleting another experiment preserves edits and selection in the current one", async (t) => {
  const { s, u, set, db, deleteDatasetProject } = fixture(t);
  set(s.rows[0], "text", "刚校对的台词");
  await deleteDatasetProject("乙");
  const saved = db.loadState();
  assert.deepEqual(
    saved.projects.map((p) => p.train.exp),
    ["甲", "丙"],
  );
  assert.equal(saved.train.exp, "甲");
  assert.equal(saved.rows[0].text, "刚校对的台词");
  assert.deepEqual(u.checks, ["甲"]);
  assert.equal(u.query, "甲");
});

test("deleting the current experiment drops its snapshot and reloads independent rows", async (t) => {
  const { s, u, db, deleteDatasetProject } = fixture(t);
  await deleteDatasetProject("甲");
  const saved = db.loadState();
  assert.deepEqual(
    saved.projects.map((p) => p.train.exp),
    ["乙", "丙"],
  );
  assert.equal(saved.train.exp, "乙");
  assert.equal(saved.rows[0].id, "乙");
  assert.deepEqual(saved.trainingRuns, [{ id: "run", exp: "甲" }]);
  assert.deepEqual(saved.voiceoverProjects, s.voiceoverProjects);
  assert.deepEqual(u.checks, []);
  assert.equal(u.query, "");
  assert.deepEqual(u.recentPages, { 1: {} });
  s.rows[0].text = "edited";
  assert.equal(s.projects[0].rows[0].text, "乙 标注");
});

test("a new unsaved or final experiment stays deleted after saving and creating again", async (t) => {
  const { s, db, deleteDatasetProject, switchDatasetProject, save } =
    fixture(t);
  switchDatasetProject();
  const fresh = s.train.exp;
  s.rows.push({ id: "new" });
  await deleteDatasetProject(fresh);
  assert.equal(s.train.exp, "甲");
  for (const name of ["甲", "乙", "丙"]) await deleteDatasetProject(name);
  const saved = db.loadState();
  assert.equal(saved.train.exp, "");
  assert.deepEqual(saved.rows, []);
  assert.deepEqual(saved.projects, []);
  switchDatasetProject();
  await save();
  assert.ok(db.loadState().train.exp);
  assert.deepEqual(db.loadState().projects, []);
});

test("an unnamed draft with new annotations survives an attempted switch", (t) => {
  const { s, switchDatasetProject } = fixture(t);
  s.train.exp = "";
  const draft = s.rows;
  switchDatasetProject(s.projects[1]);
  assert.equal(s.rows, draft);
  assert.equal(s.train.exp, "");
  s.train.exp = "新实验";
  switchDatasetProject(s.projects[1]);
  assert.equal(s.train.exp, "乙");
  assert.equal(s.projects[0].train.exp, "新实验");
  assert.deepEqual(s.projects[0].rows, draft);
});

test("busy and failed deletion leave the current experiment usable", async (t) => {
  const { s, u, db, ipc, deleteDatasetProject, save } = fixture(t);
  const before = db.loadState();
  u.busy = "训练中";
  await assert.rejects(deleteDatasetProject("甲"), /任务结束/);
  u.busy = "";
  ipc.saveSlice = () => {
    throw Error("无法保存");
  };
  await assert.rejects(deleteDatasetProject("甲"), /无法保存/);
  assert.deepEqual(s.train, before.train);
  assert.deepEqual(s.rows, before.rows);
  assert.deepEqual(s.projects, before.projects);
  assert.deepEqual(u.checks, ["甲"]);
  ipc.saveSlice = db.saveSlices;
  await save();
  assert.deepEqual(db.loadState(), before);
});
