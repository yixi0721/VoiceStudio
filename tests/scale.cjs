const fs = require("fs"),
  p = require("path");
module.exports = async ({ win, wc, app, host }) => {
  const out = p.join(p.dirname(process.execPath), "Data", "QA");
  fs.mkdirSync(out, { recursive: true });
  const log = (...args) =>
    fs.appendFileSync(p.join(out, "scale.txt"), args.join(" ") + "\n");
  const wait = (n) => new Promise((r) => setTimeout(r, n));
  const js = (x) => wc.executeJavaScript(x, true);
  try {
    await new Promise((r) => wc.once("did-finish-load", r));
    await wait(900);
    let scale = await js("devicePixelRatio");
    log(
      "DPI",
      scale,
      JSON.stringify(win.getBounds()),
      "theme",
      await js("document.documentElement.dataset.skin"),
    );
    win.setSize(1060, 640);
    await wait(420);
    for (const title of [
      "文字转语音",
      "批量配音",
      "我的音色",
      "历史记录",
      "音频处理",
      "音频切分",
      "语音识别",
      "校对标注",
      "数据集制作",
      "模型微调",
      "模型管理",
      "设置",
    ]) {
      await js("document.querySelector('[title=\"" + title + "\"]').click()");
      await wait(340);
      const visible = await js(
        "document.querySelector('nav [aria-current]')?.title",
      );
      if (visible !== title) log("wrong page", title, visible);
      const result = await js(
        "['header','main','aside','footer'].filter(x=>{let el=document.querySelector(x);return el&&el.scrollWidth-el.clientWidth>4})",
      );
      if (result.length) log("overflow", title, result);
      else log("OK", title);
    }
    win.setSize(1280, 750);
    await wait(200);
    log("status", JSON.stringify(await host.command("status")).slice(0, 80));
  } catch (e) {
    log(e.stack);
  } finally {
    app.quit();
  }
};
