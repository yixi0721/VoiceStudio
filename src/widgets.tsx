import React, { useEffect, useState, useRef } from "react";
import {
  ChevronDown,
  ChevronRight,
  FolderOpen,
  Play,
  Pause,
  X,
  SlidersHorizontal,
  Check,
  RotateCcw,
  Upload,
  Download,
  LoaderCircle,
  MoreHorizontal,
  Volume2,
  VolumeX,
  Repeat,
  Folder,
  Copy,
  AudioLines,
  ArrowRight,
  Star,
  Trash2,
} from "lucide-react";
import {
  s,
  u,
  call,
  set,
  view,
  update,
  toast,
  choose,
  pick,
  parentDirectory,
  modal,
  task,
  sec,
  peaks,
  audio,
  play,
  toggle,
  exportBox,
  blob,
  clone,
  uid,
  save,
  service,
  cancel,
  selectCandidateTake,
} from "./store";
export function Icon({ i: I, label, on, cls = "", ...rest }: any) {
  return (
    <button
      type="button"
      className={"icon " + cls}
      aria-label={label}
      title={label}
      onClick={on}
      {...rest}
    >
      <I size={17} />
    </button>
  );
}
export function Row({ children, cls = "" }: any) {
  return <div className={"row " + cls}>{children}</div>;
}
export function Box({ children, cls = "" }: any) {
  return <section className={"box " + cls}>{children}</section>;
}
export function Fold({
  name = "高级设置",
  children,
  icon: I = SlidersHorizontal,
}: any) {
  return (
    <details className="box">
      <summary>
        <I size={18} />
        {name}
        <ChevronRight className="arrow" size={16} />
      </summary>
      {children}
    </details>
  );
}
export function Field({
  o,
  k,
  name,
  list,
  min,
  max,
  step,
  range = false,
  suffix = "",
  type,
  on,
  placeholder,
  disabled = false,
}: any) {
  let val = o[k],
    change = (v) => (on ? on(v) : set(o, k, v)),
    id = React.useId();
  const check = type === "check" || typeof val === "boolean",
    num = type === "number" || min !== undefined || typeof val === "number";
  const opts = list?.map((x) => (Array.isArray(x) ? x : [x, x]));
  return (
    <label
      className={
        "field " +
        (range ? "range " : "") +
        (check && !opts ? "check " : "") +
        (disabled ? "disabled" : "")
      }
      htmlFor={id}
    >
      <span>{name}</span>
      {opts ? (
        <select
          id={id}
          disabled={disabled}
          value={val ?? ""}
          onChange={(e) => change(opts[e.target.selectedIndex][0])}
        >
          {opts.map(([a, b]) => (
            <option key={a} value={a}>
              {b}
            </option>
          ))}
        </select>
      ) : check ? (
        <input
          id={id}
          disabled={disabled}
          type="checkbox"
          checked={!!val}
          onChange={(e) => change(e.target.checked)}
        />
      ) : range ? (
        <>
          <Precision
            {...{ name, k, val, min, max, step, suffix, disabled, change }}
          />
          <input
            id={id}
            disabled={disabled}
            type="range"
            min={min}
            max={max}
            step={step}
            value={val}
            style={{ "--fill": ((val - min) / (max - min)) * 100 + "%" } as any}
            onChange={(e) => change(+e.target.value)}
          />
        </>
      ) : (
        <input
          id={id}
          disabled={disabled}
          type={num ? "number" : "text"}
          min={min}
          max={max}
          step={step || "any"}
          value={val ?? ""}
          placeholder={placeholder}
          onChange={(e) => change(num ? +e.target.value : e.target.value)}
          onBlur={() => {
            if (num)
              change(
                Math.max(min ?? -Infinity, Math.min(max ?? Infinity, +o[k])),
              );
          }}
        />
      )}
    </label>
  );
}
export function Dir({
  o,
  k = "output",
  name = "输出目录",
  type = "folder",
  fallbackPath = k === "output" ? u.service.data + "\\Outputs" : "",
}: any) {
  const current = typeof o[k] === "string" ? o[k] : "";
  const path = current || fallbackPath;
  return (
    <button
      className="field dir"
      title={path}
      onClick={async () => {
        const dir = type === "folder" ? current : parentDirectory(current);
        const f = await pick(type, dir, fallbackPath);
        if (f) set(o, k, f);
      }}
    >
      <span>{name}</span>
      <small>{path?.split(/[\\/]/).pop() || path || "选择"}</small>
      <FolderOpen size={15} />
    </button>
  );
}
export function Avatar({ v, big = false }: any) {
  const [url, put] = useState("");
  useEffect(() => {
    let x = "",
      dead = false;
    if (v?.cover)
      call("bytes", v.cover)
        .then((b) => {
          if (!dead) put((x = blob(b, v.cover)));
        })
        .catch(() => {});
    else put("");
    return () => {
      dead = true;
      URL.revokeObjectURL(x);
    };
  }, [v?.cover]);
  return (
    <span
      className={"avatar " + (big ? "big" : "")}
      style={
        url
          ? { backgroundImage: 'url("' + url + '")' }
          : {
              filter:
                "hue-rotate(" +
                (v?.id === "sys" ? 0 : (v?.id?.charCodeAt(0) || 0) * 5) +
                "deg)",
            }
      }
    />
  );
}
export { Wave, Listen, Player } from "./playback";
import { ExpandedPlayer } from "./playback";
import { initial, expDefaults } from "./store";
import { buildExportSrt } from "./subtitles";
function Precision({ val, min, max, step, change, name, suffix, k, disabled }) {
  const [draft, edit] = useState<string | null>(null);
  const digits = (String(step).split(".")[1] || "").length;
  const origin = initial[k] ?? expDefaults[k] ?? (k === "agg" ? 10 : 12);
  function commit(text) {
    const n = Number(text);
    if (text.trim() && Number.isFinite(n)) {
      const snap = min + Math.round((n - min) / step) * step;
      change(+Math.max(min, Math.min(max, snap)).toFixed(digits));
    }
    edit(null);
  }
  return (
    <div className="precise">
      <Icon
        i={RotateCcw}
        label={"恢复默认" + name}
        on={(e) => {
          e.preventDefault();
          edit(null);
          change(origin);
        }}
      />
      <input
        disabled={disabled}
        inputMode="decimal"
        aria-label={name + "精确数值"}
        value={
          draft ??
          Number(val).toFixed(
            step >= 1 ? 0 : Number.isInteger(val * 10) ? 1 : digits,
          )
        }
        onFocus={(e) => e.target.select()}
        onChange={(e) => edit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            edit(null);
            e.currentTarget.value = String(val);
            e.currentTarget.blur();
          }
        }}
        onBlur={(e) => commit(e.target.value)}
      />
      {suffix}
    </div>
  );
}
export function Output({ o }: any) {
  return (
    <>
      <Field
        o={o}
        k="fmt"
        name="格式"
        list={["wav", "mp3", "flac", "m4a", "ogg"].map((x) => [
          x,
          x.toUpperCase(),
        ])}
      />
      <Field
        name="采样率"
        o={o}
        k="rate"
        list={[[0, "保持原始"], 16000, 22050, 24000, 32000, 44100, 48000]}
      />
      <Field
        name="声道"
        o={o}
        k="ch"
        list={[
          [0, "保持原始"],
          [1, "单声道"],
          [2, "立体声"],
        ]}
      />
      {!["flac", "wav"].includes(o.fmt) && (
        <Field
          o={o}
          k="kbps"
          name="比特率 kbps"
          list={[96, 128, 192, 256, 320]}
        />
      )}
      <Field
        o={o}
        name="增益"
        range
        suffix=" dB"
        min={-20}
        max={12}
        step={1}
        k="gain"
      />
      <Field o={o} k="norm" name="响度归一化（EBU R128）" />
      <Fold name="人声后期效果">
        <Field o={o} k="highpass" name="低频切除（80 Hz）" />
        <Field o={o} k="deess" name="柔和去齿音" />
        <Field o={o} k="comp" name="人声动态压缩" />
        <Field o={o} k="room" name="自然空间感" />
      </Fold>
      <Dir o={o} />
    </>
  );
}
export function Actions({ children }: any) {
  return <div className="actions">{children}</div>;
}
export function ExportDialog() {
  const o = u.ex,
    items = u.exports;
  const timed = items.every((x) => x.times);
  const canSrt =
    (items.length === 1 || o.merge) &&
    items.some((x) => (x?.text || x?.name || "").trim());
  return (
    <>
      <Field name="文件名" o={o} k="pattern" />
      {items.length > 1 && (
        <>
          <small>{"{n} 为编号，{name} 为原文件名"}</small>
          <Field name="合并导出" o={o} k="merge" />
          {o.merge && (
            <>
              {timed && (
                <Field name="保留字幕时间轴" type="check" o={o} k="timeline" />
              )}
              {!o.timeline && (
                <Field name="间隔（秒）" o={o} k="gap" min={0} max={60} />
              )}
              <Field
                name="均衡各句响度"
                type="check"
                o={o}
                k="levelSegments"
              />
            </>
          )}
        </>
      )}
      {canSrt && (
        <Field
          name="同时生成同步 SRT 字幕"
          type="check"
          o={o}
          k="exportSrt"
        />
      )}
      <Output o={o} />
      <Actions>
        <button
          disabled={!!u.busy}
          className="primary"
          onClick={() =>
            task(
              {
                ...o,
                mode: "导出",
                op: o.merge ? "merge" : "export",
                files: items.map((x) => x.path),
                times: o.merge && o.timeline ? items.map((x) => x.times) : null,
              },
              "导出中",
              async (r) => {
                let srtSaved = "";
                if (canSrt && o.exportSrt && r?.[0]?.path) {
                  const srtContent = buildExportSrt(items, {
                    gap: o.gap,
                    timeline: o.timeline,
                    merge: o.merge,
                  });
                  if (srtContent) {
                    srtSaved = await call("writeSidecarSrt", {
                      audioPath: r[0].path,
                      text: srtContent,
                    });
                  }
                }
                modal("");
                s.lastExport = r[0].path.slice(0, r[0].path.lastIndexOf("\\"));
                update();
                toast(srtSaved ? "已导出音频与同步 SRT 字幕" : "已导出音频");
              },
            )
          }
        >
          <Download />
          导出
        </button>
      </Actions>
    </>
  );
}
type ConfirmOptions = {
  title: string;
  icon: React.ReactNode;
  subject: string;
  meta: string;
  hint?: string;
  note: string;
  action: string;
  danger?: boolean;
};
type Confirmation = ConfirmOptions & {
  accepted: boolean;
  resolve: (accepted: boolean) => void;
};

