import React from "react";
import {
  useStudioForWeight,
  ReleaseButton,
  ServiceButtons,
  GpuStatus,
  engineLabel,
  blocked,
} from "./engine-controls";
import {
  FolderOpen,
  RefreshCw,
  Star,
  Upload,
  Download,
  Trash2,
  Settings,
  Save,
  Plus,
  Check,
  ChevronRight,
  Play,
  Pause,
  X,
  Power,
  Server,
  Monitor,
  Palette,
  Database,
  Info,
  Cpu,
  FileText,
  Package,
  ArchiveRestore,
  Eraser,
  RotateCcw,
  FolderInput,
  HardDrive,
  DatabaseBackup,
  Search,
  Sparkles,
} from "lucide-react";
import {
  s,
  u,
  call,
  view,
  update,
  set,
  page,
  modal,
  task,
  sec,
  clone,
  pick,
  uid,
  title,
  versions,
  saveDatasetProject,
  switchDatasetProject,
  deleteDatasetProject,
  langs,
  changeVersion,
  service,
  refresh,
  toast,
  save,
  initial,
  extraWeights,
  chooseVoice,
  fileName,
  saveVoiceoverProject,
  createVoiceoverProject,
  switchVoiceoverProject,
  deleteVoiceoverProject,
  exportVoiceoverProject,
  importVoiceoverProject,
  formatBytes,
  audioDownloadDir,
  audioPreset,
  audioModelSelected,
  selectAudioModel,
  refreshAudioModels,
  chooseDownloadDir,
  editDownloadUrl,
  openModelDownloader,
  inspectDownloadUrl,
  startModelDownload,
  dismissDownload,
  importLocalCharacterPack,
  createVoiceFromCharacterPack,
  error,
} from "./store";
import {
  previewLexicon,
  parseLexiconImport,
  formatLexiconExport,
} from "./lexicon";
import {
  Icon,
  Box,
  Actions,
  Field,
  Fold,
  Row,
  Dir,
  Listen,
  ConfirmBody,
  confirmAction,
} from "./widgets";
const sys = ["外观", "推理", "服务", "文件", "系统", "关于"],
  icons = [Palette, Cpu, Server, FolderOpen, Monitor, Info];
const path = (k) => u.service.data + "\\" + k;
async function confirmDatasetDeletion(name: string, count: number) {
  const accepted = await confirmAction(
    {
      title: "删除实验",
      icon: <Trash2 />,
      subject: name.trim() || "未命名实验",
      meta: (name === s.train.exp ? "当前实验 · " : "") + count + " 条标注",
      note: "将删除实验、标注和实验设置，无法撤销。原始音频、训练目录、模型权重和训练记录都会保留。",
      action: "删除实验",
      danger: true,
    },
    "数据集管理",
  );
  if (accepted) {
    try {
      await deleteDatasetProject(name);
      toast("已删除实验");
    } catch (e) {
      error(e);
    }
  }
  if (!u.modal) modal("数据集管理");
}

function AudioDownloadLocation() {
  const dir = audioDownloadDir();
  return (
    <div className="field audioDownloadLocation">
      <div className="flex">
        <span>增强模型下载目录</span>
        <small className="modelPath" title={dir}>
          {dir}
        </small>
      </div>
      <button className="outline" onClick={() => chooseDownloadDir()}>
        <FolderInput size={15} />
        更改目录
      </button>
      <Icon
        i={FolderOpen}
        label="打开增强模型下载目录"
        on={() => call("open", dir)}
      />
      {s.opt.audioDownloadDir && (
        <Icon
          i={RotateCcw}
          label="恢复跟随模型下载目录"
          on={() => set(s.opt, "audioDownloadDir", "")}
        />
      )}
    </div>
  );
}

