const fs = require("fs"),
  p = require("path");
module.exports = async ({ win, wc, app, host }) => {
  const out = p.join(p.dirname(process.execPath), "Data", "QA");
  fs.mkdirSync(out, { recursive: true });
  const log = (...s) =>
    fs.appendFileSync(p.join(out, "material.log"), s.join(" ") + "\n");
  const wait = (n) => new Promise((r) => setTimeout(r, n));
  const js = (x) => wc.executeJavaScript(x, true);
  const click = async (n) => {
    await js("document.querySelector('[title=\"" + n + "\"]').click()");
    await wait(600);
  };
  const snap = async (n) => {
    const img = await wc.capturePage(),
      buf = img.toBitmap(),
      { width: w, height: h } = img.getSize();
    fs.writeFileSync(p.join(out, n + ".png"), img.toPNG());
    log(
      n,
      w,
      h,
      JSON.stringify(
        await js(
          "['#shell','header','nav','aside','footer','main','.box'].map(x=>{let el=document.querySelector(x);if(!el)return null;let st=getComputedStyle(el);return [el.offsetWidth,el.offsetHeight,st.backgroundImage,st.backgroundColor]})",
        ),
      ),
      buf[(Math.floor(h * 0.61) * w + 50) * 4 + 3],
    );
  };
  try {
    await new Promise((r) => wc.once("did-finish-load", r));
    await wait(1300);
    win.setBounds({ width: 1440, height: 850 });
    await wait(600);
    log(
      "HWND",
      win.getNativeWindowHandle().readUInt32LE(),
      JSON.stringify(await host.command("status")).slice(0, 80),
    );
    await snap("light");
    await click("切换主题");
    await snap("dark");
    await click("设置");
    await js("document.querySelector('.sheet input[type=checkbox]').click()");
    await wait(800);
    await snap("off");
    await js("document.querySelector('.sheet input[type=checkbox]').click()");
    await wait(900);
    await click("模型训练");
    await click("数据集制作");
    await snap("data");
    await click("切换主题");
    await snap("data-light");
    win.maximize();
    await wait(800);
    await snap("max");
  } catch (e) {
    log(e.stack);
  } finally {
    app.quit();
  }
};
