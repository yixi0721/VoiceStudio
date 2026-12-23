// Real-window regression. This runs only in an isolated copy with demo inputs.
const fs = require("node:fs"),
  path = require("node:path");
module.exports = async ({ win, wc, app, host }) => {
  const dir = path.join(path.dirname(process.execPath), "Data", "UX");
  fs.mkdirSync(dir, { recursive: true });
  const log = (...args) =>
    fs.appendFileSync(
      path.join(dir, "inspect.txt"),
      [new Date().toISOString(), ...args].join(" ") + "\n",
    );
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const js = (src) => wc.executeJavaScript(src, true);
  const click = async (name) => {
    await js("document.querySelector(" + JSON.stringify(name) + ").click()");
    await wait(420);
  };
  const test = async (label, src) => {
    const value = await js(src);
    log(label, JSON.stringify(value));
    if (!value) throw Error(label);
  };
  const snap = async (name) =>
    fs.writeFileSync(
      path.join(dir, name + ".png"),
      (await wc.capturePage()).toPNG(),
    );
  try {
    await new Promise((r) => wc.once("did-finish-load", r));
    wc.setAudioMuted(true);
    win.show();
    win.focus();
    win.setBounds({ width: 1616, height: 880, x: 125, y: 64 });
    await wait(1600);
    await test(
      "ready",
      "document.querySelector('.online')!==null&&!!document.querySelector('footer .waveInk')",
    );
    await click("footer .play");
    const first = await js("document.querySelector('audio').currentTime");
    const coords = await js(
      "(()=>{const r=document.querySelector('.themeSwitch').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()",
    );
    wc.sendInputEvent({ type: "mouseMove", ...coords });
    wc.sendInputEvent({
      type: "mouseDown",
      ...coords,
      button: "left",
      clickCount: 1,
    });
    await wait(145);
    const pressed = await js(
      "getComputedStyle(document.querySelector('.themeSwitch')).scale",
    );
    log("pressed scale", pressed);
    wc.sendInputEvent({
      type: "mouseUp",
      ...coords,
      button: "left",
      clickCount: 1,
    });
    await wait(420);
    await test(
      "theme while playing",
      "document.documentElement.dataset.skin==='dark'&&!document.querySelector('audio').paused&&document.querySelector('audio').currentTime>" +
        first,
    );
    await click("nav [title=历史记录]");
    await test(
      "navigate while playing",
      "!document.querySelector('audio').paused&&document.querySelector('audio').currentTime>" +
        first,
    );
    await snap("history");
    await click("footer .play");
    await click("nav [title=创作工具]");
    await click("nav [title=模型训练]");
    await click("nav [title=收藏音色]");
    await click(".themeSwitch");
    for (const [label, f] of [
      ["音频处理", "process"],
      ["语音识别", "asr"],
      ["校对标注", "labels"],
      ["模型管理", "models"],
    ]) {
      await click("nav [title=" + label + "]");
      await wait(650);
      await test(
        f,
        "document.querySelector('nav .selected')?.title===" +
          JSON.stringify(label),
      );
      if (f === "asr" || f === "process")
        await test(
          "audio duration " + f,
          "document.querySelector('.audioTimeline .timeline .row small:last-child').innerText.endsWith('07')",
        );
      await snap(f);
    }
    win.maximize();
    await wait(790);
    log(
      "maximized",
      win.isMaximized(),
      await js("document.querySelector('main').clientWidth"),
    );
    win.unmaximize();
    await wait(600);
    log(
      "restored",
      !win.isMaximized(),
      await js("document.querySelector('main').clientWidth"),
    );
    await click("nav [title=我的音色]");
    await click("main [title=编辑]");
    await js(
      "(()=>{const a=document.querySelector('dialog textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(a,'');a.dispatchEvent(new Event('input',{bubbles:true}))})()",
    );
    await wait(310);
    await test(
      "V5 text required",
      "document.querySelector('dialog .primary').disabled",
    );
    await js(
      "(()=>{const select=Array.from(document.querySelectorAll('dialog select')).find(s=>Array.from(s.options).some(o=>o.value==='v2'));select.value='v2';select.dispatchEvent(new Event('change',{bubbles:true}))})()",
    );
    await wait(330);
    await test(
      "V2 text optional",
      "!document.querySelector('dialog .primary').disabled",
    );
    await snap("optional");
    await click("dialog .primary");
    await click("dialog .primary");
    for (
      let n = 0;
      n < 35 && (await js("!!document.querySelector('dialog')"));
      n++
    )
      await wait(240);
    await wait(420);
    const state = host.get("state");
    log(
      "V2 voice saved",
      state.tts.version,
      state.tts.free,
      state.voices[0].text.length,
    );
    if (state.tts.version !== "v2" || !state.tts.free || state.voices[0].text)
      throw Error("voice not bound");
    log("done");
  } catch (e) {
    log("FAIL", e.stack);
    await snap("inspect-fail");
  } finally {
    app.quit();
  }
};
