const fs = require("fs"),
  p = require("path");
module.exports = async ({ win, wc, app, host }) => {
  const out = p.join(p.dirname(process.execPath), "Data", "UX");
  fs.mkdirSync(out, { recursive: true });
  const log = (...a) =>
    fs.appendFileSync(
      p.join(out, "verify.txt"),
      [new Date().toISOString(), ...a].join(" ") + "\n",
    );
  const js = (x) => wc.executeJavaScript(x, true);
  const wait = (n) => new Promise((r) => setTimeout(r, n));
  const click = async (sel) => {
    await js("document.querySelector(" + JSON.stringify(sel) + ").click()");
    await wait(370);
  };
  const key = async (keyCode, modifiers = []) => {
    for (const type of ["keyDown", "keyUp"])
      wc.sendInputEvent({ type, keyCode, modifiers });
    await wait(300);
  };
  const assert = async (label, expr) => {
    const v = await js(expr);
    log(label, JSON.stringify(v));
    if (!v) throw Error(label);
  };
  const snap = async (n) =>
    fs.writeFileSync(p.join(out, n + ".png"), (await wc.capturePage()).toPNG());
  try {
    await new Promise((r) => wc.once("did-finish-load", r));
    win.show();
    win.focus();
    win.setBounds({ width: 1280, height: 782 });
    await wait(1550);
    await click(".voiceTrigger");
    await key("Down");
    await key("Enter");
    await assert(
      "keyboard select + return focus",
      "!document.querySelector(':popover-open')&&document.activeElement.matches('.voiceTrigger')",
    );
    await click("aside summary");
    await js(
      "document.querySelector('aside details select').scrollIntoView({block:'end'});true",
    );
    await wait(200);
    await js(
      "document.querySelector('aside details select').showPicker();true",
    );
    await wait(500);
    await assert(
      "native picker",
      "document.querySelector('aside details select').matches(':open')",
    );
    await snap("dropdown");
    await key("Escape");
    await js("document.querySelector('aside').scrollTop=0");
    await click("aside summary");
    await click("nav [title=设置]");
    await click(".sheet label:last-of-type input");
    await assert(
      "rail",
      "document.querySelector('#shell').classList.contains('rail')",
    );
    await click(".sheet label:last-of-type input");
    await js(
      "Array.from(document.querySelectorAll('.sheet label')).find(el=>el.innerText.includes('低性能')).querySelector('input').click()",
    );
    await wait(380);
    await assert(
      "low power",
      "document.querySelector('#shell').matches('.opaque:not(.motion)')",
    );
    await js(
      "Array.from(document.querySelectorAll('.sheet label')).find(el=>el.innerText.includes('低性能')).querySelector('input').click()",
    );
    await wait(380);
    await click("nav [title=文字转语音]");
    const count = host.get("state").history.length;
    await click(".generate .primary");
    await assert("running", "!!document.querySelector('.generate .abort')");
    await click(".generate .abort");
    await wait(210);
    await assert(
      "cancelled",
      "document.querySelector('.generate .primary').dataset.state==='cancel'",
    );
    await snap("cancel");
    await click(".voiceTrigger");
    await js("document.querySelectorAll('.voicePick')[1].click()");
    await wait(340);
    await click(".generate .primary");
    for (
      let i = 0;
      i < 60 && !(await js("!!document.querySelector('.banner button')"));
      i++
    )
      await wait(200);
    await assert(
      "failure + retry",
      "document.querySelector('.generate .primary').dataset.state==='failure'&&document.querySelector('.banner').innerText.includes('重试')",
    );
    await snap("failure");
    await assert(
      "text preserved",
      "document.querySelector('.editor textarea').value.length===59",
    );
    log(
      "history delta after cancelled and failure",
      host.get("state").history.length - count,
    );
    await click(".voiceTrigger");
    await click(".voicePick");
    await js(
      "Array.from(document.querySelectorAll('.banner button')).find(b=>b.innerText==='重试').click()",
    );
    for (let i = 0; i < 150 && host.get("state").history.length === count; i++)
      await wait(250);
    await wait(400);
    log("history delta after retry", host.get("state").history.length - count);
    if (host.get("state").history.length !== count + 1)
      throw Error("retry from updated voice");
    await assert(
      "retry preserved text",
      "document.querySelector('.editor textarea').value.length===59",
    );
    await click("nav [title=我的音色]");
    await click("main [title=编辑]");
    await js("document.querySelectorAll('dialog .stepsBar button')[1].click()");
    await wait(320);
    await snap("crop");
    await js("document.querySelectorAll('dialog .stepsBar button')[2].click()");
    await wait(350);
    await snap("proof");
    await js("document.querySelectorAll('dialog .stepsBar button')[3].click()");
    await wait(420);
    await snap("save");
    await click("dialog .primary");
    for (
      let i = 0;
      i < 40 && (await js("!!document.querySelector('dialog')"));
      i++
    )
      await wait(200);
    await assert("save voice", "!document.querySelector('dialog')");
    await click("nav [title=文字转语音]");
    await js(
      "window.uxTrace=[]; const z=document.querySelector('.navMark'); const btn=document.querySelector('nav [title=批量配音]');const r0=performance.now();btn.click();function anim(t){window.uxTrace.push([t-r0,z.getBoundingClientRect().y]);if(t-r0<420)requestAnimationFrame(anim)};requestAnimationFrame(anim);true",
    );
    await wait(600);
    await assert("moving nav", "new Set(window.uxTrace.map(x=>x[1])).size>4");
    await js(
      "for(let i=0;i<12;i++){document.querySelector('.themeSwitch').click();document.querySelector('nav [title=创作工具]').click();document.querySelector(i%2?'nav [title=文字转语音]':'nav [title=历史记录]').click()};true",
    );
    await wait(750);
    await assert(
      "rapid",
      "document.querySelector('#shell').dataset.page==='0'&&document.documentElement.dataset.skin==='light'&&!document.getAnimations().length",
    );
    log("done");
  } catch (e) {
    log("FAIL", String(e), e.stack);
    await snap("error-final");
  } finally {
    app.quit();
  }
};