// Only the rendered dialog owns the decision. Closing or dismissing it is safe.
export function confirmAction(
  options: ConfirmOptions,
  fromModal = "",
): Promise<boolean> {
  if (u.modal !== fromModal || u.closing || u.confirmation)
    return Promise.resolve(false);
  return new Promise((resolve) => {
    modal(options.title, {
      confirmation: { ...options, accepted: false, resolve },
    });
  });
}

type ConfirmBodyProps = Omit<ConfirmOptions, "title"> & {
  children?: React.ReactNode;
  busy?: boolean;
  failure?: string;
  onConfirm: () => void;
};
export function ConfirmBody({
  icon,
  subject,
  meta,
  hint,
  note,
  action,
  danger,
  busy,
  failure,
  children,
  onConfirm,
}: ConfirmBodyProps) {
  return (
    <div className="confirmBody">
      <div className="confirmSummary">
        <div className="confirmGlyph" aria-hidden="true">
          {icon}
        </div>
        <div className="flex">
          <b title={hint || subject}>{subject}</b>
          <small title={meta}>{meta}</small>
        </div>
      </div>
      {children}
      {note && (
        <p className="confirmNote" role="status">
          {note}
        </p>
      )}
      {failure && (
        <p className="error" role="alert">
          {failure}
        </p>
      )}
      <Actions>
        <button
          type="button"
          className="cancelConfirm"
          disabled={busy}
          onClick={() => modal("")}
        >
          取消
        </button>
        <button
          type="button"
          className={"primary" + (danger ? " danger" : "")}
          disabled={busy}
          onClick={onConfirm}
        >
          {action}
        </button>
      </Actions>
    </div>
  );
}

