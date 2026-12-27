import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AudioLines,
  Copy,
  LibraryBig,
  History,
  SlidersHorizontal,
  Layers,
  Scissors,
  MessageSquareMore,
  NotebookText,
  FileAudio,
  Box as Cube,
  Settings,
  Sun,
  Moon,
  Minus,
  Square,
  X,
  ChevronDown,
  ChevronRight,
  Plus,
  PanelRight,
  FileText,
  RotateCcw,
  Upload,
  Play,
  Check,
  Activity,
} from "lucide-react";
import {
  s,
  u,
  call,
  useView,
  init,
  view,
  update,
  set,
  page,
  modal,
  voices,
  chooseVoice,
  choose,
  play,
  toggle,
  generate,
  service,
  clone,
  initial,
  uid,
  changeVersion,
  langs,
  cuts,
  versions,
  title,
  toast,
  save,
  bridge,
  formatBytes,
  importLocalCharacterPack,
} from "./store";
import {
  Box,
  Fold,
  Row,
  Field,
  Icon,
  Avatar,
  Listen,
  Player,
  Banner,
  Dialog,
  TakeBar,
} from "./widgets";
import {
  Library,
  VoiceDialog,
  HistoryPage,
  HistoryRemoval,
  Batch,
  importQueue,
  createVoice,
} from "./library";
import {
  Tools,
  Dataset,
  Train,
  Models,
  ToolSide,
  DatasetSide,
  TrainSide,
  ModelsSide,
  importAudio,
  loadLabels,
  SettingsPage,
  ExtraDialogs,
} from "./tools";
import { engineLabel } from "./engine-controls";
import "./ui.css";
import "./motion.css";
import "./rhythm.css";
import { CueInput, CueTools, CuePreview, previewCues } from "./Rhythm";
import { marked } from "./cues";
import {
  ThemeSwitcher,
  NavControls,
  VoiceSelector,
  GenerateButton,
  useAppearance,
  useWorkspace,
  useNavHighlight,
  FindBar,
  shortcuts,
  Equalizer,
} from "./interaction";
import { Star as Bookmark } from "lucide-react";
const items = [
  "文字转语音",
  "批量配音",
  "我的音色",
  "历史记录",
  "音频处理",
  "音频切分",
  "语音识别",
  "校对标注",
  "数据集制作",
  "模型微调",
  "模型管理",
  "设置",
];
const icons = [
  AudioLines,
  Copy,
  LibraryBig,
  History,
  SlidersHorizontal,
  Scissors,
  MessageSquareMore,
  NotebookText,
  FileAudio,
  SlidersHorizontal,
  Cube,
  Settings,
];
let pendingPage: number | null = null,
  changing: any;
