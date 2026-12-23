// Only invoked by release.ps1 in a clean copy, with local sample data and a dedicated port.
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
module.exports = async ({ app, win, wc, host }) => {
  const phase = process.env.STUDIO_QA_PHASE,
    root = path.dirname(process.execPath),
    out = process.env.STUDIO_EVIDENCE,
    port = Number(process.env.STUDIO_QA_PORT),
    fast = phase === "fast",
    begin = Date.now();
  const log = (...a) =>
    fs.appendFileSync(
      path.join(out, "test.log"),
      [(Date.now() - begin) / 1000, ...a].join(" ") + "\n",
    );
  const js = (s) => wc.executeJavaScript(s, true);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const state = () => host.get("state", {});
  const status = () => host.command("status");
  const shot = async (n) => {
    let a;
    for (let i = 0; i < 4; i++) {
      wc.invalidate();
      await wait(145);
      a = await wc.capturePage(undefined, {
        stayHidden: true,
        stayAwake: true,
      });
    }
    fs.writeFileSync(path.join(out, n + ".png"), a.toPNG());
  };
  const click = async (sel) => {
    await js("document.querySelector(" + JSON.stringify(sel) + ").click()");
    await wait(420);
  };
  const until = async (predicate, ms = 120000) => {
    let end = Date.now() + ms;
    while (Date.now() < end) {
      if (await predicate()) return;
      let s = await status();
      if (s.error && !s.starting) throw Error(s.error);
      if (await js('!!document.querySelector(".banner [title=关闭]")'))
        throw Error(await js('document.querySelector(".banner").textContent'));
      await wait(320);
    }
    throw Error("Timed out: " + String(predicate));
  };
  win.on("show", () => win.hide());
  wc.setAudioMuted(true);
  wc.setBackgroundThrottling(false);
  win.setBounds({ x: 40, y: 35, width: 1420, height: 834 });
  try {
    const version = require("./package.json").version;
    assert.equal(app.getVersion(), version);
    assert.ok(
      path.basename(root).startsWith("patch-") &&
        path.basename(path.dirname(root)) === "work",
    );
    assert.equal(host.data, path.join(root, "Data"));
    assert.equal(host.get("state", null), null);
    assert.ok(port > 1024 && port !== 9872 && port <= 65535);
    const b = await host.command("boot");
    assert.ok(b.s.voices.length === 1 && b.s.voices[0].id === "sys");
    host.put("state", {
      ...b.s,
      page: 0,
      opt: { auto: phase !== "archive", fast, theme: "light", port },
    });
    await new Promise((r) => wc.once("did-finish-load", r));
    await until(() => js('!!document.querySelector(".editor textarea")'), 9000);
    assert.ok(
      await js(
        '!!document.querySelector("aside option[value=v5dev]")&&!!document.querySelector("aside option[value=v5turbo]")',
      ),
    );
    log("PASS main V5 EXE and original model options", version, phase, port);
    await click("nav [title=设置]");
    await js(
      'Array.from(document.querySelectorAll(".tabs button")).find(b=>b.textContent.trim()==="关于").click()',
    );
    await wait(360);
    assert.ok(
      await js(
        'document.querySelector(".sheet").textContent.includes(' +
          JSON.stringify(version) +
          ")",
      ),
    );
    await shot("about");
    await click("nav [title=文字转语音]");
    if (phase === "archive") {
      assert.equal((await status()).online, false);
      await click("button[title^=专注模式]");
      await click("button[title^=退出专注]");
      await click("nav [title=我的音色]");
      await click(".voiceCard [title=移除]");
      assert.ok(
        await js(
          '!!document.querySelector("dialog.confirmDialog .cancelConfirm")',
        ),
      );
      await click("dialog .cancelConfirm");
      assert.equal(state().voices.length, 1);
      log("PASS ZIP launched and cancelled custom dialog, sample intact");
    } else {
      await until(async () => {
        const s = await status();
        return s.online && !s.starting;
      }, 170000);
      const svc = await status();
      assert.equal(svc.owned, true);
      assert.equal(svc.fast, fast);
      assert.equal(svc.url, "http://127.0.0.1:" + port);
      assert.ok(
        ["v5dev", "v5turbo"].every((v) =>
          svc.choices[0].some((x) => x.includes(v)),
        ),
      );
      log(
        "PASS owned loopback service",
        fast ? "fast" : "normal",
        svc.loaded[0],
      );
      const phrase = "清晨，第一缕阳光越过山脊，落在安静的海面上。";
      const generate = async (v, txt, artifact) => {
        if (state().tts.version !== v) {
          await js(
            '(()=>{const s=document.querySelector("aside option[value=v5turbo]").parentElement;s.value=' +
              JSON.stringify(v) +
              ';s.dispatchEvent(new Event("change",{bubbles:true}))})()',
          );
          await wait(350);
        }
        assert.equal(state().tts.version, v);
        await js(
          '(()=>{const a=document.querySelector(".editor textarea");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(a,' +
            JSON.stringify(txt) +
            ');a.dispatchEvent(new Event("input",{bubbles:true}))})()',
        );
        await wait(350);
        const count = state().history.length;
        const start = Date.now();
        await click(".generate button.primary");
        await until(() => state().history.length === count + 1);
        await until(() =>
          js(
            '!document.querySelector(".generate button.primary").disabled && !!document.querySelector("audio").src',
          ),
        );
        const h = state().history[0];
        assert.equal(h.params.version, v);
        assert.ok(
          h.duration > 0.35 &&
            h.path.startsWith(path.join(host.data, "Outputs") + path.sep),
        );
        assert.ok((await status()).loaded[0].includes(v));
        assert.ok(fs.statSync(h.path).size > 2000);
        fs.copyFileSync(h.path, path.join(out, artifact + ".wav"));
        log(
          "PASS synthesis",
          artifact,
          h.duration,
          h.elapsed,
          (Date.now() - start) / 1000,
        );
        await shot(artifact);
        return h;
      };
      await click("aside details summary");
      await js(
        'Array.from(document.querySelectorAll("aside label")).find(x=>x.textContent.includes("复用相同历史结果")).querySelector("input").click()',
      );
      await click("aside details summary");
      assert.equal(state().tts.cache, true);
      const first = await generate("v5turbo", phrase, "Turbo");
      await click(".generate button.primary");
      await until(
        () =>
          js(
            'document.querySelector(".banner")?.textContent.includes("已复用历史音频")',
          ),
        5000,
      );
      assert.equal(state().history.length, 1);
      assert.equal(state().last.path, first.path);
      log("PASS identical text and parameters reused the valid file");
      if (!fast) {
        const held = first.path + ".held";
        fs.renameSync(first.path, held);
        try {
          await until(
            () =>
              js(
                'document.querySelector("footer .play").disabled&&!document.querySelector("audio").hasAttribute("src")',
              ),
            5500,
          );
          const regen = await generate("v5turbo", phrase, "Regenerated");
          assert.notEqual(regen.id, first.id);
          assert.equal(regen.signature, first.signature);
          log("PASS missing cache invalidated and real audio regenerated");
        } finally {
          if (!fs.existsSync(first.path)) fs.renameSync(held, first.path);
        }
      }
      const dev = await generate("v5dev", phrase, "Dev");
      await click(".themeSwitch");
      await wait(310);
      await shot("Dev-dark");
      await generate(
        "v5turbo",
        "海风吹过，远处的灯塔渐渐隐去。",
        "Turbo-return",
      );
      const exported = await host.command("run", {
        op: "export",
        mode: "导出",
        fmt: "mp3",
        files: [dev.path],
        pattern: "Dev",
        output: out,
      });
      assert.ok(exported[0].duration > 0.3);
      log("PASS Dev export MP3, models switched in both directions");
      await click("nav [title=历史记录]");
      await shot("history");
      assert.equal(state().history.length, fast ? 3 : 4);
      await host.command("service", { action: "stop", extra: [] });
      assert.equal((await status()).online, false);
      log("PASS stopped private QA service");
    }
    log("PASS ALL");
  } catch (e) {
    log("FAILED", e.stack);
    await shot("failure").catch(() => {});
  } finally {
    app.quit();
  }
};