export function Dialog({ children }: any) {
  const request: Confirmation | undefined = u.confirmation;
  const confirming = Boolean(request || u.historyRemoval);
  let ref = useRef<HTMLDialogElement>(null);
  React.useLayoutEffect(() => {
    const el = ref.current,
      prior = document.activeElement as HTMLElement;
    el.showModal();
    if (confirming)
      el.querySelector<HTMLButtonElement>(".cancelConfirm")?.focus({
        preventScroll: true,
      });
    return () => {
      el.close();
      if (prior?.isConnected) prior.focus({ preventScroll: true });
      // Wait until the overlay has left the top layer before the next operation.
      if (request && u.confirmation === request) {
        u.confirmation = null;
        request.resolve(request.accepted);
      }
    };
  }, []);
  const locked = !!u.historyRemoval?.locked;
  const close = () => {
    if (!locked) modal("");
  };
  return (
    <dialog
      ref={ref}
      className={confirming ? "confirmDialog" : undefined}
      aria-label={u.modal}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <Row>
        <h2>{u.modal}</h2>
        <Icon i={X} label="关闭" disabled={locked} on={close} />
      </Row>
      {request ? (
        <ConfirmBody
          {...request}
          onConfirm={() => {
            if (u.closing || request.accepted) return;
            request.accepted = true;
            modal("");
          }}
        />
      ) : (
        children
      )}
      {u.modal === "正在播放" && <ExpandedPlayer />}
      {u.modal === "错误详情" && (
        <>
          <p className="error">{u.err}</p>
          <pre>{u.detail}</pre>
          <button onClick={() => call("open", u.service.logPath)}>
            查看日志
          </button>
        </>
      )}
      {u.modal === "导出音频" && <ExportDialog />}
      {u.modal === "播放选项" && (
        <>
          <button
            onClick={() => {
              audio.loop = !audio.loop;
              view();
            }}
          >
            <Repeat />
            {audio.loop ? "关闭循环" : "循环播放"}
          </button>
          <button onClick={() => call("open", u.track.path)}>
            <Folder />
            打开所在目录
          </button>
          <button
            onClick={() =>
              navigator.clipboard
                .writeText(u.track.path)
                .then(() => toast("已复制"))
            }
          >
            <Copy />
            复制路径
          </button>
        </>
      )}
      {u.busy && !confirming && (
        <Row>
          <small role="status">{u.progressText || u.busy}</small>
          {u.service.phase !== "restoring" && (
            <button disabled={u.cancelled} onClick={cancel}>
              取消任务
            </button>
          )}
        </Row>
      )}
      {u.err && !confirming && u.modal !== "错误详情" && (
        <p className="error">{u.err}</p>
      )}
    </dialog>
  );
}
export function TakeBar({ rec, o, row }: { rec: any; o: any; row?: any }) {
  if (!rec) return null;
  const cands: any[] = rec.candidates || [];
  const ver = rec.verification;
  const hasSeed = Number.isFinite(rec.usedSeed) && rec.usedSeed > 0;
  if (cands.length <= 1 && !ver && !hasSeed) return null;
  return (
    <div className="takeBar inline" role="region" aria-label="生成候选与质检">
      {cands.length > 1 &&
        cands.map((c, idx) => {
          const active = rec.path === c.path;
          const sc = c.verification?.score;
          return (
            <button
              key={c.path || idx}
              className={active ? "selected" : ""}
              aria-pressed={active}
              onClick={() => selectCandidateTake(rec, c, row)}
            >
              候选 {idx + 1}
              {sc != null ? ` · ${Math.round(sc * 100)}%` : ""}
            </button>
          );
        })}
      {cands.length <= 1 && ver && (
        <small className={ver.passed ? "" : "error"}>
          质检 {Math.round((ver.score || 0) * 100)}%
          {ver.attempts > 1 ? `（第 ${ver.attempts} 次通过）` : ""}
          {!ver.passed && ver.reason ? ` · ${ver.reason}` : ""}
        </small>
      )}
      {hasSeed && (
        <button
          title="将此次合成的随机种子应用到声音设置"
          onClick={() => {
            set(o, "seed", rec.usedSeed);
            toast("已锁定随机种子：" + rec.usedSeed);
          }}
        >
          锁定种子 {rec.usedSeed}
        </button>
      )}
    </div>
  );
}
export function Banner() {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!u.busy || u.hidden) return;
    let id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [u.busy, u.hidden]);
  if (u.modal || (!u.busy && !u.err && !u.notice)) return null;
  if (u.job === "tts" && s.page === 0 && !u.running) return null;
  return (
    <div role="status" className="banner" key={u.err || u.busy || u.notice}>
      {u.busy ? (
        <>
          <LoaderCircle className="spin" />
          <span>{u.progressText || u.busy}</span>
          {sec((Date.now() - u.busyStart) / 1000)}
          {u.service.phase !== "restoring" && (
            <button disabled={u.cancelled} onClick={cancel}>
              取消
            </button>
          )}
        </>
      ) : u.err ? (
        <>
          <span title={u.err}>{u.err}</span>
          <button onClick={() => modal("错误详情")}>详情</button>
          {u.retry && <button onClick={u.retry}>重试</button>}
          <Icon i={X} label="关闭" on={() => set(u, "err", "")} />
        </>
      ) : (
        <>
          {u.notice}
          {u.undoAction && (
            <button
              onClick={() => {
                u.undoAction();
                toast("已撤销");
              }}
            >
              撤销
            </button>
          )}
        </>
      )}
    </div>
  );
}
