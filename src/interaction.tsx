import React, { useEffect, useRef, useState, useLayoutEffect } from "react";
import {
  PanelLeft,
  Maximize2,
  Minimize2,
  Sun,
  Moon,
  Check,
  Plus,
  Search,
  Star,
  ChevronDown,
  AudioLines,
  RotateCcw,
  X,
  Clock3,
  LayoutList,
} from "lucide-react";
import {
  s,
  u,
  view,
  update,
  set,
  page,
  chooseVoice,
  voices,
  play,
  toggle,
  generate,
  cancel,
  toast,
  call,
  save,
  modal,
  audio,
  jump,
  exportBox,
  sec,
} from "./store";
import { Icon, Avatar, Listen, Row } from "./widgets";
import { createVoice } from "./library";
const systemMotion = matchMedia("(prefers-reduced-motion: reduce)");
const systemGlass = matchMedia("(prefers-reduced-transparency: reduce)");
const systemDark = matchMedia("(prefers-color-scheme: dark)");
export function useAppearance() {
  const o = s.opt,
    dark = o.theme === "dark" || (o.theme === "system" && systemDark.matches);
  const glass = o.glass && !o.lowPower && !systemGlass.matches;
  const motion =
    o.motion &&
    !o.lowPower &&
    !(o.followMotion !== false && systemMotion.matches);
  u.reduced = !motion;
  useEffect(() => {
    const media = [systemDark, systemMotion, systemGlass];
    media.forEach((m) => m.addEventListener("change", view));
    document.addEventListener("focusin", menuFocus, true);
    return () => {
      document.removeEventListener("focusin", menuFocus, true);
      media.forEach((m) => m.removeEventListener("change", view));
    };
  }, []);
  useLayoutEffect(() => {
    if (!u.ready) return;
    const root = document.documentElement;
    root.dataset.skin = dark ? "dark" : "light";
    root.dataset.motion = motion ? "yes" : "no";
    root.style.setProperty("--size", o.size + "px");
    const mode = o.theme === "system" ? "light dark" : o.theme;
    document
      .querySelector("meta[name=color-scheme]")
      .setAttribute("content", mode);
    localStorage.setItem("theme", mode);
    call("appearance", { theme: o.theme, glass });
  }, [u.ready, o.size, o.theme, dark, glass, motion]);
  return { dark, glass, motion };
}
export function flipFocus() {
  if (s.page !== 0) return;
  const area = document.querySelector<HTMLTextAreaElement>(".editor textarea");
  if (!area) return;
  const pos = area.scrollTop,
    range = [
      area.selectionStart,
      area.selectionEnd,
      area.selectionDirection,
    ] as const;
  u.focus = !u.focus;
  u.side = false;
  u.find = false;
  view();
  requestAnimationFrame(() => {
    area.focus({ preventScroll: true });
    area.setSelectionRange(...range);
    area.scrollTop = pos;
  });
}
export function ThemeSwitcher({ dark }) {
  return (
    <button
      className="icon themeSwitch"
      title="切换主题"
      aria-label="切换主题"
      onClick={() =>
        set(
          s.opt,
          "theme",
          s.opt.theme === "dark" ||
            (s.opt.theme === "system" && systemDark.matches)
            ? "light"
            : "dark",
        )
      }
    >
      <span key={String(dark)}>{dark ? <Sun /> : <Moon />}</span>
    </button>
  );
}
export function NavControls() {
  return (
    <>
      {!u.focus && (
        <Icon
          i={PanelLeft}
          label={s.rail ? "展开导航栏 · Ctrl+B" : "收起导航栏 · Ctrl+B"}
          on={() => set(s, "rail", !s.rail)}
        />
      )}
      {s.page === 0 && (
        <Icon
          i={u.focus ? Minimize2 : Maximize2}
          label={u.focus ? "退出专注 · Esc" : "专注模式 · Ctrl+Shift+F"}
          on={flipFocus}
        />
      )}
    </>
  );
}
export function Equalizer({ live = true }: { live?: boolean }) {
  return (
    <span className={"eq " + (live ? "running" : "")} aria-hidden="true">
      {[5, 12, 18, 10, 6].map((h, i) => (
        <i key={i} style={{ height: h, animationDelay: -i * 0.13 + "s" }} />
      ))}
    </span>
  );
}
export function GenerateButton() {
  let busy = u.job === "tts" && !u.running,
    stage = busy ? u.stage : u.stage === "failure" && !u.err ? "idle" : u.stage;
  let text = busy
    ? u.cancelled
      ? "正在取消"
      : stage === "prepare"
        ? "正在准备"
        : stage === "load"
          ? "加载模型"
          : u.progressText || "正在生成"
    : stage === "success"
      ? "生成完成"
      : stage === "failure"
        ? "重试生成"
        : stage === "cancel"
          ? "已取消"
          : u.service.starting
            ? "加载模型"
            : "生成语音";
  const reason = !s.draft.trim()
    ? "请输入文案"
    : !voices()
      ? "请选择音色"
      : !u.service.online
        ? "请先连接推理服务"
        : u.busy
          ? "另一个任务正在运行"
          : "";
  return (
    <div className="inline generate" aria-live="polite">
      {busy && (
        <button onClick={cancel} disabled={u.cancelled} className="abort">
          取消
        </button>
      )}
      <span title={reason || "Ctrl + Enter"}>
        <button
          className="primary"
          data-state={stage}
          disabled={busy || !!reason}
          onClick={() => generate()}
        >
          {busy ? (
            <Equalizer />
          ) : stage === "success" ? (
            <Check />
          ) : stage === "failure" ? (
            <RotateCcw />
          ) : (
            <AudioLines />
          )}
          <span key={text}>{text}</span>
        </button>
      </span>
    </div>
  );
}
// Native pickers focus their selected option as they open. Use the browser's
// resolved placement for the animation only; CSS keeps tracking the anchor.
function menuFocus({ target, relatedTarget }: FocusEvent) {
  if (!(target instanceof Element)) return;
  const menu = target.closest<HTMLElement>(
    "select:open, .voicePop:popover-open",
  );
  if (!menu) return;
  if (
    relatedTarget instanceof Node &&
    relatedTarget !== menu &&
    menu.contains(relatedTarget)
  )
    return;
  const native = menu instanceof HTMLSelectElement;
  const style = getComputedStyle(menu, native ? "::picker(select)" : null);
  let x = "right";
  if (style.justifySelf === "start") {
    const trigger = native
      ? menu
      : menu.parentElement?.querySelector(".voiceTrigger");
    if (trigger)
      x = trigger.getBoundingClientRect().right - parseFloat(style.left) + "px";
  }
  menu.style.setProperty(
    "--menu-origin",
    x + (style.alignSelf === "end" ? " bottom" : " top"),
  );
}
export function VoiceSelector({ o, compact = false }: any) {
  const v = voices(o),
    target = useRef<HTMLButtonElement>(null),
    pop = useRef<HTMLDivElement>(null);
  const [filter, tab] = useState("全部"),
    [q, query] = useState("");
  const id = React.useId();
  const recent = (s.recent || [])
    .map((k) => s.voices.find((x) => x.id === k))
    .filter(Boolean);
  const list = (filter === "最近" ? recent : s.voices).filter(
    (x) =>
      (filter !== "收藏" || x.fav) &&
      [x.name, x.tags, x.category]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  function hide() {
    pop.current.hidePopover();
    target.current.focus();
  }
  useEffect(() => {
    const p = pop.current;
    function opened() {
      const yes = p.matches(":popover-open");
      target.current?.setAttribute("aria-expanded", String(yes));
      if (yes) p.querySelector("input")?.focus();
    }
    p.addEventListener("toggle", opened);
    return () => p.removeEventListener("toggle", opened);
  }, []);
  return (
    <div className={compact ? "quickVoice" : "voice"}>
      <button
        ref={target}
        className="voiceTrigger"
        aria-label="选择音色"
        aria-haspopup="dialog"
        aria-controls={id}
        aria-expanded="false"
        type="button"
        popoverTarget={id}
        onClick={() => {
          query("");
          tab("全部");
        }}
      >
        <span className="inline swap" key={v?.id}>
          <Avatar v={v} />
          <span>{v?.name || "选择音色"}</span>
        </span>
        <ChevronDown size={16} />
      </button>
      {!compact && <Listen item={v} />}
      <div
        className="voicePop glassPop"
        ref={pop}
        popover="auto"
        id={id}
        role="dialog"
        aria-label="音色选择"
        onKeyDown={(e) => {
          const all = Array.from(
            pop.current.querySelectorAll<HTMLElement>(".voicePick"),
          );
          if (["ArrowDown", "ArrowUp"].includes(e.key) && all.length) {
            e.preventDefault();
            let n = all.indexOf(document.activeElement as HTMLElement);
            all[
              n < 0
                ? 0
                : (n + (e.key === "ArrowUp" ? -1 : 1) + all.length) % all.length
            ].focus();
          }
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            const option =
              e.target instanceof HTMLInputElement
                ? all[0]
                : (e.target as HTMLElement).closest<HTMLButtonElement>(
                    ".voicePick",
                  );
            if (option) {
              e.preventDefault();
              option.click();
            }
          }
          if (e.key === "Escape") {
            e.preventDefault();
            hide();
          }
        }}
      >
        <div className="search">
          <Search />
          <input
            placeholder="搜索音色"
            aria-label="搜索音色"
            value={q}
            onChange={(e) => query(e.target.value)}
          />
        </div>
        <div className="segments">
          {["全部", "最近", "收藏"].map((x, i) => {
            const I = [LayoutList, Clock3, Star][i];
            return (
              <button
                key={x}
                aria-pressed={filter === x}
                onClick={() => tab(x)}
              >
                <I />
                {x}
              </button>
            );
          })}
        </div>
        <div className="scroll">
          {list.map((x) => (
            <Row key={x.id} cls={x.id === v?.id ? "chosen" : ""}>
              <button
                className="voicePick"
                onClick={() => {
                  chooseVoice(x, o);
                  hide();
                }}
              >
                <Avatar v={x} />
                <span>{x.name}</span>
                <small>{x.lang}</small>
                {x.id === v?.id && <Check />}
              </button>
              <Listen item={x} />
            </Row>
          ))}
          {!list.length && <small className="noMatch">没有匹配的音色</small>}
        </div>
        <button
          className="addVoice"
          onClick={() => {
            hide();
            createVoice();
          }}
        >
          <Plus />
          添加音色
        </button>
      </div>
    </div>
  );
}
// Preserve each workspace independently, including nested scroll panes and native details.
const positions = new Map(),
  editors = new Map();