function switchWorkspace(n: number) {
  const doc = document as any;
  if (
    u.reduced ||
    !doc.startViewTransition ||
    u.hidden ||
    u.focus ||
    changing
  ) {
    pendingPage = null;
    changing?.skipTransition();
    page(n);
    return;
  }
  if (n === s.page) return;
  pendingPage = n;
  const next = doc.startViewTransition(() => {
    if (pendingPage === n) {
      pendingPage = null;
      page(n);
    }
  });
  changing = next;
  next.finished.finally(() => {
    if (changing === next) changing = null;
  });
}
function Link({ n }: any) {
  const I = icons[n];
  return (
    <button
      title={items[n]}
      aria-current={s.page === n ? "page" : undefined}
      className={
        "link " +
        (n === s.page ? "selected " : "") +
        (n >= 4 && n <= 10 ? "sub" : "")
      }
      onClick={() => switchWorkspace(n)}
    >
      <I />
      <span>{items[n]}</span>
    </button>
  );
}
function Group({ n, label, children, I }: any) {
  const opened = s.groups[n];
  return (
    <div
      className={
        "group " +
        (opened && n < 2 ? "expanded " : "") +
        (n === 2 ? "favorites" : "")
      }
    >
      <button
        title={label}
        className="link"
        aria-expanded={opened}
        onClick={() => set(s.groups, n, !s.groups[n])}
      >
        {I ? <I /> : <Bookmark className="favMark" />}
        <span>{label}</span>
        <ChevronRight className="arrow" />{" "}
      </button>
      {n === 2 && opened && (
        <Icon i={Plus} label="添加音色" on={() => createVoice()} />
      )}
      <div className="foldGrid" inert={!opened}>
        <div>{children}</div>
      </div>
    </div>
  );
}
function Sidebar() {
  const indicator = useNavHighlight();
  return (
    <nav inert={u.focus} aria-label="主导航">
      <div ref={indicator} className="navMark" />
      <div className="scroll">
        {[0, 1, 2, 3].map((n) => (
          <Link key={n} n={n} />
        ))}
        <Group label="创作工具" n={0} I={SlidersHorizontal}>
          {[4, 5, 6, 7].map((n) => (
            <Link key={n} n={n} />
          ))}
        </Group>
        <Group label="模型训练" n={1} I={Layers}>
          {[8, 9, 10].map((n) => (
            <Link key={n} n={n} />
          ))}
        </Group>
        <Group label="收藏音色" n={2}>
          {s.voices
            .filter((v) => v.fav)
            .map((v) => (
              <div
                key={v.id}
                className={
                  "favorite " + (v.id === s.tts.voice ? "current" : "")
                }
              >
                <button
                  title={v.name}
                  onClick={() => {
                    chooseVoice(v);
                    page(0);
                  }}
                >
                  <Avatar v={v} />
                  <span>{v.name}</span>
                </button>
                <Icon
                  i={
                    v.path === u.track?.path && u.playing
                      ? Equalizer
                      : v.id === s.tts.voice
                        ? AudioLines
                        : Play
                  }
                  label="试听音色"
                  on={() => (v.path === u.track?.path ? toggle() : play(v))}
                />
              </div>
            ))}
        </Group>
      </div>
      <div className="pinned">
        {u.downloads?.some((d: any) => d.status === "downloading") && (() => {
          const activeDl = u.downloads.find((d: any) => d.status === "downloading");
          const pct =
            activeDl.totalBytes > 0
              ? Math.min(100, Math.round((activeDl.downloadedBytes / activeDl.totalBytes) * 100))
              : 0;
          return (
            <button
              className="link status"
              title="查看后台模型下载进度"
              onClick={() => page(10)}
            >
              <i className="online" />
              <span>
                下载 {pct}% · {formatBytes(activeDl.speedBps)}/s
              </span>
            </button>
          );
        })()}
        <button
          className="link status"
          onClick={() => {
            u.mainTab = 2;
            if (s.page === 11) view();
            else page(11);
          }}
          title={u.service.url}
        >
          <i className={u.service.online ? "online" : ""} />
          <span>{engineLabel()}</span>
        </button>
        <Link n={11} />
      </div>
    </nav>
  );
}
export function Sound() {
  const row = s.page === 1 ? s.queue[u.qIndex] : null;
  const o = row?.params || s.tts,
    v = voices(o),
    fast = u.service.fast;
  const text = row ? row.text : s.draft;
  const hasCues = marked(text);
  const legacy = o.version.startsWith("v2") || o.version === "v1";
  const weights = [...s.models, ...u.models.filter((m) => m.origin === "微调")];
  return (
    <>
      <h3>声音设置</h3>
      <Box>
        <VoiceSelector o={o} />
        {!!v?.emotions?.length && (
          <Field
            o={o}
            k="emotion"
            name="情绪槽位"
            list={[
              ["", "默认（主参考）"],
              ...v.emotions.map((em: any) => [em.label, em.label]),
            ]}
          />
        )}
        <Field
          o={o}
          k="version"
          name="模型"
          list={versions.map((x) => [x, title(x)])}
          on={(x) => changeVersion(o, x)}
        />
        <Field
          o={o}
          k="lang"
          name="语言"
          list={
            o.version === "v1" ? langs.filter((x) => !/[粤韩]/.test(x)) : langs
          }
        />
      </Box>
      <Box>
        <Field
          o={o}
          k="speed"
          name="语速"
          range
          min={0.6}
          max={1.65}
          step={0.05}
          suffix="×"
        />
        <Field
          o={o}
          k="pause"
          name="句间停顿"
          range
          min={fast ? 0.01 : 0.1}
          max={fast ? 1 : 0.5}
          step={fast ? 0.01 : 0.1}
          suffix=" 秒"
        />
        {hasCues && (
          <Field
            name="停顿模式"
            o={{ pauseMode: o.pauseMode || "natural" }}
            k="pauseMode"
            list={[
              ["natural", "自然停顿"],
              ["precise", "精确停顿"],
            ]}
            on={(v) => set(o, "pauseMode", v)}
          />
        )}
        {hasCues && (
          <button className="field" onClick={() => previewCues(text, o)}>
            节奏预览 <ChevronRight />
          </button>
        )}
      </Box>
      <Fold>
        <Field
          name="参考语言"
          o={o}
          k="refLang"
          list={[
            ["", v?.lang || "跟随音色"],
            ...(o.version === "v1"
              ? langs.filter((x) => !/[粤韩]/.test(x))
              : langs),
          ]}
        />
        <Field name="切分" o={o} k="cut" list={cuts} />
        {!hasCues && (
          <button
            disabled={!text.trim()}
            onClick={async () => {
              const r = await call("run", {
                op: "splitText",
                method: cuts.indexOf(o.cut),
                text: row ? row.text : s.draft,
              });
              modal("切分预览", { splitText: r, splitRow: row });
            }}
          >
            预览文本切分
          </button>
        )}
        {["GPT", "SoVITS"].map((x) => (
          <Field
            key={x}
            name={x}
            o={o}
            k={x.toLowerCase()}
            list={[
              ["", "默认权重"],
              ...weights
                .filter(
                  (w) =>
                    w.kind === x &&
                    (w.version === o.version ||
                      (x === "GPT" &&
                        w.version !== "v1" &&
                        o.version !== "v1")),
                )
                .map((w) => [w.path, w.name]),
            ]}
          />
        ))}
        <Field o={o} k="k" name="Top K" min={1} max={100} step={1} />
        <Field o={o} k="p" name="Top P" min={0.05} max={1} step={0.05} />
        <Field
          o={o}
          k="temp"
          name="Temperature"
          min={0.05}
          max={1}
          step={0.05}
        />
        {!legacy && (
          <Field o={o} k="steps" name="采样步数" list={[4, 8, 16, 32]} />
        )}
        {fast && o.version.startsWith("v5") && (
          <Field o={o} k="cfg" name="CFG" min={0} max={2} step={0.05} />
        )}
        {o.version === "v3" && <Field o={o} k="sr" name="超分辨率" />}
        {legacy && <Field o={o} k="free" name="无参考文本" />}
        {fast ? (
          <>
            <Field o={o} k="batchSize" name="批大小" min={1} max={16} />
            <Field o={o} k="bucket" name="分桶" />
            <Field
              o={o}
              k="seed"
              name="随机种子（-1 随机）"
              min={-1}
              max={4294967295}
            />
            <Field o={o} k="penalty" name="重复惩罚" min={1} max={2} />
          </>
        ) : (
          <Field o={o} k="freeze" name="复用上次语义" />
        )}
        <Field o={o} k="graph" name="CUDA Graph" />
        <Field o={o} k="flash" name="Flash Attention" />
        <Field
          o={o}
          k="takes"
          name="候选抽卡数"
          list={[
            [1, "1 条（默认）"],
            [2, "2 条并排选优"],
            [3, "3 条并排选优"],
            [4, "4 条并排选优"],
          ]}
        />
        <Field o={o} k="verifyAsr" name="本地 ASR 合成质检重抽" />
        <Field o={o} k="cache" name="复用相同历史结果" />
        <button className="field" onClick={() => modal("发音词典")}>
          <span>发音词典与文本清洗</span>
          <small>
            {s.lexiconOpt?.enabled !== false &&
            (s.lexicon || []).some((r) => r.enabled !== false)
              ? (s.lexicon || []).filter((r) => r.enabled !== false).length +
                " 条生效"
              : "配置"}
          </small>
        </button>
        <button
          onClick={() => {
            Object.assign(o, clone(initial), {
              voice: o.voice,
              pauseMode: "natural",
            });
            update();
          }}
        >
          <RotateCcw />
          恢复默认参数
        </button>
      </Fold>
      {s.page === 1 && (
        <button
          className="outline"
          disabled={!s.queue.length}
          onClick={() => {
            for (let x of s.queue) x.params = clone(o);
            update();
            toast("已统一全部任务参数");
          }}
        >
          应用到全部任务
        </button>
      )}
    </>
  );
}
async function textImport(paths?) {
  const f = paths || (await choose("text", s.page === 1));
  if (s.page === 1) return importQueue(f);
  for (const x of f)
    s.draft = (s.draft ? s.draft + "\n" : "") + (await call("read", x));
  update();
}
function Editor() {
  const latest =
    s.history[0] && s.history[0].text === s.draft ? s.history[0] : null;
  return (
    <div className="editor">
      <CueInput
        aria-label="配音文案"
        placeholder="输入需要合成的文字…"
        value={s.draft}
        onChange={(e) => set(s, "draft", e.target.value)}
      />
      <TakeBar rec={latest} o={s.tts} />
      <Row>
        <button onClick={() => textImport()}>
          <FileText />
          导入文本
        </button>
        <CueTools />
        {u.focus && <VoiceSelector compact o={s.tts} />}
        <GenerateButton />
      </Row>
    </div>
  );
}

