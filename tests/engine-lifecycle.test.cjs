const { test } = require("node:test");
const assert = require("node:assert/strict");
const { lifecycle } = require("../src/engine-lifecycle.cjs");
function fixture(kind = "owned") {
  let state = {
      kind,
      engine: "E:/fake",
      port: 30011,
      identity: "1234:7",
      fast: true,
      id: 55,
      loaded: ["A", "B"],
    },
    history = [],
    pending = null;
  const work = {
    check: async () => history.push("check"),
    run: async () => {
      history.push("train");
      return "weight";
    },
  };
  const io = {
    busy: () => false,
    log: () => {},
    read: () => pending,
    write: (v) => (pending = v),
    changed: () => {},
    inspect: async () => ({ ...state }),
    async stop(s) {
      assert.equal(state.identity, s.identity);
      history.push("stop");
    },
    async ensureStopped() {
      history.push("offline");
    },
    async refresh() {
      history.push("refresh");
    },
    async restore(v) {
      assert.deepEqual(v, state);
      history.push("restore");
    },
    releaseOnExit: () => true,
  };
  const l = lifecycle(io);
  const exec = async () =>
    l.execute("train", (await l.prepare("train")).token, work);
  return { l, io, work, history, state, exec, pending: () => pending };
}
for (const kind of ["owned", "original", "offline"]) {
  test(kind + " preserves state during training", async () => {
    const { l, history, exec, pending } = fixture(kind);
    assert.equal(await exec(), "weight");
    assert.deepEqual(
      history,
      kind === "offline"
        ? ["check", "train", "refresh"]
        : ["check", "stop", "offline", "train", "refresh", "restore"],
    );
    assert.equal(pending(), null);
    assert.equal(l.locked, false);
  });
}
test("manual release is not undone", async () => {
  const { l, history } = fixture("original");
  const t = await l.prepare("release");
  await l.execute("release", t.token);
  assert.deepEqual(history, ["stop", "offline"]);
  await assert.rejects(l.execute("release", t.token), /过期/);
});
test("never stops an unknown or replaced service", async () => {
  for (const key of ["identity", "id", "port", "engine", "kind", "fast"]) {
    const { l, history, state } = fixture("original");
    const ticket = await l.prepare("train");
    state[key] = "changed";
    await assert.rejects(l.execute("train", ticket.token), /变化/);
    assert.deepEqual(history, []);
  }
  const { l, io, history } = fixture("original");
  io.inspect = async () => {
    throw Error("unknown");
  };
  await assert.rejects(l.prepare("train"), /unknown/);
  assert.deepEqual(history, []);
});
test("invalid data or refused shutdown leaves service untouched", async () => {
  const { l, work, history, io, exec } = fixture();
  work.check = async () => {
    throw Error("incomplete dataset");
  };
  await assert.rejects(exec(), /incomplete dataset/);
  assert.deepEqual(history, []);
  work.check = async () => {};
  io.stop = async () => {
    throw Error("other client");
  };
  await assert.rejects(exec(), /other client/);
  assert.deepEqual(history, []);
  assert(!l.status().pending);
});
test("training failure keeps original error and restores inference", async () => {
  const { work, history, exec } = fixture("original");
  work.run = async () => {
    throw Error("loss failed");
  };
  await assert.rejects(exec(), /loss failed/);
  assert.deepEqual(history, ["check", "stop", "offline", "refresh", "restore"]);
});
test("cancellation between shutdown and training still restores", async () => {
  const { l, io, history, exec } = fixture();
  io.ensureStopped = async () => l.cancel();
  assert.equal(await exec(), null);
  assert.deepEqual(history, ["check", "stop", "restore"]);
});
test("recovery errors preserve weights and allow retry", async () => {
  const { l, io, exec, pending } = fixture();
  io.restore = async () => {
    throw Error("timeout");
  };
  assert.equal(await exec(), "weight");
  assert.match(l.status().recovery, /timeout/);
  assert(pending());
  io.restore = async () => {};
  const again = lifecycle(io);
  assert(again.status().pending);
  await again.retry();
  assert.equal(pending(), null);
  assert(!again.status().recovery);
});
test("second task rejected, no duplicate load", async () => {
  const { l, work, exec } = fixture();
  work.run = async () => {
    assert.throws(() => l.execute("train", "again", work), /任务/);
    await assert.rejects(l.prepare("release"), /任务/);
  };
  await exec();
});
test("failed release verification never starts worker", async () => {
  const { io, exec, history } = fixture();
  io.ensureStopped = async () => {
    throw Error("port reused");
  };
  await assert.rejects(exec(), /port reused/);
  assert.deepEqual(history, ["check", "stop", "restore"]);
});
