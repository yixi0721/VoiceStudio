import React, { useState, useEffect } from "react";
import { CueInput, CueTools } from "./Rhythm";
import { buildExportSrt } from "./subtitles";
import {
  normalizeReferenceLanguage,
  referenceAsr,
  referenceLanguage,
} from "./voice-language";
import {
  Plus,
  LayoutGrid,
  List,
  ChevronRight,
  Star,
  Search,
  Pencil,
  Trash2,
  Mic,
  MicOff,
  FolderOpen,
  Play,
  Pause,
  Copy,
  Upload,
  Download,
  Check,
  ArrowUp,
  ArrowDown,
  GripVertical,
  RefreshCw,
  Square,
  AudioLines,
  RotateCcw,
  FileText,
  ListPlus,
} from "lucide-react";
import {
  s,
  u,
  view,
  update,
  set,
  chooseVoice,
  voices,
  call,
  task,
  generate,
  toast,
  modal,
  uid,
  clone,
  fileName,
  sec,
  title,
  langs,
  versions,
  choose,
  pick,
  page,
  play,
  peaks,
  bridge,
  exportBox,
  save,
  cancel,
  initial,
  checkHistoryFiles,
  historyIssues,
  releaseHistoryAudio,
} from "./store";
import {
  Box,
  Icon,
  Row,
  Actions,
  Wave,
  Avatar,
  Listen,
  confirmAction,
  ConfirmBody,
  Field,
  Fold,
  TakeBar,
} from "./widgets";
export function createVoice(v = null, path = "") {
  const editing = v ? clone(v) : null;
  if (editing)
    editing.lang = normalizeReferenceLanguage(
      editing.text,
      editing.lang,
      editing.langManual,
    );
  modal(v ? "编辑音色" : "创建音色", {
    wizard: v ? 2 : 0,
    asrKey: "",
    voiceSelection: 0,
    editing: editing
      ? editing
      : {
          id: uid(),
          name: "",
          text: "",
          lang: "",
          category: "",
          tags: "",
          memo: "",
          extra: [],
          emotions: [],
          fav: true,
        },
    start: 0,
    end: 0,
  });
  if (path) selectFile(path);
  else if (v) selectFile(v.path, false);
}
async function selectFile(f, auto = true) {
  if (!f) return;
  const v = u.editing;
  const selection = ++u.voiceSelection;
  const current = () => u.editing === v && selection === u.voiceSelection;
  let info;
  try {
    info = await peaks(f);
  } catch {
    const a = await call("run", { op: "preview", files: [f] });
    f = a.path;
    info = await peaks(f);
  }
  if (!current()) return;
  if (auto) {
    u.wizard = 1;
    v.text = "";
    if (!v.langManual) v.lang = "";
    u.asrKey = "";
  }
  Object.assign(v, { path: f, duration: info.duration });
  if (!v.name) v.name = fileName(f).replace(/\.[^.]+$/, "");
  u.start = 0;
  u.end = Math.min(10, info.duration);
  view();
  if (u.voiceAsr) await u.voiceAsr;
  if (
    auto &&
    current() &&
    !v.text &&
    !u.asrKey &&
    s.opt.autoAsr &&
    u.end - u.start >= 3 &&
    u.end - u.start <= 10 &&
    !u.busy
  )
    await transcribe();
}
function referenceKey(v) {
  // A detected language is a result, not a new transcription request.
  return [v.path, u.start, u.end, v.langManual ? v.lang : ""].join("/");
}
async function transcribe() {
  const v = u.editing;
  const key = referenceKey(v),
    selection = u.voiceSelection,
    original = v.text;
  u.asrKey = key;
  u.err = "";
  const asr = referenceAsr(s.asr, v.langManual ? v.lang : "");
  const pending = task(
    { ...asr, op: "asr", files: [v.path], start: u.start, end: u.end },
    "识别参考音频",
    (r) => {
      if (
        u.editing === v &&
        selection === u.voiceSelection &&
        u.asrKey === key &&
        key === referenceKey(v) &&
        original === v.text
      ) {
        v.text = r[0].text;
        if (!v.langManual)
          v.lang = referenceLanguage(v.text, r[0].language) || v.lang;
        if (s.opt.autoAsr && u.wizard === 1 && v.duration <= 10) u.wizard = 2;
      }
    },
  );
  u.voiceAsr = pending;
  try {
    await pending;
  } finally {
    if (u.voiceAsr === pending) u.voiceAsr = null;
  }
}
async function record() {
  if (u.rec) {
    u.rec.stop();
    return;
  }
  let stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  if (!u.modal) {
    stream.getTracks().forEach((t) => t.stop());
    return;
  }
  const r = new MediaRecorder(stream),
    chunks = [];
  u.rec = r;
  r.ondataavailable = (e) => chunks.push(e.data);
  r.onstop = async () => {
    stream.getTracks().forEach((t) => t.stop());
    u.rec = null;
    view();
    if (u.modal === "创建音色" || u.modal === "编辑音色")
      selectFile(
        await call(
          "record",
          new Uint8Array(await new Blob(chunks).arrayBuffer()),
        ),
      );
  };
  r.start();
  view();
  setTimeout(() => {
    if (r.state === "recording") r.stop();
  }, 10000);
}
async function voiceSave() {
  const v = u.editing;
  v.lang = normalizeReferenceLanguage(v.text, v.lang, v.langManual) || "中文";
  let a = await task(
    {
      op: "reference",
      files: [v.path],
      start: u.start,
      end: u.end,
      output: s.opt.voices,
    },
    "保存音色",
  );
  if (!a) return;
  const extra = [];
  for (const f of v.extra || []) {
    let r = await task(
      { op: "reference", files: [f], output: s.opt.voices },
      "保存辅助音频",
    );
    if (!r) return;
    extra.push(r.path);
  }
  if (v.cover && !v.cover.includes("\\Covers\\"))
    v.cover = await call("image", v.cover);
  const savedEmotions = [];
  for (const em of v.emotions || []) {
    if (!em?.label?.trim() || !em?.path) continue;
    let emPath = em.path;
    if (!emPath.includes("\\Voices\\")) {
      const refRes = await task(
        {
          op: "reference",
          files: [emPath],
          output: s.opt.voices,
        },
        "保存情绪参考 · " + em.label,
      );
      if (!refRes) return;
      emPath = refRes.path;
    }
    savedEmotions.push({
      id: em.id || uid(),
      label: em.label.trim(),
      path: emPath,
      text: (em.text || v.text || "").trim(),
      lang: em.lang || v.lang || "中文",
    });
  }
  Object.assign(v, {
    path: a.path,
    duration: a.duration,
    extra,
    emotions: savedEmotions,
  });
  s.voices = [v, ...s.voices.filter((x) => x.id !== v.id)];
  chooseVoice(v, s.page === 1 ? s.queue[u.qIndex]?.params || s.tts : s.tts);
  modal("");
  update();
  toast("已保存到我的音色");
}
export function VoiceDialog() {
  useEffect(
    () => () => {
      if (u.rec?.state === "recording") u.rec.stop();
    },
    [],
  );
  if (u.modal === "重命名")
    return (
      <>
        <Field o={u} k="rename" name="作品名称" />
        <Actions>
          <button
            className="primary"
            disabled={!u.rename.trim()}
            onClick={() => {
              u.item.name = u.rename;
              modal("");
              update();
            }}
          >
            保存
          </button>
        </Actions>
      </>
    );
  if (!["创建音色", "编辑音色"].includes(u.modal)) return null;
  const stage = u.wizard;
  let v = u.editing,
    len = u.end - u.start,
    d = v.duration || 1,
    peak = u.peaks[v.path]?.peak;
  const valid = !!v.path && len >= 2.999 && len <= 10.001;
  const freeText = (model: string) => /^v[12]/.test(model || "");
  const needsText = !v.text.trim() && !freeText(v.model);
  const binding = (
    <Field
      name="绑定模型"
      o={v}
      k="model"
      list={[["", "不绑定"], ...versions.map((x) => [x, title(x)])]}
    />
  );
  const key = referenceKey(v);
  function step(n) {
    if (n < 0 || n > 3) return;
    if (
      n === 2 &&
      key !== u.asrKey &&
      s.opt.autoAsr &&
      !u.busy &&
      (!v.text || u.asrKey)
    )
      transcribe();
    set(u, "wizard", n);
  }

  return (
    <div
      onDrop={(e) => {
        e.stopPropagation();
        e.preventDefault();
        if (e.dataTransfer.files[0])
          selectFile(bridge.path(e.dataTransfer.files[0]));
      }}
    >
      <div className="segments stepsBar">
        {["选择音频", "裁剪试听", "校对文本", "保存音色"].map((t, i) => (
          <button
            key={i}
            aria-pressed={stage === i}
            disabled={
              u.rec?.state === "recording" ||
              (i === 1 && !v.path) ||
              (i >= 2 && !valid) ||
              (i === 3 && needsText)
            }
            onClick={() => step(i)}
          >
            {i + 1} {t}
          </button>
        ))}
      </div>
      <div key={stage} className="stepContent">
        {stage === 3 && (
          <>
            <div className="inline">
              <button
                title="更换头像"
                onClick={async () => {
                  let f = await pick("image");
                  if (f) set(v, "cover", f);
                }}
              >
                <Avatar v={v} big />
              </button>
              <input
                placeholder="输入音色名称"
                value={v.name}
                onChange={(e) => set(v, "name", e.target.value)}
              />
            </div>
            <Row>
              <button onClick={() => play(v, true, u.start, u.end)}>
                <Play />
                试听选段
              </button>
              <small>
                {v.lang || "中文"} · {len.toFixed(2)} 秒
              </small>
            </Row>
          </>
        )}
        {stage === 0 && (
          <>
            <div className="drop">
              <AudioLines />
              <span>拖入参考音频</span>
              <small>选择一段清晰的 3–10 秒人声</small>
            </div>
            <Row>
              <button
                className="outline"
                onClick={async () => selectFile(await pick())}
              >
                <Upload />
                选择或拖入音频
              </button>
              <button onClick={record}>
                {u.rec ? (
                  <>
                    <MicOff />
                    停止录音
                  </>
                ) : (
                  <>
                    <Mic />
                    麦克风录制
                  </>
                )}
              </button>
            </Row>
          </>
        )}
        {stage === 1 && v.path && (
          <>
            <Wave
              path={v.path}
              height={68}
              solid
              onSeek={(x) => play(v, true, x * d, u.end)}
            >
              <div
                className="selection"
                style={{
                  left: (u.start / d) * 100 + "%",
                  width: (len / d) * 100 + "%",
                }}
              />
            </Wave>
            <div className="trim">
              <input
                aria-label="起点"
                type="range"
                min={0}
                max={d}
                step={0.01}
                value={u.start}
                onChange={(e) =>
                  set(u, "start", Math.min(u.end, +e.target.value))
                }
              />
              <input
                aria-label="终点"
                type="range"
                min={0}
                max={d}
                step={0.01}
                value={u.end}
                onChange={(e) =>
                  set(u, "end", Math.max(u.start, +e.target.value))
                }
              />
            </div>
            <Row>
              <button onClick={() => play(v, true, u.start, u.end)}>
                <Play />
                {u.start.toFixed(2)} – {u.end.toFixed(2)} 秒
              </button>
              <small>
                {len < 3 || len > 10
                  ? "需 3–10 秒"
                  : peak > -0.1
                    ? "峰值过高"
                    : peak < -28
                      ? "音量偏低"
                      : peak == null
                        ? "正在读取波形"
                        : "峰值 " + peak.toFixed(1) + " dB"}
              </small>
            </Row>
          </>
        )}
        {stage < 3 && (
          <Field
            name="参考语言"
            list={[["", "自动判断"], ...langs]}
            o={v}
            k="lang"
            on={(language) => {
              v.langManual = !!language;
              v.lang = language || referenceLanguage(v.text);
              u.asrKey = "";
              view();
            }}
          />
        )}
        {stage === 2 && (
          <>
            <Row>
              <b>参考文本</b>
              <button disabled={!v.path || !!u.busy} onClick={transcribe}>
                <AudioLines />
                重新识别
              </button>
            </Row>
            <textarea
              rows={3}
              value={v.text}
              onChange={(e) => {
                v.text = e.target.value;
                if (!v.langManual) v.lang = referenceLanguage(v.text) || v.lang;
                u.asrKey = "";
                view();
              }}
              placeholder="请核对录音中实际说出的内容"
            />
            {!v.text.trim() && (
              <>
                {binding}
                <small>
                  {needsText
                    ? "请填写参考文本，或绑定支持无文本的 V1 / V2 模型"
                    : "将使用无参考文本模式"}
                </small>
              </>
            )}
          </>
        )}
        {stage === 3 && (
          <>
            <Field name="分类" o={v} k="category" />
            <Field name="标签" o={v} k="tags" />
            <Field name="备注" o={v} k="memo" />
            {binding}
            <button
              onClick={async () => {
                let x = await choose("audio", true);
                if (x.length) set(v, "extra", x);
              }}
            >
              V2 辅助参考音频 · {v.extra?.length || 0}
            </button>
            {!!v.extra?.length && (
              <button onClick={() => set(v, "extra", [])}>清空</button>
            )}
            <Fold
              name={
                "多情绪参考槽位 · " + ((v.emotions && v.emotions.length) || 0)
              }
            >
              <div className="inline" style={{ flexWrap: "wrap", padding: "6px 0" }}>
                {["开心", "愤怒", "悲伤", "低语", "激动", "严肃"].map((preset) => (
                  <button
                    key={preset}
                    className="outline"
                    style={{ minHeight: 28, padding: "0 10px", fontSize: 12 }}
                    onClick={async () => {
                      const f = await pick("audio");
                      if (!f) return;
                      const slot: any = {
                        id: uid(),
                        label: preset,
                        path: f,
                        text: "",
                        lang: v.lang || "中文",
                      };
                      v.emotions = [...(v.emotions || []), slot];
                      view();
                      if (s.opt.autoAsr && !u.busy) {
                        const asr = referenceAsr(s.asr, v.langManual ? v.lang : "");
                        await task(
                          { ...asr, op: "asr", files: [f] },
                          "识别情绪参考",
                          (r) => {
                            if (!r?.[0]?.text || slot.text || !v.emotions.includes(slot))
                              return;
                            slot.text = r[0].text;
                            if (!v.langManual)
                              slot.lang = referenceLanguage(slot.text, r[0].language) || slot.lang;
                          },
                        );
                      }
                    }}
                  >
                    <Plus size={13} />
                    {preset}
                  </button>
                ))}
              </div>
              {(v.emotions || []).map((em: any, idx: number) => (
                <div
                  key={em.id || idx}
                  style={{
                    borderTop: "1px solid var(--line)",
                    padding: "8px 0",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <Row>
                    <input
                      value={em.label}
                      placeholder="情绪名"
                      style={{ width: 92, fontWeight: 500 }}
                      onChange={(e) => {
                        em.label = e.target.value;
                        view();
                      }}
                    />
                    <small className="flex">{fileName(em.path)}</small>
                    <Icon
                      i={Play}
                      label="试听情绪片段"
                      on={() => play({ path: em.path, name: v.name + " · " + em.label })}
                    />
                    <Icon
                      i={Trash2}
                      label="移除情绪槽位"
                      on={() => {
                        v.emotions = v.emotions.filter((x: any) => x !== em);
                        view();
                      }}
                    />
                  </Row>
                  <input
                    value={em.text || ""}
                    placeholder="该情绪音频对应的参考文本"
                    onChange={(e) => {
                      em.text = e.target.value;
                      view();
                    }}
                  />
                </div>
              ))}
            </Fold>
          </>
        )}
      </div>
      <Actions>
        {stage > 0 && <button onClick={() => step(stage - 1)}>上一步</button>}
        {stage < 3 ? (
          <button
            className="primary"
            disabled={
              !v.path ||
              !!u.rec ||
              (stage >= 1 && !valid) ||
              (stage === 2 && needsText)
            }
            onClick={() => step(stage + 1)}
          >
            下一步 <ChevronRight />
          </button>
        ) : (
          <button
            className="primary"
            disabled={
              !v.name.trim() ||
              !v.path ||
              len < 2.999 ||
              len > 10.001 ||
              needsText ||
              !!u.busy
            }
            onClick={voiceSave}
          >
            保存音色
          </button>
        )}
      </Actions>
    </div>
  );
}
function SearchBox() {
  return (
    <div className="search">
      <Search />
      <input
        placeholder="搜索"
        value={u.query || ""}
        onChange={(e) => set(u, "query", e.target.value)}
      />
    </div>
  );
}
function fav(v) {
  return (
    <Icon
      label="收藏"
      i={Star}
      fill={v.fav ? "var(--accent)" : "none"}
      cls={v.fav ? "current" : ""}
      on={() => set(v, "fav", !v.fav)}
    />
  );
}
export function Library() {
  const vs = s.voices.filter(
    (v) =>
      (!u.cat || v.category === u.cat) &&
      [v.name, v.tags, v.category, v.memo].join(" ").includes(u.query || ""),
  );
  return (
    <div className="pad">
      <Row>
        <div className="inline">
          <SearchBox />
          <Icon
            i={s.voiceList ? LayoutGrid : List}
            label={s.voiceList ? "卡片视图" : "列表视图"}
            on={() => set(s, "voiceList", !s.voiceList)}
          />
          <select
            value={u.cat || ""}
            onChange={(e) => set(u, "cat", e.target.value)}
          >
            <option value="">全部分类</option>
            {[
              ...new Set<string>(
                s.voices.map((x) => x.category).filter(Boolean),
              ),
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        <div className="inline">
          <button
            onClick={async () => {
              let f = await pick("text");
              if (f) {
                const v = await call("voiceImport", f);
                if (!v.name || !v.path) throw Error("音色配置无效");
                createVoice({ ...v, id: uid() });
              }
            }}
          >
            <Upload />
            导入配置
          </button>
          <button className="primary" onClick={() => createVoice()}>
            <Plus />
            添加音色
          </button>
        </div>
      </Row>
      <div className={"tiles " + (s.voiceList ? "asList" : "")}>
        {vs.slice(0, u.limit).map((v) => (
          <Box cls="voiceCard" key={v.id}>
            <Row>
              <div className="inline">
                <Avatar v={v} big />
                <div>
                  <b>{v.name}</b>
                  <small>
                    {v.category} · {v.lang} {v.tags}
                    {v.emotions?.length ? ` · ${v.emotions.length} 种情绪` : ""}
                  </small>
                </div>
              </div>
              {fav(v)}
            </Row>
            <Row>
              <Listen item={v} />
              <Wave
                path={v.path}
                onSeek={(x) => play(v, true, x * u.peaks[v.path]?.duration)}
              />
            </Row>
            <small title={v.text}>{v.memo || v.text}</small>
            <Row>
              <div className="inline">
                <Icon i={Pencil} label="编辑" on={() => createVoice(v)} />
                <Icon
                  i={Download}
                  label="导出本机配置"
                  on={() => call("voiceExport", v)}
                />
                <Icon
                  i={Trash2}
                  label="移除"
                  on={async () => {
                    if (
                      await confirmAction({
                        title: "移除音色",
                        icon: <AudioLines />,
                        subject: v.name,
                        meta:
                          [v.lang, v.category].filter(Boolean).join(" · ") ||
                          "我的音色",
                        note: "从音色库移除后，参考音频仍会保留。",
                        action: "移除音色",
                      })
                    ) {
                      const before = s.tts.voice,
                        idx = s.voices.indexOf(v);
                      toast("已移除音色", () => {
                        s.voices.splice(idx, 0, v);
                        s.tts.voice = before;
                        update();
                      });
                      s.voices = s.voices.filter((x) => x.id !== v.id);
                      if (!voices()) s.tts.voice = s.voices[0]?.id;
                      update();
                    }
                  }}
                />
              </div>
              <button
                className="outline"
                onClick={() => {
                  chooseVoice(v);
                  page(0);
                }}
              >
                使用音色
              </button>
            </Row>
          </Box>
        ))}
      </div>
      {more(vs)}
    </div>
  );
}
function stamp(t) {
  let [h, m, x] = t.replace(",", ".").split(":").map(Number);
  return h * 3600 + m * 60 + x;
}
function parseDialogueScriptLine(rawText: string, baseParams: any) {
  const trimmed = rawText.trim();
  const m =
    /^(?:\[([^\]\r\n:：]{1,24})(?:[:：]([^\]\r\n]{1,16}))?\]|([^:：（(\[\r\n]{1,24})(?:[（(]([^）)\r\n]{1,16})[）)])?\s*[:：])\s*(.+)$/.exec(
      trimmed,
    );
  if (!m) return { text: rawText, params: clone(baseParams), matched: false };
  const speaker = (m[1] || m[3] || "").trim().toLowerCase();
  const emo = (m[2] || m[4] || "").trim();
  const body = m[5];
  const matchedVoice = (s.voices || []).find(
    (v: any) => String(v.name || "").trim().toLowerCase() === speaker,
  );
  if (!matchedVoice) {
    return { text: rawText, params: clone(baseParams), matched: false };
  }
  const params = clone(baseParams);
  params.voice = matchedVoice.id;
  if (matchedVoice.model) {
    params.version = matchedVoice.model;
  }
  if (emo) {
    const slot = (matchedVoice.emotions || []).find(
      (x: any) => String(x.label || "").trim().toLowerCase() === emo.toLowerCase(),
    );
    params.emotion = slot ? slot.label : emo;
  } else {
    params.emotion = "";
  }
  return { text: body, params, matched: true };
}

function enqueue(lines, at = s.queue.length) {
  let castMatches = 0;
  let rows = lines
    .filter((x) => x.text.trim())
    .map((x) => {
      const parsed = parseDialogueScriptLine(x.text, s.tts);
      if (parsed.matched) castMatches++;
      return {
        ...x,
        text: parsed.text,
        id: uid(),
        params: parsed.params,
        status: "等待",
      };
    });
  s.queue.splice(at, 0, ...rows);
  if (rows.length) {
    toast(
      "已添加 " +
        rows.length +
        " 条任务" +
        (castMatches ? `（自动匹配 ${castMatches} 条角色台词）` : ""),
    );
  }
  u.qIndex = Math.min(at, s.queue.length - 1);
  s.batchText = "";
  update();
}
export async function importQueue(files) {
  for (const f of files) {
    let a = (await call("read", f)).replace(/\r/g, "");
    if (/\.srt$/i.test(f)) {
      let x = Array.from(
        a.matchAll(
          /(\d\d:\d\d:\d\d[.,]\d+)\s*-->\s*(\d\d:\d\d:\d\d[.,]\d+)[^\n]*\n([\s\S]*?)(?=\n\n|$)/g,
        ),
        (m) => ({ text: m[3], times: [stamp(m[1]), stamp(m[2])] }),
      );
      if (!x.length) throw Error("未读到字幕时间");
      enqueue(x);
    } else if (/\.csv$/i.test(f)) {
      const records = a
        .split("\n")
        .map((l) =>
          [...l.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)].map((m) =>
            m[1].replace(/^"|"$/g, "").replaceAll('""', '"'),
          ),
        );
      const index = records[0].findIndex((x) => /^(text|文案|文本)$/i.test(x));
      enqueue(
        records
          .slice(index >= 0 ? 1 : 0)
          .map((r) => ({ text: r[Math.max(0, index)] || "" })),
      );
    } else enqueue(a.split("\n").map((text) => ({ text })));
  }
}
function tick(x) {
  return (
    <input
      type="checkbox"
      checked={u.checks.includes(x.id)}
      onClick={(e) => e.stopPropagation()}
      onChange={() =>
        set(
          u,
          "checks",
          u.checks.includes(x.id)
            ? u.checks.filter((id) => id !== x.id)
            : [...u.checks, x.id],
        )
      }
    />
  );
}
function all(list) {
  return (
    <button
      onClick={() =>
        set(u, "checks", u.checks.length ? [] : list.map((x) => x.id))
      }
    >
      {u.checks.length ? "取消选择" : "全选"}
    </button>
  );
}
function more(list) {
  return (
    list.length > u.limit && (
      <button onClick={() => set(u, "limit", u.limit + 80)}>加载更多</button>
    )
  );
}
function orderRowsByWeightGroup(rows: any[]): { ordered: any[]; grouped: boolean } {
  if (
    s.opt?.groupBatchWeights === false ||
    rows.length <= 2 ||
    rows.some((r) => r.params?.freeze)
  ) {
    return { ordered: rows, grouped: false };
  }
  const keyOf = (r: any) =>
    [
      r.params?.version || "v5turbo",
      r.params?.sovits || "",
      r.params?.gpt || "",
    ].join("||");

  let transitions = 0;
  for (let i = 1; i < rows.length; i++) {
    if (keyOf(rows[i]) !== keyOf(rows[i - 1])) transitions++;
  }
  const buckets = new Map<string, any[]>();
  for (const r of rows) {
    const k = keyOf(r);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push(r);
  }
  if (buckets.size <= 1 || transitions <= buckets.size - 1) {
    return { ordered: rows, grouped: false };
  }
  const ordered: any[] = [];
  for (const group of buckets.values()) ordered.push(...group);
  return { ordered, grouped: true };
}

async function queue(rows) {
  if (u.running || u.busy) return;
  const { ordered, grouped } = orderRowsByWeightGroup(rows);
  u.running = true;
  u.stage = "idle";
  u.abort = u.paused = false;
  u.count = 0;
  u.total = ordered.length;
  u.started = Date.now();
  if (grouped) toast("已按模型权重分组调度，减少显存切模开销");
  view();
  try {
    for (const r of ordered) {
      while (u.paused && !u.abort)
        await new Promise((res) => setTimeout(res, 300));
      if (u.abort) break;
      r.status = "合成中";
      u.active = r.id;
      update();
      const result = await generate(r.text, r.params, r);
      if (!result) r.status = u.abort ? "已取消" : "失败";
      if (result) {
        r.result = result;
        r.status = "完成";
      }
      u.count++;
      update();
    }
  } finally {
    u.running = u.paused = false;
    u.active = "";
    update();
  }
}
export function Batch() {
  const list = s.queue,
    sel = list.filter((r) => !u.checks.length || u.checks.includes(r.id));
  function move(i, j) {
    if (j < 0 || j >= list.length || u.running) return;
    const old = Array.from(
      document.querySelectorAll<HTMLElement>(".queue"),
    ).map((x) => [x, x.getBoundingClientRect().top] as const);
    list.splice(j, 0, ...list.splice(i, 1));
    if (!u.reduced)
      requestAnimationFrame(() =>
        old.forEach(([el, y]) => {
          const diff = y - el.getBoundingClientRect().top;
          if (diff)
            el.animate(
              [
                { transform: "translateY(" + diff + "px)" },
                { transform: "none" },
              ],
              { duration: 180, easing: "cubic-bezier(.22,1,.36,1)" },
            );
        }),
      );
    set(u, "qIndex", j);
  }
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (u.running && !u.hidden) {
      const f = setInterval(() => setNow(Date.now()), 1000);
      return () => clearInterval(f);
    }
  }, [u.running, u.hidden]);
  return (
    <div className="pad stack">
      <CueInput
        value={s.batchText}
        onChange={(e) => set(s, "batchText", e.target.value)}
        placeholder="粘贴文案，每行生成一条任务"
        rows={3}
      />
      <Row cls="batchEntry">
        <div className="inline">
          <button onClick={async () => importQueue(await choose("text", true))}>
            <Upload />
            导入 TXT / CSV / SRT
          </button>
          <button
            className="outline"
            onClick={() =>
              enqueue(
                (s.batchText || "新任务").split("\n").map((text) => ({ text })),
              )
            }
          >
            <ListPlus />
            添加任务
          </button>
        </div>
        <CueTools />
        <span>{list.length} 条任务</span>
      </Row>
      <div className="list scroll">
        {list.slice(0, u.limit).map((r, i) => (
          <div
            draggable={!u.running}
            onDragStart={() => (u.drag = i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              if (e.dataTransfer.files.length) return;
              e.stopPropagation();
              move(u.drag, i);
            }}
            className={"queue line " + (i === u.qIndex ? "active" : "")}
            key={r.id}
            onClick={() => set(u, "qIndex", Math.min(i, list.length - 1))}
          >
            <GripVertical size={14} />
            {tick(r)}
            <CueInput
              single
              aria-label={"第 " + (i + 1) + " 条配音文案"}
              value={r.text}
              onFocus={() => {
                if (u.qIndex !== i) set(u, "qIndex", i);
              }}
              disabled={r.id === u.active}
              onChange={(e) => {
                r.status = "等待";
                set(r, "text", e.target.value);
              }}
            />
            <small>
              {voices(r.params)?.name || "请选择音色"}
              {r.params.emotion ? `(${r.params.emotion})` : ""} ·{" "}
              {title(r.params.version)} · {r.params.lang}
              {r.result?.verification
                ? ` · ${Math.round(r.result.verification.score * 100)}%`
                : ""}
            </small>
            <small title={r.status}>{r.status}</small>
            <Listen item={r.result} />
            <Icon
              i={RefreshCw}
              label="单独生成"
              on={() => queue([r])}
              disabled={u.running}
            />
            <Icon
              i={Copy}
              label="复制"
              on={() => {
                list.splice(i + 1, 0, {
                  ...clone(r),
                  id: uid(),
                  result: null,
                  status: "等待",
                });
                update();
              }}
            />
            <Icon
              i={Trash2}
              disabled={u.running}
              label="删除"
              on={() => {
                list.splice(i, 1);
                toast("已移除任务", () => {
                  list.splice(i, 0, r);
                  update();
                });
                u.qIndex = Math.max(0, Math.min(i, list.length - 1));
                update();
              }}
            />
          </div>
        ))}
        {!list.length && (
          <div className="empty">
            <Copy />
            导入文件或添加配音任务
          </div>
        )}
        {more(list)}
      </div>
      {list[u.qIndex]?.result && (
        <TakeBar
          rec={list[u.qIndex].result}
          o={list[u.qIndex].params}
          row={list[u.qIndex]}
        />
      )}
      <Row>
        <div className="inline">
          {all(list)}
          <button
            disabled={!sel.some((x) => x.result)}
            onClick={() =>
              exportBox(
                sel
                  .filter((x) => x.result)
                  .map((x) => ({ ...x.result, text: x.text, times: x.times })),
              )
            }
          >
            导出
          </button>
          <button
            disabled={!sel.some((x) => x.result)}
            title="根据实际生成时长与间隔反向导出对齐的 SRT 字幕"
            onClick={async () => {
              const ready = sel
                .filter((x) => x.result)
                .map((x) => ({ ...x.result, text: x.text, times: x.times }));
              const srtText = buildExportSrt(ready, {
                gap: s.opt.batchGap ?? 0.3,
                timeline: ready.every((x) => Array.isArray(x.times)),
                merge: true,
              });
              if (!srtText) return toast("暂无可导出的字幕条目");
              const saved = await call("saveText", { text: srtText, ext: "srt" });
              if (saved) toast("已导出同步 SRT 字幕");
            }}
          >
            导出 SRT
          </button>
          <button
            disabled={u.running || !sel.some((x) => x.status === "失败")}
            onClick={() => queue(sel.filter((x) => x.status === "失败"))}
          >
            重试失败
          </button>
        </div>
        {u.running ? (
          <div className="inline">
            {u.count}/{u.total} · {sec(Math.max(0, (now - u.started) / 1000))}
            <button onClick={() => set(u, "paused", !u.paused)}>
              {u.paused ? "继续" : "完成本条后暂停"}
            </button>
            <button onClick={cancel}>取消</button>
          </div>
        ) : (
          <button
            className="primary"
            disabled={!sel.length || !u.service.online}
            onClick={() => queue(sel)}
          >
            <Play />
            开始配音
          </button>
        )}
      </Row>
    </div>
  );
}
export function HistoryRemoval() {
  const request = u.historyRemoval;
  const rows = request.rows as any[];
  const [files, setFiles] = useState<Map<string, string>>(null);
  const [recycle, setRecycle] = useState(false);
  const [failure, setFailure] = useState("");
  useEffect(() => {
    let mounted = true;
    checkHistoryFiles(
      rows.map((row) => row.path),
      true,
    ).then(
      (result) => {
        if (mounted) setFiles(result);
      },
      () => {
        if (mounted) setFiles(new Map());
      },
    );
    return () => {
      mounted = false;
      if (u.historyRemoval === request) u.historyRemoval = null;
    };
  }, [request]);

  const one = rows.length === 1 ? rows[0] : null;
  const selectedIds = new Set(rows.map((row) => row.id));
  const shared = new Set(
    s.history
      .filter((row) => !selectedIds.has(row.id))
      .map((row) => row.path?.toLowerCase()),
  );
  const eligible = rows.filter(
    (row) =>
      files?.get(row.path) === "internal" &&
      !historyIssues.has(row.path) &&
      !shared.has(row.path?.toLowerCase()),
  );
  const count = new Set(eligible.map((row) => row.path)).size;
  const missing = rows.filter((row) => historyIssues.has(row.path)).length;
  const external = rows.filter(
    (row) =>
      files?.get(row.path) === "external" && !historyIssues.has(row.path),
  ).length;
  const kept = rows.length - eligible.length - missing - external;
  const withFiles = recycle && count > 0;
  let note = "";
  if (!files) note = "正在检查音频…";
  else if (one && missing)
    note =
      historyIssues.get(one.path) === "文件缺失"
        ? "找不到原音频，可以直接移除记录。"
        : "音频不可用，仅移除记录。";
  else if (one && external) note = "音频在内置作品目录外，移除后将保留原文件。";
  else if (one && files.get(one.path) === "referenced")
    note = "数据集或音色仍在使用这段音频，移除记录后会保留原文件。";
  else if (one && kept) note = "仅移除记录，原音频将保留。";
  else if (missing || external || kept)
    note =
      [
        missing && missing + " 个音频不可用",
        external && external + " 个外部文件将保留",
        kept && kept + " 条仅移除记录",
      ]
        .filter(Boolean)
        .join("，") + "。";

  async function confirmRemoval() {
    if (request.locked || u.closing) return;
    request.locked = true;
    setFailure("");
    view();
    let moved = 0,
      failed = 0;
    if (withFiles) {
      try {
        ({ moved, failed } = await call(
          "recycleHistory",
          eligible.map(({ id, path }) => ({ id, path })),
        ));
      } catch {
        failed = count;
      }
    }
    const removed = s.history.filter((row) => selectedIds.has(row.id));
    const previousChecks = u.checks;
    const restore = () => {
      const ids = new Set(s.history.map((row) => row.id));
      s.history.push(...removed.filter((row) => !ids.has(row.id)));
      s.history.sort((a, b) => b.date - a.date);
      update();
    };
    releaseHistoryAudio(new Set<string>(removed.map((row) => row.path)));
    s.history = s.history.filter((row) => !selectedIds.has(row.id));
    u.checks = u.checks.filter((id) => !selectedIds.has(id));
    try {
      await save();
    } catch {
      u.checks = previousChecks;
      restore();
      request.locked = false;
      setFailure("未能保存记录变更，请检查数据目录后重试。");
      return;
    }
    for (const row of removed) historyIssues.delete(row.path);
    const summary = "已移除 " + removed.length + " 条记录";
    const detail = failed
      ? "，" + failed + " 个文件未能回收"
      : moved
        ? "，已回收 " + moved + " 个音频"
        : "";
    toast(summary + detail, moved ? null : restore);
    modal("");
  }

  return (
    <ConfirmBody
      icon={one ? <AudioLines /> : <Copy />}
      subject={one ? one.name : "已选 " + rows.length + " 条记录"}
      hint={one?.path}
      meta={
        one
          ? [one.voiceName, sec(one.duration)].filter(Boolean).join(" · ")
          : "总时长 " + sec(rows.reduce((t, x) => t + (x.duration || 0), 0))
      }
      note={note}
      failure={failure}
      busy={request.locked}
      danger={withFiles}
      action={
        request.locked ? "正在移除…" : withFiles ? "移除并回收" : "移除记录"
      }
      onConfirm={confirmRemoval}
    >
      {count > 0 && (
        <label className="field check historyRecycle">
          <span>
            {one
              ? "同时将音频移入回收站"
              : "同时将 " + count + " 个音频移入回收站"}
          </span>
          <input
            type="checkbox"
            checked={withFiles}
            disabled={request.locked}
            onChange={(e) => setRecycle(e.target.checked)}
          />
        </label>
      )}
    </ConfirmBody>
  );
}

