const fs = require("fs"),
  p = require("path");
module.exports = async ({ win, wc, app, host, tray }) => {
  const out = p.join(p.dirname(process.execPath), "Data", "QA");
  fs.mkdirSync(out, { recursive: true });
  const log = (...args) =>
    fs.appendFileSync(p.join(out, "trace.txt"), args.join(" ") + "\n");
  const wait = (n) => new Promise((r) => setTimeout(r, n));
  const js = (x) => wc.executeJavaScript(x, true);
  const click = async (selector) => {
    await js(
      "document.querySelector(" + JSON.stringify(selector) + ").click()",
    );
    await wait(350);
  };
  const shot = async (n) => {
    await wait(420);
    const img = await wc.capturePage();
    fs.writeFileSync(p.join(out, n + ".png"), img.toPNG());
    log(
      n,
      JSON.stringify(img.getSize()),
      await js("document.body.innerText.slice(0,48)"),
    );
  };
  try {
    await new Promise((r) => wc.once("did-finish-load", r));
    await wait(1400);
    log(
      "start",
      Date.now(),
      win.getBounds().width,
      win.getBounds().height,
      tray.isDestroyed(),
      await js("document.body.innerText.slice(0,150)"),
    );
    win.setBounds({ width: 1616, height: 880 });
    await wait(500);
    for (
      let i = 0;
      i < 90 && !(await js("!!document.querySelector('.online')"));
      i++
    )
      await wait(500);
    log(
      "ready",
      Date.now(),
      JSON.stringify(await host.command("status")).slice(0, 90),
    );
    const pos = await js(
      "(()=>{let r=document.querySelector('footer .wave').getBoundingClientRect();return {x:Math.round(r.x+.37*r.width),y:Math.round(r.y+10)}})()",
    );
    for (let type of ["mouseDown", "mouseUp"])
      wc.sendInputEvent({ ...pos, type, button: "left", clickCount: 1 });
    await shot("1");
    await click('[title="切换主题"]');
    await shot("2");
    await click('[title="创作工具"]');
    await click('[title="模型训练"]');
    await click('[title="收藏音色"]');
    await click('[title="数据集制作"]');
    await wait(1200);
    await shot("4");
    await click('[title="切换主题"]');
    await shot("3");
    for (const [i, title] of [
      "批量配音",
      "我的音色",
      "音频处理",
      "模型微调",
      "设置",
      "历史记录",
      "音频切分",
      "语音识别",
      "校对标注",
      "模型管理",
    ].entries()) {
      await click('[title="' + title + '"]');
      await shot(String(i + 5));
    }
    await click('[title="文字转语音"]');
    await click('[title="最大化"]');
    log("max", win.isMaximized());
    await click('[title="最大化"]');
    win.minimize();
    await wait(300);
    log("min", win.isMinimized());
    win.restore();
    win.setSize(950, 640);
    await wait(500);
    await shot("small");
    await click('[title="切换主题"]');
    win.setSize(1270, 760);
    await wait(800);
    log("done", host.get("state").opt.theme);
    const old = host.get("state");
    host.put("state", { ...old, opt: { ...old.opt, tray: true } });
    win.close();
    await wait(400);
    log("tray hidden", !win.isVisible());
    tray.emit("click");
    await wait(500);
    log("tray restored", win.isVisible());
    host.put("state", old);
    app.quit();
  } catch (e) {
    log("error", e.stack);
    await shot("error");
    app.quit();
  }
};
