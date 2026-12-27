const { test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");

const {
  unpackSafeZip,
  quickClassifyWeight,
  parseReferenceAudioHints,
} = require("../src/zip-safe.cjs");
const {
  parseModelSource,
  inspectManifest,
  downloadFileResumable,
  createDownloadManager,
} = require("../src/downloader.cjs");
const { openStorage } = require("../src/storage.cjs");

test("cancel removes queued, paused, running and failed jobs and leaves the queue usable", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vs-cancel-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const started = Promise.withResolvers();
  const done = Promise.withResolvers();
  const snapshots = [];
  const completed = [];
  t.mock.method(globalThis, "fetch", async (url, { signal }) => {
    if (url.endsWith("failed.bin")) return new Response(null, { status: 404 });
    if (!url.endsWith("running.bin")) return new Response("ready");
    return new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(Buffer.from("first chunk"));
        signal.addEventListener("abort", () => controller.error(signal.reason));
      },
    }));
  });
  const manager = createDownloadManager({
    onUpdate(jobs) {
      snapshots.push(jobs.map((j) => j.id));
      if (jobs.some((j) => j.title === "running" && j.downloadedBytes)) started.resolve();
      if (jobs.some((j) => j.status === "completed")) done.resolve();
    },
    onComplete(job) {
      completed.push(job.title);
    },
  });
  const add = (title) => manager.enqueueJob({
    targetDir: dir,
    title,
    files: [{ url: "https://example.invalid/" + title + ".bin", relPath: title + ".bin" }],
  }).id;
  const running = add("running");
  const queued = add("queued");
  const paused = add("paused");
  manager.pauseJob(paused);
  const failed = add("failed");
  const ready = add("ready");
  await started.promise;
  for (const id of [queued, paused, running]) {
    manager.cancelJob(id);
    assert.ok(!snapshots.at(-1).includes(id));
  }
  const afterCancel = snapshots.length;
  await done.promise;
  assert.ok(snapshots.slice(afterCancel).every((ids) =>
    !ids.some((id) => [queued, paused, running].includes(id)),
  ));
  assert.deepEqual(completed, ["ready"]);
  assert.deepEqual(manager.listJobs().map((j) => j.status), ["error", "completed"]);
  manager.cancelJob(failed);
  manager.removeFinishedJob(ready);
  assert.deepEqual(snapshots.at(-1), []);
  assert.deepEqual(manager.listJobs(), []);
  assert.deepEqual(fs.readdirSync(dir), ["ready.bin"]);
});