export function ExtraDialogs() {
  if (u.modal === "下载模型") {
    const manifest = u.dlManifest;
    const preset = audioPreset(u.dlUrl);
    const subfolder = manifest?.subfolderName || preset?.id;
    const destination = subfolder
      ? u.dlDir.replace(/[\\/]+$/, "") + "\\" + subfolder
      : u.dlDir;
    const files: any[] = manifest?.files || [];
    const selectedBytes = files
      .filter((f) => f.selected)
      .reduce((acc, f) => acc + (Number(f.size) || 0), 0);
    const missingModel = preset && manifest &&
      [preset.marker, ...preset.supportFiles].find(
        (name) => !files.some((f) => f.selected && f.relPath === name),
      );
    const freeBytes = u.dlDisk?.dir === u.dlDir ? Number(u.dlDisk.freeBytes) : 0;
    const hasZip = files.some(
      (f) => f.selected && String(f.relPath || "").toLowerCase().endsWith(".zip"),
    );
    const neededBytes =
      Math.round(selectedBytes * (hasZip ? 2.05 : 1.05)) + 64 * 1024 * 1024;
    const lowSpace =
      freeBytes > 0 && selectedBytes > 0 && freeBytes < neededBytes;

    return (
      <>
        <Row>
          <input
            className="flex"
            placeholder="粘贴 Hugging Face、ModelScope、GitHub Release 或 HTTPS 直链…"
            value={u.dlUrl || ""}
            onChange={(e) => editDownloadUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void inspectDownloadUrl();
              }
            }}
          />
          <button
            className="outline"
            disabled={!u.dlUrl?.trim() || !!u.dlInspecting}
            onClick={() => void inspectDownloadUrl()}
          >
            <Search />
            {u.dlInspecting ? "读取中…" : "读取清单"}
          </button>
        </Row>
        <Box>
          <button
            className="field dir"
            title={destination}
            onClick={() => chooseDownloadDir(true)}
          >
            <span>更改下载位置</span>
            {freeBytes > 0 && <small>可用 {formatBytes(freeBytes)}</small>}
            <FolderOpen size={15} />
          </button>
          <small className="modelPath">将保存到 {destination}</small>
          <Field
            name={preset ? "记住为增强模型下载目录" : "记住为默认模型下载目录"}
            type="check"
            o={u}
            k="dlRememberDir"
            on={(val: boolean) => {
              u.dlRememberDir = val;
              view();
            }}
          />
          <Field
            name="使用 Hugging Face 国内镜像（hf-mirror.com）"
            type="check"
            o={s.opt}
            k="hfMirror"
          />
        </Box>
        <Fold name="网络代理与访问令牌（受限仓库可选）">
          <Field
            name="本地代理"
            o={s.opt}
            k="downloadProxy"
            placeholder="如 http://127.0.0.1:7890"
          />
          <label className="field">
            <span>Access Token</span>
            <input
              type="password"
              placeholder="HF / ModelScope 令牌（仅本次会话）"
              value={u.dlToken || ""}
              onChange={(e) => {
                u.dlToken = e.target.value;
                view();
              }}
            />
          </label>
        </Fold>
        {u.dlError && <p className="error">{u.dlError}</p>}
        {manifest && (
          <>
            <Row style={{ marginTop: 8 }}>
              <div className="inline">
                <b>{manifest.title}</b>
                <small>
                  已选 {files.filter((f) => f.selected).length}/{files.length} 个文件 ·{" "}
                  {selectedBytes > 0 ? formatBytes(selectedBytes) : "按实际大小下载"}
                </small>
              </div>
              <button
                onClick={() => {
                  const allChecked = files.every((f) => f.selected);
                  files.forEach((f) => (f.selected = !allChecked));
                  view();
                }}
              >
                {files.every((f) => f.selected) ? "取消全选" : "全选"}
              </button>
            </Row>
            <div className="scroll" style={{ maxHeight: "26vh" }}>
              {files.map((f, idx) => (
                <div className="line" key={f.relPath || idx}>
                  <input
                    type="checkbox"
                    checked={!!f.selected}
                    onChange={(e) => {
                      f.selected = e.target.checked;
                      view();
                    }}
                  />
                  <div className="flex">
                    <b title={f.relPath}>{f.relPath}</b>
                    <small>
                      {f.size ? formatBytes(f.size) : "直链文件"}
                      {f.sha256 ? " · SHA-256 校验" : ""}
                    </small>
                  </div>
                </div>
              ))}
            </div>
            {missingModel && (
              <p className="error">请勾选必需文件 {missingModel} 后再下载。</p>
            )}
            {lowSpace && (
              <p className="error">
                目标磁盘可用空间不足（需预留约 {formatBytes(neededBytes)}，当前剩余{" "}
                {formatBytes(freeBytes)}），请更换保存盘符。
              </p>
            )}
          </>
        )}
        <Actions>
          <button
            className="primary"
            disabled={
              !manifest ||
              !!missingModel ||
              !files.some((f) => f.selected) ||
              lowSpace
            }
            onClick={() => startModelDownload().catch(error)}
          >
            <Download />
            开始后台下载
          </button>
        </Actions>
      </>
    );
  }
  if (u.modal === "移除模型") {
    const w = u.removingModel;
    if (!w) return null;
    const canRecycle =
      !loaded(w) &&
      w.origin !== "预训练" &&
      (!!w.downloadedByStudio || w.path.startsWith(path("Models") + "\\"));
    return (
      <ConfirmBody
        icon={<Package />}
        subject={w.name}
        hint={w.path}
        meta={`${w.kind} · ${title(w.version)} · ${(w.size / 1048576).toFixed(1)} MB`}
        note={
          u.recycleModelFile && canRecycle
            ? "将该模型权重文件移入系统回收站，并取消列表登记，不影响同目录其他文件。"
            : "默认仅从声屿模型列表中移除登记，磁盘上的权重文件会保留。"
        }
        danger={!!(u.recycleModelFile && canRecycle)}
        action={u.recycleModelFile && canRecycle ? "移除并回收文件" : "仅移除登记"}
        onConfirm={async () => {
          try {
            if (u.recycleModelFile && canRecycle) {
              if (loaded(w)) return toast("请先释放已加载到显存的模型");
              await call("trash", w.path);
            }
            s.models = (s.models || []).filter((x: any) => x.path !== w.path);
            if (u.model?.path === w.path) u.model = null;
            modal("");
            refresh();
            update("core");
            toast(
              u.recycleModelFile && canRecycle
                ? "已移除登记并将模型移入回收站"
                : "已移除模型登记",
            );
          } catch (e) {
            error(e);
          }
        }}
      >
        {canRecycle && (
          <label className="field check">
            <span>同时将该模型文件移入回收站</span>
            <input
              type="checkbox"
              checked={!!u.recycleModelFile}
              onChange={(e) => {
                u.recycleModelFile = e.target.checked;
                view();
              }}
            />
          </label>
        )}
      </ConfirmBody>
    );
  }
  if (u.modal === "权重对比试听") {
    const allWeights = [...s.models, ...u.models];
    const kind = u.evalKind || "SoVITS";
    const candidates = allWeights.filter((w) => w.kind === kind);
    const checks: string[] = u.evalChecks || [];
    const results: any[] = u.evalResults || [];
    u.evalVoice ??= s.tts.voice || s.voices[0]?.id || "";
    u.evalText ??=
      s.draft.trim() || "清晨，第一缕阳光越过山脊，落在安静的海面上。";

    const runComparison = async () => {
      const picked = candidates.filter((w) => checks.includes(w.path));
      const voice = s.voices.find((v: any) => v.id === u.evalVoice) || s.voices[0];
      if (picked.length < 1 || !voice || !u.evalText.trim()) {
        return toast("请选择音色、至少 1 个权重并输入试听台词");
      }
      if (!u.service.online) {
        return toast("请先启动声屿推理服务");
      }
      const outRows: any[] = [];
      u.evalResults = [];
      for (const w of picked) {
        const testParams = clone(s.tts);
        testParams.voice = voice.id;
        if (w.kind === "SoVITS") {
          testParams.version = w.version;
          testParams.sovits = w.origin === "预训练" ? "" : w.path;
        } else {
          if (w.version === "v1" || testParams.version === "v1") {
            testParams.version = w.version;
          }
          testParams.gpt = w.origin === "预训练" ? "" : w.path;
        }
        const r = await task(
          {
            op: "tts",
            ...testParams,
            takes: 1,
            text: u.evalText,
            voice: clone(voice),
          },
          "对比合成 · " + w.name,
        );
        if (r) {
          outRows.push({
            weight: w,
            audio: r,
            params: testParams,
          });
          u.evalResults = [...outRows];
          view();
        }
      }
      if (outRows.length) toast(`已完成 ${outRows.length} 个权重的同句对比合成`);
    };

    return (
      <>
        <Box>
          <Field
            name="对比组件"
            o={u}
            k="evalKind"
            list={["SoVITS", "GPT"]}
            on={(val: string) => {
              u.evalKind = val;
              u.evalChecks = [];
              view();
            }}
          />
          <Field
            name="测试音色"
            o={u}
            k="evalVoice"
            list={(s.voices || []).map((v: any) => [v.id, v.name])}
            on={(val: string) => {
              u.evalVoice = val;
              view();
            }}
          />
        </Box>
        <textarea
          rows={2}
          style={{ marginTop: 8 }}
          value={u.evalText}
          placeholder="输入统一测试台词…"
          onChange={(e) => {
            u.evalText = e.target.value;
            view();
          }}
        />
        <div className="scroll" style={{ maxHeight: "24vh", marginTop: 8 }}>
          {candidates.map((w) => {
            const checked = checks.includes(w.path);
            return (
              <div className="line" key={w.path}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!checked && checks.length >= 6}
                  onChange={() => {
                    u.evalChecks = checked
                      ? checks.filter((p) => p !== w.path)
                      : [...checks, w.path];
                    view();
                  }}
                />
                <div className="flex">
                  <b>{w.name}</b>
                  <small>
                    {w.origin} · {title(w.version)}
                  </small>
                </div>
              </div>
            );
          })}
        </div>
        {!!results.length && (
          <div className="scroll" style={{ maxHeight: "22vh", marginTop: 8 }}>
            {results.map((item, idx) => (
              <div className="line" key={idx}>
                <Listen item={{ ...item.audio, name: item.weight.name }} />
                <div className="flex">
                  <b>{item.weight.name}</b>
                  <small>
                    {title(item.weight.version)} · {sec(item.audio.duration)}
                  </small>
                </div>
                <button
                  className="outline"
                  style={{ minHeight: 28, padding: "0 10px", fontSize: 12 }}
                  onClick={() => {
                    apply(item.weight);
                    toast("已切换至 " + item.weight.name);
                  }}
                >
                  选用
                </button>
              </div>
            ))}
          </div>
        )}
        <Actions>
          <button
            className="primary"
            disabled={!!u.busy || !checks.length}
            onClick={runComparison}
          >
            <Play />
            批量合成对比（{checks.length}）
          </button>
        </Actions>
      </>
    );
  }
  if (u.modal === "发音词典") {
    const rules = s.lexicon || [];
    const opt = s.lexiconOpt || {};
    u.lexDraft ??= { from: "", to: "", regex: false };
    const sampleText =
      (s.page === 1 ? s.queue[u.qIndex]?.text : s.draft) ||
      "示例：2026年银行存款利率上调1.5%，【停顿0.4秒】我们继续前行。";
    const preview = previewLexicon(sampleText, rules, opt, s.tts.lang);
    return (
      <>
        <Box>
          <Field o={opt} k="enabled" name="启用自定义发音词典" />
          <Field o={opt} k="normalizeNumbers" name="中文数字与年份读法规范化" />
          <Field o={opt} k="cleanMarkdown" name="自动清理 Markdown 与链接符号" />
          <Field o={opt} k="cleanStage" name="忽略括号内动作提示（保留停顿标记）" />
        </Box>
        <Row style={{ marginTop: 10 }}>
          <input
            className="flex"
            placeholder="原词或正则（如：银行）"
            value={u.lexDraft.from}
            onChange={(e) => {
              u.lexDraft.from = e.target.value;
              view();
            }}
          />
          <input
            className="flex"
            placeholder="合成读音（如：银航）"
            value={u.lexDraft.to}
            onChange={(e) => {
              u.lexDraft.to = e.target.value;
              view();
            }}
          />
          <label className="inline" style={{ fontSize: 12 }}>
            <input
              type="checkbox"
              checked={!!u.lexDraft.regex}
              onChange={(e) => {
                u.lexDraft.regex = e.target.checked;
                view();
              }}
            />
            正则
          </label>
          <button
            className="outline"
            disabled={!u.lexDraft.from.trim()}
            onClick={() => {
              s.lexicon = [
                {
                  id: uid(),
                  from: u.lexDraft.from.trim(),
                  to: u.lexDraft.to,
                  regex: !!u.lexDraft.regex,
                  lang: "",
                  enabled: true,
                },
                ...rules,
              ];
              u.lexDraft = { from: "", to: "", regex: false };
              update("lexicon");
            }}
          >
            <Plus />
            添加
          </button>
        </Row>
        <div className="scroll" style={{ maxHeight: "28vh", marginTop: 8 }}>
          {rules.map((r, idx) => (
            <div className="line" key={r.id || idx}>
              <input
                type="checkbox"
                checked={r.enabled !== false}
                onChange={(e) => {
                  r.enabled = e.target.checked;
                  update("lexicon");
                }}
              />
              <div className="flex">
                <b>
                  {r.from} → {r.to || "（删除）"}
                </b>
                {r.regex && <small>正则表达式</small>}
              </div>
              <Icon
                i={Trash2}
                label="删除词条"
                on={() => {
                  s.lexicon = rules.filter((x) => x !== r);
                  update("lexicon");
                }}
              />
            </div>
          ))}
          {!rules.length && (
            <small style={{ padding: "8px 2px" }}>
              暂无自定义词条。原展示文案与字幕保持不变，仅在送入合成引擎前替换读音。
            </small>
          )}
        </div>
        {preview.error ? (
          <small className="error">{preview.error}</small>
        ) : (
          <pre style={{ maxHeight: 96, overflow: "auto", margin: "8px 0 0" }}>
            {preview.text.slice(0, 260)}
          </pre>
        )}
        <Actions>
          <button
            onClick={async () => {
              const f = await pick("text");
              if (!f) return;
              const imported = parseLexiconImport(await call("read", f), uid);
              if (!imported.length) throw Error("未识别到有效词条（格式：原词=读音）");
              s.lexicon = [...imported, ...rules];
              update("lexicon");
              toast("已导入 " + imported.length + " 条发音规则");
            }}
          >
            <Upload />
            导入词典
          </button>
          <button
            disabled={!rules.length}
            onClick={async () => {
              const saved = await call("saveText", {
                text: formatLexiconExport(rules),
                ext: "txt",
              });
              if (saved) toast("词典已导出");
            }}
          >
            <Download />
            导出 TXT
          </button>
          <button className="primary" onClick={() => modal("")}>
            <Check />
            完成
          </button>
        </Actions>
      </>
    );
  }
  if (u.modal === "配音工程") {
    const projects = s.voiceoverProjects || [];
    return (
      <>
        <Field
          o={s}
          k="projectName"
          name="当前工程"
          placeholder="默认工程"
        />
        <Row>
          <button
            onClick={() => {
              saveVoiceoverProject(s.projectName);
              toast("工程已保存");
              modal("");
            }}
          >
            <Save />
            保存工程
          </button>
          <button
            onClick={() => {
              createVoiceoverProject();
              toast("已新建配音工程");
              modal("");
            }}
          >
            <Plus />
            新建工程
          </button>
          <button onClick={() => exportVoiceoverProject()}>
            <Download />
            导出
          </button>
          <button
            onClick={async () => {
              await importVoiceoverProject();
              modal("");
            }}
          >
            <Upload />
            导入
          </button>
        </Row>
        <div className="scroll" style={{ maxHeight: "42vh" }}>
          {projects.map((vp) => (
            <div
              key={vp.id}
              className={
                "line " + (vp.id === s.activeProjectId ? "active" : "")
              }
            >
              <button
                className="flex"
                style={{ justifyContent: "flex-start" }}
                onClick={() => {
                  switchVoiceoverProject(vp.id);
                  modal("");
                  toast("已切换至 " + vp.name);
                }}
              >
                <div style={{ textAlign: "left", minWidth: 0 }}>
                  <b>{vp.name}</b>
                  <small>
                    {(vp.queue?.length || 0) + " 条批量"} ·{" "}
                    {(vp.draft || "").slice(0, 24) || "空草稿"}
                  </small>
                </div>
              </button>
              {projects.length > 1 && (
                <Icon
                  i={Trash2}
                  label="删除工程"
                  on={() => deleteVoiceoverProject(vp.id)}
                />
              )}
            </div>
          ))}
          {!projects.length && (
            <small style={{ padding: "10px 2px" }}>
              保存后可在此快速切换多套文案与批量配音队列。
            </small>
          )}
        </div>
      </>
    );
  }
  if (u.modal === "数据集管理") {
    const name = s.train.exp.trim();
    const needsName = !name && s.rows.length > 0;
    const canSwitch = !u.busy && !needsName;
    return (
      <>
        <Field
          o={s.train}
          k="exp"
          name="当前实验"
          placeholder="请填写实验名称"
          disabled={!!u.busy}
        />
        <Row>
          <button
            disabled={!name || !!u.busy}
            onClick={() => {
              if (!saveDatasetProject()) return;
              toast("已保存");
              modal("");
            }}
          >
            <Save />
            保存项目
          </button>
          <button disabled={!canSwitch} onClick={() => switchDatasetProject()}>
            <Plus />
            新建实验
          </button>
          <button
            aria-label={"删除实验 " + (name || "未命名实验")}
            disabled={!!u.busy || (!name && !s.rows.length)}
            onClick={() => confirmDatasetDeletion(s.train.exp, s.rows.length)}
          >
            <Trash2 />
            删除当前实验
          </button>
        </Row>
        {u.busy ? (
          <small>任务结束后可切换或删除当前实验。</small>
        ) : needsName ? (
          <small>请先为当前标注填写实验名称，再新建或切换实验。</small>
        ) : null}
        <div className="scroll" style={{ maxHeight: "42vh" }}>
          {s.projects
            .filter((p) => p.train.exp !== s.train.exp)
            .map((p) => (
              <div className="line" key={p.train.exp}>
                <button
                  className="flex"
                  disabled={!canSwitch}
                  onClick={() => switchDatasetProject(p)}
                >
                  <b className="flex">{p.train.exp}</b>
                  {p.rows.length} 条<ChevronRight />
                </button>
                <Icon
                  i={Trash2}
                  label={"删除实验 " + p.train.exp}
                  on={() => confirmDatasetDeletion(p.train.exp, p.rows.length)}
                />
              </div>
            ))}
        </div>
      </>
    );
  }
  if (u.modal === "导入权重") {
    const isZip = /\.zip$/i.test(u.importPath || "");
    return (
      <>
        <p>
          支持导入单个 `.pth` / `.ckpt` 权重或含参考音频的 `.zip` 角色包。仅导入可信来源的模型。
        </p>
        <Dir o={u} k="importPath" type="pack" name="权重或压缩包" />
        {!isZip && /\.ckpt$/i.test(u.importPath || "") && (
          <Field name="GPT 所属版本" o={u} k="modelV" list={versions} />
        )}
        <Actions>
          <button
            className="primary"
            disabled={!u.importPath}
            onClick={async () => {
              if (isZip) {
                modal("");
                await importLocalCharacterPack(u.importPath);
                return;
              }
              const w = await call("run", {
                op: "inspect",
                path: u.importPath,
                version: u.modelV,
              });
              if (!s.models.some((x: any) => x.path === w.path)) s.models.push(w);
              u.model = w;
              modal("");
              update("core");
              toast("已登记。新增权重可在右侧点击加载并选用。");
            }}
          >
            导入
          </button>
        </Actions>
      </>
    );
  }
  return null;
}
function apply(w) {
  if (w.kind === "SoVITS") {
    changeVersion(s.tts, w.version);
    s.tts.sovits = w.origin === "预训练" ? "" : w.path;
  } else {
    if (w.version === "v1" || s.tts.version === "v1" || w.origin === "预训练")
      changeVersion(s.tts, w.version);
    s.tts.gpt = w.origin === "预训练" ? "" : w.path;
  }
  update();
}
function loaded(w) {
  return (
    u.service.loaded?.[w.kind === "GPT" ? 1 : 0] ===
    (w.origin === "预训练" ? "不训练直接推" + w.version + "底模！" : w.path)
  );
}
async function loadDownloadedWeightsNow(weights: any[]) {
  if (!weights?.length) return;
  if (blocked()) return toast("请等待当前推理或训练任务完成后再切换");
  const sov = weights.find((w) => w.kind === "SoVITS");
  const gpt = weights.find((w) => w.kind === "GPT");
  if (sov) apply(sov);
  if (gpt) {
    if (!sov) apply(gpt);
    else {
      s.tts.gpt = gpt.path;
      update("core");
    }
  }
  await save();
  if (u.service.online && !u.service.owned) {
    const targetName = (sov || gpt).name;
    if (!(await useStudioForWeight(targetName))) return;
  } else if (
    !u.service.online ||
    (u.service.owned &&
      weights.some((w) => !u.service.choices?.flat()?.includes(w.path)))
  ) {
    await service("restart");
  }
  await task({ ...s.tts, op: "tts", loadOnly: true }, "切换下载权重", () =>
    toast("新下载的模型已加载就绪"),
  );
}