function Right() {
  const Content = [
    Sound,
    Sound,
    null,
    null,
    ToolSide,
    ToolSide,
    ToolSide,
    DatasetSide,
    DatasetSide,
    TrainSide,
    ModelsSide,
    null,
  ][s.page];
  return Content ? (
    <aside inert={u.focus} key={s.page} className={u.side ? "show" : ""}>
      <Content />
    </aside>
  ) : null;
}
function App() {
  useView();
  let n = s.page;
  const { dark, glass, motion } = useAppearance();
  useWorkspace(n);
  useEffect(() => {
    const key = shortcuts(async () => {
      if (s.page < 2) await textImport();
      else if (s.page === 2) {
        const file = (await choose())[0];
        if (file) createVoice(null, file);
      } else if ([4, 5, 6, 8].includes(s.page)) await importAudio();
      else if (s.page === 7)
        document
          .querySelector<HTMLButtonElement>("main [data-import]")
          ?.click();
      else if (s.page === 10)
        modal("导入权重", { importPath: "", modelV: "v2" });
      else if (s.page === 9) modal("数据集管理");
      else if (s.page === 3)
        call("open", s.opt.output || u.service.data + "\\Outputs");
      else {
        u.mainTab = 3;
        view();
      }
    });
    window.addEventListener("keydown", key);
    const timers = new Map<Element, any>();
    function onScroll(e: Event) {
      const el = e.target as Element;
      if (!el?.matches?.("aside,main,.scroll")) return;
      clearTimeout(timers.get(el));
      el.classList.add("scrolling");
      timers.set(
        el,
        setTimeout(() => {
          el.classList.remove("scrolling");
          timers.delete(el);
        }, 600),
      );
    }
    document.addEventListener("scroll", onScroll, true);

    let timer = setInterval(() => {
      if (!document.hidden && !u.service.starting && !u.busy) service();
    }, 30000);
    return () => {
      window.removeEventListener("keydown", key);

      clearInterval(timer);
      document.removeEventListener("scroll", onScroll, true);
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, []);
  if (!u.ready) return null;
  return (
    <div
      id="shell"
      data-page={n}
      className={
        (glass ? "" : "opaque ") +
        (s.rail ? "rail " : "") +
        (u.focus ? "focus " : "") +
        (motion ? "motion " : "") +
        ([2, 3, 11].includes(n) ? "wide" : "")
      }
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        let files = Array.from(e.dataTransfer.files).map(
          (f) => bridge.path(f) as string,
        );
        if (!files.length) return;
        if (n < 2) textImport(files);
        else if (n === 2) createVoice(null, files[0]);
        else if (n === 7 && /\.(jsonl?|list)$/i.test(files[0]))
          loadLabels(files[0]);
        else if (n >= 4 && n <= 8) importAudio(files);
        else if (n === 10 && /\.zip$/i.test(files[0]))
          void importLocalCharacterPack(files[0]);
        else if (n === 10 && /\.(pth|ckpt)$/i.test(files[0]))
          modal("导入权重", { importPath: files[0], modelV: "v2" });
      }}
    >
      <header>
        <div className="brand">
          <AudioLines />
          声屿
        </div>
        <div className="crumb">
          {n >= 4 && n <= 10 && (
            <>
              {n >= 8 ? "模型训练" : "创作工具"}
              <span>/</span>
            </>
          )}
          {items[n]}
          {n < 2 && (
            <button
              className="projectSwitch"
              title="切换或管理配音工程"
              onClick={() => modal("配音工程")}
            >
              <span>/</span>
              <b>{s.projectName || "默认工程"}</b>
              <ChevronDown size={14} />
            </button>
          )}
        </div>
        <NavControls />
        <Icon
          i={PanelRight}
          cls="side-toggle"
          label="显示设置"
          on={() => set(u, "side", !u.side)}
        />
        <ThemeSwitcher dark={dark} />
        <em />
        <Icon i={Minus} label="最小化" on={() => call("min")} />
        <Icon i={Square} label="最大化" on={() => call("max")} />
        <Icon i={X} label="关闭窗口" cls="close" on={() => call("close")} />
      </header>
      <Sidebar />
      {u.find && <FindBar />}
      <main key={n}>
        {React.createElement(
          [
            Editor,
            Batch,
            Library,
            HistoryPage,
            Tools,
            Tools,
            Tools,
            Dataset,
            Dataset,
            Train,
            Models,
            SettingsPage,
          ][n],
        )}
      </main>
      <Right />
      <Player />
      <Banner />
      {u.modal && (
        <Dialog key={u.modal}>
          {u.modal === "移除历史记录" && <HistoryRemoval />}
          <VoiceDialog />
          <ExtraDialogs />
          {u.modal === "节奏预览" && <CuePreview />}
          {u.modal === "切分预览" && (
            <>
              <textarea
                rows={10}
                value={u.splitText}
                onChange={(e) => set(u, "splitText", e.target.value)}
              />
              <button
                className="primary"
                onClick={() => {
                  if (u.splitRow) u.splitRow.text = u.splitText;
                  else s.draft = u.splitText;
                  modal("");
                  update();
                }}
              >
                应用到文案
              </button>
            </>
          )}
        </Dialog>
      )}
    </div>
  );
}
const root = createRoot(document.getElementById("root"));
init().catch((e) => {
  u.ready = true;
  u.err = e.message;
  view();
});
root.render(<App />);