test("cancelling during model inspection suppresses late completion without deleting completed files", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vs-cancel-final-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "weights.pth");
  fs.writeFileSync(file, "ready");
  const inspecting = Promise.withResolvers();
  const release = Promise.withResolvers();
  const events = [];
  const manager = createDownloadManager({
    onUpdate(jobs) { events.push(jobs.map((j) => j.status)); },
    async onComplete(_job, _files, signal) {
      inspecting.resolve(signal);
      await release.promise;
    },
  });
  const { id } = manager.enqueueJob({
    targetDir: dir,
    files: [{ url: "https://example.invalid/weights.pth", relPath: "weights.pth" }],
  });
  const signal = await inspecting.promise;
  manager.cancelJob(id);
  const count = events.length;
  release.resolve();
  await new Promise(setImmediate);
  assert.equal(signal.aborted, true);
  assert.equal(events.length, count);
  assert.deepEqual(events.at(-1), []);
  assert.equal(fs.readFileSync(file, "utf8"), "ready");
});

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** Build a real ZIP archive in memory (supporting method 0 Store and method 8 Deflate). */
function buildTestZip(entries) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const rawData = Buffer.isBuffer(entry.data)
      ? entry.data
      : Buffer.from(entry.data, "utf8");
    const method = entry.deflate ? 8 : 0;
    const compData = method === 8 ? zlib.deflateRawSync(rawData) : rawData;
    const crc = crc32(rawData);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 flag
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compData.length, 18);
    local.writeUInt32LE(rawData.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(compData.length, 20);
    cd.writeUInt32LE(rawData.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(entry.symlink ? (0xa000 << 16) >>> 0 : 0, 38);
    cd.writeUInt32LE(offset, 42);

    localParts.push(local, nameBuf, compData);
    cdParts.push(cd, nameBuf);
    offset += 30 + nameBuf.length + compData.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

test("parseModelSource handles HF, hf-mirror, ModelScope, GitHub Release, direct links, and blocks cloud drives & SSRF", () => {
  const hfRepo = parseModelSource("https://huggingface.co/FunAudioLLM/SenseVoiceSmall");
  assert.equal(hfRepo.provider, "hf");
  assert.equal(hfRepo.owner, "FunAudioLLM");
  assert.equal(hfRepo.repo, "SenseVoiceSmall");

  const hfFile = parseModelSource(
    "https://hf-mirror.com/alice/firefly/blob/main/weights/firefly_v4.pth",
  );
  assert.equal(hfFile.provider, "hf");
  assert.equal(hfFile.singleFile, "weights/firefly_v4.pth");
  assert.equal(hfFile.explicitOrigin, "https://hf-mirror.com");

  const shorthandMs = parseModelSource("damo/speech_frcrn_ans_cirm_16k");
  assert.equal(shorthandMs.provider, "modelscope");

  const msUrl = parseModelSource(
    "https://modelscope.cn/models/iic/SenseVoiceSmall/files",
  );
  assert.equal(msUrl.provider, "modelscope");
  assert.equal(msUrl.owner, "iic");

  const ghRel = parseModelSource("https://github.com/user/char-pack/releases/tag/v1.0");
  assert.equal(ghRel.provider, "github-release");
  assert.equal(ghRel.tag, "v1.0");

  const direct = parseModelSource("https://cdn.example.com/models/role_pack.zip");
  assert.equal(direct.provider, "direct");
  assert.equal(direct.suggestedFileName, "role_pack.zip");

  // Cloud drives rejected with friendly guidance
  assert.throws(
    () => parseModelSource("https://pan.baidu.com/s/1abcdefg"),
    /网盘/,
  );
  assert.throws(
    () => parseModelSource("https://pan.quark.cn/s/xyz123"),
    /网盘/,
  );

  // Non-HTTPS and LAN SSRF rejected
  assert.throws(
    () => parseModelSource("http://example.com/model.pth"),
    /HTTPS/,
  );
  assert.throws(
    () => parseModelSource("https://192.168.1.10/model.pth"),
    /受限/,
  );
});

test("unpackSafeZip blocks Zip-Slip, symlinks, and .py/.exe scripts while extracting character pack & parsing emotion hints", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vs-zip-"));
  try {
    const zipFile = path.join(tmp, "character.zip");
    const zipBuf = buildTestZip([
      { name: "firefly_v4_e12.pth", data: "FAKE_SOVITS_PTH", deflate: true },
      { name: "firefly-e15.ckpt", data: "PK\x03\x04FAKE_GPT", deflate: false },
      { name: "refs/【开心】今天天气真好呀！.wav", data: "RIFF_WAV", deflate: true },
      { name: "../../evil_escape.pth", data: "MALICIOUS", deflate: false },
      { name: "run_exploit.py", data: "import os; os.system('calc')", deflate: false },
      { name: "launcher.bat", data: "echo bad", deflate: false },
      { name: "link.pth", data: "/etc/passwd", symlink: true },
    ]);
    fs.writeFileSync(zipFile, zipBuf);

    const outDir = path.join(tmp, "unpacked");
    const { extracted, skipped } = unpackSafeZip(zipFile, outDir);

    assert.equal(extracted.length, 3);
    assert.equal(skipped.length, 4);
    assert.equal(fs.existsSync(path.join(tmp, "evil_escape.pth")), false);

    const sov = quickClassifyWeight(extracted[0].path);
    assert.equal(sov.kind, "SoVITS");
    assert.equal(sov.guessedVersion, "v4");

    const hints = parseReferenceAudioHints(extracted[2].path);
    assert.equal(hints.label, "开心");
    assert.equal(hints.text, "今天天气真好呀！");
    assert.equal(hints.isDefault, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("resumable .part download supports Range resume, SHA-256 verification, and background ZIP unpack queue", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vs-dl-"));
  const bigPayload = crypto.randomBytes(256 * 1024); // 256 KB binary payload
  const bigSha = crypto.createHash("sha256").update(bigPayload).digest("hex");

  const packZip = buildTestZip([
    { name: "role_v5turbo.pth", data: "SOVITS_DATA", deflate: true },
    { name: "【平静】你好，很高兴见到你.wav", data: "WAV_DATA", deflate: false },
    { name: "malicious.py", data: "print(1)", deflate: false },
  ]);
  const packSha = crypto.createHash("sha256").update(packZip).digest("hex");

  let rangeHits = 0;

  const server = http.createServer((req, res) => {
    if (req.url.startsWith("/api/models/test/rolepack")) {
      const baseUrl = `http://127.0.0.1:${server.address().port}`;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          sha: "main",
          siblings: [
            { rfilename: "README.md", size: 100 },
            { rfilename: "train.py", size: 500 },
            {
              rfilename: "role_pack.zip",
              size: packZip.length,
              lfs: { sha256: packSha, size: packZip.length },
            },
          ],
        }),
      );
      return;
    }

    const buf = req.url.includes("role_pack.zip") ? packZip : bigPayload;
    const range = req.headers.range;
    if (range) {
      const m = /bytes=(\d+)-(\d*)/.exec(range);
      const start = Number(m[1]);
      const end = m[2] ? Number(m[2]) : buf.length - 1;
      if (start > 0) rangeHits++;
      const slice = buf.subarray(start, end + 1);
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${buf.length}`,
        "Content-Length": slice.length,
        "Accept-Ranges": "bytes",
      });
      res.end(slice);
      return;
    }
    res.writeHead(200, {
      "Content-Length": buf.length,
      "Accept-Ranges": "bytes",
    });
    res.end(buf);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;

  try {
    // 1. Pre-seed half of .part file to test HTTP Range breakpoint continuation
    const destBin = path.join(tmp, "resumed.bin");
    fs.writeFileSync(destBin + ".part", bigPayload.subarray(0, 100 * 1024));

    await downloadFileResumable({
      url: `http://127.0.0.1:${port}/resumed.bin`,
      destPath: destBin,
      expectedSize: bigPayload.length,
      expectedSha256: bigSha,
    });
    assert.equal(rangeHits, 1);
    assert.equal(fs.existsSync(destBin + ".part"), false);
    assert.deepEqual(fs.readFileSync(destBin), bigPayload);

    // 2. Rejects tampered SHA-256 and cleans up corrupt .part
    const badDest = path.join(tmp, "corrupt.bin");
    await assert.rejects(
      () =>
        downloadFileResumable({
          url: `http://127.0.0.1:${port}/resumed.bin`,
          destPath: badDest,
          expectedSize: bigPayload.length,
          expectedSha256: "0".repeat(64),
        }),
      /SHA-256/,
    );
    assert.equal(fs.existsSync(badDest), false);
    assert.equal(fs.existsSync(badDest + ".part"), false);

    // 3. inspectManifest filters out README.md & train.py, and DownloadManager unpacks .zip safely
    const manifest = await inspectManifest("test/rolepack", {
      hfBaseUrl: `http://127.0.0.1:${port}`,
      allowLoopbackHttp: true,
      targetDir: tmp,
    });
    assert.equal(manifest.files.length, 1);
    assert.equal(manifest.files[0].relPath, "role_pack.zip");
    assert.ok(manifest.disk.freeBytes > 0);

    let completedFiles = [];
    let finishedPromiseResolve;
    const finishedPromise = new Promise((r) => (finishedPromiseResolve = r));

    const mgr = createDownloadManager({
      onUpdate(jobs) {
        if (jobs[0]?.status === "completed") finishedPromiseResolve(jobs[0]);
      },
      async onComplete(_job, files) {
        completedFiles = files;
        return { weights: [{ name: "role_v5turbo.pth" }] };
      },
    });

    mgr.enqueueJob({
      title: manifest.title,
      targetDir: tmp,
      subfolderName: "rolepack_out",
      files: manifest.files,
      autoUnpack: true,
    });

    const doneJob = await finishedPromise;
    assert.equal(doneJob.status, "completed");
    assert.ok(completedFiles.some((f) => f.endsWith("role_v5turbo.pth")));
    assert.ok(completedFiles.some((f) => f.endsWith("【平静】你好，很高兴见到你.wav")));
    assert.equal(
      completedFiles.some((f) => f.endsWith("malicious.py")),
      false,
    );

    // 4. Verify SQLite downloaded_files registry tracks only Studio-downloaded files
    const store = openStorage(path.join(tmp, "studio.db"));
    store.recordDownloadedFiles(completedFiles, doneJob.id);
    const weightPath = completedFiles.find((f) => f.endsWith("role_v5turbo.pth"));
    assert.equal(store.isDownloadedFile(weightPath), true);
    assert.equal(store.isDownloadedFile(path.join(tmp, "unrelated_user_file.pth")), false);
    store.removeDownloadedFile(weightPath);
    assert.equal(store.isDownloadedFile(weightPath), false);
    store.close();
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