function AudioModelAction({ toolKey, dir, compact = false }) {
  const preset = u.presets.find((p) => p.toolKey === toolKey);
  if (!preset) return null;
  const active = audioModelSelected(toolKey, dir);
  const denoise = toolKey === "FRCRN";
  const action = active
    ? denoise
      ? "去降噪"
      : "去识别"
    : denoise
      ? "启用降噪"
      : compact
        ? "切换识别"
        : "设为当前识别";
  const label = action + " " + preset.title;
  return (
    <>
      {!compact && (
        <small className={active ? "current" : ""}>
          {active
            ? denoise
              ? "当前降噪"
              : "当前识别"
            : denoise
              ? "已下载，可独立启用"
              : "已下载，可切换"}
        </small>
      )}
      <button
        className="outline audioModelAction"
        title={label}
        aria-label={label}
        onClick={() => {
          if (active) page(denoise ? 4 : 6);
          else selectAudioModel(toolKey, dir).catch(error);
        }}
      >
        {action}
      </button>
    </>
  );
}

export function Models() {
  const list = [...s.models, ...u.models].filter(
    (w) => !u.favOnly || s.stars.includes(w.path),
  );
  const downloads: any[] = u.downloads || [];
  const presets: any[] = u.presets || [];
  return (
    <div className="pad">
      <Row>
        <div className="inline">
          <h2>本地模型</h2>
          <Icon
            i={RefreshCw}
            label="刷新模型"
            on={() => Promise.all([refresh(), refreshAudioModels()]).catch(error)}
          />
          <Icon
            i={Star}
            label="只看收藏"
            cls={u.favOnly ? "current" : ""}
            on={() => set(u, "favOnly", !u.favOnly)}
          />
        </div>
        <div className="inline">
          <button
            className="outline"
            onClick={() =>
              modal("权重对比试听", {
                evalKind: u.model?.kind || "SoVITS",
                evalChecks: u.model ? [u.model.path] : [],
                evalResults: [],
                evalText:
                  s.draft.trim() ||
                  "清晨，第一缕阳光越过山脊，落在安静的海面上。",
              })
            }
          >
            多权重对比
          </button>
          <button
            className="outline"
            onClick={() => modal("导入权重", { importPath: "", modelV: "v2" })}
          >
            <Upload />
            导入本地
          </button>
          <button className="primary" onClick={() => openModelDownloader()}>
            <Download />
            下载模型
          </button>
        </div>
      </Row>
      {downloads.length > 0 && (
        <Box cls="downloadQueue">
          {downloads.map((job) => {
            const pct =
              job.totalBytes > 0
                ? Math.min(100, Math.round((job.downloadedBytes / job.totalBytes) * 100))
                : job.status === "completed"
                  ? 100
                  : 0;
            return (
              <div className="downloadItem" key={job.id}>
                <Row>
                  <div className="flex">
                    <b>{job.title}</b>
                    <small>
                      {job.status === "downloading"
                        ? `${pct}% · ${formatBytes(job.downloadedBytes)} / ${job.totalBytes ? formatBytes(job.totalBytes) : "未知"} · ${formatBytes(job.speedBps)}/s`
                        : job.status === "paused"
                          ? `已暂停 · ${formatBytes(job.downloadedBytes)}`
                          : job.status === "queued"
                            ? "排队等待下载…"
                            : job.status === "completed"
                              ? "下载完成"
                              : `失败：${job.error}`}
                    </small>
                    <small className="modelPath">{job.targetDir}</small>
                  </div>
                  <div className="inline">
                    {job.status === "downloading" || job.status === "queued" ? (
                      <Icon
                        i={Pause}
                        label="暂停下载"
                        on={() =>
                          call("downloadControl", { action: "pause", id: job.id })
                        }
                      />
                    ) : null}
                    {(job.status === "paused" || job.status === "error") && (
                      <Icon
                        i={Play}
                        label="继续断点续传"
                        on={() =>
                          call("downloadControl", { action: "resume", id: job.id })
                        }
                      />
                    )}
                    {job.status === "completed" && job.summary?.kind === "audioTool" && (
                      <AudioModelAction
                        toolKey={job.summary.toolKey}
                        dir={job.summary.targetDir}
                        compact
                      />
                    )}
                    {job.status === "completed" &&
                      job.summary?.weights?.length > 0 && (
                        <button
                          className="outline"
                          disabled={blocked()}
                          style={{ minHeight: 29, padding: "0 11px", fontSize: 12.5 }}
                          onClick={() =>
                            void loadDownloadedWeightsNow(job.summary.weights)
                          }
                        >
                          立即加载选用
                        </button>
                      )}
                    {job.status === "completed" &&
                      job.summary?.characterPack?.refs?.length > 0 && (
                        <button
                          className="outline"
                          style={{ minHeight: 29, padding: "0 11px", fontSize: 12.5 }}
                          onClick={() =>
                            void createVoiceFromCharacterPack(
                              job.summary.characterPack,
                            )
                          }
                        >
                          <Sparkles size={14} />
                          一键建音色
                        </button>
                      )}
                    <Icon
                      i={FolderOpen}
                      label="打开保存目录"
                      on={() => call("open", job.targetDir)}
                    />
                    <Icon
                      i={X}
                      label={job.status === "completed" ? "关闭记录" : "取消下载"}
                      on={() => dismissDownload(job).catch(error)}
                    />
                  </div>
                </Row>
                {(job.status === "downloading" || job.status === "paused") && (
                  <meter
                    className="dlMeter"
                    min={0}
                    max={100}
                    value={pct}
                    aria-label={job.title + " 下载进度"}
                  />
                )}
              </div>
            );
          })}
        </Box>
      )}
      {presets.length > 0 && (
        <Fold name="官方增强音频模型（离线识别 / 自然停顿对齐 / 降噪）">
          <AudioDownloadLocation />
          <small>每个模型使用独立子目录。更改目录后，已下载的模型仍在原位置。</small>
          <small>
            可保留多个识别模型，识别时使用当前选中的一种。切换不会卸载其他模型。FRCRN 降噪单独启用，可与识别模型同时使用。large-v3-turbo 还可用于自然停顿对齐。
          </small>
          {presets.map((pr) => {
            const installedDir = u.audioModels?.[pr.toolKey];
            return (
              <div className="line" key={pr.id}>
                <div className="flex">
                  <b>
                    {pr.title} <small style={{ display: "inline" }}>· {pr.approxSize}</small>
                  </b>
                  <small>{pr.desc}</small>
                  {installedDir && (
                    <small className="modelPath">{installedDir}</small>
                  )}
                </div>
                {installedDir ? (
                  <div className="inline">
                    <AudioModelAction toolKey={pr.toolKey} dir={installedDir} />
                    <Icon
                      i={FolderOpen}
                      label="打开模型目录"
                      on={() => call("open", installedDir)}
                    />
                  </div>
                ) : (
                  <button
                    className="outline"
                    style={{ minHeight: 30, padding: "0 12px", fontSize: 12.5 }}
                    onClick={() => openModelDownloader(pr.id)}
                  >
                    <Download size={14} />
                    一键获取
                  </button>
                )}
              </div>
            );
          })}
        </Fold>
      )}
      {list.slice(0, u.limit).map((w, i) => (
        <div
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.target === e.currentTarget)
              set(u, "model", w);
          }}
          className={"line " + (w.path === u.model?.path ? "active" : "")}
          key={i}
          onClick={() => set(u, "model", w)}
        >
          <span className="badge">{w.kind}</span>
          <div className="flex">
            <b title={w.path}>{w.name}</b>
            <small>
              {w.origin} · {title(w.version)} · {(w.size / 1048576).toFixed(1)}{" "}
              MB
            </small>
          </div>
          {loaded(w) && <small className="current">已加载</small>}
          <Icon
            i={Star}
            label="收藏模型"
            fill={s.stars.includes(w.path) ? "var(--accent)" : "none"}
            on={() =>
              set(
                s,
                "stars",
                s.stars.includes(w.path)
                  ? s.stars.filter((x) => x !== w.path)
                  : [...s.stars, w.path],
              )
            }
          />
          <Icon
            i={FolderOpen}
            label="所在目录"
            on={() => call("open", w.path)}
          />
        </div>
      ))}
      {list.length > u.limit && (
        <button onClick={() => set(u, "limit", u.limit + 80)}>加载更多</button>
      )}
    </div>
  );
}
function modelHint(w) {
  if (w.kind === "GPT") {
    if (w.version === "v1") return "仅匹配 V1";
    if (w.origin === "预训练" && w.name === "s1v3.ckpt")
      return "这是 V2 Pro 等多个版本共用的 GPT 权重，负责把文字转成语音的内容和节奏信息。选择 SoVITS 后会自动配对。";
    return "非 V1 语义模型，需实测匹配";
  }
  const version = ["v1", "v2"].includes(w.version) ? w.version : "v3";
  const gpt = u.models.find(
    (m) => m.kind === "GPT" && m.origin === "预训练" && m.version === version,
  );
  return gpt
    ? title(w.version) + " 默认搭配 " + gpt.name +
        "。GPT 负责语音内容和节奏，SoVITS 结合参考音频生成声音。两项会同时显示为已加载。"
    : title(w.version) + " · 自动匹配 GPT 权重";
}

