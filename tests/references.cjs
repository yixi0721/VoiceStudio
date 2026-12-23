// Run via tests/release.ps1 on an isolated, never-used copy. No user files or model jobs.
const { BrowserWindow, shell } = require("electron");
const path = require("node:path"),
  fs = require("node:fs"),
  check = require("node:assert/strict");
module.exports = async ({ win, wc, app, host }) => {
  const out = process.env.STUDIO_EVIDENCE,
    root = path.dirname(process.execPath),
    data = host.data;
  const log = (...args) =>
    fs.appendFileSync(path.join(out, "test.log"), args.join(" ") + "\n");
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const js = (s) => wc.executeJavaScript(s, true);
  const by = (s) => "document.querySelector(" + JSON.stringify(s) + ")";
  const button = (s, t) =>
    "Array.from(document.querySelectorAll(" +
    JSON.stringify(s) +
    ")).find(b=>b.textContent.trim()===" +
    JSON.stringify(t) +
    ")";
  const row = (id) =>
    'Array.from(document.querySelectorAll("main .line")).find(b=>b.querySelector("b")?.title===' +
    JSON.stringify("测试" + id) +
    ")";
  const elm = (id, sel) =>
    row(id) + ".querySelector(" + JSON.stringify(sel) + ")";
  const click = async (e) => {
    await js(
      "(()=>{const b=" +
        e +
        ';if(!b||b.disabled)throw Error("unavailable");b.focus();b.click()})()',
    );
    await wait(330);
  };
  const nav = (n) => click(by('nav [title="' + n + '"]'));
  const exists = async (label, code) => {
    for (let i = 0; i < 65; i++) {
      if (await js(code)) {
        log("PASS", label);
        return;
      }
      await wait(80);
    }
    throw Error("timeout " + label + " " + code);
  };
  const shot = async (name, view = wc) => {
    let image;
    for (let t = 0; t < 5; t++) {
      view.invalidate();
      await wait(125);
      image = await view.capturePage(undefined, {
        stayHidden: true,
        stayAwake: true,
      });
    }
    check.ok(!image.isEmpty());
    fs.writeFileSync(path.join(out, name + ".png"), image.toPNG());
  };
  const dialog = async (name) => {
    await exists(
      name + " custom confirmation",
      'document.querySelector("dialog.confirmDialog[open] h2")?.textContent===' +
        JSON.stringify(name),
    );
    check.ok(
      await js(
        'document.activeElement.matches(".cancelConfirm")&&document.querySelector("dialog").scrollWidth<=document.querySelector("dialog").clientWidth',
      ),
    );
  };
  const cancel = async () => {
    await js('document.querySelector("dialog").requestClose()');
    await exists("dismissed", '!document.querySelector("dialog")');
  };
  const primary = async () => click(by("dialog .primary"));
  const state = () => host.get("state");
  const stored = (id) => state().history.some((r) => r.id === id);
  const files = new Map(),
    f = (id) => files.get(id);
  const remove = async (id) => {
    await click(elm(id, '[title="移除记录"]'));
    await dialog("移除历史记录");
  };
  const recycleCalls = [];
  const original = host.command,
    trash = shell.trashItem;
  // Keep the Chromium compositor active for screenshots without taking input.
  win.setOpacity(0);
  win.setIgnoreMouseEvents(true);
  win.setSkipTaskbar(true);
  wc.setAudioMuted(true);
  wc.setBackgroundThrottling(false);
  win.setBounds({ width: 1310, height: 795, x: 60, y: 45 });
  try {
    check.equal(path.basename(path.dirname(root)), "work");
    check.ok(path.basename(root).startsWith("patch-"));
    check.equal(data, path.join(root, "Data"));
    check.equal(host.get("state", null), null);
    const audio = path.join(root, "参考音频.wav");
    check.ok(fs.existsSync(audio));
    const v = {
      id: "sys",
      name: "慧慧 · 示例",
      category: "测试",
      lang: "中文",
      path: audio,
      text: "示例音频",
    };
    const params = {
      version: "v5turbo",
      voice: "sys",
      lang: "中文",
      speed: 1,
      pause: 0.3,
      cache: true,
    };
    const history = [
      "sea",
      "external",
      "missing",
      "play",
      "locked",
      "other",
      "shared",
      "linked",
      "bin",
      "saved",
      "voice",
      "extra",
    ].map((id, i) => {
      const file = path.join(
        data,
        id === "external" ? "Voices" : "Outputs",
        (id === "linked" ? "shared" : id) + " 样例.wav",
      );
      files.set(id, file);
      if (!["missing", "linked"].includes(id))
        fs.copyFileSync(audio, file, fs.constants.COPYFILE_EXCL);
      return {
        id,
        path: file,
        name: "清晨海风 · " + id,
        text: "测试" + id,
        date: Date.now() - i * 20000,
        voiceName: v.name,
        params,
        duration: 5.2,
        elapsed: 1.5,
        signature: id,
      };
    });
    const imported = {
      name: "配音练习.ckpt",
      kind: "GPT",
      origin: "导入",
      version: "v2",
      path: path.join(data, "Models", "配音练习.ckpt"),
      size: 550000,
    };
    const trained = {
      name: "清晨旁白.pth",
      kind: "SoVITS",
      origin: "微调",
      version: "v2",
      path: path.join(data, "Models", "清晨旁白.pth"),
      size: 1111000,
    };
    for (const item of [imported, trained])
      fs.writeFileSync(item.path, "catalog fixture only", { flag: "wx" });
    const rows = [1, 2, 3].map((i) => ({
      name: "片段 " + i,
      text: "样例 " + i,
      language: "ZH",
      speaker: "旁白",
      id: "row" + i,
      path: f("sea"),
      duration: 5.21,
    }));
    const ref = {
      ...v,
      id: "reference",
      name: "音色引用",
      path: f("voice"),
      extra: [f("extra")],
    };
    host.put("state", {
      page: 0,
      groups: [true, true, false],
      draft: "保留这段草稿",
      opt: {
        auto: false,
        theme: "light",
        motion: true,
        port: Number(process.env.STUDIO_QA_PORT),
      },
      voices: [v, ref],
      history,
      models: [imported],
      rows,
      projects: [{ rows: [{ path: f("saved") }], train: { exp: "已存档" } }],
    });
    // Supply only a fixture catalog and a folder choice. No real training or imported models.
    host.command = (op, v, ...args) => {
      if (op === "run" && v.op === "models") return [trained];
      if (op === "pick") return [path.join(data, "Backups", "备份测试")];
      if (
        ["trash", "restore"].includes(op) ||
        (op === "run" && v.op === "train")
      )
        throw Error("cancelled operation submitted");
      return original(op, v, ...args);
    };
    // Isolate Windows Recycle Bin from regression fixtures, including an in-use file error.
    shell.trashItem = async (file) => {
      check.ok([f("bin"), f("locked")].includes(file));
      recycleCalls.push(file);
      if (file === f("locked")) throw Error("simulated locked test file");
      fs.renameSync(file, file + ".recycled");
    };
    await new Promise((r) => wc.once("did-finish-load", r));
    win.showInactive();
    await exists(
      "V5 editor ready",
      '!!document.querySelector(".editor textarea")',
    );
    await js(
      'window.problems=[];window.confirm=window.alert=window.prompt=()=>{window.problems.push("native dialog");throw Error("native")};window.addEventListener("unhandledrejection",e=>window.problems.push(String(e.reason)));true',
    );
    await exists(
      "expand diagonal icon",
      '!!document.querySelector("button[title^=专注模式] svg.lucide-maximize-2")',
    );
    check.ok(
      await js(
        '!!document.querySelector("aside select option[value=v5turbo]") && !!document.querySelector("aside select option[value=v5dev]")',
      ),
    );
    await check.rejects(original("trash", f("sea")));
    check.ok(fs.existsSync(f("sea")));
    log("PASS V5 choices and history protection on generic trash");
    await shot("expand");
    await click(by("button[title^=专注模式]"));
    await exists(
      "focus, collapse diagonal icon",
      '!!document.querySelector("#shell.focus button[title^=退出专注] svg.lucide-minimize-2")',
    );
    await click(by("button[title^=退出专注]"));
    check.equal(
      await js('document.querySelector(".editor textarea").value'),
      "保留这段草稿",
    );
    await nav("我的音色");
    await click(by(".voiceCard [title=移除]"));
    await dialog("移除音色");
    await shot("voice-light");
    await cancel();
    check.equal(state().voices.length, 2);
    await click(by(".voiceCard [title=移除]"));
    await primary();
    check.equal(state().voices.length, 1);
    await click(button(".banner button", "撤销"));
    check.equal(state().voices.length, 2);
    check.ok(fs.existsSync(audio));
    log("PASS remove and undo without audio loss");
    await nav("历史记录");
    await exists(
      "missing file detected",
      'document.querySelectorAll(".historyIssue").length===1',
    );
    check.ok(
      await js(
        elm("missing", ".listen") +
          ".disabled&&" +
          elm("missing", "[title=导出]") +
          ".disabled&&!" +
          elm("missing", "[title=重新生成]") +
          ".disabled",
      ),
    );
    await remove("missing");
    check.ok(
      await js(
        '!document.querySelector(".historyRecycle")&&document.querySelector(".confirmNote").textContent.includes("找不到")',
      ),
    );
    await shot("missing");
    await primary();
    check.ok(!stored("missing"));
    await click(button(".banner button", "撤销"));
    check.ok(stored("missing"));
    await remove("external");
    check.ok(
      await js(
        '!document.querySelector(".historyRecycle")&&document.querySelector(".confirmNote").textContent.includes("保留")',
      ),
    );
    await cancel();
    await remove("shared");
    check.ok(!(await js('!!document.querySelector(".historyRecycle")')));
    await cancel();
    check.equal(
      (await original("recycleHistory", [{ id: "shared", path: f("shared") }]))
        .failed,
      1,
    );
    check.equal(
      (
        await original("recycleHistory", [
          { id: "external", path: f("external") },
          { id: "play", path: f("other") },
        ])
      ).failed,
      2,
    );
    check.equal(recycleCalls.length, 0);
    log("PASS shared, external and mismatched paths protected");
    for (const id of ["sea", "saved", "voice", "extra"]) {
      await remove(id);
      check.ok(
        await js(
          '!document.querySelector(".historyRecycle")&&document.querySelector(".confirmNote").textContent.includes("仍在使用")',
        ),
      );
      check.equal(
        (await original("recycleHistory", [{ id, path: f(id) }])).failed,
        1,
      );
      if (id === "sea") await shot("protected");
      await cancel();
      check.ok(fs.existsSync(f(id)));
    }
    log(
      "PASS active and saved datasets, voice and auxiliary reference protected",
    );
    await remove("bin");
    check.ok(
      await js(
        '!!document.querySelector(".historyRecycle input:not(:checked)")',
      ),
    );
    await shot("history-light");
    await click(by("dialog [title=关闭]"));
    await click(by(".themeSwitch"));
    await exists(
      "dark theme",
      'document.documentElement.dataset.skin==="dark"',
    );
    await remove("bin");
    await click(by(".historyRecycle input"));
    check.ok(
      await js('document.querySelector(".historyRecycle input").checked'),
    );
    await shot("history-dark");
    await cancel();
    check.ok(stored("bin"));
    check.equal(recycleCalls.length, 0);
    await click(elm("play", ".listen"));
    await exists(
      "actual WAV playing",
      '!document.querySelector("audio").paused&&document.querySelector("audio").currentTime>0',
    );
    await js('window.oldAudio=document.querySelector("audio").src;true');
    fs.renameSync(f("play"), f("play") + ".away");
    await exists(
      "watcher stops audio, clears URL and buffer",
      '(()=>{const a=document.querySelector("audio");return a.paused&&!a.hasAttribute("src")&&a.buffered.length===0&&a.readyState===0&&a.networkState===0&&document.querySelector("footer .play").disabled&&document.querySelectorAll(".historyIssue").length===2})()',
    );
    check.ok(
      await js(
        "new Promise(r=>{const a=new Audio();a.onerror=()=>r(true);a.oncanplay=()=>r(false);a.src=window.oldAudio;setTimeout(()=>r(false),2500)})",
      ),
    );
    await wait(350);
    check.ok(!state().last);
    log("PASS revoked Blob URL, removed persisted last track");
    fs.renameSync(f("play") + ".away", f("play"));
    await js('window.dispatchEvent(new Event("focus"));true');
    await exists(
      "file restored on refocus",
      'document.querySelectorAll(".historyIssue").length===1',
    );
    await click(elm("play", ".listen"));
    await remove("play");
    await primary();
    check.ok(
      await js(
        'document.querySelector("footer .play").disabled&&!document.querySelector("audio").hasAttribute("src")',
      ),
    );
    check.ok(!stored("play") && fs.existsSync(f("play")) && !state().last);
    log("PASS current record removed and file preserved");
    await click(button(".banner button", "撤销"));
    await click(elm("other", ".listen"));
    await remove("sea");
    await primary();
    check.ok(await js('!document.querySelector("audio").paused'));
    check.ok(fs.existsSync(f("sea")));
    log("PASS removing unrelated record preserves playback");
    await click(button(".banner button", "撤销"));
    await click(by("footer .trackSwitch"));
    await exists(
      "expanded player",
      '!!document.querySelector(".expandedPlayer")',
    );
    fs.renameSync(f("other"), f("other") + ".away");
    await exists(
      "expanded player closes after loss",
      '!document.querySelector("dialog")&&document.querySelector("footer .play").disabled',
    );
    fs.renameSync(f("other") + ".away", f("other"));
    await js('window.dispatchEvent(new Event("focus"));true');
    await wait(300);
    for (const id of ["bin", "locked", "missing", "external"])
      await click(elm(id, "input[type=checkbox]"));
    await click(button("main button", "移除"));
    await dialog("移除历史记录");
    await click(by(".historyRecycle input"));
    check.ok(
      await js(
        'document.querySelector(".historyRecycle").textContent.includes("2")&&document.querySelector("dialog .primary").textContent==="移除并回收"',
      ),
    );
    await shot("mixed");
    await js(
      '(()=>{const b=document.querySelector("dialog .primary");b.click();b.click()})()',
    );
    await wait(520);
    check.equal(recycleCalls.length, 2);
    check.ok(
      fs.existsSync(f("external")) &&
        fs.existsSync(f("locked")) &&
        fs.existsSync(f("bin") + ".recycled") &&
        fs.existsSync(f("sea")),
    );
    check.equal(state().history.length, 8);
    check.ok(
      await js(
        'document.querySelector(".banner").textContent.includes("未能回收")',
      ),
    );
    log(
      "PASS mixed batch, simulated recycle failure, double submit protection",
    );
    await nav("设置");
    await click(button(".tabs button", "系统"));
    await click(button("main button", "恢复备份"));
    await dialog("恢复备份");
    await cancel();
    const tmp = path.join(data, "Cache", "sample.tmp");
    fs.writeFileSync(tmp, "qa", { flag: "wx" });
    await click(button("main button", "清理临时文件"));
    await dialog("清理临时文件");
    await shot("cache-dark");
    await cancel();
    check.ok(fs.existsSync(tmp));
    await click(button("main button", "清理临时文件"));
    await primary();
    check.ok(!fs.existsSync(tmp) && fs.existsSync(f("play")));
    log("PASS isolated cache cleared, output retained");
    await click(button(".tabs button", "文件"));
    await click(button("main button", "迁移数据"));
    await dialog("迁移数据");
    await cancel();
    await nav("模型管理");
    await click(by("main .line"));
    await click(button("aside button", "移除登记"));
    await dialog("移除模型登记");
    await cancel();
    await click(button("aside button", "移除登记"));
    await primary();
    check.equal(state().models.length, 0);
    await click(button("aside button", "回收实际文件"));
    await dialog("回收模型文件");
    await cancel();
    await nav("模型微调");
    await click(button("main button", "开始训练"));
    await dialog("开始训练");
    await cancel();
    await nav("校对标注");
    await click(button("aside button", "移除条目"));
    await dialog("移除标注");
    await primary();
    check.equal(state().rows.length, 2);
    await click(by("aside details summary"));
    await click(button("aside button", "全选"));
    await click(button("aside button", "移除所选 2 条"));
    await dialog("批量移除标注");
    await cancel();
    check.equal(state().rows.length, 2);
    check.deepEqual(await js("window.problems"), []);
    check.equal(state().draft, "保留这段草稿");
    const panel = new BrowserWindow({
      width: 374,
      height: 252,
      show: false,
      frame: false,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    const msg = "测试目录不可用 <b>路径</b>";
    await panel.loadFile(path.join(__dirname, "art", "startup-error.html"), {
      hash: encodeURIComponent(msg),
    });
    check.equal(
      await panel.webContents.executeJavaScript(
        'document.querySelector("#message").textContent',
      ),
      msg,
    );
    check.ok(
      !(await panel.webContents.executeJavaScript(
        '!!document.querySelector("#message b")',
      )),
    );
    panel.setOpacity(0);
    panel.setIgnoreMouseEvents(true);
    panel.setSkipTaskbar(true);
    panel.showInactive();
    await shot("startup", panel.webContents);
    panel.destroy();
    log(
      "PASS startup error page escapes text, no native confirmations or unhandled errors",
    );
    await wc.reload();
    await wait(970);
    check.equal(state().history.length, 8);
    check.ok(!stored("bin") && !stored("missing"));
    log("PASS state after reload");
    log("PASS ALL");
  } catch (e) {
    log("FAILED", e.stack);
    log(await js("document.body.innerText.slice(0,580)").catch(() => ""));
    await shot("failure").catch(() => {});
  } finally {
    host.command = original;
    shell.trashItem = trash;
    app.quit();
  }
};
