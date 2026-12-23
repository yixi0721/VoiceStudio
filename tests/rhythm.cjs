// Executed only in a throwaway EXE copy via tests/rhythm.ps1.
const fs = require("node:fs"),
  p = require("node:path"),
  assert = require("node:assert/strict");
module.exports = async ({ win, app, wc, host }) => {
  const cwd = p.dirname(process.execPath),
    out = process.env.STUDIO_EVIDENCE,
    recipe = process.env.STUDIO_CUE_CASE;
  const log = (...a) =>
    fs.appendFileSync(p.join(out, "steps.txt"), a.join(" ") + "\n");
  const js = (s) => wc.executeJavaScript(s, true);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const click = async (s) => {
    await js("document.querySelector(" + JSON.stringify(s) + ").click()");
    await wait(310);
  };
  const txt = async (t) => {
    await js(
      "(()=>{const el=document.querySelector('main textarea');el.focus();el.select();document.execCommand('insertText',false," +
        JSON.stringify(t) +
        ");return el.value})()",
    );
    await wait(300);
  };
  const shot = async (name) => {
    let image;
    for (let i = 0; i < 3; i++) {
      wc.invalidate();
      await wait(150);
      image = await Promise.race([
        wc.capturePage(undefined, { stayHidden: true, stayAwake: true }),
        wait(2500).then(() => null),
      ]);
      if (!image) throw Error("截图超时 " + name);
    }
    fs.writeFileSync(p.join(out, name + ".png"), image.toPNG());
  };
  const mode = async (x) => {
    await js(
      '(()=>{const e=document.querySelector("aside option[value=precise]").parentElement;e.value="' +
        x +
        '";e.dispatchEvent(new Event("change",{bubbles:true}))})()',
    );
    await wait(300);
  };
  const until = async (cb) => {
    const end = Date.now() + 160000;
    while (!(await cb())) {
      if (Date.now() > end) throw Error("timeout");
      if (await js("!!document.querySelector('.banner [title=关闭]')"))
        throw Error(await js("document.querySelector('.banner').innerText"));
      await wait(250);
    }
  };
  const state = () => host.get("state", {});
  const check = async (label, expr) => {
    const result = await js(expr);
    log(label, JSON.stringify(result));
    assert.ok(result, label);
  };
  const markClick = async (s) => {
    const pos = await js(
      "(()=>{let r=document.querySelector(" +
        JSON.stringify(s) +
        ").getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()",
    );
    for (const type of ["mouseMove", "mouseDown", "mouseUp"])
      wc.sendInputEvent({ ...pos, type, button: "left", clickCount: 1 });
    await wait(320);
  };
  win.setOpacity(0);
  win.setSkipTaskbar(true);
  win.setIgnoreMouseEvents(true);
  wc.setAudioMuted(true);
  wc.setBackgroundThrottling(false);
  win.setBounds({ x: 40, y: 55, width: 1440, height: 850 });
  try {
    assert.ok(
      p.basename(cwd).startsWith("rhythm-") &&
        p.basename(p.dirname(cwd)) === "work",
    );
    assert.equal(host.data, p.join(cwd, "Data"));
    assert.equal(host.get("state", null), null);
    const fixture = recipe
      ? JSON.parse(fs.readFileSync(recipe, "utf8").replace(/^\uFEFF/, ""))
      : null;
    const b = await host.command("boot");
    const selected = fixture ? fixture.voice : b.s.voices[0];
    assert.ok(selected);
    const init = {
      page: 0,
      voices: [selected],
      draft: "这是一条测试文案。我们开始吧。",
      opt: {
        auto: false,
        release: false,
        theme: "light",
        port: fixture ? fixture.port : Number(process.env.STUDIO_QA_PORT),
      },
    };
    if (fixture)
      Object.assign(init, {
        tts: fixture.params,
        asr: {
          "large-v3-turbo": fixture.align,
          asr: "达摩",
          language: "zh",
          device: "cpu",
        },
      });
    host.put("state", init);
    await new Promise((r) => wc.once("did-finish-load", r));
    win.showInactive();
    await wait(1220);
    await check(
      "entry",
      "!!document.querySelector('main textarea[data-rhythm]')",
    );
    if (!fixture) {
      await js(
        "let field=document.querySelector('main textarea');field.focus();field.setSelectionRange(4,4)",
      );
      await click("[aria-label=插入停顿]");
      await check(
        "popover",
        "document.querySelector('.cueMenu').matches(':popover-open')",
      );
      log(
        "menu metrics",
        await js(
          "JSON.stringify([...document.querySelectorAll('.cueMenu,.cueNumber')].map(e=>[e.getBoundingClientRect().toJSON(),getComputedStyle(e).opacity]))",
        ),
      );
      await shot("pause");
      await click(".cuePresets button:nth-child(4)");
      await check("insert 0.8", "field.value.includes('【停顿0.8秒】')");
      await js("document.execCommand('undo')");
      await wait(240);
      await check("undo", "!field.value.includes('停顿')");
      await js("document.execCommand('redo')");
      await wait(240);
      await check("redo", "field.value.includes('停顿')");
      await markClick("mark.pause");
      await check(
        "marker click",
        "!!document.querySelector('.cueMenu:popover-open')",
      );
      await js(
        "(()=>{const a=document.querySelector('.cueNumber input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(a,'0.45');a.dispatchEvent(new Event('input',{bubbles:true}))})()",
      );
      await wait(220);
      await click(".cueActions .primary");
      await check("update", "field.value.includes('【停顿0.45秒】')");
      await js(
        "field.focus();field.setSelectionRange(field.value.indexOf('我们'),field.value.indexOf('吧'))",
      );
      await click("[aria-label=局部语速]");
      await shot("speed");
      await click(".cuePresets button:nth-child(2)");
      await check(
        "wrapped speed",
        "field.value.includes('【语速0.8】我们开始【恢复默认】吧')",
      );
      await js(
        "field.focus();field.setSelectionRange(1,1);field.dispatchEvent(new KeyboardEvent('keydown',{key:'p',ctrlKey:true,shiftKey:true,bubbles:true}))",
      );
      await wait(320);
      await check(
        "Ctrl Shift P",
        "!!document.querySelector('.cueMenu:popover-open')",
      );
      await click(".cueMenu [aria-label=关闭标记面板]");
      await txt(
        "日落的时候，【停顿0.4秒】街边的灯亮了。" +
          "\n" +
          "【语速0.85】我们沿着海岸，慢慢往前走。【恢复默认】[500ms]听见了吗？",
      );
      await mode("precise");
      assert.equal(state().tts.pauseMode, "precise");
      await shot("editor");
      await js(
        "Array.from(document.querySelectorAll('aside button')).find(b=>b.textContent.includes('节奏预览')).click()",
      );
      await until(() => js("!!document.querySelector('.cuePreview')"));
      await check(
        "preview",
        "document.querySelector('.cuePreview').innerText.includes('0.85×')&&document.querySelector('.cuePreview').innerText.includes('0.5 秒')",
      );
      await shot("preview");
      await click("dialog [title=关闭]");
      await click(".themeSwitch");
      await shot("dark");
      await click("[title^=专注模式]");
      await check("focus", "document.querySelectorAll('mark').length>=4");
      await click("[title^=退出专注]");
      win.setSize(920, 630);
      await wait(400);
      await click("[aria-label=插入停顿]");
      await check(
        "narrow menu",
        "(()=>{const r=document.querySelector('.cueMenu').getBoundingClientRect();return r.x>=0&&r.bottom<=innerHeight&&r.right<=innerWidth})()",
      );
      await shot("narrow");
      await click(".cueMenu [aria-label=关闭标记面板]");
      win.setSize(1440, 850);
      await wait(300);
      await click("nav [title=批量配音]");
      await txt(
        "第一句[500ms]继续。" + "\n" + "下一条【语速0.85】测试【恢复默认】",
      );
      await js(
        "Array.from(document.querySelectorAll('main button')).find(b=>b.innerText.includes('添加任务')).click()",
      );
      await wait(380);
      await check(
        "batch markers",
        "document.querySelectorAll('.queue mark').length===3",
      );
      await js(
        "let item=document.querySelectorAll('.queue input[data-rhythm]')[1];item.focus();item.setSelectionRange(1,1)",
      );
      await click("main [aria-label=插入停顿]");
      await click(".cuePresets button:nth-child(2)");
      await check("batch edit", "item.value.includes('【停顿0.3秒】')");
      assert.equal(state().queue.length, 2);
      await shot("batch");
    } else {
      const st = await host.command("status");
      assert.ok(
        st.online &&
          !st.owned &&
          !st.fast &&
          st.loaded[0].toLowerCase().includes("v5turbo") &&
          st.loaded[1].includes("v3"),
      );
      for (const [name, script, setting] of fixture.cases) {
        assert.match(name, /^[a-zA-Z0-9_-]+$/);
        await txt(script);
        await mode(setting);
        assert.equal(state().tts.pauseMode, setting);
        const count = state().history.length;
        await click(".generate .primary");
        await until(() => state().history.length === count + 1);
        const rec = state().history[0];
        assert.equal(rec.params.pauseMode, setting);
        assert.equal(rec.text, script);
        assert.equal(rec.params.speed, 0.95);
        assert.equal(rec.params.lang, "日文");
        assert.equal(rec.params.refLang, "日文");
        assert.equal(rec.voiceName, selected.name);
        assert.equal(rec.params.version, "v5turbo");
        assert.equal(
          rec.timing.pauses.map((x) => x.ms).join(","),
          "400,800,500",
        );
        assert.equal(
          rec.timing.parts.map((x) => x.speed).join(","),
          script.includes("【语速")
            ? "0.95,0.95,0.8,0.95"
            : "0.95,0.95,0.95,0.95",
        );
        assert.ok(rec.path.startsWith(host.data + p.sep));
        fs.copyFileSync(rec.path, p.join(out, name + ".wav"));
        const { duration, elapsed, timing } = rec;
        fs.writeFileSync(
          p.join(out, name + ".json"),
          JSON.stringify({ duration, elapsed, timing }, null, 2),
        );
        log(name, duration, elapsed, JSON.stringify(timing));
        await wait(1450);
        await shot(name);
      }
      const last = state().history[0];
      await txt("別の文。");
      await click("nav [title=历史记录]");
      await wait(290);
      await click("main [title=恢复文案与参数]");
      assert.equal(state().draft, last.text);
      assert.equal(state().tts.pauseMode, last.params.pauseMode);
      log("PASS history");
      if (fixture.batch) {
        const single = fixture.cases.at(-1)[1].replaceAll("\n", "");
        await click("nav [title=批量配音]");
        await txt(single);
        await js(
          "Array.from(document.querySelectorAll('main button')).find(b=>b.innerText.includes('添加任务')).click()",
        );
        await wait(420);
        await mode("precise");
        await click("main [title=单独生成]");
        await until(() => state().queue[0].status === "完成");
        assert.equal(state().queue[0].result.timing.pauses.length, 3);
        assert.equal(state().queue[0].result.timing.mode, "precise");
        log("PASS batch generation");
        await shot("batch-audio");
      }
    }
    log("PASS ALL");
  } catch (e) {
    log("FAIL", e.stack);
    await shot("failure").catch(() => {});
  } finally {
    app.quit();
  }
};
