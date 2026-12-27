import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Timer, Gauge, Sparkles, RotateCcw, X, Trash2, Check } from "lucide-react";
import { s, u, call, modal, toast, voices } from "./store";
import {
  findCues,
  replacement,
  type Cue,
  type Kind,
  pauseMin,
  pauseMax,
  speedMin,
  speedMax,
} from "./cues";

type Target = HTMLTextAreaElement | HTMLInputElement;
type Edit = {
  field: Target;
  from: number;
  to: number;
  original: string;
  kind: Kind;
  cue?: Cue;
  x: number;
  y: number;
  bottom: number;
};
const eventName = "studio:edit-timing";
function request(field: Target, kind: Kind, rect: DOMRect, cue?: Cue) {
  if (!field || field.disabled) return;
  let from = field.selectionStart || 0,
    to = field.selectionEnd || 0;
  const all = findCues(field.value);
  if (!cue && from === to)
    cue = all.find((c) => c.start < from && from < c.end);
  if (cue) {
    from = cue.start;
    to = cue.end;
    kind = cue.kind;
  } else {
    // Avoid splitting the syntax if a selection begins or ends inside a tag.
    from = all.find((c) => c.start < from && from < c.end)?.start ?? from;
    to = all.find((c) => c.start < to && to < c.end)?.end ?? to;
    if (kind === "pause") from = to;
  }
  window.dispatchEvent(
    new CustomEvent<Edit>(eventName, {
      detail: {
        field,
        from,
        to,
        original: field.value,
        kind,
        cue,
        x: rect.x,
        y: rect.top,
        bottom: rect.bottom,
      },
    }),
  );
}

// Keep the native input responsible for IME, text selection, copy and undo.
// The synchronized, non-interactive mirror adds background highlights only.
export function CueInput({ single = false, ...props }: any) {
  const field = useRef<Target>(null),
    mirror = useRef<HTMLDivElement>(null);
  const value = props.value || "";
  const cues = useMemo(() => findCues(value), [value]);
  const mirrorText = useMemo(() => {
    let start = 0;
    const spans: React.ReactNode[] = [];
    for (const cue of cues) {
      spans.push(
        value.slice(start, cue.start),
        <mark key={cue.start} className={cue.invalid ? "invalid" : cue.kind}>
          {value.slice(cue.start, cue.end)}
        </mark>,
      );
      start = cue.end;
    }
    spans.push(value.slice(start) + "\u200b");
    return spans;
  }, [value, cues]);
  function sync() {
    const a = field.current,
      m = mirror.current;
    if (!a || !m) return;
    m.scrollTop = a.scrollTop;
    m.scrollLeft = a.scrollLeft;
  }
  useLayoutEffect(() => {
    const a = field.current,
      m = mirror.current;
    if (!a || !m) return;
    function size() {
      const st = getComputedStyle(a);
      for (const key of [
        "fontFamily",
        "fontSize",
        "fontWeight",
        "letterSpacing",
        "lineHeight",
        "textIndent",
        "tabSize",
        "paddingTop",
        "paddingRight",
        "paddingBottom",
        "paddingLeft",
        "wordSpacing",
        "overflowWrap",
        "wordBreak",
      ] as const)
        m.style[key] = st[key];
      Object.assign(m.style, {
        left: a.offsetLeft + a.clientLeft + "px",
        top: a.offsetTop + a.clientTop + "px",
        width: a.clientWidth + "px",
        height: a.clientHeight + "px",
      });
      sync();
    }
    const resize = new ResizeObserver(size);
    resize.observe(a);
    size();
    return () => resize.disconnect();
  }, [value, s.opt.size, single]);
  const Tag: any = single ? "input" : "textarea";
  return (
    <div className={"cueField " + (single ? "cueSingle" : "cueMulti")}>
      <Tag
        {...props}
        value={value}
        data-rhythm=""
        ref={field}
        onScroll={sync}
        onClick={(e) => {
          const a = field.current;
          if (
            !mirror.current ||
            a.selectionStart !== a.selectionEnd ||
            !e.detail
          )
            return;
          // Clicks beyond the last character of a line should not edit its final cue.
          const marks = mirror.current.querySelectorAll("mark");
          for (let i = 0; i < marks.length; i++) {
            const box = Array.from(marks[i].getClientRects()).find(
              (r) =>
                e.clientX >= r.left &&
                e.clientX <= r.right &&
                e.clientY >= r.top &&
                e.clientY <= r.bottom,
            );
            if (box) {
              request(a, cues[i].kind, box, cues[i]);
              break;
            }
          }
        }}
      />
      {!!cues.length && (
        <div className="cueEcho" ref={mirror} aria-hidden="true">
          {mirrorText}
        </div>
      )}
    </div>
  );
}

