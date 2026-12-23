// Only a ticket issued for the current service instance may interrupt it.
// Keep the release -> worker -> restore sequence in the main process so that
// a page change, IPC cancellation or a failed child can't skip cleanup.
const { randomUUID } = require("node:crypto");

function lifecycle(io) {
  let ticket,
    lock,
    cancelled = false,
    quitting = false,
    phase = "";
  let pending = io.read(),
    warning = pending ? "上次训练后服务未恢复，请检查并重试。" : "";
  function status() {
    return { phase, recovery: warning, pending: !!pending };
  }
  function setPhase(next) {
    phase = next;
    io.changed();
  }
  function remember(value) {
    pending = value;
    io.write(value);
  }
  function clear() {
    remember(null);
    warning = "";
  }
  function busy() {
    return !!lock || io.busy() || quitting;
  }
  function exclusive(fn) {
    if (busy()) throw Error("有任务正在运行，请稍后重试。");
    cancelled = false;
    const running = Promise.resolve()
      .then(fn)
      .finally(() => {
        lock = null;
        setPhase("");
      });
    lock = running;
    return running;
  }
  function same(a, b) {
    return (
      a.kind === b.kind &&
      a.engine === b.engine &&
      a.port === b.port &&
      a.id === b.id &&
      a.fast === b.fast &&
      a.identity === b.identity
    );
  }
  async function prepare(purpose) {
    if (!["release", "train", "restart"].includes(purpose))
      throw Error("未知服务操作");
    if (busy()) throw Error("有任务正在运行，请稍后重试。");
    ticket = null;
    const snapshot = await io.inspect();
    if (busy()) throw Error("任务状态已变化，请重试。");
    if (purpose !== "train" && snapshot.kind === "offline")
      throw Error("推理服务已经停止。");
    const token = randomUUID();
    ticket = { snapshot, token, purpose, until: Date.now() + 120000 };
    return { token, kind: snapshot.kind, port: snapshot.port };
  }
  async function confirm(purpose, token) {
    const t = ticket;
    ticket = null;
    if (
      !t ||
      t.purpose !== purpose ||
      t.token !== token ||
      t.until < Date.now()
    )
      throw Error("操作已过期，请重新确认。");
    const current = await io.inspect();
    if (!same(t.snapshot, current))
      throw Error("服务状态已变化，未停止任何新服务。请重新确认。");
    return current;
  }
  async function restore(snapshot) {
    setPhase("restoring");
    try {
      await io.restore(snapshot);
      clear();
      io.log("已恢复推理服务");
      return true;
    } catch (e) {
      warning = "推理服务恢复失败：" + String(e.message || e).slice(0, 160);
      io.log(warning);
      return false;
    }
  }
  function execute(purpose, token, train) {
    return exclusive(async () => {
      setPhase("checking");
      // Validate all training inputs before taking down a healthy server.
      if (train) await train.check();
      if (cancelled) return null;
      const prev = await confirm(purpose, token);
      if (cancelled) return null;
      const running = prev.kind !== "offline";
      const resume = running && purpose !== "release";
      let stopped = false;
      if (resume) remember(prev);
      try {
        if (running) {
          setPhase("releasing");
          if (cancelled) return null;
          await io.stop(prev);
          stopped = true;
          await io.ensureStopped(prev);
          io.log("已释放推理服务显存");
        }
        if (purpose === "release") {
          clear();
          return;
        }
        if (!train || cancelled) return null;
        setPhase("training");
        try {
          return await train.run();
        } finally {
          try {
            await io.refresh();
          } catch (e) {
            io.log("模型列表刷新失败：" + e.message);
          }
        }
      } finally {
        if (resume) {
          if (
            !stopped ||
            (quitting && prev.kind === "owned" && io.releaseOnExit())
          )
            clear();
          else await restore(prev);
        }
      }
    });
  }
  return {
    status,
    prepare,
    execute,
    clear,
    get locked() {
      return !!lock;
    },
    get restoring() {
      return phase === "restoring";
    },
    retry: () =>
      exclusive(async () => {
        if (!pending) throw Error("没有待恢复的服务。");
        await restore(pending);
      }),
    cancel() {
      if (phase !== "restoring") cancelled = true;
    },
    async shutdown() {
      quitting = true;
      cancelled = true;
      await lock?.catch(() => {});
    },
  };
}
module.exports = { lifecycle };
