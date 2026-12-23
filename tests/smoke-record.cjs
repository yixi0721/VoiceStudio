const fs = require("fs"),
  p = require("path");
module.exports = async ({ win, wc, app }) => {
  const out = p.join(p.dirname(process.execPath), "Data");
  const wait = (n) => new Promise((r) => setTimeout(r, n));
  const log = (...v) =>
    fs.appendFileSync(out + "/record.log", v.join(" ") + "\n");
  try {
    await new Promise((r) => wc.once("did-finish-load", r));
    win.show();
    await wait(1500);
    let rec = await require("./record.cjs")(win, out + "/screen.webm");
    log(JSON.stringify(rec.info));
    await wait(1200);
    await wc.executeJavaScript(
      "document.querySelector('[title=切换主题]').click()",
    );
    await wait(1500);
    await rec.stop();
    log("done");
  } catch (e) {
    log(String(e), e.stack);
  } finally {
    app.quit();
  }
};
