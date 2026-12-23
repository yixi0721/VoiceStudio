import React, {
  useEffect,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Download,
  Pause,
  Play,
  MoreHorizontal,
  Volume2,
  VolumeX,
  AudioLines,
  ChevronDown,
} from "lucide-react";
import {
  u,
  s,
  view,
  update,
  play,
  toggle,
  audio,
  peaks,
  sec,
  modal,
  exportBox,
  jump,
  syncPlayer,
  historyIssues,
} from "./store";
import { Icon, Row } from "./widgets";
import { Equalizer } from "./interaction";

function ratio(e) {
  let r = e.currentTarget.getBoundingClientRect();
  return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
}
const Drawing = React.memo(function Drawing({
  bars,
  width,
  height,
  solid,
}: any) {
  const d = useMemo(() => {
    const n = Math.min(bars?.length || 0, Math.floor(width / 6.5));
    let path = "";
    for (let i = 0; i < n; i++) {
      let a = 0;
      const lo = Math.floor((i * bars.length) / n),
        hi = Math.floor(((i + 1) * bars.length) / n);
      for (let j = lo; j < hi; j++) a += bars[j] * bars[j];
      const peak = Math.sqrt(a / (hi - lo)),
        len = Math.min(
          height * 0.44,
          Math.max(1, Math.pow(peak, 0.8) * height * 0.51),
        );
      path +=
        "M" +
        (((i + 0.5) * width) / n).toFixed(2) +
        " " +
        (height * 0.5 - len).toFixed(2) +
        "v" +
        (len * 2).toFixed(2);
    }
    return path;
  }, [bars, width, height]);
  return (
    <svg
      width="100%"
      height={height}
      aria-hidden="true"
      strokeWidth={1.9}
      strokeLinecap="round"
      className={d ? "waveInk" : ""}
    >
      <path d={d} stroke={solid ? "var(--accent)" : "var(--wave)"} />
      {!solid && <path className="fillWave" d={d} stroke="var(--accent)" />}
    </svg>
  );
});
export function Wave({
  path,
  value = 0,
  onSeek,
  height = 44,
  bars,
  solid = false,
  children,
  scrub = false,
  label = "音频波形",
}: any) {
  const ref = useRef<HTMLDivElement>(null),
    hint = useRef<HTMLOutputElement>(null),
    [width, setW] = useState(0);
  const current = !!path && u.track?.path === path;
  const duration = current ? u.duration : u.peaks[path]?.duration || 0;
  useLayoutEffect(() => {
    const el = ref.current;
    const resize = new ResizeObserver(([entry]) =>
      setW(Math.round(entry.contentRect.width)),
    );
    resize.observe(el);
    return () => resize.disconnect();
  }, []);
  useEffect(() => {
    if (!path || u.peaks[path]) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        io.disconnect();
        peaks(path).catch(() => {});
      }
    });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [path]);
  useLayoutEffect(() => {
    if (current) syncPlayer();
  }, [path, current, duration]);
  function point(e) {
    const x = ratio(e);
    if (hint.current) {
      hint.current.value = sec(duration * x);
      hint.current.style.left =
        Math.max(22, Math.min(width - 22, x * width)) + "px";
    }
    if (scrub && e.currentTarget.hasPointerCapture(e.pointerId))
      jump(x * duration);
  }
  return (
    <div
      ref={ref}
      data-src={path}
      className={
        "wave " + (scrub ? "scrub" : "") + (current ? " sounding" : "")
      }
      data-progress={current ? "" : undefined}
      role={onSeek ? "slider" : undefined}
      aria-valuemin={onSeek ? 0 : undefined}
      aria-valuemax={onSeek ? duration : undefined}
      aria-label={onSeek ? label : undefined}
      tabIndex={onSeek ? 0 : undefined}
      style={
        {
          height,
          cursor: onSeek ? "pointer" : "default",
          "--progress":
            (current ? u.progress / (duration || 1) : value) * 100 + "%",
        } as any
      }
      onKeyDown={(e) => {
        if (!onSeek) return;
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          current ? toggle() : onSeek(0);
          return;
        }
        let t = {
          ArrowLeft: (current ? audio.currentTime : 0) - 5,
          ArrowRight: (current ? audio.currentTime : 0) + 5,
          Home: 0,
          End: duration,
        }[e.key];
        if (t == null) return;
        e.preventDefault();
        if (current) jump(t);
        else onSeek(Math.max(0, Math.min(1, t / (duration || 1))));
      }}
      onPointerDown={(e) => {
        if (!onSeek || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        point(e);
        if (!scrub) onSeek(ratio(e));
      }}
      onPointerMove={point}
      onPointerUp={(e) => {
        if (scrub) point(e);
      }}
    >
      <Drawing
        key={path}
        bars={bars || u.peaks[path]?.bars}
        width={width}
        height={height}
        solid={solid}
      />
      {scrub && <output ref={hint} />}
      {children}
    </div>
  );
}
export function Listen({ item }: any) {
  const now = item?.path === u.track?.path && u.playing;
  const issue = historyIssues.get(item?.path);
  return (
    <button
      className={"listen " + (now ? "listening" : "")}
      title={issue || (now ? "暂停试听" : "试听")}
      aria-label={
        (issue ? issue + " " : now ? "暂停试听 " : "试听 ") +
        (item?.name || "音色")
      }
      disabled={!item || !!issue}
      onClick={(e) => {
        e.stopPropagation();
        item?.path === u.track?.path ? toggle() : play(item);
      }}
    >
      {now ? <Equalizer /> : <Play size={11} fill="currentColor" />}
    </button>
  );
}
function PlayControl() {
  return (
    <button
      className="play"
      title="播放或暂停 · 空格"
      aria-label={u.playing ? "暂停" : "播放"}
      disabled={!u.track}
      onClick={toggle}
    >
      <span key={String(u.playing)}>
        {u.playing ? (
          <Pause fill="currentColor" />
        ) : (
          <Play fill="currentColor" />
        )}
      </span>
    </button>
  );
}
function Volume() {
  const vol = useRef<HTMLDivElement>(null);
  function adjust(x: number) {
    audio.muted = false;
    audio.volume = u.vol = Math.max(0, Math.min(1, x));
    if (u.vol) s.previousVolume = u.vol;
    s.volume = u.vol;
    update();
  }
  function mute() {
    if (!u.vol) adjust(s.previousVolume || 0.8);
    else {
      audio.muted = !audio.muted;
      view();
    }
  }
  useEffect(() => {
    const el = vol.current;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      adjust(u.vol - 0.05 * Math.sign(e.deltaY));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  return (
    <div
      className="volume"
      ref={vol}
      onKeyDown={(e) => {
        if (e.key === "Escape") (document.activeElement as HTMLElement).blur();
      }}
    >
      <Icon
        i={audio.muted || !u.vol ? VolumeX : Volume2}
        label={audio.muted || !u.vol ? "恢复音量" : "静音"}
        on={mute}
      />
      <div className="glassPop">
        <input
          aria-label="音量"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={audio.muted ? 0 : u.vol}
          style={{ "--fill": (audio.muted ? 0 : u.vol * 100) + "%" } as any}
          onChange={(e) => adjust(+e.target.value)}
        />
      </div>
    </div>
  );
}
function Seek() {
  return (
    <>
      <time data-clock="">{sec(u.progress)}</time>
      <Wave
        path={u.track?.path}
        scrub
        label="播放进度"
        onSeek={u.track ? (x) => jump(x * u.duration) : null}
      />
      <time>{sec(u.duration)}</time>
    </>
  );
}
function Cover({ item }) {
  return (
    <div className={"cover " + (!item ? "empty" : "")}>
      {!item && <AudioLines />}
    </div>
  );
}
function Track({ item, old = false }) {
  return (
    <div className={"track " + (old ? "old" : "")} aria-hidden={old}>
      <Cover item={item} />
      <div>
        <b>{item?.name || "暂无音频"}</b>
        <small>{item?.voiceName || item?.category || ""}</small>
      </div>
    </div>
  );
}
export function Player() {
  const a = u.track,
    prior = useRef(a);
  const [prev, put] = useState(null);
  useLayoutEffect(() => {
    if (!u.reduced) put(prior.current);
    prior.current = a;
    const timer = setTimeout(() => put(null), 230);
    return () => clearTimeout(timer);
  }, [a?.path]);
  return (
    <footer className={u.playing ? "playing" : ""}>
      <button
        className="trackSwitch"
        title="展开播放器"
        aria-label="展开播放器"
        disabled={!a}
        onClick={() => modal("正在播放")}
      >
        {prev && prev.path !== a?.path && <Track item={prev} old />}
        <Track key={a?.path} item={a} />
      </button>
      <PlayControl />
      <Seek />
      <Volume />
      <Icon
        i={Download}
        disabled={!a}
        label="导出音频"
        on={() => exportBox([a])}
      />
      <Icon
        i={MoreHorizontal}
        disabled={!a}
        label="更多操作"
        on={() => modal("播放选项")}
      />
    </footer>
  );
}
export function ExpandedPlayer() {
  const a = u.track;
  return (
    <div className={"expandedPlayer " + (u.playing ? "playing" : "")}>
      <Cover item={a} />
      <h2>{a.name}</h2>
      <small>{a.voiceName || a.category}</small>
      <div className="bigSeek">
        <Seek />
      </div>
      <Row>
        <Icon i={ChevronDown} label="收起播放器" on={() => modal("")} />
        <PlayControl />
        <Icon i={Download} label="导出" on={() => exportBox([a])} />
      </Row>
    </div>
  );
}