export function CueTools() {
  const [edit, open] = useState<Edit | null>(null);
  const [value, change] = useState("");
  const pop = useRef<HTMLDivElement>(null),
    tools = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null);
  const last = useRef<Target>(null);
  function start(kind: Kind, anchor?: HTMLElement) {
    const prior = last.current;
    const field =
      prior?.isConnected && !prior.disabled
        ? prior
        : document.querySelector<Target>("main textarea[data-rhythm]");
    if (!field) return;
    request(field, kind, (anchor || tools.current).getBoundingClientRect());
  }
  useEffect(() => {
    const remember = (e: FocusEvent) => {
      if ((e.target as Element)?.matches?.("[data-rhythm]"))
        last.current = e.target as Target;
    };
    function shortcut(e: KeyboardEvent) {
      if (
        u.modal ||
        e.isComposing ||
        e.defaultPrevented ||
        document.querySelector(":popover-open,select:open") ||
        !e.ctrlKey ||
        !e.shiftKey ||
        e.altKey
      )
        return;
      if (e.key.toLowerCase() !== "p") return;
      e.preventDefault();
      if (!e.repeat) start("pause");
    }
    function prepare(e: CustomEvent<Edit>) {
      const item = e.detail;
      const current = s.page === 1 ? s.queue[u.qIndex]?.params : s.tts;
      if (item.kind === "emotion") {
        const v = voices(current);
        const firstSlot = v?.emotions?.[0]?.label || "开心";
        change(item.cue?.label || firstSlot);
      } else {
        change(
          String(
            item.cue?.value ||
              (item.kind === "pause" ? 0.5 : current?.speed || 1),
          ),
        );
      }
      open(item);
    }
    window.addEventListener(eventName, prepare);
    document.addEventListener("focusin", remember);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener(eventName, prepare);
      document.removeEventListener("focusin", remember);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);
  useLayoutEffect(() => {
    const el = pop.current;
    if (!edit || !el) return;
    const hide = () => {
      if (!el.matches(":popover-open")) open(null);
    };
    const close = () => {
      if (el.matches(":popover-open")) el.hidePopover();
    };
    el.addEventListener("toggle", hide);
    window.addEventListener("resize", close);
    el.showPopover();
    const { width, height } = el.getBoundingClientRect();
    const top =
      edit.y > height + 16
        ? edit.y - height - 8
        : Math.min(innerHeight - height - 8, edit.bottom + 8);
    Object.assign(el.style, {
      left: Math.max(8, Math.min(innerWidth - width - 8, edit.x)) + "px",
      top: Math.max(8, top) + "px",
    });
    input.current?.focus({ preventScroll: true });
    input.current?.select();
    return () => {
      el.removeEventListener("toggle", hide);
      window.removeEventListener("resize", close);
      close();
    };
  }, [edit]);
  const pause = edit?.kind === "pause",
    emo = edit?.kind === "emotion",
    reset = edit?.kind === "reset" || edit?.kind === "emotionReset";
  const min = pause ? pauseMin : speedMin,
    max = pause ? pauseMax : speedMax;
  const activeParams = s.page === 1 ? s.queue[u.qIndex]?.params : s.tts;
  const activeVoice = voices(activeParams);
  const emotionChoices: string[] = Array.from(
    new Set([
      ...((activeVoice?.emotions || []).map((x: any) => x.label).filter(Boolean)),
      "开心",
      "愤怒",
      "悲伤",
      "平静",
      "低语",
      "激动",
    ]),
  ).slice(0, 9);
  const valid = emo
    ? /^[^\s【】\[\]]{1,16}$/.test(value.trim())
    : Number(value) >= min &&
      Number(value) <= max &&
      (pause
        ? /^(?:\d+\.?\d{0,3}|\.\d{1,3})$/
        : /^(?:\d+\.?\d{0,2}|\.\d{1,2})$/
      ).test(value);
  function dismiss() {
    pop.current?.hidePopover();
    open(null);
    edit?.field?.focus({ preventScroll: true });
  }
  function apply(
    action: Kind | "delete",
    number = Number(value),
    emoLabel = value.trim(),
  ) {
    const { field, original, from, to, cue } = edit;
    dismiss();
    if (!field.isConnected || field.disabled || field.value !== original)
      return toast("文案已更新，请重新选择位置");
    const insert =
      action === "delete"
        ? ""
        : replacement(
            original,
            from,
            cue ? from : to,
            action,
            number,
            emoLabel,
          );
    // Native insertText creates one undoable edit, including wrapped selections.
    field.setSelectionRange(from, to);
    if (
      !document.execCommand(insert ? "insertText" : "delete", false, insert)
    ) {
      field.setRangeText(insert, from, to, "end");
      field.dispatchEvent(
        new InputEvent("input", {
          bubbles: true,
          inputType: insert ? "insertText" : "deleteContentForward",
          data: insert,
        }),
      );
    }
    field.dispatchEvent(new Event("scroll"));
  }
  return (
    <>
      <div className="cueTools inline" ref={tools}>
        <button
          title="插入停顿 · Ctrl+Shift+P"
          aria-label="插入停顿"
          onClick={(e) => start("pause", e.currentTarget)}
        >
          <Timer />
          <span>插入停顿</span>
        </button>
        <button
          title="局部语速 · 选中文字可只调整选区"
          aria-label="局部语速"
          onClick={(e) => start("speed", e.currentTarget)}
        >
          <Gauge />
          <span>局部语速</span>
        </button>
        <button
          title="行内情绪切换 · 关联当前音色的情绪参考槽位"
          aria-label="行内情绪"
          onClick={(e) => start("emotion", e.currentTarget)}
        >
          <Sparkles />
          <span>情绪</span>
        </button>
      </div>
      {edit && (
        <div
          popover="auto"
          ref={pop}
          role="dialog"
          aria-label={pause ? "停顿时间" : emo ? "行内情绪" : "局部语速"}
          className="cueMenu glassPop"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              dismiss();
            }
            if (
              e.key === "Enter" &&
              e.target === input.current &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              if (valid) apply(edit.kind);
            }
          }}
        >
          <div className="cueHeading">
            <strong>
              {edit.kind === "emotionReset"
                ? "恢复默认情绪"
                : reset
                  ? "恢复默认语速"
                  : emo
                    ? edit.cue
                      ? "修改情绪"
                      : "插入情绪"
                    : pause
                      ? edit.cue
                        ? "修改停顿"
                        : "插入停顿"
                      : "局部语速"}
            </strong>
            <button
              className="icon"
              aria-label="关闭标记面板"
              onClick={dismiss}
            >
              <X />
            </button>
          </div>
          {!reset && (
            <>
              <div className="cuePresets">
                {emo
                  ? emotionChoices.map((label) => (
                      <button
                        key={label}
                        aria-pressed={value.trim() === label}
                        onClick={() => apply("emotion", 0, label)}
                      >
                        {label}
                      </button>
                    ))
                  : (pause
                      ? [0.2, 0.3, 0.5, 0.8, 1, 2]
                      : [0.7, 0.8, 0.9, 1, 1.15, 1.3]
                    ).map((n) => (
                      <button
                        key={n}
                        aria-pressed={Number(value) === n}
                        onClick={() => apply(edit.kind, n)}
                      >
                        {n}
                        {pause ? " 秒" : "×"}
                      </button>
                    ))}
              </div>
              <label className="cueNumber">
                {emo ? "情绪标签" : pause ? "自定义时间" : "自定义语速"}
                {emo ? (
                  <input
                    type="text"
                    ref={input}
                    value={value}
                    placeholder="如：开心"
                    onChange={(e) => change(e.target.value)}
                    aria-invalid={!valid}
                  />
                ) : (
                  <input
                    type="number"
                    ref={input}
                    min={min}
                    max={max}
                    step={pause ? 0.001 : 0.01}
                    value={value}
                    onChange={(e) => change(e.target.value)}
                    aria-invalid={!valid}
                  />
                )}
                {emo ? "" : pause ? "秒" : "×"}
              </label>
              <small className={valid ? "" : "error"}>
                {!valid
                  ? emo
                    ? "请输入 1–16 字且不含空格的情绪名"
                    : pause
                      ? "请输入 0.01–60 秒，最多三位小数"
                      : "请输入 0.6–1.65 倍，最多两位小数"
                  : emo
                    ? activeVoice?.emotions?.some(
                        (x: any) =>
                          x.label?.toLowerCase() === value.trim().toLowerCase(),
                      )
                      ? "已匹配当前音色的情绪参考音频"
                      : "未配置同名槽位时，将回退使用该音色主参考音频"
                    : pause
                      ? "标记位置会取代句间停顿"
                      : !edit.cue && edit.from !== edit.to
                        ? "仅调整选中文字，之后自动恢复"
                        : "从这里开始，直到下一处语速标记"}
              </small>
            </>
          )}
          <div className="cueActions">
            {edit.cue && (
              <button onClick={() => apply("delete")}>
                <Trash2 />
                移除
              </button>
            )}
            {!pause && !reset && !edit.cue && edit.from === edit.to && (
              <button
                onClick={() =>
                  apply(emo ? "emotionReset" : "reset")
                }
              >
                <RotateCcw />
                {emo ? "默认情绪" : "恢复默认"}
              </button>
            )}
            {reset ? (
              <button onClick={dismiss}>保留</button>
            ) : (
              <button
                className="primary"
                disabled={!valid}
                onClick={() => apply(edit.kind)}
              >
                <Check />
                {edit.cue ? "更新" : "插入"}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export async function previewCues(text: string, o: any) {
  const plan = await call("run", {
    op: "cuePreview",
    text,
    speed: o.speed,
    emotion: o.emotion || "",
  });
  modal("节奏预览", { plan });
}
export function CuePreview() {
  return (
    <div className="cuePreview scroll">
      {u.plan.phrases.map(({ pause, speed, emotion, text }: any, i: number) => (
        <React.Fragment key={i}>
          {pause != null && <small>停顿 {pause / 1000} 秒</small>}
          <div>
            <b>
              {speed}×{emotion ? " · " + emotion : ""}
            </b>
            <span>{text}</span>
          </div>
        </React.Fragment>
      ))}
      {!!u.plan.tail && <small>停顿 {u.plan.tail / 1000} 秒</small>}
    </div>
  );
}
