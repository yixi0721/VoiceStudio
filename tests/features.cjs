const fs = require("fs"),
  p = require("path");
module.exports = async ({ win, wc, app, host, tray }) => {
  const out = p.join(p.dirname(process.execPath), "Data", "QA");
  const log = (...args) =>
    fs.appendFileSync(
      p.join(out, "features.txt"),
      [new Date().toISOString(), ...args].join(" ") + "\n",
    );
  const wait = (n) => new Promise((r) => setTimeout(r, n));
  const js = (x) => wc.executeJavaScript(x, true);
  const click = async (selector) => {
    await js(
      "document.querySelector(" + JSON.stringify(selector) + ").click()",
    );
    await wait(300);
  };
  const until = async (expr) => {
    for (let i = 0; i < 125; i++) {
      if (await js(expr)) return true;
      await wait(500);
    }
    throw Error("timeout " + expr);
  };
  const check = (b, name) => {
    log(name, b ? "PASS" : "FAIL");
    if (!b) throw Error(name);
  };
  const shot = async (n) =>
    fs.writeFileSync(p.join(out, n + ".png"), (await wc.capturePage()).toPNG());
  try {
    await new Promise((r) => wc.once("did-finish-load", r));
    await wait(1500);
    const s = host.get("state");
    check(
      s.history.length >= 3 &&
        s.queue.length === 2 &&
        s.voices[0].fav &&
        s.voices[0].path.endsWith(".wav"),
      "persistent",
    );
    check(
      await js("document.documentElement.dataset.skin==='dark'"),
      "theme after restart",
    );
    await until('document.querySelector(".online")!=null');
    let status = await host.command("status");
    log("service", status.owned, status.fast, status.loaded);
    check(status.online && status.owned, "owned");
    let res = await host.command("run", {
      op: "splitText",
      method: 3,
      text: "海风吹过。云散了。",
    });
    log("split", JSON.stringify(res));
    check(res.includes("\n"), "segmentation");
    const f = await host.command("backup");
    check(
      (await host.command("restore", f)).history.length === s.history.length,
      "backup",
    );
    const before = await host.command("usage");
    log("cache", before);
    const a = s.history[0];
    const run = (v, text, speed = 1) =>
      host.command("run", {
        op: "tts",
        ...s.tts,
        version: v,
        voice: s.voices[0],
        text,
        speed,
        steps: v === "v5dev" ? 32 : 4,
      });
    for (const [v, t, speed] of [
      ["v5turbo", s.draft, 1],
      ["v5turbo", s.draft, 1.25],
      ["v5dev", s.draft, 1],
      ["v5turbo", "Listen to the waves.", "1"],
    ]) {
      const b = await run(v, t, +speed);
      log(v, b.path, b.duration, b.elapsed, await host.command("gpu"));
    }
    await click('[title="切换主题"]');
    await click('[title="创作工具"]');
    await click('[title="模型训练"]');
    await click('[title="音频处理"]');
    await shot("process");
    const pair = await host.command("run", {
      op: "process",
      mode: "切分",
      files: [s.history[0].path, s.history[1].path],
      workers: 2,
    });
    check(pair.length >= 2, "parallel slicing");
    await host.command("service", { action: "stop" });
    await wait(1500);
    log("after stop", await host.command("gpu"));
    await host.command("clear");
    check(
      fs.existsSync(a.path) && (await host.command("usage")) === 0,
      "cache clear + kept output",
    );
    const fast = await host.command("service", { action: "start", fast: true });
    check(fast.online && fast.fast, "fast service");
    const b = await run("v5turbo", s.draft);
    log("fast", b.duration, b.elapsed);
    win.setSize(1280, 750);
    await wait(500);
    await click('[title="文字转语音"]');
    await shot("final");
    log("done");
  } catch (e) {
    log("failed", e.stack);
    await shot("failed");
  } finally {
    app.quit();
  }
};
