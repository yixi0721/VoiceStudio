const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const MAX_BODY_BYTES = 65536;
const MIME_BY_FMT = {
  wav: "audio/wav",
  mp3: "audio/mpeg",
  flac: "audio/flac",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
};

function constantTimeBearerMatch(authHeader, expectedToken) {
  if (
    typeof authHeader !== "string" ||
    typeof expectedToken !== "string" ||
    expectedToken.length < 16
  ) {
    return false;
  }
  const m = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
  if (!m) return false;
  const actualBuf = Buffer.from(m[1], "utf8");
  const expectedBuf = Buffer.from(expectedToken, "utf8");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function isLoopbackAddress(addr) {
  return addr === "127.0.0.1" || addr === "::ffff:127.0.0.1";
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(Error("请求体超过 64 KB 限制"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw.trim() ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(Error("无效的 JSON 请求体"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(body);
}

function createLocalApiController(deps) {
  let server = null;
  let boundPort = 0;

  function resolveVoiceAndEmotion(voiceParam, state) {
    const voices = state.voices || [];
    if (!voices.length) return { voice: null, emotion: "" };
    const raw = String(voiceParam || "").trim();
    if (!raw) {
      const def =
        voices.find((v) => v.id === state.tts?.voice) || voices[0];
      return { voice: def, emotion: state.tts?.emotion || "" };
    }
    const colonIdx = raw.indexOf(":");
    const namePart = (colonIdx >= 0 ? raw.slice(0, colonIdx) : raw).trim();
    const emoPart = colonIdx >= 0 ? raw.slice(colonIdx + 1).trim() : "";
    const found =
      voices.find((v) => v.id === namePart) ||
      voices.find(
        (v) => String(v.name || "").trim().toLowerCase() === namePart.toLowerCase(),
      ) ||
      voices.find((v) => v.id === state.tts?.voice) ||
      voices[0];
    return { voice: found, emotion: emoPart };
  }

  async function handleRequest(req, res) {
    if (!isLoopbackAddress(req.socket?.remoteAddress)) {
      res.destroy();
      return;
    }
    const token = deps.getToken();
    if (!constantTimeBearerMatch(req.headers.authorization, token)) {
      return sendJson(res, 401, {
        error: {
          message: "Unauthorized: valid local Bearer token required",
          type: "auth_error",
        },
      });
    }

    const parsedUrl = new URL(req.url || "/", "http://127.0.0.1");
    const pathname = parsedUrl.pathname;

    if (req.method === "GET" && pathname === "/v1/health") {
      const st = deps.getServiceState();
      return sendJson(res, 200, {
        status: "ok",
        online: !!st.online,
        backendType: st.backendType || "gradio",
        fast: !!st.fast,
        port: boundPort,
      });
    }

    if (req.method === "GET" && pathname === "/v1/voices") {
      const s = deps.getState();
      const voices = (s.voices || []).map((v) => ({
        id: v.id,
        name: v.name,
        lang: v.lang || "中文",
        category: v.category || "",
        emotions: (v.emotions || []).map((e) => e.label),
      }));
      return sendJson(res, 200, { object: "list", data: voices });
    }

    if (req.method === "GET" && pathname === "/v1/models") {
      const models = [
        "v5turbo",
        "v5dev",
        "v4",
        "v3",
        "v2ProPlus",
        "v2Pro",
        "v2",
        "v1",
        "tts-1",
        "tts-1-hd",
      ].map((id) => ({
        id,
        object: "model",
        owned_by: "voicestudio-local",
      }));
      return sendJson(res, 200, { object: "list", data: models });
    }

    if (req.method === "POST" && pathname === "/v1/audio/speech") {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        return sendJson(res, err.status || 400, {
          error: { message: err.message, type: "invalid_request_error" },
        });
      }
      const input = String(body.input ?? body.text ?? "").trim();
      if (!input) {
        return sendJson(res, 400, {
          error: { message: "input text is required", type: "invalid_request_error" },
        });
      }
      const fmt = String(body.response_format || "wav").toLowerCase();
      if (!MIME_BY_FMT[fmt]) {
        return sendJson(res, 400, {
          error: {
            message: "Unsupported response_format (use wav, mp3, flac, ogg, m4a)",
            type: "invalid_request_error",
          },
        });
      }
      const s = deps.getState();
      const { voice, emotion } = resolveVoiceAndEmotion(body.voice, s);
      if (!voice || !voice.path) {
        return sendJson(res, 400, {
          error: {
            message: "No reference voice configured in VoiceStudio",
            type: "invalid_request_error",
          },
        });
      }
      const baseTts = { ...(s.tts || {}) };
      const speed =
        body.speed != null
          ? Math.max(0.6, Math.min(1.65, Number(body.speed) || 1.0))
          : Number(baseTts.speed) || 1.0;
      const requestedModel = String(body.model || "").trim();
      const validVersions = [
        "v5turbo",
        "v5dev",
        "v2ProPlus",
        "v2Pro",
        "v2",
        "v4",
        "v3",
        "v1",
      ];
      const version = validVersions.includes(requestedModel)
        ? requestedModel
        : baseTts.version || "v5turbo";
      const activeLexicon =
        s.lexiconOpt?.enabled !== false
          ? (s.lexicon || []).filter((r) => r?.enabled !== false && r?.from)
          : [];

      const tempOutDir = path.join(deps.dataDir, "Outputs");
      let createdAudioPath = "";
      let transcodedPath = "";
      try {
        const result = await deps.synthesize({
          ...baseTts,
          op: "tts",
          version,
          text: input,
          speed,
          emotion: body.emotion || emotion || "",
          pauseMode: body.pause_mode || baseTts.pauseMode || "natural",
          takes: 1,
          voice,
          lexiconRules: activeLexicon,
          lexiconOpt: s.lexiconOpt || {},
          apiEphemeral: !body.save_history,
          output: tempOutDir,
        });
        createdAudioPath = result?.path || "";
        if (!createdAudioPath || !fs.existsSync(createdAudioPath)) {
          throw Error("语音合成未生成有效文件");
        }
        let finalPath = createdAudioPath;
        if (fmt !== "wav") {
          const conv = await deps.transcode({
            op: "export",
            mode: "导出",
            fmt,
            kbps: 192,
            files: [createdAudioPath],
            output: tempOutDir,
          });
          transcodedPath = conv?.[0]?.path || "";
          if (transcodedPath && fs.existsSync(transcodedPath)) {
            finalPath = transcodedPath;
          }
        }
        const audioBuf = await fs.promises.readFile(finalPath);
        res.writeHead(200, {
          "Content-Type": MIME_BY_FMT[fmt],
          "Content-Length": audioBuf.length,
          "Cache-Control": "no-store",
          "X-VoiceStudio-Duration": String(result.duration || 0),
        });
        res.end(audioBuf);
      } catch (err) {
        return sendJson(res, 500, {
          error: {
            message: String(err?.message || err),
            type: "synthesis_error",
          },
        });
      } finally {
        if (!body.save_history) {
          if (createdAudioPath) fs.promises.unlink(createdAudioPath).catch(() => {});
          if (transcodedPath) fs.promises.unlink(transcodedPath).catch(() => {});
        }
      }
      return;
    }

    return sendJson(res, 404, {
      error: { message: "Endpoint not found", type: "not_found" },
    });
  }

  async function start(portNumber) {
    const targetPort = Math.min(65535, Math.max(1024, Number(portNumber) || 9882));
    if (server && boundPort === targetPort) {
      return { running: true, port: boundPort };
    }
    await stop();
    return new Promise((resolve, reject) => {
      const srv = http.createServer((req, res) => {
        void handleRequest(req, res);
      });
      srv.once("error", (err) => {
        reject(
          Error(
            err.code === "EADDRINUSE"
              ? `本地 API 端口 ${targetPort} 已被占用，请更换端口`
              : "本地 API 启动失败：" + err.message,
          ),
        );
      });
      srv.listen(targetPort, "127.0.0.1", () => {
        const addr = srv.address();
        server = srv;
        boundPort = typeof addr === "object" && addr ? addr.port : targetPort;
        resolve({ running: true, port: boundPort });
      });
    });
  }

  async function stop() {
    const cur = server;
    server = null;
    boundPort = 0;
    if (!cur) return { running: false, port: 0 };
    return new Promise((resolve) => {
      cur.close(() => resolve({ running: false, port: 0 }));
    });
  }

  function status() {
    return {
      running: !!server,
      port: boundPort,
      url: server ? `http://127.0.0.1:${boundPort}/v1` : "",
    };
  }

  return { start, stop, status };
}

module.exports = {
  createLocalApiController,
  constantTimeBearerMatch,
};