export function ModelsSide() {
  const w = u.model || u.models[0];
  return (
    <>
      <h3>模型详情</h3>
      {w && (
        <>
          <Box>
            <b>{w.name}</b>
            <p className="path">{w.path}</p>
            <small>{modelHint(w)}</small>
            <button
              onClick={() => {
                apply(w);
                s.defaults = clone(s.tts);
                update();
                toast("已设为默认");
              }}
            >
              设为默认
            </button>
            <button
              className="primary"
              disabled={blocked()}
              onClick={async () => {
                if (u.service.online && !u.service.owned) {
                  const target =
                    w.origin === "预训练"
                      ? "不训练直接推" + w.version + "底模！"
                      : w.path;
                  if (
                    !u.service.choices[w.kind === "GPT" ? 1 : 0].includes(
                      target,
                    ) &&
                    !(await useStudioForWeight(w.name))
                  )
                    return;
                }
                apply(w);
                await save();
                if (
                  !u.service.online ||
                  (u.service.owned &&
                    w.origin !== "预训练" &&
                    !u.service.choices.flat().includes(w.path))
                )
                  await service("restart");
                await task(
                  { ...s.tts, op: "tts", loadOnly: true },
                  "切换权重",
                  () => toast("已加载"),
                );
              }}
            >
              加载并选用
            </button>
          </Box>
          {(w.origin === "导入" || w.origin === "下载") && (
            <button
              onClick={() =>
                modal("移除模型", {
                  removingModel: w,
                  recycleModelFile: false,
                })
              }
            >
              移除模型登记
            </button>
          )}
          {w.origin === "微调" &&
            w.path.startsWith(path("Models") + "\\") && (
              <button
                disabled={loaded(w)}
                onClick={async () => {
                  if (
                    await confirmAction({
                      title: "回收模型文件",
                      icon: <Trash2 />,
                      subject: w.name,
                      hint: w.path,
                      meta: w.kind + " · " + title(w.version),
                      note: "将此权重文件移入回收站，并从模型列表中移除。",
                      action: "移入回收站",
                      danger: true,
                    })
                  ) {
                    if (loaded(w)) return toast("请先释放已加载的模型");
                    await call("trash", w.path);
                    s.models = s.models.filter((x) => x.path !== w.path);
                    u.model = null;
                    refresh();
                    update();
                  }
                }}
              >
                回收实际文件
              </button>
            )}
        </>
      )}
      <ReleaseButton />
    </>
  );
}
const configKeys = [
  "theme",
  "zoom",
  "size",
  "glass",
  "motion",
  "followMotion",
  "lowPower",
  "auto",
  "release",
  "fmt",
  "autoAsr",
  "tray",
  "fast",
  "backendType",
  "externalModel",
  "localApiPort",
  "groupBatchWeights",
  "downloadDir",
  "audioDownloadDir",
  "hfMirror",
  "downloadProxy",
];
export function SettingsPage() {
  let o = s.opt,
    st = u.service;
  return (
    <div className="settings">
      <div className="tabs">
        {sys.map((x, i) => {
          const I = icons[i];
          return (
            <button
              key={x}
              className={u.mainTab === i ? "active" : ""}
              onClick={() => set(u, "mainTab", i)}
            >
              <I />
              {x}
            </button>
          );
        })}
      </div>
      <div className="sheet">
        <h2>{sys[u.mainTab]}设置</h2>
        {u.mainTab === 0 && (
          <>
            <Field
              name="主题"
              o={o}
              k="theme"
              list={[
                ["light", "浅色"],
                ["dark", "深色"],
                ["system", "跟随 Windows"],
              ]}
            />
            <Field
              name="界面缩放"
              o={o}
              k="zoom"
              list={[0.8, 0.9, 1, 1.1, 1.25].map((x) => [
                x,
                Math.round(x * 100) + "%",
              ])}
              on={(v) => {
                set(o, "zoom", v);
                call("zoom", v);
              }}
            />
            <Field name="字体大小" o={o} k="size" list={[12, 13, 14, 15, 16]} />
            <Field name="磨砂玻璃" o={o} k="glass" />
            <Field name="过渡动画" o={o} k="motion" />
            <Field
              name="跟随系统减少动态效果"
              type="check"
              o={o}
              k="followMotion"
            />
            <Field name="低性能模式" type="check" o={o} k="lowPower" />
            <Field name="仅显示导航图标" type="check" o={s} k="rail" />
            <button
              onClick={() => {
                Object.assign(o, {
                  theme: "light",
                  zoom: 1,
                  size: 14,
                  glass: true,
                  motion: true,
                  followMotion: true,
                  lowPower: false,
                });
                s.rail = false;
                call("zoom", 1);
                update();
                toast("已恢复默认外观");
              }}
            >
              <RotateCcw aria-hidden="true" />
              恢复默认外观
            </button>
          </>
        )}
        {u.mainTab === 1 && (
          <>
            <Dir
              name="GPT-SoVITS 安装目录"
              o={o}
              k="engine"
              fallbackPath={st.dir}
            />
            <p className="path">{st.dir}</p>
            <Dir
              name="FFmpeg 目录（可选）"
              o={o}
              k="ffmpeg"
              fallbackPath={u.diagnostics?.ffmpegDir}
            />
            <small>
              环境检测：引擎{" "}
              {u.diagnostics?.hasEngine ? "已就绪" : "未找到 runtime/python.exe"}{" "}
              · FFmpeg {u.diagnostics?.hasFfmpeg ? "可用" : "未检测到（请配置或加入 PATH）"}
              {u.diagnostics?.alignmentDir
                ? " · 自然停顿对齐模型已启用"
                : ""}
            </small>
            <Field
              name="默认模型"
              o={s.tts}
              k="version"
              list={versions.map((v) => [v, title(v)])}
              on={(v) => changeVersion(s.tts, v)}
            />
            <Field
              name="默认音色"
              o={s.tts}
              k="voice"
              list={s.voices.map((x) => [x.id, x.name])}
            />
            <Field name="合成语言" o={s.tts} k="lang" list={langs} />
            <Field name="导入参考音频自动识别中文" o={o} k="autoAsr" />
            <Field name="CUDA Graph" o={s.tts} k="graph" />
            <Field name="Flash Attention" o={s.tts} k="flash" />
            <Row>
              <button
                data-intent="primary"
                onClick={() => {
                  s.defaults = clone(s.tts);
                  update();
                  toast("已保存");
                }}
              >
                <Save aria-hidden="true" />
                保存当前推理参数
              </button>
              <button
                onClick={() => {
                  s.tts = clone(s.defaults || initial);
                  update();
                }}
              >
                <RotateCcw aria-hidden="true" />
                还原已保存参数
              </button>
            </Row>
          </>
        )}
        {u.mainTab === 2 && (
          <>
            <Row>
              <span>
                {st.phase || u.engineAction
                  ? engineLabel()
                  : st.online
                    ? st.owned
                      ? "声屿引擎"
                      : "已连接原版服务"
                    : st.starting
                      ? "正在启动"
                      : "未连接"}
              </span>
              <span>
                {st.url} · {st.fast ? "快速" : "标准"}
              </span>
            </Row>
            <GpuStatus />
            {st.error && <p className="error">{st.error}</p>}
            <Field
              o={o}
              k="backendType"
              name="后端服务协议"
              disabled={st.owned || blocked()}
              list={[
                ["gradio", "GPT-SoVITS Gradio（标准/快速）"],
                ["gsv-api-v2", "GPT-SoVITS api_v2（REST）"],
                ["openai-tts", "OpenAI 兼容本地服务（CosyVoice / IndexTTS2 等）"],
              ]}
              on={async (v: string) => {
                set(o, "backendType", v);
                await save();
                await service("probe");
              }}
            />
            {o.backendType === "openai-tts" && (
              <Field
                o={o}
                k="externalModel"
                name="外部模型标识"
                placeholder="tts-1"
              />
            )}
            <Field
              o={o}
              k="port"
              name="服务端口"
              min={1024}
              max={65535}
              disabled={st.owned || blocked() || st.online}
            />
            {(!o.backendType || o.backendType === "gradio") && (
              <Field
                o={o}
                k="fast"
                name="下次启动模式"
                list={[
                  [false, "标准推理"],
                  [true, "快速推理"],
                ]}
                on={(v) => set(o, "fast", v)}
              />
            )}
            <Field name="批量配音按模型权重分组调度" o={o} k="groupBatchWeights" />
            <Field name="自动启动引擎" o={o} k="auto" />
            <Field name="退出时释放声屿引擎" o={o} k="release" />
            <ServiceButtons />
            <Fold name="本地受控 API（OpenAI 兼容 · 仅 127.0.0.1）">
              <Field
                name="启用本地 API 服务"
                type="check"
                o={o}
                k="localApiEnabled"
                on={async (enabled: boolean) => {
                  set(o, "localApiEnabled", enabled);
                  await save();
                  const r = await call("localApi", {
                    enabled,
                    port: o.localApiPort || 9882,
                  });
                  u.localApiToken = r.token;
                  if (r.service) u.service = r.service;
                  view();
                  toast(
                    enabled
                      ? `本地 API 已启动：127.0.0.1:${r.status.port}`
                      : "本地 API 已关闭",
                  );
                }}
              />
              <Field
                name="本地 API 端口"
                o={o}
                k="localApiPort"
                min={1024}
                max={65535}
                disabled={!!o.localApiEnabled}
              />
              <Row>
                <small className="flex">
                  {st.localApi?.running
                    ? `运行中 · ${st.localApi.url}/audio/speech`
                    : "默认关闭，不暴露任何端口。开启后需携带 Bearer Token 访问。"}
                </small>
              </Row>
              <Row>
                <button
                  onClick={() =>
                    navigator.clipboard
                      .writeText(
                        `http://127.0.0.1:${o.localApiPort || 9882}/v1`,
                      )
                      .then(() => toast("已复制接口 Base URL"))
                  }
                >
                  复制 Base URL
                </button>
                <button
                  disabled={!u.localApiToken}
                  onClick={() =>
                    navigator.clipboard
                      .writeText(u.localApiToken)
                      .then(() => toast("已复制 Bearer Token"))
                  }
                >
                  复制 Token
                </button>
                <button
                  onClick={async () => {
                    const r = await call("localApi", { action: "rotateToken" });
                    u.localApiToken = r.token;
                    view();
                    toast("已重置本地 API 密钥");
                  }}
                >
                  重置密钥
                </button>
              </Row>
            </Fold>
          </>
        )}
        {u.mainTab === 3 && (
          <>
            {[
              ["voices", "音色", path("Voices")],
              ["output", "配音输出", path("Outputs")],
              ["training", "训练数据", path("Training")],
              ["models", "训练权重", path("Models")],
              ["downloadDir", "模型下载", o.models || path("Models\\Downloads")],
            ].map(([k, n, fallbackPath]) => (
              <Dir
                key={k}
                name={n + "目录"}
                o={o}
                k={k}
                fallbackPath={fallbackPath}
              />
            ))}
            <AudioDownloadLocation />
            <Field
              name="默认格式"
              o={o}
              k="fmt"
              list={["wav", "mp3", "flac", "ogg", "m4a"]}
            />
            <Row>
              <button onClick={() => call("open", st.data)}>
                <FolderOpen aria-hidden="true" />
                数据文件夹
              </button>
              <button onClick={() => call("open", path("Cache"))}>
                <HardDrive aria-hidden="true" />
                缓存
              </button>
              <button
                onClick={async () => {
                  let d = await pick("folder", path(".."));
                  if (
                    d &&
                    (await confirmAction({
                      title: "迁移数据",
                      icon: <FolderOpen />,
                      subject: "新数据目录",
                      meta: d.replace(/[\\/]+$/, "") + "\\VoiceStudioData",
                      note: "复制完成后，声屿将重启并使用新目录。原目录会保留。",
                      action: "迁移并重启",
                    }))
                  ) {
                    await save();
                    await call("move", d);
                    call("relaunch");
                  }
                }}
              >
                <FolderInput aria-hidden="true" />
                迁移数据
              </button>
            </Row>
            <Row>
              <button
                onClick={() =>
                  call("saveText", {
                    ext: "json",
                    text: JSON.stringify(o, null, 2),
                  })
                }
              >
                <Download aria-hidden="true" />
                导出配置
              </button>
              <button
                onClick={async () => {
                  let f = await pick("text");
                  if (!f) return;
                  const x = JSON.parse(await call("read", f));
                  for (let k of configKeys)
                    if (typeof o[k] === typeof x[k]) o[k] = x[k];
                  update();
                  call("zoom", o.zoom);
                }}
              >
                <Upload aria-hidden="true" />
                导入偏好
              </button>
            </Row>
          </>
        )}
        {u.mainTab === 4 && (
          <>
            <Field name="关闭窗口时最小化至托盘" type="check" o={o} k="tray" />
            <Field
              name="登录 Windows 后启动"
              type="check"
              o={o}
              k="login"
              on={(v) => {
                call("login", v);
                set(o, "login", v);
              }}
            />
            <button
              onClick={async () =>
                toast(
                  (await call("shortcut"))
                    ? "已创建桌面快捷方式"
                    : "未能创建快捷方式",
                )
              }
            >
              <Monitor aria-hidden="true" />
              创建桌面快捷方式
            </button>
            <small>
              备份包括内置目录中的作品、音色、数据集、训练权重和配置，不含额外下载的识别与降噪模型、缓存或外部路径。
            </small>
            <Row>
              <button
                data-intent="primary"
                onClick={async () => {
                  await save();
                  toast("已备份至 " + (await call("backup")));
                }}
              >
                <DatabaseBackup aria-hidden="true" />
                备份内置数据
              </button>
              <button onClick={() => call("open", path("Backups"))}>
                <FolderOpen aria-hidden="true" />
                打开备份
              </button>
              <button
                data-intent="danger"
                onClick={async () => {
                  let f = await pick("folder", path("Backups"));
                  if (
                    f &&
                    (await confirmAction({
                      title: "恢复备份",
                      icon: <ArchiveRestore />,
                      subject: fileName(f) || "所选备份",
                      meta: f,
                      note: "使用备份中的索引和设置，不覆盖已有音频。",
                      action: "恢复备份",
                      danger: true,
                    }))
                  ) {
                    Object.assign(s, await call("restore", f));
                    update();
                  }
                }}
              >
                <ArchiveRestore aria-hidden="true" />
                恢复备份
              </button>
            </Row>
            <Row>
              <button
                onClick={async () =>
                  toast(
                    "缓存 " +
                      ((await call("usage")) / 1048576).toFixed(1) +
                      " MB",
                  )
                }
              >
                <HardDrive aria-hidden="true" />
                统计缓存
              </button>
              <button
                data-intent="danger"
                onClick={async () => {
                  if (
                    await confirmAction({
                      title: "清理临时文件",
                      icon: <Eraser />,
                      subject: "本地缓存",
                      meta: path("Cache"),
                      note: "清空缓存目录，保留作品、音色、数据集和模型。",
                      action: "清理缓存",
                      danger: true,
                    })
                  ) {
                    await call("clear");
                    toast("已清理");
                  }
                }}
              >
                <Eraser aria-hidden="true" />
                清理临时文件
              </button>
            </Row>
          </>
        )}
        {u.mainTab === 5 && (
          <>
            <h2>声屿 VoiceStudio 1.4.0</h2>
            <p>
              GPT-SoVITS V5 · {u.gpu[0]} · {u.gpu[2]} MiB
            </p>
            <p>
              本地音频模型 ·{" "}
              {Object.keys(u.audioModels || {}).join("、") || "整合包内置"}
            </p>
            <p>
              RVC-Boss / GPT-SoVITS · MIT
              <br />
              Electron、React · MIT
              <br />
              Lucide · ISC / MIT
            </p>
            <button onClick={() => call("open", st.dir + "\\LICENSE")}>
              <FileText aria-hidden="true" />
              查看引擎许可证
            </button>
          </>
        )}
      </div>
    </div>
  );
}
