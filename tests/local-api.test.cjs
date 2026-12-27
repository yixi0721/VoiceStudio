const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { createLocalApiController } = require("../src/local-api.cjs");

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on("error", reject);
  });
}

test("local loopback API enforces Bearer token, resolves voice:emotion, and cleans temp audio", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vs-api-"));
  const outDir = path.join(tmpDir, "Outputs");
  fs.mkdirSync(outDir, { recursive: true });

  const token = "secret_local_studio_token_1234567890";
  let lastJob = null;
  let generatedFile = "";

  const api = createLocalApiController({
    dataDir: tmpDir,
    getToken: () => token,
    getServiceState: () => ({ online: true, backendType: "gradio", fast: true }),
    getState: () => ({
      tts: { version: "v5turbo", voice: "v1", speed: 1.0, pauseMode: "natural" },
      voices: [
        {
          id: "v1",
          name: "旁白",
          lang: "中文",
          path: path.join(tmpDir, "ref.wav"),
          text: "参考",
          emotions: [{ id: "e1", label: "开心", path: path.join(tmpDir, "happy.wav"), text: "开心" }],
        },
      ],
      lexicon: [{ id: "l1", from: "银行", to: "银航", enabled: true }],
      lexiconOpt: { enabled: true },
    }),
    synthesize: async (job) => {
      lastJob = job;
      generatedFile = path.join(outDir, "api-temp.wav");
      fs.writeFileSync(generatedFile, Buffer.from("RIFF_FAKE_WAV_DATA_PAYLOAD_1234567890"));
      return { path: generatedFile, duration: 1.42 };
    },
    transcode: async () => [],
  });

  const port = await getFreePort();
  await api.start(port);
  try {
    // 1. Rejects unauthenticated request
    const unauth = await fetch(`http://127.0.0.1:${port}/v1/voices`);
    assert.equal(unauth.status, 401);

    // 2. Rejects wrong token
    const badAuth = await fetch(`http://127.0.0.1:${port}/v1/voices`, {
      headers: { Authorization: "Bearer wrong_token_value_1234567890" },
    });
    assert.equal(badAuth.status, 401);

    // 3. Lists voices with emotions when authenticated
    const voicesRes = await fetch(`http://127.0.0.1:${port}/v1/voices`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(voicesRes.status, 200);
    const voicesJson = await voicesRes.json();
    assert.equal(voicesJson.data[0].name, "旁白");
    assert.deepEqual(voicesJson.data[0].emotions, ["开心"]);

    // 4. OpenAI-compatible POST /v1/audio/speech resolves "旁白:开心" and lexicon
    const speechRes = await fetch(`http://127.0.0.1:${port}/v1/audio/speech`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "v5turbo",
        input: "今天去银行【停顿0.4秒】办业务。",
        voice: "旁白:开心",
        speed: 1.1,
        response_format: "wav",
      }),
    });
    assert.equal(speechRes.status, 200);
    assert.equal(speechRes.headers.get("content-type"), "audio/wav");
    const buf = Buffer.from(await speechRes.arrayBuffer());
    assert.ok(buf.toString("utf8").includes("RIFF_FAKE_WAV"));
    assert.equal(lastJob.voice.id, "v1");
    assert.equal(lastJob.emotion, "开心");
    assert.equal(lastJob.speed, 1.1);
    assert.equal(lastJob.lexiconRules.length, 1);
    // Ephemeral API output file is cleaned up automatically
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(fs.existsSync(generatedFile), false);
  } finally {
    await api.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
