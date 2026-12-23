import React, { useEffect } from "react";
import { Power, RefreshCw, Server, Plug, FileText } from "lucide-react";
import { u, view, service, save, call, error, toast, gpu } from "./store";
import { Row, confirmAction } from "./widgets";

export function blocked() {
  return !!(
    u.enginePlan ||
    u.engineAction ||
    u.busy ||
    u.running ||
    u.service.phase ||
    u.service.starting
  );
}
export function engineLabel() {
  return (
    {
      checking: u.job === "train" ? "检查训练条件" : "检查推理服务",
      releasing: "正在释放显存",
      training: "训练中",
      restoring: "正在恢复推理",
    }[u.service.phase] ||
    {
      release: "正在释放显存",
      restart: "正在重启",
      restartOriginal: "正在重启",
      start: "正在启动",
      retryRestore: "正在恢复推理",
    }[u.engineAction] ||
    (u.service.starting
      ? "正在启动"
      : u.service.online
        ? "本地运行中"
        : "服务未连接")
  );
}

export function useGpuMeter() {
  useEffect(() => {
    let pending = false;
    const tick = async () => {
      if (!u.hidden && !document.hidden && !pending) {
        pending = true;
        try {
          await gpu();
        } finally {
          pending = false;
        }
      }
    };
    void tick();
    const timer = setInterval(tick, 4000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
}

export async function prepareRelease(purpose: string) {
  if (blocked()) return;
  u.enginePlan = true;
  u.err = "";
  u.retry = null;
  view();
  try {
    await save();
    return await call("planRelease", { purpose });
  } catch (e) {
    error(e);
  } finally {
    u.enginePlan = false;
    view();
  }
}

async function changeEngine(action: string) {
  if (blocked()) return;
  let token: string | undefined;
  try {
    if (
      action === "release" ||
      (action === "restart" && u.service.online && !u.service.owned)
    ) {
      const ticket = await prepareRelease(action);
      if (!ticket) return;
      if (ticket.kind === "original") {
        const restart = action === "restart";
        const ok = await confirmAction({
          title: restart ? "重启原版服务" : "释放推理显存",
          icon: <Power />,
          subject: "GPT-SoVITS 原版配音服务",
          meta: "127.0.0.1:" + ticket.port + " · local_tts.py",
          note:
            "这会中断原版网页的连接。请确认没有其他配音任务。" +
            (restart
              ? "停止后会重新启动原版服务。"
              : "再次配音时可在此启动声屿引擎。"),
          action: restart ? "确认重启" : "停止并释放显存",
        });
        if (!ok) return;
        if (restart) action = "restartOriginal";
      } else if (action === "restart") {
        throw Error("服务归属已变化，请重试");
      }
      token = ticket.token;
    }
    if (blocked()) return;
    u.err = "";
    u.retry = null;
    await service(action, token);
    if (action !== "probe") await gpu();
    if (!u.service.error && !u.service.recovery) {
      if (action === "release") toast("推理服务已停止，显存已释放");
      else if (action !== "probe") toast("推理服务已就绪");
    }
  } catch (e) {
    await service().catch(() => {});
    error(e);
  }
}
// Invoked only when the original server has no registration for a new weight.
export async function useStudioForWeight(name: string) {
  const t = await prepareRelease("release");
  if (!t || t.kind !== "original") return false;
  if (
    !(await confirmAction({
      title: "切换到声屿引擎",
      icon: <Server />,
      subject: name,
      meta: "原版服务 · 127.0.0.1:" + t.port,
      note: "原版服务没有登记此权重。确认没有其他配音任务后，可停止原版服务并用声屿加载该模型。",
      action: "切换并加载",
    }))
  )
    return false;
  await service("release", t.token);
  await service("start");
  if (!u.service.owned || !u.service.online)
    throw Error(u.service.error || "声屿引擎未能启动，请进入服务设置重试。");
  return true;
}

export function ReleaseButton() {
  return (
    <button
      className="releaseEngine"
      title="停止当前配音服务，释放其占用的显存"
      disabled={blocked() || !u.service.online}
      onClick={() => changeEngine("release")}
    >
      <Power size={16} />
      一键释放显存
    </button>
  );
}
export function Recovery() {
  const st = u.service;
  if (!st.recovery && !u.modelWarning) return null;
  return (
    <Row cls="engineRecovery">
      <span role="alert">{st.recovery || u.modelWarning}</span>
      {st.pending && (
        <button
          disabled={blocked()}
          onClick={() => changeEngine("retryRestore")}
        >
          <RefreshCw size={15} />
          重试恢复
        </button>
      )}
      <button onClick={() => call("open", st.logPath)}>查看日志</button>
    </Row>
  );
}
export function GpuStatus() {
  useGpuMeter();
  const [name, used, total] = u.gpu;
  const ok = name && Number.isFinite(+used) && +total > 0;
  return (
    <div className="gpuStatus">
      <div className="row">
        <span>{name || "显存"}</span>
        <small>
          {ok
            ? "已用 " +
              used +
              " / " +
              total +
              " MiB　可用 " +
              Math.max(0, total - used) +
              " MiB"
            : "暂时无法读取显存"}
        </small>
      </div>
      {ok && (
        <meter aria-label="整卡显存使用量" value={+used} min={0} max={+total} />
      )}
    </div>
  );
}
export function ServiceButtons() {
  const st = u.service,
    busy = blocked();
  return (
    <>
      <Row cls="engineCommands">
        <button
          data-intent="primary"
          disabled={busy || st.online}
          onClick={() => changeEngine("start")}
        >
          <Server size={16} />
          启动
        </button>
        <ReleaseButton />
        <button
          disabled={busy || !st.online}
          onClick={() => changeEngine("restart")}
        >
          <RefreshCw size={15} />
          重启
        </button>
        <button disabled={busy} onClick={() => changeEngine("probe")}>
          <Plug aria-hidden="true" />
          重试连接
        </button>
        <button onClick={() => call("open", st.logPath)}>
          <FileText aria-hidden="true" />
          日志
        </button>
      </Row>
      <Recovery />
      {st.online && !st.owned && (
        <small>
          原版服务保持独立。释放显存前会请你确认，退出声屿时不会关闭它。
        </small>
      )}
    </>
  );
}