export function useWorkspace(n) {
  useLayoutEffect(() => {
    const panes = () =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          "main,main .scroll,main textarea,aside",
        ),
      );
    const details = () =>
      Array.from(
        document.querySelectorAll<HTMLDetailsElement>(
          "main details,aside details",
        ),
      );
    const leave = () => {
      positions.set(n, {
        scroll: panes().map((x) => [x.scrollLeft, x.scrollTop]),
        details: details().map((x) => x.open),
      });
      const a = document.querySelector<HTMLTextAreaElement>("main textarea");
      if (a)
        editors.set(n, [
          a.selectionStart,
          a.selectionEnd,
          a.selectionDirection,
        ]);
    };
    document.addEventListener("studio-leave", leave);
    const snapshot = positions.get(n);
    if (snapshot) {
      details().forEach((x, i) => {
        x.open = !!snapshot.details[i];
      });
      const a = document.querySelector<HTMLTextAreaElement>("main textarea");
      if (a && editors.has(n)) {
        const [start, end, dir] = editors.get(n);
        a.setSelectionRange(start, end, dir);
      }
      panes().forEach((x, i) => {
        if (snapshot.scroll[i]) x.scrollTo(...snapshot.scroll[i]);
      });
    }
    return () => document.removeEventListener("studio-leave", leave);
  }, [n]);
}
export function useNavHighlight() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const indicator = ref.current,
      nav = indicator.closest("nav");
    let raf = 0,
      scrollFrame = 0,
      prev = "",
      until = 0;
    function place() {
      const button = nav.querySelector<HTMLElement>(".link.selected");
      if (!button) return;
      const r = button.getBoundingClientRect(),
        nr = nav.getBoundingClientRect(),
        clip = nav.querySelector(".scroll").getBoundingClientRect();
      const visible =
        !button.closest("[inert]") &&
        (!button.closest(".scroll") ||
          (r.top >= clip.top - 2 && r.bottom <= clip.bottom + 2));
      const xy =
        "translate(" +
        Math.round(r.x - nr.x) +
        "px," +
        Math.round(r.y - nr.y) +
        "px)";
      const key = xy + r.width + r.height + visible;
      if (prev !== key) {
        indicator.style.opacity = visible ? "1" : "0";
        indicator.style.width = r.width + "px";
        indicator.style.height = r.height + "px";
        indicator.style.transform = xy;
        prev = key;
      }
      if (performance.now() < until) raf = requestAnimationFrame(place);
    }
    const watch = () => {
      cancelAnimationFrame(raf);
      until = performance.now() + 260;
      place();
    };
    const scroll = () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(scrollFrame);
      indicator.classList.add("direct");
      place();
      scrollFrame = requestAnimationFrame(() =>
        indicator.classList.remove("direct"),
      );
    };
    place();
    const observer = new ResizeObserver(watch);
    observer.observe(nav);
    nav.addEventListener("scroll", scroll, true);
    nav.addEventListener("transitionrun", watch);
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(scrollFrame);
      indicator.classList.remove("direct");
      observer.disconnect();
      nav.removeEventListener("scroll", scroll, true);
      nav.removeEventListener("transitionrun", watch);
    };
  }, [s.page, s.groups.join(""), s.rail, u.focus, s.voices.length]);
  return ref;
}
export function FindBar() {
  const [word, change] = useState("");
  function find() {
    const a = document.querySelector<HTMLTextAreaElement>("main textarea");
    if (a) {
      const index = a.value.indexOf(word, a.selectionEnd),
        at = index < 0 ? a.value.indexOf(word) : index;
      if (at < 0) return toast("未找到匹配文字");
      a.focus();
      a.setSelectionRange(at, at + word.length);
      return;
    }
    const match = Array.from(
      document.querySelectorAll<HTMLElement>(
        "main .line, main button, main .field",
      ),
    ).find((x) => x.innerText.includes(word));
    if (match) {
      match.scrollIntoView({ block: "center" });
      match.focus();
      match.classList.add("found");
      setTimeout(() => match.classList.remove("found"), 1000);
    } else toast("未找到匹配项");
  }
  return (
    <div className="find glassPop">
      <input
        autoFocus
        placeholder="查找"
        value={word}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) find();
        }}
      />
      <button onClick={find}>查找</button>
      <Icon label="关闭查找" i={X} on={() => set(u, "find", false)} />
    </div>
  );
}
export function shortcuts(open) {
  return function key(e: KeyboardEvent) {
    if (
      e.isComposing ||
      e.defaultPrevented ||
      u.modal ||
      document.querySelector(":popover-open,select:open")
    )
      return;
    const target = e.target as HTMLElement,
      editing = target.closest("input,textarea,select,[contenteditable]"),
      interactive = editing || target.closest("button,summary,[role=slider]");
    const ctrl = e.ctrlKey && !e.altKey,
      k = e.key.toLowerCase();
    let run;
    if (k === "escape") {
      if (u.find) run = () => set(u, "find", false);
      else if (u.side) run = () => set(u, "side", false);
      else if (u.focus) run = flipFocus;
    } else if (ctrl) {
      if (k === "enter" && !s.page)
        run = () => {
          if (!u.busy) generate();
        };
      if (k === "b")
        run = () => {
          if (!u.focus) set(s, "rail", !s.rail);
        };
      if (k === ",") run = () => page(11);
      if (k === "o") run = open;
      if (k === "f" && e.shiftKey) run = flipFocus;
      else if (k === "f")
        run = () => {
          let x = document.querySelector<HTMLInputElement>(
            'main .search input,[placeholder="搜索标注"],.find input',
          );
          if (x) {
            x.focus();
            x.select();
          } else set(u, "find", true);
        };
      if (k === "s")
        run = async () => {
          if (e.shiftKey) {
            if (!s.page) return call("saveText", { text: s.draft, ext: "txt" });
            if (s.page === 1)
              return call("saveText", {
                text: s.queue.map((x) => x.text).join("\n"),
                ext: "txt",
              });
            if ([7, 8, 9].includes(s.page))
              return call("saveText", {
                text: JSON.stringify(s.rows, null, 2),
                ext: "json",
              });
            if (u.track) return exportBox([u.track]);
            return toast("请先选择作品");
          }
          await save();
          toast("已保存");
        };
      if (!editing && s.page === 5 && ["z", "y"].includes(k))
        run = () =>
          document
            .querySelector<HTMLButtonElement>(
              k === "z" ? "[title=撤销]" : "[title=重做]",
            )
            ?.click();
    } else if (!interactive) {
      if (e.code === "Space") run = toggle;
      if (k === "arrowleft" || k === "arrowright")
        run = () => jump(audio.currentTime + (k === "arrowleft" ? -5 : 5));
      if ([7, 8].includes(s.page) && ["arrowup", "arrowdown"].includes(k))
        run = () => {
          const idx = Math.max(
            0,
            Math.min(s.rows.length - 1, u.cursor + (k === "arrowup" ? -1 : 1)),
          );
          u.limit = Math.max(u.limit, idx + 1);
          set(u, "cursor", idx);
          requestAnimationFrame(() =>
            document
              .querySelector(".dataRow.active")
              ?.scrollIntoView({ block: "nearest" }),
          );
        };
    }
    if (run) {
      e.preventDefault();
      if (!e.repeat || k.startsWith("arrow")) run();
    }
  };
}
