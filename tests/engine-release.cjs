// Isolated Electron integration test. Never inject in an installed application.
const fs = require("node:fs"),
  p = require("node:path"),
  assert = require("node:assert/strict");
module.exports = async ({ win, wc, app, host }) => {
  const {
    STUDIO_EVIDENCE: out,
    STUDIO_QA_PHASE: test,
    STUDIO_QA_PORT: raw,
    STUDIO_TEST_ENGINE: engine,
  } = process.env;
  const port = Number(raw),
    t0 = Date.now(),
    root = p.dirname(process.execPath);
  assert(
    port > 1024 &&
      port !== 9872 &&
      p.basename(root).startsWith("probe-") &&
      p.basename(p.dirname(root)) === "work",
  );
  assert(!host.get("state", null));
  assert.equal(host.data, p.join(root, "Data"));
  const sleep = (n) => new Promise((r) => setTimeout(r, n));
  const js = (x) => wc.executeJavaScript(x, true);
  const log = (...args) =>
    fs.appendFileSync(
      p.join(out, "run.log"),
      [(Date.now() - t0) / 1000, ...args].join(" ") + "\n",
    );
  const status = () => host.command("status");
  const act = (action, token) =>
    host.command("service", {
      action,
      token,
      extra: [],
      fast: test === "cancel",
    });
  const until = async (fn, n = 45000) => {
    const t = Date.now();
    while (Date.now() - t < n) {
      if (await fn()) return;
      await sleep(170);
    }
    throw Error("timeout " + String(fn));
  };
  const waitReady = async () =>
    until(async () => {
      const s = await status();
      return s.online && !s.starting && !s.phase;
    }, 165000);
  const click = async (sel, label = "") => {
    const ok = await js(
      "(()=>{const b=Array.from(document.querySelectorAll(" +
        JSON.stringify(sel) +
        ")).find(x=>x.textContent.includes(" +
        JSON.stringify(label) +
        ")&&!x.disabled);if(!b)return false;b.click();return true})()",
    );
    assert(ok, "inactive button: " + sel + label);
    await sleep(290);
  };
  const shot = async (n) => {
    for (let k = 0; k < 2; k++) {
      wc.invalidate();
      await sleep(220);
      const img = await wc.capturePage(undefined, {
        stayHidden: true,
        stayAwake: true,
      });
      fs.writeFileSync(p.join(out, n + ".png"), img.toPNG());
    }
  };
  async function measure(id) {
    const x = await host.command("gpu");
    log("GPU MiB", id, x[1], x[2]);
    return +x[1];
  }
  const external = test === "external";
  wc.setAudioMuted(true);
  wc.setBackgroundThrottling(false);
  win.on("show", () => win.hide());
  win.setBounds({ width: 1360, height: 830 });
  const loaded = new Promise((r) => wc.once("did-finish-load", r));
  try {
    const b = await host.command("boot");
    const voice = b.s.voices[0];
    assert.equal(voice.id, "sys");
    const opts = {
      theme: "light",
      auto: false,
      fast: test === "cancel",
      port,
      motion: false,
      engine: engine || undefined,
    };
    const row = {
      path: voice.path,
      text: test === "smoke" ? "" : voice.text,
      name: "sample.wav",
      language: "ZH",
      speaker: "sample",
      id: "sample",
      duration: 7.56,
    };
    const train = {
      exp: "ServiceQA",
      version: "v4",
      steps: [true, true, true],
      kind: "SoVITS",
      batch: 1,
      rank: 16,
      epochs: 1,
      interval: 1,
      save: true,
      latest: true,
      half: true,
      grad: true,
      lr: 0.0001,
      textLR: 0.4,
      dpo: false,
      language: "ZH",
    };
    const rows = [row];
    host.put("state", {
      ...b.s,
      opt: opts,
      train,
      rows,
      groups: [false, true, false],
      draft: "清晨，海风轻轻吹过安静的港湾。",
      page: 9,
    });
    await loaded;
    await until(() => js("!!document.querySelector('.trainingPage')"), 12000);
    const clickBegin = async () => {
      await click(".trainingPage .actions button", "开始训练");
      await until(
        () => js("!!document.querySelector('dialog.confirmDialog')"),
        10000,
      );
    };
    const phase = async (s) =>
      until(async () => (await status()).phase === s, 40000);
    log("EXE", app.getVersion(), test, port);
    if (test === "success") {
      const fmt = await host.command("run", { ...train, rows, op: "format" });
      assert.deepEqual(fmt.done, [true, true, true]);
      log("PASS V4 formatted");
    } else if (test !== "smoke") {
      await host.command("run", {
        op: "format",
        ...train,
        rows,
        steps: [true, true, true],
      });
      log("PASS format");
    }
    if (test === "smoke") {
      await click(".trainingPage .actions button", "开始训练");
      await until(
        () =>
          js(
            "document.querySelector('.banner')?.textContent.includes('1 条缺少台词')",
          ),
        4000,
      );
      assert(!(await status()).phase);
      await shot("preflight");
      await click(".banner [title=关闭]");
      log("PASS missing text reported before release");
    }
    await click("nav .status");
    await until(() => js("!!document.querySelector('.gpuStatus')"));
    if (test === "smoke") {
      await shot("service");
      await click(".tabs button", "外观");
      await click("nav .status");
      assert(await js("!!document.querySelector('.gpuStatus')"));
      log("PASS GPU panel from another settings tab");
      log("PASS ALL");
      return;
    }
    if (!external) {
      await measure("offline");
      await click(".engineCommands button", "启动");
      await waitReady();
    } else {
      await act("probe");
      await click(".engineCommands button", "重试连接");
      await waitReady();
    }
    await sleep(750);
    let current = await status();
    assert.equal(current.owned, !external);
    log(
      "PASS engine ready",
      current.url,
      current.owned,
      current.fast,
      current.loaded,
    );
    const used = await measure("online");
    await shot("service");
    if (test === "success" || test === "cancel") {
      await click(".sheet button.releaseEngine");
      await until(async () => {
        const s = await status();
        return !s.phase && !s.online;
      }, 15000);
      await sleep(1100);
      const free = await measure("released");
      assert(used - free > 250, "no actual GPU memory decrease");
      log("PASS manual release", used - free);
      await shot("released");
      if (test === "cancel") {
        const ticket = await host.command("planRelease", { purpose: "train" });
        assert.equal(ticket.kind, "offline");
        const job = host.command("run", {
          ...train,
          rows,
          op: "train",
          ticket: ticket.token,
        });
        await phase("training");
        await host.command("cancel");
        await job;
        assert.equal((await status()).online, false);
        log("PASS training with no service stays offline");
      }
      await click(".engineCommands button", "启动");
      await waitReady();
    }
    if (test === "cancel") {
      assert.equal((await status()).fast, true);
      const check = await host.command("planRelease", { purpose: "train" });
      await assert.rejects(
        host.command("run", {
          ...train,
          rows: rows.map((r) => ({ ...r, text: r.text + "。" })),
          op: "train",
          ticket: check.token,
        }),
        /格式化/,
      );
      assert((await status()).online);
      log("PASS stale labels rejected before release");
      await host.command("run", {
        op: "tts",
        loadOnly: true,
        version: "v5dev",
      });
      current = await status();
      assert(current.loaded[0].includes("v5dev"));
      log("PASS switched to Dev before interruption");
      const blocker = p.join(host.data, "Models", "GPT_weights_v4");
      fs.writeFileSync(blocker, "QA output conflict", { flag: "wx" });
      try {
        const ticket = await host.command("planRelease", { purpose: "train" });
        await assert.rejects(
          host.command("run", {
            ...train,
            rows,
            op: "train",
            kind: "GPT",
            ticket: ticket.token,
          }),
          /WinError|已存在|exists|目录/,
        );
      } finally {
        fs.unlinkSync(blocker);
      }
      const recovered = await status();
      assert(
        recovered.online &&
          recovered.fast &&
          recovered.owned &&
          !recovered.pending,
      );
      assert.deepEqual(recovered.loaded, current.loaded);
      log("PASS real training failure restores fast engine");
    }
    await click('nav [title="模型微调"]');
    await clickBegin();
    await shot("confirm");
    await click("dialog .cancelConfirm");
    assert((await status()).online);
    log("PASS declined operation keeps service");
    await clickBegin();
    await click("dialog .primary", "释放显存并开始训练");
    await phase("training");
    const during = await status();
    assert(!during.online && !during.owned);
    log("PASS released before training", during.task);
    await measure("train-start");
    if (test === "cancel" || external) {
      await sleep(2100);
      await click(".trainingPage button", "停止训练");
      log("PASS requested cancellation");
    } else {
      await until(
        async () =>
          /Epoch|Loss\s*[\d:.]/.test(
            await js(
              "document.querySelector('.trainLog pre')?.textContent||''",
            ),
          ) || (await status()).phase === "restoring",
        170000,
      );
      await shot("training");
    }
    await until(async () => !(await status()).phase, 360000);
    await sleep(850);
    const final = await status();
    log(
      "RESTORED",
      JSON.stringify({
        owned: final.owned,
        fast: final.fast,
        online: final.online,
        loaded: final.loaded,
        error: final.recovery,
      }),
    );
    assert(
      final.online &&
        final.fast === current.fast &&
        final.owned === current.owned &&
        !final.pending &&
        !final.recovery,
    );
    assert.deepEqual(final.loaded, current.loaded);
    await measure("restored");
    if (test === "success") {
      const newWeights = final.choices[0].filter((x) =>
        x.includes("ServiceQA"),
      );
      assert(newWeights.length > 0);
      log("PASS new trained weight available", p.basename(newWeights[0]));
      await shot("done");
      await click("nav [title=文字转语音]");
      await click(".generate button.primary");
      await until(() => host.get("state").history?.length > 0, 85000);
      const result = host.get("state").history[0];
      assert(result.duration > 0 && fs.statSync(result.path).size > 1000);
      fs.copyFileSync(result.path, p.join(out, "after-restore.wav"));
      log("PASS TTS after restore", result.duration);
    }
    if (external) {
      await click("nav .status");
      await click(".sheet button.releaseEngine");
      await until(() => js("!!document.querySelector('dialog.confirmDialog')"));
      await shot("external");
      await click("dialog .primary", "停止并释放显存");
      await until(async () => !(await status()).online, 18000);
      log("PASS explicit external release");
    }
    log("PASS ALL");
  } catch (e) {
    log("FAIL", e.stack);
    log("state", JSON.stringify(await status()).slice(0, 650));
    log("feedback", await js("document.querySelector('.banner')?.innerText"));
    await shot("failure").catch(() => {});
  } finally {
    app.quit();
  }
};
