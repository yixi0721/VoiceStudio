// Exercise a throwaway profile. No inference or writes to the installed data.
const fs = require("fs"),
  p = require("path");
module.exports = async ({ win, wc, host, app }) => {
  const folder = p.join(p.dirname(process.execPath), "Data", "UX");
  fs.mkdirSync(folder, { recursive: true });
  const log = (...items) =>
    fs.appendFileSync(
      p.join(folder, "stability.jsonl"),
      JSON.stringify([Date.now(), ...items]) + "\n",
    );
  const wait = (n) => new Promise((done) => setTimeout(done, n));
  const js = (x) => wc.executeJavaScript(x, true);
  const tap = async (s) =>
    js("document.querySelector(" + JSON.stringify(s) + ").click()");
  const key = async (keyCode, modifiers = []) => {
    for (let type of ["keyDown", "keyUp"])
      wc.sendInputEvent({ type, keyCode, modifiers });
  };
  const memory = async (n) => {
    const x = app.getAppMetrics(),
      r = x.find((m) => m.pid === wc.getOSProcessId());
    log(
      "sample",
      n,
      r?.memory.workingSetSize,
      x.find((m) => m.type === "Browser").memory.workingSetSize,
      await js("performance.memory.usedJSHeapSize"),
      await js("document.getElementsByTagName('*').length"),
      await js("document.getAnimations().length"),
    );
  };
  try {
    await new Promise((res) => wc.once("did-finish-load", res));
    await wait(1250);
    win.focus();
    win.setSize(1330, 810);
    await wait(550);
    await tap('[title="批量配音"]');
    await js(
      "(()=>{let t=document.querySelector('main textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,Array.from({length:1000},(_,i)=>'性能测试文案 '+i).join('\\n'));t.dispatchEvent(new Event('input',{bubbles:true}))})()",
    );
    await wait(200);
    await tap("main .row button.outline");
    await wait(650);
    const t = await js("document.querySelectorAll('.queue').length");
    log("queue", host.get("state").queue.length, t);
    await js(
      "let pane=document.querySelector('main .list');pane.scrollTop=830;true",
    );
    await tap('[title="历史记录"]');
    await wait(350);
    await tap('[title="批量配音"]');
    await wait(450);
    log("restored", await js("document.querySelector('main .list').scrollTop"));
    const scroll = await js(
      "new Promise(resolve=>{let p=document.querySelector('main .list'),arr=[],t0=performance.now(),last=t0;function move(t){if(last!==t0)arr.push(t-last);last=t;p.scrollTop=(p.scrollHeight-p.clientHeight)*(.5-.5*Math.cos((t-t0)/260));if(t-t0<4000)requestAnimationFrame(move);else{arr.sort((a,b)=>a-b);resolve([arr.length,arr[Math.floor(arr.length*.95)],arr.filter(x=>x>50).length])}};requestAnimationFrame(move)})",
    );
    log("scroll ms", scroll);
    await tap("nav [title=文字转语音]");
    await wait(450);
    await js("document.querySelector('.editor textarea').focus()");
    await key("Space");
    await wait(200);
    log("space focused", await js("document.querySelector('audio').paused"));
    await js("document.querySelector('.editor textarea').blur()");
    await js("document.querySelector('.range input[type=range]').focus()");
    await key("Right");
    await wait(300);
    log(
      "slider",
      await js("document.querySelector('.range input[type=range]').value"),
    );
    await js(
      "(()=>{const a=document.querySelector('.precise input');a.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(a,'1.15');a.dispatchEvent(new Event('input',{bubbles:true}))})()",
    );
    await wait(100);
    await key("Enter");
    await wait(320);
    log(
      "precise",
      await js("document.querySelector('.range input[type=range]').value"),
    );
    await tap(".precise button");
    await tap(".voiceTrigger");
    await wait(450);
    await key("Down");
    await wait(150);
    await key("Enter");
    await wait(420);
    log("picked", await js("!document.querySelector(':popover-open')"));
    await tap("aside select");
    await wait(420);
    await key("Escape");
    await tap("nav [title=我的音色]");
    await wait(320);
    await tap("main [title=编辑]");
    await wait(500);
    await js("document.querySelectorAll('dialog .stepsBar button')[1].click()");
    await wait(450);
    await js("document.querySelectorAll('dialog .stepsBar button')[2].click()");
    await wait(450);
    await js("document.querySelectorAll('dialog .stepsBar button')[3].click()");
    await wait(480);
    log(
      "wizard",
      await js(
        "document.querySelector('dialog input[placeholder=输入音色名称]')?.value",
      ),
    );
    await key("Escape");
    await wait(600);
    await tap("nav [title=文字转语音]");
    await wait(500);
    await memory(0);
    for (let i = 1; i <= 30; i++) {
      for (const sel of [
        ".themeSwitch",
        "nav [title=批量配音]",
        "nav [title=历史记录]",
        "nav [title=我的音色]",
        "nav [title=文字转语音]",
        "aside summary",
        "aside summary",
        ".voiceTrigger",
        ".voiceTrigger",
      ]) {
        await tap(sel);
        await wait(385);
      }
      await wait(620);
      if (i % 3 === 0) await memory(i);
    }
    await js("document.querySelector('footer .play').click()");
    await wait(600);
    win.minimize();
    await wait(900);
    const cpu = () =>
      app.getAppMetrics().find((m) => m.pid === wc.getOSProcessId())?.cpu
        .cumulativeCPUUsage;
    const t1 = cpu();
    await wait(6200);
    log("minimize", win.isMinimized(), t1, cpu());
    win.restore();
    await wait(850);
    await memory("restored");
    log("done");
  } catch (e) {
    log("failure", String(e), e.stack);
  } finally {
    app.quit();
  }
};