export function HistoryPage() {
  const f = u.filters,
    list = s.history.filter(
      (x) =>
        (x.name + x.text).includes(u.query || "") &&
        (!f.v || x.voiceName === f.v) &&
        (!f.m || x.params.version === f.m) &&
        (!f.date || new Date(x.date).toLocaleDateString("sv-SE") === f.date) &&
        (!f.fav || x.fav),
    );
  if (f.reverse) list.reverse();
  const selected = list.filter((x) => u.checks.includes(x.id));
  const visible = list.slice(0, u.limit);
  const visiblePaths = JSON.stringify(visible.map((x) => x.path));
  useEffect(() => {
    const paths: string[] = JSON.parse(visiblePaths);
    const refresh = () => void checkHistoryFiles(paths);
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [visiblePaths]);
  const exportable = selected.filter((x) => !historyIssues.has(x.path));
  function remove(rows) {
    if (!rows.length || u.modal) return;
    modal("移除历史记录", { historyRemoval: { rows, locked: false } });
  }
  return (
    <div className="pad">
      <Row>
        <div className="inline">
          <SearchBox />
          <input
            type="date"
            value={f.date || ""}
            onChange={(e) => set(f, "date", e.target.value)}
          />
          <select
            value={f.v || ""}
            onChange={(e) => set(f, "v", e.target.value)}
          >
            <option value="">全部音色</option>
            {[...new Set<string>(s.history.map((x) => x.voiceName))].map(
              (x) => (
                <option key={x}>{x}</option>
              ),
            )}
          </select>
          <select
            value={f.m || ""}
            onChange={(e) => set(f, "m", e.target.value)}
          >
            <option value="">全部模型</option>
            {versions.map((x) => (
              <option key={x} value={x}>
                {title(x)}
              </option>
            ))}
          </select>
          {fav(f)}
          <Icon
            i={f.reverse ? ArrowUp : ArrowDown}
            label="按时间排序"
            on={() => set(f, "reverse", !f.reverse)}
          />
        </div>
      </Row>
      <Row>
        <div className="inline">
          {all(list)}
          <button
            disabled={!exportable.length}
            title={
              exportable.length !== selected.length
                ? "仅导出可用的音频"
                : undefined
            }
            onClick={() => exportBox(exportable)}
          >
            批量导出
          </button>
          <button disabled={!selected.length} onClick={() => remove(selected)}>
            移除
          </button>
        </div>
        <small>{list.length} 条作品</small>
      </Row>
      {visible.map((x) => (
        <div className="line" key={x.id}>
          {tick(x)}
          <Listen item={x} />
          <div className="flex">
            <b title={x.text}>{x.name}</b>
            <small>
              {historyIssues.has(x.path) && (
                <span className="historyIssue">
                  {historyIssues.get(x.path)} ·{" "}
                </span>
              )}
              {x.voiceName} · {title(x.params.version)} · {x.params.lang} ·{" "}
              {x.timing?.pauses?.length > 0 &&
                (x.params.pauseMode === "precise"
                  ? "精确停顿 · "
                  : "自然停顿 · ")}
              {new Date(x.date).toLocaleString()} · 耗时 {x.elapsed}s
            </small>
          </div>
          <time>{sec(x.duration)}</time>
          {fav(x)}
          <Icon
            i={Pencil}
            label="重命名"
            on={() => modal("重命名", { item: x, rename: x.name })}
          />
          <Icon
            i={RotateCcw}
            label="恢复文案与参数"
            on={() => {
              s.draft = x.text;
              s.tts = clone(x.params);
              page(0);
            }}
          />
          <Icon
            i={RefreshCw}
            label="重新生成"
            on={() => generate(x.text, x.params)}
          />
          <Icon
            i={Download}
            label="导出"
            disabled={historyIssues.has(x.path)}
            on={() => exportBox([x])}
          />
          <Icon
            i={FolderOpen}
            label="打开目录"
            disabled={historyIssues.has(x.path)}
            on={() => call("open", x.path)}
          />
          <Icon i={Trash2} label="移除记录" on={() => remove([x])} />
        </div>
      ))}
      {more(list)}
      {!list.length && <div className="empty">暂无匹配的作品</div>}
    </div>
  );
}
