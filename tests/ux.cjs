const fs = require("fs"),
  p = require("path");
module.exports = async ({ win, wc, app, host }) => {
  const out = p.resolve(p.dirname(process.execPath), "Data", "UX");
  fs.mkdirSync(out, { recursive: true });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const js = (code) => wc.executeJavaScript(code, true);
  const log = (...x) =>
    fs.appendFileSync(
      out + "/trace.txt",
      [new Date().toISOString(), ...x].join(" ") + "\n",
    );
  const rect = async (selector, x = 0.5, y = 0.5) =>
    js(
      "(()=>{const el=document.querySelector(" +
        JSON.stringify(selector) +
        ");if(!el)return null;const r=el.getBoundingClientRect();return {x:Math.round(r.left+r.width*" +
        x +
        "),y:Math.round(r.top+r.height*" +
        y +
        ")}})()",
    );
  async function pointer(selector, x = 0.5, y = 0.5, action = "click") {
    const xy = await rect(selector, x, y);
    if (!xy) throw Error("not found " + selector);
    wc.sendInputEvent({ type: "mouseMove", ...xy });
    await wait(55);
    if (action !== "hover") {
      wc.sendInputEvent({
        type: "mouseDown",
        button: "left",
        ...xy,
        clickCount: 1,
      });
      await wait(72);
      wc.sendInputEvent({
        type: "mouseUp",
        button: "left",
        ...xy,
        clickCount: 1,
      });
    }
  }
  async function click(selector, ms = 420) {
    await pointer(selector);
    await wait(ms);
  }
  const nav = (n, ms = 390) => click('nav [title="' + n + '"]', ms);
  async function key(code, mods = [], ms = 360) {
    for (let type of ["keyDown", "keyUp"])
      wc.sendInputEvent({ type, keyCode: code, modifiers: mods });
    await wait(ms);
  }
  async function drag(selector, from, to) {
    const a = await rect(selector, from),
      b = await rect(selector, to);
    wc.sendInputEvent({ type: "mouseMove", ...a });
    await wait(80);
    wc.sendInputEvent({
      type: "mouseDown",
      button: "left",
      ...a,
      clickCount: 1,
    });
    for (let i = 0; i <= 20; i++) {
      wc.sendInputEvent({
        type: "mouseMove",
        ...a,
        modifiers: ["leftButtonDown"],
        x: Math.round(a.x + ((b.x - a.x) * i) / 20),
      });
      await wait(25);
    }
    wc.sendInputEvent({ type: "mouseUp", button: "left", ...b, clickCount: 1 });
    await wait(320);
  }
  const shot = async (n) => {
    await wait(250);
    const im = await wc.capturePage();
    fs.writeFileSync(out + "/" + n + ".png", im.toPNG());
    log(n, JSON.stringify(im.getSize()));
  };
  const check = async (label, expr) => {
    const v = await js(expr);
    log(label, JSON.stringify(v));
    return v;
  };
  const status = async () =>
    check(
      "state",
      "[document.querySelector('#shell').className,document.querySelector('.crumb').innerText,document.documentElement.dataset.skin,document.querySelector('dialog')?.innerText.slice(0,24)]",
    );
  const until = async (expr, n = 120) => {
    for (let i = 0; i < n; i++) {
      if (await js("!!(" + expr + ")")) return;
      await wait(250);
    }
    throw Error("timeout " + expr);
  };
  const ctrl = ["control"];
  const mode = process.env.STUDIO_TEST || "check";
  const memory = async () =>
    log(
      "memory KiB",
      app
        .getAppMetrics()
        .map((x) => [x.type, x.memory.workingSetSize])
        .join(";"),
    );
  let recorder;
  try {
    await new Promise((r) => wc.once("did-finish-load", r));
    log("loaded", mode);
    win.show();
    win.focus();
    if (win.isMaximized()) win.unmaximize();
    win.setBounds({ x: 125, y: 64, width: 1616, height: 880 });
    await wait(1100);
    await until(
      "document.querySelector('footer .waveInk')&&document.querySelector('.online')",
      90,
    );
    const layout =
      "['nav','main','aside','footer'].map(s=>{let x=document.querySelector(s);return [x.offsetWidth,x.offsetHeight,x.scrollWidth]})";
    const start = Date.now();
    win.on("blur", () => log("window blur"));
    win.on("focus", () => log("window focus"));
    await js(
      "window.delta=[];window.t0=0;window.running=true;window.loop=t=>{if(window.t0)window.delta.push(t-window.t0);window.t0=t;if(window.running)requestAnimationFrame(window.loop)};requestAnimationFrame(window.loop);true",
    );
    await memory();
    if (mode === "demo") {
      recorder = await require("./record.cjs")(win, out + "/VoiceStudio.webm");
      log("capture", JSON.stringify(recorder.info));
      await wait(700);
    }
    const mark = (x) =>
      log("mark", x, ((Date.now() - start) / 1000).toFixed(2));
    mark("editor");
    await check("light", layout);
    await shot("01");
    await click(".themeSwitch");
    await check("dark", layout);
    await shot("02");
    await nav("创作工具");
    await nav("模型训练");
    await nav("收藏音色");
    await nav("数据集制作");
    await wait(420);
    await shot("04");
    await status();
    await click(".themeSwitch");
    await shot("03");
    await nav("模型微调");
    await shot("train");
    await nav("批量配音");
    await shot("batch");
    await nav("我的音色");
    await shot("library");
    await click('[title="列表视图"]');
    await shot("list");
    await click('[title="卡片视图"]');
    await nav("文字转语音");
    await nav("创作工具");
    await nav("模型训练");
    mark("rail");
    await key("B", ctrl);
    await status();
    await shot("rail");
    await key("B", ctrl);
    mark("voice");
    await click(".voiceTrigger");
    await shot("voice");
    await check(
      "popover geometry",
      "(()=>{let r=document.querySelector('.voicePop').getBoundingClientRect();return [r.width,r.height,r.top>=0,r.bottom<=innerHeight,r.right<=innerWidth]})()",
    );
    await click(".voicePop .listen", 1100);
    await check("preview", "document.querySelector('audio').currentTime");
    await click(".voicePop .listen");
    await click(".voicePick");
    await click(".voiceTrigger");
    await key("Escape");
    await check("close quick", '!document.querySelector(":popover-open")');
    if (mode !== "demo") {
      await click(".voiceTrigger");
      await key("Down");
      await key("Enter");
      await check("keyboardVoice", "!document.querySelector(':popover-open')");
      if (await js("!!document.querySelector(':popover-open')"))
        await key("Escape");
    }
    await drag(".range input[type=range]", 0.39, 0.55);
    await check(
      "drag",
      "document.querySelector('.range input[type=range]').value",
    );
    await click(".precise button");
    await check(
      "reset",
      "document.querySelector('.range input[type=range]').value",
    );
    await js(
      "document.querySelector('.editor textarea').focus();document.querySelector('.editor textarea').setSelectionRange(3,11)",
    );
    mark("focus");
    await key("F", ["control", "shift"]);
    await status();
    await until(
      "document.querySelector('#shell').classList.contains('focus')",
      6,
    );
    await shot("focus");
    await key("Escape");
    await check(
      "range restored",
      "(()=>{const t=document.querySelector('.editor textarea');return [t.selectionStart,t.selectionEnd,t.value.length]})()",
    );
    if (mode === "demo") {
      mark("generate");
      const content = await js(
        "document.querySelector('.editor textarea').value",
      );
      await click(".editor textarea", 120);
      await key("A", ["control"], 100);
      await key("Backspace", [], 430);
      for (const [n, line] of content.split("\n").entries()) {
        await wc.insertText((n ? "\n" : "") + line);
        await wait(470);
      }
      await wait(430);
      if (
        (await js("document.querySelector('.editor textarea').value")) !==
        content
      )
        throw Error("录制输入不匹配，停止提交");
      const count = host.get("state").history.length;
      await click(".editor .primary", 170);
      await check(
        "generate phase",
        "document.querySelector('.editor .primary').innerText",
      );
      await shot("working");
      await click(".themeSwitch");
      await check("busy theme", "document.documentElement.dataset.skin");
      await click("aside summary");
      await wait(750);
      await click("aside summary");
      await wait(500);
      for (let i = 0; i < 250; i++) {
        if (host.get("state").history.length > count) break;
        await wait(250);
      }
      const rec = host.get("state").history[0];
      log(
        "generated",
        host.get("state").history.length - count,
        rec.elapsed,
        rec.duration,
      );
      if (host.get("state").history.length <= count)
        throw Error("generation failed");
      fs.copyFileSync(rec.path, out + "/generated.wav");
      await wait(1000);
    }
    if (mode === "demo") {
      mark("full-play");
      await click("footer .play", 1200);
      await until("document.querySelector('audio').ended", 110);
      await wait(350);
    }
    mark("play");
    await click("footer .play", 1500);
    await check("playing", "document.querySelector('audio').currentTime");
    await pointer("footer .scrub", 0.45, 0.5, "hover");
    await wait(650);
    await drag("footer .scrub", 0.24, 0.53);
    await check(
      "playing after drag",
      "[document.querySelector('audio').paused,document.querySelector('audio').currentTime]",
    );
    await shot("playing");
    await click("footer .trackSwitch");
    await shot("expanded");
    await click(".expandedPlayer .play");
    await drag(".bigSeek .scrub", 0.43, 0.22);
    await check(
      "paused after drag",
      "[document.querySelector('audio').paused,document.querySelector('audio').currentTime]",
    );
    await key("Escape");
    await check(
      "return focus",
      "document.activeElement.getAttribute('aria-label')",
    );
    await pointer("footer .volume", 0.5, 0.5, "hover");
    await wait(520);
    await shot("volume");
    await click("footer .volume button");
    await click("footer .volume button");
    await key("F", ["control", "shift"]);
    await wait(600);
    await key("Escape");
    if (mode === "demo") {
      await click(".themeSwitch");
      await wait(700);
      await recorder.stop();
      recorder = null;
      log("recorded");
    }
    await js("window.running=false");
    await check(
      "intervals",
      "(()=>{let a=window.delta.slice().sort((a,b)=>a-b);return {count:a.length,median:a[a.length>>1],p95:a[Math.floor(a.length*.95)],fps:1000*a.length/a.reduce((x,y)=>x+y,0),slow50:a.filter(x=>x>50).length}})()",
    );
    await memory();
    if (mode !== "demo") {
      await js(
        "for(let i=0;i<12;i++){document.querySelector('.themeSwitch').click();document.querySelector('[title=创作工具]').click();document.querySelector('nav [title='+(i%2?'文字转语音':'批量配音')+']').click()}",
      );
      await wait(650);
      await status();
      await check(
        "pending animations",
        'document.getAnimations().filter(x=>x.playState==="running").length',
      );
      if (
        !(await js(
          `document.querySelector('nav [title=创作工具]').getAttribute('aria-expanded')==='true'`,
        ))
      )
        await nav("创作工具");
      await nav("音频切分");
      await drag(".axis", 0.15, 0.62);
      await shot("slice");
      await nav("我的音色");
      await click("main .primary");
      await shot("wizard");
      await key("Escape");
      await nav("设置");
      await shot("settings");
      await click(".sheet .field:nth-of-type(5) input[type=checkbox]");
      await check("motion", "document.documentElement.dataset.motion");
      await click(".themeSwitch");
      await check("no animations", "document.getAnimations().length");
      await click(".sheet .field:nth-of-type(5) input[type=checkbox]");
      win.setSize(920, 620);
      await wait(500);
      await nav("文字转语音");
      await click(".side-toggle");
      await shot("narrow");
      await click(".voiceTrigger");
      await shot("narrow-pop");
      await key("Escape");
      win.minimize();
      await wait(1200);
      log("min", win.isMinimized());
      win.restore();
      await wait(500);
    }
    log("complete");
  } catch (e) {
    log("FAIL", e.stack);
    await shot("error");
    await status();
  } finally {
    if (recorder) await recorder.stop().catch(() => {});
    app.quit();
  }
};
