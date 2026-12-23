const fs = require("fs"),
  p = require("path");
module.exports = async ({ win, wc, app, host, tray }) => {
  const out = p.join(p.dirname(process.execPath), "Data", "QA");
  fs.mkdirSync(out, { recursive: true });
  const log = (...args) =>
    fs.appendFileSync(
      p.join(out, "checks.txt"),
      [new Date().toISOString(), ...args].join(" ") + "\n",
    );
  const wait = (n) => new Promise((r) => setTimeout(r, n));
  const js = (x) => wc.executeJavaScript(x, true);
  const state = () => host.get("state", {});
  const check = (b, t) => {
    log(t, b ? "PASS" : "FAIL");
    if (!b) throw Error(t);
  };
  const click = async (sel) => {
    await js("document.querySelector(" + JSON.stringify(sel) + ").click()");
    await wait(350);
  };
  const button = async (name) => {
    await js(
      '[...document.querySelectorAll("button")].find(x=>x.textContent.trim()===' +
        JSON.stringify(name) +
        ").click()",
    );
    await wait(350);
  };
  const until = async (expr, n = 60) => {
    for (let i = 0; i < n * 2; i++) {
      if (await js(expr)) return true;
      await wait(500);
    }
    return false;
  };
  const shot = async (n) =>
    fs.writeFileSync(p.join(out, n + ".png"), (await wc.capturePage()).toPNG());
  try {
    await new Promise((r) => wc.once("did-finish-load", r));
    await wait(1300);
    log(
      "size",
      JSON.stringify(win.getBounds()),
      "theme",
      await js("document.documentElement.dataset.skin"),
    );
    check(await js('document.querySelector(".status")!==null'), "window");
    check(!tray.isDestroyed(), "tray");
    await click('[title="文字转语音"]');
    let start = Date.now();
    check(
      await until('document.querySelector(".online")!=null', 95),
      "startup",
    );
    log(
      "wait ms",
      Date.now() - start,
      JSON.stringify(await host.command("status")),
      await host.command("gpu"),
    );
    await shot("ready");
    if (!(await js("document.querySelector('.editor textarea').value")))
      await js(
        "(()=>{let t=document.querySelector('.editor textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,'清晨，第一缕阳光越过山脊，落在安静的海面上。\\n远处的灯塔渐渐隐去，海风带来了夏天的气息。\\n闭上眼睛，听一听海浪的声音。');t.dispatchEvent(new Event('input',{bubbles:true}))})()",
      );
    await wait(500);
    const count = state().history?.length || 0;
    await button("生成语音");
    await wait(950);
    await click('[title="切换主题"]');
    await click('[title="历史记录"]');
    await wait(450);
    check(
      await until('document.querySelector(".banner button")===null', 90),
      "synthesis complete",
    );
    await wait(1000);
    const s = state();
    log(
      "history",
      s.history.length,
      count,
      JSON.stringify(s.history[0]?.path),
      await host.command("gpu"),
    );
    check(
      s.history.length > count && fs.existsSync(s.history[0].path),
      "history+audio",
    );
    await click('[title="播放或暂停 · 空格"]');
    await wait(1050);
    log("clock", await js("document.querySelector('footer time').textContent"));
    await click('[title="播放或暂停 · 空格"]');
    await click('[title="导出音频"]');
    await shot("export");
    await js("document.querySelector('dialog .primary').click()");
    await wait(1600);
    await click('[title="文字转语音"]');
    await button("生成语音");
    await wait(250);
    await button("取消");
    await wait(1200);
    check(state().history.length === s.history.length, "cancel result");
    await click('[title="批量配音"]');
    if (!state().queue.length) {
      await js(
        "(()=>{let t=document.querySelector('textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,'海风带来了夏天的气息。\\n听一听海浪的声音。');t.dispatchEvent(new Event('input',{bubbles:true}))})()",
      );
      await button("添加任务");
    }
    await button("开始配音");
    await wait(1200);
    await shot("batch");
    check(
      await until('document.body.innerText.includes("开始配音")', 110),
      "batch ended",
    );
    await wait(800);
    log(
      "queue",
      state().queue.map((x) => x.status),
    );
    check(
      state().queue.every((x) => x.status === "完成"),
      "all finished",
    );
    await click('[title="我的音色"]');
    await click('[title="编辑"]');
    await wait(650);
    await shot("voice");
    await button("重新识别");
    await wait(2000);
    await until('!document.querySelector("dialog .primary").disabled', 60);
    log(
      "asr text",
      await js("document.querySelector('dialog textarea').value"),
    );
    await js("document.querySelector('dialog .primary').click()");
    await wait(2600);
    check(!(await js("!!document.querySelector('dialog')")), "voice save");
    await click('[title="文字转语音"]');
    await wait(500);
    log("completed");
  } catch (e) {
    log("failure", e.stack, await js("document.body.innerText.slice(-350)"));
    await shot("failure");
  } finally {
    app.quit();
  }
};
