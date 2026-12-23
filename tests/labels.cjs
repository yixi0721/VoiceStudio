const fs = require("fs"),
  p = require("path");
module.exports = async ({ win, wc, app, host }) => {
  const out = p.join(p.dirname(process.execPath), "Data", "QA");
  fs.mkdirSync(out, { recursive: true });
  const log = (...args) =>
    fs.appendFileSync(p.join(out, "labels.txt"), args.join(" ") + "\n");
  const wait = (n) => new Promise((r) => setTimeout(r, n));
  const js = (x) => wc.executeJavaScript(x, true);
  const click = async (selector) => {
    await js(
      "document.querySelector(" + JSON.stringify(selector) + ").click()",
    );
    await wait(250);
  };
  const button = async (name) => {
    await js(
      '[...document.querySelectorAll("button")].find(x=>x.textContent.trim()===' +
        JSON.stringify(name) +
        ").click()",
    );
    await wait(300);
  };
  const check = (test, n) => {
    log(n, test ? "PASS" : "FAIL");
    if (!test) throw Error(n);
  };
  try {
    await new Promise((r) => wc.once("did-finish-load", r));
    await wait(1100);
    await click('[title="创作工具"]');
    await click('[title="校对标注"]');
    await click("aside details summary");
    await button("全选");
    check(
      await js(
        "document.querySelectorAll('.dataRow input:checked').length===6",
      ),
      "select all",
    );
    await button("反选");
    check(
      await js(
        "document.querySelectorAll('.dataRow input:checked').length===0",
      ),
      "invert",
    );
    await click(".dataRow input[type=checkbox]");
    await click(".dataRow:nth-child(3) input[type=checkbox]");
    await button("按顺序合并所选");
    await wait(2000);
    check(host.get("state").rows.length === 5, "merged");
    await click(".dataRow .listen");
    await wait(850);
    await button("在播放位置切分");
    await wait(1800);
    check(host.get("state").rows.length === 6, "split");
    await click(".dataRow button:not(.listen)");
    await wait(400);
    check(host.get("state").rows[0].ok, "mark");
    await click('[title="模型训练"]');
    await click('[title="数据集制作"]');
    await wait(350);
    check(
      await js("document.querySelectorAll('.dataRow:not(.legend)').length===6"),
      "shared dataset",
    );
    log("pass");
  } catch (e) {
    log("FAIL", e.stack, await js("document.body.innerText.slice(-160)"));
  } finally {
    app.quit();
  }
};
