const fs = require("fs"),
  p = require("path");
module.exports = async ({ win, wc, app, host, tray }) => {
  const out = process.env.STUDIO_EVIDENCE,
    t = Number(process.env.STUDIO_TIME);
  const log = (...args) =>
    fs.appendFileSync(
      p.join(out, "installed.log"),
      [new Date().toISOString(), ...args].join(" ") + "\n",
    );
  const wait = (n) => new Promise((r) => setTimeout(r, n));
  const js = (x) => wc.executeJavaScript(x, true);
  let result = "running";
  app.on("second-instance", () => log("activation", win.isVisible()));
  const check = (b, m) => {
    log(m, b ? "PASS" : "FAIL");
    if (!b) throw Error(m);
  };
  const click = async (s) => {
    await js("document.querySelector(" + JSON.stringify(s) + ").click()");
    await wait(350);
  };
  const shot = async (n) =>
    fs.writeFileSync(p.join(out, n + ".png"), (await wc.capturePage()).toPNG());
  try {
    await new Promise((r) => wc.once("did-finish-load", r));
    log("didFinishLoad", Date.now() - t);
    await wait(1500);
    const b = await host.command("boot");
    check(b.service.online && !b.service.owned, "external");
    check(Object.keys(b.audioModels).length === 4, "four local packages");
    log("voices", b.s.voices[0].path);
    check(fs.existsSync(b.s.voices[0].path), "sample");
    log("gpu before", await host.command("gpu"));
    const text =
      "清晨，第一缕阳光越过山脊，落在安静的海面上。\n远处的灯塔渐渐隐去，海风带来了夏天的气息。\n闭上眼睛，听一听海浪的声音。";
    check(
      !(await js("document.querySelector('.editor textarea').value")),
      "clean draft",
    );
    await js(
      "(()=>{let t=document.querySelector('.editor textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t," +
        JSON.stringify(text) +
        ");t.dispatchEvent(new Event('input',{bubbles:true}))})()",
    );
    await wait(700);
    await click(".editor button.primary");
    for (let i = 0; i < 100; i++) {
      await wait(600);
      if (host.get("state")?.history?.length) break;
    }
    const s = host.get("state");
    const r = s.history[0];
    check(r && fs.existsSync(r.path), "generated");
    log("audio", r.path, r.duration, r.elapsed);
    log("gpu after", await host.command("gpu"));
    await wait(600);
    const pos = await js(
      "(()=>{let r=document.querySelector('footer .wave').getBoundingClientRect();return {x:Math.round(r.x+.4*r.width),y:Math.round(r.y+10)}})()",
    );
    for (let type of ["mouseDown", "mouseUp"])
      wc.sendInputEvent({ ...pos, type, button: "left", clickCount: 1 });
    await wait(500);
    log("seek", await js("document.querySelector('footer time').innerText"));
    await shot("installed");
    await click('[title="切换主题"]');
    await shot("installed-dark");
    await click('[title="切换主题"]');
    await click('[title="创作工具"]');
    await click('[title="语音识别"]');
    await shot("installed-asr");
    await click('[title="创作工具"]');
    await click('[title="文字转语音"]');
    const audio = await host.command("run", {
      op: "export",
      files: [r.path],
      fmt: "mp3",
      kbps: 192,
      pattern: "声屿试听",
      output: out,
    });
    log("mp3", audio[0].duration);
    check(fs.existsSync(audio[0].path), "mp3");
    result = "passed";
  } catch (e) {
    log("failure", e.stack, await js("document.body.innerText.slice(-220)"));
    await shot("failure");
  } finally {
    log("result", result);
    app.quit();
  }
};
