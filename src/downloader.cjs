const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const {
  unpackSafeZip,
  quickClassifyWeight,
  parseReferenceAudioHints,
  ALLOWED_UNPACK_EXTS,
  BLOCKED_EXTS,
} = require("./zip-safe.cjs");

const PRESET_AUDIO_MODELS = [
  {
    id: "faster-whisper-large-v3-turbo",
    toolKey: "large-v3-turbo",
    title: "Faster-Whisper large-v3-turbo",
    repo: "mobiuslabsgmbh/faster-whisper-large-v3-turbo",
    provider: "hf",
    url: "https://huggingface.co/mobiuslabsgmbh/faster-whisper-large-v3-turbo",
    marker: "model.bin",
    supportFiles: [
      "config.json",
      "tokenizer.json",
      "preprocessor_config.json",
      "vocabulary.json",
    ],
    approxSize: "1.62 GB",
    desc: "1.2 自然停顿强制对齐与多语种高精度离线语音识别",
  },
  {
    id: "SenseVoiceSmall",
    toolKey: "SenseVoice",
    title: "SenseVoiceSmall",
    repo: "FunAudioLLM/SenseVoiceSmall",
    provider: "hf",
    url: "https://huggingface.co/FunAudioLLM/SenseVoiceSmall",
    marker: "model.pt",
    supportFiles: [
      "config.yaml",
      "configuration.json",
      "am.mvn",
      "chn_jpn_yue_eng_ko_spectok.bpe.model",
    ],
    approxSize: "0.94 GB",
    desc: "中英日韩粤多语种快速离线识别（创建音色可自动调用）",
  },
  {
    id: "Fun-ASR-Nano-2512",
    toolKey: "Fun-ASR-Nano",
    title: "Fun-ASR-Nano-2512",
    repo: "FunAudioLLM/Fun-ASR-Nano-2512",
    provider: "hf",
    url: "https://huggingface.co/FunAudioLLM/Fun-ASR-Nano-2512",
    marker: "model.pt",
    supportFiles: [
      "config.yaml",
      "configuration.json",
      "Qwen3-0.6B/config.json",
      "Qwen3-0.6B/tokenizer.json",
      "Qwen3-0.6B/tokenizer_config.json",
    ],
    approxSize: "2.15 GB",
    desc: "FunAudioLLM 端侧增强语音识别大模型",
  },
  {
    id: "speech_frcrn_ans_cirm_16k",
    toolKey: "FRCRN",
    title: "FRCRN 16kHz 语音降噪",
    repo: "damo/speech_frcrn_ans_cirm_16k",
    provider: "modelscope",
    url: "https://modelscope.cn/models/damo/speech_frcrn_ans_cirm_16k",
    marker: "pytorch_model.bin",
    supportFiles: ["configuration.json"],
    approxSize: "0.05 GB",
    desc: "ModelScope 离线神经网络人声降噪模型",
  },
];

const CLOUD_DRIVE_PATTERNS = [
  /pan\.baidu\.com/i,
  /pan\.quark\.cn/i,
  /aliyundrive\.com/i,
  /alipan\.com/i,
  /123pan\.com/i,
  /lanzou[a-z0-9]*\.com/i,
  /share\.weiyun\.com/i,
  /drive\.google\.com/i,
  /mega\.nz/i,
];

const ALLOWED_DOWNLOAD_EXTS = new Set([
  ...ALLOWED_UNPACK_EXTS,
  "zip",
  "mvn",
  "bpe",
  "spm",
  "merges",
]);

function isPrivateOrBlockedHost(hostname, allowLoopback = false) {
  const h = String(hostname || "").toLowerCase();
  if (!h) return true;
  if (h === "127.0.0.1" || h === "localhost" || h === "::1") {
    return !allowLoopback;
  }
  if (
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^169\.254\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    /^0\./.test(h)
  ) {
    return true;
  }
  return false;
}

function normalizeHfBase(opts = {}) {
  if (opts.hfBaseUrl) {
    return String(opts.hfBaseUrl).replace(/\/+$/, "");
  }
  if (opts.hfMirror) {
    const custom = String(opts.hfMirrorUrl || "").trim();
    if (custom && /^https:\/\//i.test(custom)) {
      return custom.replace(/\/+$/, "");
    }
    return "https://hf-mirror.com";
  }
  return "https://huggingface.co";
}

function parseModelSource(rawInput, opts = {}) {
  const input = String(rawInput || "").trim();
  if (!input) throw Error("请输入模型链接或仓库名（如 owner/repo）");

  for (const re of CLOUD_DRIVE_PATTERNS) {
    if (re.test(input)) {
      throw Error(
        "该链接属于需登录或提取码的网盘分享，无法免登录直接读取。请先用浏览器或网盘下载到本地，再拖入「模型管理」导入。",
      );
    }
  }

  // Shorthand repo ID: owner/repo
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(input)) {
    const [owner, repo] = input.split("/");
    const isModelScopeDefault = /^(damo|iic)$/i.test(owner);
    return {
      provider: isModelScopeDefault ? "modelscope" : "hf",
      owner,
      repo,
      revision: "main",
      subpath: "",
      singleFile: "",
    };
  }

  let parsed;
  try {
    parsed = new URL(input);
  } catch {
    throw Error("链接格式无效，请输入有效的 HTTPS 模型链接或 owner/repo");
  }

  const allowLoopback = !!opts.allowLoopbackHttp;
  if (parsed.protocol !== "https:") {
    if (!(allowLoopback && parsed.protocol === "http:" && parsed.hostname === "127.0.0.1")) {
      throw Error("出于安全保护，仅支持 HTTPS 模型下载链接");
    }
  }
  if (isPrivateOrBlockedHost(parsed.hostname, allowLoopback)) {
    throw Error("目标地址受限（不允许访问局域网或内网私有地址）");
  }

  const host = parsed.hostname.toLowerCase();
  const segs = parsed.pathname
    .split("/")
    .filter(Boolean)
    .map((s) => decodeURIComponent(s));

  // 1. Hugging Face & HF Mirrors
  const customMirrorHost = (() => {
    try {
      return opts.hfMirrorUrl ? new URL(opts.hfMirrorUrl).hostname.toLowerCase() : "";
    } catch {
      return "";
    }
  })();
  if (
    host === "huggingface.co" ||
    host === "www.huggingface.co" ||
    host === "hf-mirror.com" ||
    (customMirrorHost && host === customMirrorHost)
  ) {
    if (segs[0] === "datasets" || segs[0] === "spaces") {
      throw Error("请输入 Hugging Face 模型仓库链接（非 datasets/spaces）");
    }
    if (segs.length < 2) throw Error("Hugging Face 链接缺少仓库名称");
    const [owner, repo, mode, rev, ...rest] = segs;
    if (mode === "blob" || mode === "resolve") {
      if (!rev || !rest.length) throw Error("Hugging Face 文件链接不完整");
      return {
        provider: "hf",
        owner,
        repo,
        revision: rev,
        subpath: "",
        singleFile: rest.join("/"),
        explicitOrigin: `${parsed.protocol}//${parsed.host}`,
      };
    }
    if (mode === "tree") {
      return {
        provider: "hf",
        owner,
        repo,
        revision: rev || "main",
        subpath: rest.join("/"),
        singleFile: "",
        explicitOrigin: `${parsed.protocol}//${parsed.host}`,
      };
    }
    return {
      provider: "hf",
      owner,
      repo,
      revision: "main",
      subpath: "",
      singleFile: "",
      explicitOrigin: `${parsed.protocol}//${parsed.host}`,
    };
  }

  // 2. ModelScope
  if (host === "modelscope.cn" || host === "www.modelscope.cn") {
    // API direct file link: /api/v1/models/<owner>/<repo>/repo?Revision=...&FilePath=...
    if (segs[0] === "api" && segs[1] === "v1" && segs[2] === "models" && segs.length >= 5) {
      const owner = segs[3];
      const repo = segs[4];
      const rev = parsed.searchParams.get("Revision") || "master";
      const filePath = parsed.searchParams.get("FilePath") || "";
      return {
        provider: "modelscope",
        owner,
        repo,
        revision: rev,
        subpath: "",
        singleFile: filePath,
      };
    }
    const offset = segs[0] === "models" ? 1 : 0;
    if (segs.length < offset + 2) throw Error("魔搭 ModelScope 链接缺少模型名称");
    const owner = segs[offset];
    const repo = segs[offset + 1];
    const mode = segs[offset + 2] || "";
    if (mode === "resolve" && segs.length >= offset + 5) {
      return {
        provider: "modelscope",
        owner,
        repo,
        revision: segs[offset + 3] || "master",
        subpath: "",
        singleFile: segs.slice(offset + 4).join("/"),
      };
    }
    if (mode === "file" && segs[offset + 3] === "view" && segs.length >= offset + 6) {
      return {
        provider: "modelscope",
        owner,
        repo,
        revision: segs[offset + 4] || "master",
        subpath: "",
        singleFile: segs.slice(offset + 5).join("/"),
      };
    }
    return {
      provider: "modelscope",
      owner,
      repo,
      revision: "master",
      subpath: "",
      singleFile: "",
    };
  }

  // 3. GitHub Releases page (not direct asset download)
  if (
    (host === "github.com" || host === "www.github.com") &&
    segs.length >= 3 &&
    segs[2] === "releases" &&
    segs[3] !== "download"
  ) {
    return {
      provider: "github-release",
      owner: segs[0],
      repo: segs[1],
      tag: segs[3] === "tag" && segs[4] ? segs[4] : "",
    };
  }

  // 4. Direct HTTPS file link (including github.com/.../releases/download/...)
  const baseName = segs[segs.length - 1] || "model.bin";
  return {
    provider: "direct",
    url: parsed.toString(),
    suggestedFileName: sanitizeSingleFileName(baseName),
  };
}

function sanitizeSingleFileName(name) {
  const cleaned = String(name || "download.bin")
    .split(/[?#]/)[0]
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, "_")
    .replace(/^\.+/, "")
    .trim();
  return cleaned || "download.bin";
}

function sanitizeRepoRelativePath(relPath) {
  const norm = String(relPath || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "");
  if (!norm || norm.includes("\0") || norm.endsWith("/")) return null;
  const parts = norm.split("/").filter(Boolean);
  if (!parts.length) return null;
  for (const p of parts) {
    if (p === "." || p === ".." || p.startsWith(".") || p.includes(":")) {
      return null;
    }
  }
  const safeParts = parts.map((seg) =>
    seg.replace(/[<>:"|?*\x00-\x1f]/g, "_").trim(),
  );
  if (safeParts.some((s) => !s)) return null;
  return safeParts.join("/");
}

function shouldIncludeRepoFile(relPath) {
  const safe = sanitizeRepoRelativePath(relPath);
  if (!safe) return false;
  const lower = safe.toLowerCase();
  const base = path.posix.basename(lower);
  if (
    lower.startsWith("image") ||
    lower.startsWith("example") ||
    lower.startsWith("description") ||
    lower.startsWith("demo") ||
    lower.startsWith("requirements") ||
    lower.startsWith("asset") ||
    lower.startsWith("fig") ||
    base === "readme.md" ||
    base === "license" ||
    base === "license.txt" ||
    base.endsWith(".md")
  ) {
    return false;
  }
  const ext = path.posix.extname(base).slice(1);
  if (!ext) {
    // Allow standard extensionless tokenizer/vocab files if small, otherwise skip
    return /^(vocab|merges|tokenizer)$/i.test(base);
  }
  if (BLOCKED_EXTS.has(ext)) return false;
  return ALLOWED_DOWNLOAD_EXTS.has(ext);
}

function applySmartSelection(files, isAudioToolPreset = false) {
  if (isAudioToolPreset) {
    for (const f of files) f.selected = true;
    return files;
  }
  const pths = files.filter((f) => f.relPath.toLowerCase().endsWith(".pth"));
  const ckpts = files.filter((f) => f.relPath.toLowerCase().endsWith(".ckpt"));

  // If a repo contains many training epoch checkpoints, pre-select the highest epoch / final weight
  const pickBestWeights = (list) => {
    if (list.length <= 2) return new Set(list.map((x) => x.relPath));
    const scored = [...list].sort((a, b) => {
      const epA = Number((a.relPath.match(/_e(\d+)/i) || [])[1] || 0);
      const epB = Number((b.relPath.match(/_e(\d+)/i) || [])[1] || 0);
      if (epA !== epB) return epB - epA;
      return a.relPath.localeCompare(b.relPath);
    });
    return new Set([scored[0].relPath]);
  };

  const chosenPths = pickBestWeights(pths);
  const chosenCkpts = pickBestWeights(ckpts);

  for (const f of files) {
    const ext = path.posix.extname(f.relPath).toLowerCase().slice(1);
    if (ext === "pth") {
      f.selected = chosenPths.has(f.relPath);
    } else if (ext === "ckpt") {
      f.selected = chosenCkpts.has(f.relPath);
    } else if (["png", "jpg", "jpeg", "webp"].includes(ext)) {
      f.selected = files.length <= 8;
    } else {
      f.selected = true;
    }
  }
  return files;
}

async function fetchJsonWithNetOpts(url, opts = {}) {
  const headers = {
    Accept: "application/json",
    "User-Agent": "VoiceStudio-Downloader/1.4",
  };
  if (opts.token) {
    headers.Authorization = `Bearer ${String(opts.token).trim()}`;
  }
  if (opts.proxy) {
    return curlFetchJson(url, headers, opts.proxy);
  }
  const resp = await fetch(url, {
    method: "GET",
    headers,
    signal: AbortSignal.timeout(18000),
  });
  if (resp.status === 401 || resp.status === 403) {
    throw Error("仓库需要访问权限（401/403），请在「网络与访问令牌」中填写有效的 Access Token");
  }
  if (resp.status === 404) {
    throw Error("未找到对应的模型仓库或版本（404），请检查链接是否正确");
  }
  if (!resp.ok) {
    throw Error(`读取远程模型清单失败 (HTTP ${resp.status})`);
  }
  return resp.json();
}

function curlFetchJson(url, headers, proxy) {
  return new Promise((resolve, reject) => {
    const args = [
      "-fsSL",
      "--connect-timeout",
      "15",
      "--max-time",
      "30",
      "--proxy",
      String(proxy).trim(),
    ];
    for (const [k, v] of Object.entries(headers)) {
      args.push("-H", `${k}: ${v}`);
    }
    args.push(url);
    const proc = spawn("curl.exe", args, { windowsHide: true });
    const chunks = [];
    const errChunks = [];
    proc.stdout.on("data", (c) => chunks.push(c));
    proc.stderr.on("data", (c) => errChunks.push(c));
    proc.on("error", (e) => reject(Error("调用系统 curl.exe 失败：" + e.message)));
    proc.on("close", (code) => {
      if (code !== 0) {
        const detail = Buffer.concat(errChunks).toString("utf8").trim().slice(0, 140);
        reject(Error(`通过代理读取清单失败 (curl ${code}) ${detail}`));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Error("远程服务返回的清单不是有效 JSON"));
      }
    });
  });
}

async function probeDirectUrl(url, suggestedName, opts = {}) {
  const headers = {
    "User-Agent": "VoiceStudio-Downloader/1.4",
    Range: "bytes=0-0",
  };
  if (opts.token) {
    headers.Authorization = `Bearer ${String(opts.token).trim()}`;
  }
  let size = 0;
  let fileName = suggestedName;
  if (!opts.proxy) {
    const resp = await fetch(url, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(15000),
    });
    if (resp.status === 401 || resp.status === 403) {
      throw Error("直链访问被拒绝（401/403），请检查链接是否需要令牌或已过期");
    }
    if (!resp.ok && resp.status !== 206) {
      throw Error(`直链探测失败 (HTTP ${resp.status})`);
    }
    const contentRange = resp.headers.get("content-range") || "";
    const rangeTotal = /\/(\d+)$/.exec(contentRange);
    if (rangeTotal) {
      size = Number(rangeTotal[1]) || 0;
    } else {
      size = Number(resp.headers.get("content-length")) || 0;
    }
    const disp = resp.headers.get("content-disposition") || "";
    const utf8Name = /filename\*=UTF-8''([^;\r\n]+)/i.exec(disp);
    const plainName = /filename="?([^";\r\n]+)"?/i.exec(disp);
    if (utf8Name) {
      fileName = sanitizeSingleFileName(decodeURIComponent(utf8Name[1]));
    } else if (plainName) {
      fileName = sanitizeSingleFileName(plainName[1]);
    }
    try {
      await resp.body?.cancel();
    } catch {}
  }
  const ext = path.extname(fileName).toLowerCase().slice(1);
  if (BLOCKED_EXTS.has(ext) || (ext && !ALLOWED_DOWNLOAD_EXTS.has(ext))) {
    throw Error(`不支持下载 .${ext || "未知"} 类型的文件`);
  }
  return {
    relPath: fileName,
    size,
    sha256: "",
    url,
    selected: true,
  };
}

function getDiskSpace(targetDir) {
  let probePath = path.resolve(targetDir);
  while (!fs.existsSync(probePath)) {
    const parent = path.dirname(probePath);
    if (parent === probePath) break;
    probePath = parent;
  }
  try {
    const st = fs.statfsSync(probePath);
    const freeBytes = Number(st.bavail) * Number(st.bsize);
    const totalBytes = Number(st.blocks) * Number(st.bsize);
    return { freeBytes, totalBytes, drive: path.parse(probePath).root };
  } catch {
    return { freeBytes: 0, totalBytes: 0, drive: "" };
  }
}

async function inspectManifest(rawInput, opts = {}) {
  const preset = PRESET_AUDIO_MODELS.find(
    (p) => p.id === rawInput || p.repo === rawInput || p.url === rawInput,
  );
  const src = parseModelSource(preset ? preset.url : rawInput, opts);
  let title = "";
  let repoId = "";
  let subfolderName = "";
  let files = [];

  if (src.provider === "hf") {
    const hfBase =
      opts.hfMirror || !src.explicitOrigin || src.explicitOrigin === "https://huggingface.co"
        ? normalizeHfBase(opts)
        : src.explicitOrigin;
    repoId = `${src.owner}/${src.repo}`;
    title = preset ? preset.title : src.repo;
    subfolderName = preset ? preset.id : sanitizeSingleFileName(src.repo);
    const revPath =
      src.revision && src.revision !== "main"
        ? `/revision/${encodeURIComponent(src.revision)}`
        : "";
    const apiUrl = `${hfBase}/api/models/${src.owner}/${src.repo}${revPath}?blobs=true`;
    const meta = await fetchJsonWithNetOpts(apiUrl, opts);
    const commitSha = meta.sha || src.revision || "main";
    const siblings = Array.isArray(meta.siblings) ? meta.siblings : [];
    for (const item of siblings) {
      const rname = item.rfilename || "";
      if (src.singleFile && rname !== src.singleFile) continue;
      if (src.subpath && !rname.startsWith(src.subpath.replace(/\/+$/, "") + "/")) {
        continue;
      }
      if (!shouldIncludeRepoFile(rname)) continue;
      const safeRel = sanitizeRepoRelativePath(rname);
      const encodedPath = safeRel
        .split("/")
        .map((seg) => encodeURIComponent(seg))
        .join("/");
      files.push({
        relPath: safeRel,
        size: Number(item.size ?? item.lfs?.size ?? 0),
        sha256: String(item.lfs?.sha256 || "").toLowerCase(),
        url: `${hfBase}/${src.owner}/${src.repo}/resolve/${encodeURIComponent(commitSha)}/${encodedPath}`,
        selected: true,
      });
    }
  } else if (src.provider === "modelscope") {
    const msBase = opts.msBaseUrl
      ? String(opts.msBaseUrl).replace(/\/+$/, "")
      : "https://www.modelscope.cn";
    repoId = `${src.owner}/${src.repo}`;
    title = preset ? preset.title : src.repo;
    subfolderName = preset ? preset.id : sanitizeSingleFileName(src.repo);
    const rev = src.revision || "master";
    const apiUrl = `${msBase}/api/v1/models/${src.owner}/${src.repo}/repo/files?Revision=${encodeURIComponent(rev)}&Recursive=true`;
    const meta = await fetchJsonWithNetOpts(apiUrl, opts);
    const entries = meta?.Data?.Files || [];
    for (const item of entries) {
      if (item.Type === "tree") continue;
      const rname = item.Path || "";
      if (src.singleFile && rname !== src.singleFile) continue;
      if (!shouldIncludeRepoFile(rname)) continue;
      const safeRel = sanitizeRepoRelativePath(rname);
      files.push({
        relPath: safeRel,
        size: Number(item.Size || 0),
        sha256: String(item.Sha256 || "").toLowerCase(),
        url: `${msBase}/api/v1/models/${src.owner}/${src.repo}/repo?Revision=${encodeURIComponent(rev)}&FilePath=${encodeURIComponent(rname)}`,
        selected: true,
      });
    }
  } else if (src.provider === "github-release") {
    repoId = `${src.owner}/${src.repo}`;
    const ghBase = opts.ghApiBase || "https://api.github.com";
    const endpoint = src.tag
      ? `${ghBase}/repos/${src.owner}/${src.repo}/releases/tags/${encodeURIComponent(src.tag)}`
      : `${ghBase}/repos/${src.owner}/${src.repo}/releases/latest`;
    const rel = await fetchJsonWithNetOpts(endpoint, opts);
    title = `${src.repo} (${rel.tag_name || "release"})`;
    subfolderName = sanitizeSingleFileName(`${src.repo}-${rel.tag_name || "release"}`);
    for (const asset of rel.assets || []) {
      if (!shouldIncludeRepoFile(asset.name)) continue;
      files.push({
        relPath: sanitizeSingleFileName(asset.name),
        size: Number(asset.size || 0),
        sha256:
          typeof asset.digest === "string" && asset.digest.startsWith("sha256:")
            ? asset.digest.slice(7).toLowerCase()
            : "",
        url: asset.browser_download_url,
        selected: true,
      });
    }
  } else if (src.provider === "direct") {
    const item = await probeDirectUrl(src.url, src.suggestedFileName, opts);
    title = item.relPath;
    repoId = src.url;
    subfolderName = item.relPath.toLowerCase().endsWith(".zip")
      ? sanitizeSingleFileName(path.basename(item.relPath, ".zip"))
      : "";
    files = [item];
  }

  if (!files.length) {
    throw Error("该链接中未检出可下载的模型权重、压缩包或参考音频");
  }

  applySmartSelection(files, !!preset);

  const selectedBytes = files
    .filter((f) => f.selected)
    .reduce((acc, f) => acc + (f.size || 0), 0);
  const disk = opts.targetDir ? getDiskSpace(opts.targetDir) : null;

  return {
    provider: src.provider,
    presetId: preset?.id || "",
    toolKey: preset?.toolKey || "",
    title,
    repoId,
    subfolderName,
    files,
    selectedBytes,
    disk,
  };
}

function computeFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(hash.digest("hex").toLowerCase()));
  });
}

async function downloadFileResumable({
  url,
  destPath,
  expectedSize,
  expectedSha256,
  token,
  proxy,
  signal,
  onProgress,
}) {
  signal?.throwIfAborted();
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const partPath = destPath + ".part";

  // If destination already exists and matches size & hash, skip re-downloading!
  if (fs.existsSync(destPath)) {
    const st = fs.statSync(destPath);
    if (!expectedSize || st.size === expectedSize) {
      if (!expectedSha256 || (await computeFileSha256(destPath)) === expectedSha256) {
        onProgress?.(st.size, st.size || expectedSize);
        return destPath;
      }
    }
  }

  let offset = fs.existsSync(partPath) ? fs.statSync(partPath).size : 0;
  if (expectedSize > 0 && offset > expectedSize) {
    fs.unlinkSync(partPath);
    offset = 0;
  }

  if (proxy && !(expectedSize > 0 && offset === expectedSize)) {
    await downloadViaCurl({
      url,
      partPath,
      offset,
      expectedSize,
      token,
      proxy,
      signal,
      onProgress,
    });
  } else if (!(expectedSize > 0 && offset === expectedSize)) {
    const headers = {
      "User-Agent": "VoiceStudio-Downloader/1.4",
    };
    if (token) headers.Authorization = `Bearer ${String(token).trim()}`;
    if (offset > 0) headers.Range = `bytes=${offset}-`;

    const resp = await fetch(url, { method: "GET", headers, signal });
    if (resp.status === 416) {
      // Requested range not satisfiable => reset .part and retry once from 0
      fs.unlinkSync(partPath);
      return downloadFileResumable({
        url,
        destPath,
        expectedSize,
        expectedSha256,
        token,
        proxy,
        signal,
        onProgress,
      });
    }
    if (!resp.ok && resp.status !== 206) {
      throw Error(`下载失败 (HTTP ${resp.status})`);
    }
    const appending = offset > 0 && resp.status === 206;
    if (!appending) offset = 0;

    const total =
      expectedSize ||
      (appending
        ? offset + (Number(resp.headers.get("content-length")) || 0)
        : Number(resp.headers.get("content-length")) || 0);

    const out = fs.createWriteStream(partPath, { flags: appending ? "a" : "w" });
    let received = offset;
    try {
      for await (const chunk of resp.body) {
        if (signal?.aborted) {
          throw Object.assign(Error("已暂停"), { name: "AbortError" });
        }
        if (!out.write(chunk)) {
          await new Promise((r) => out.once("drain", r));
        }
        received += chunk.length;
        onProgress?.(received, total);
      }
    } finally {
      await new Promise((resolve) => {
        out.once("close", resolve);
        out.end();
      });
    }
  }

  signal?.throwIfAborted();
  const finalStat = fs.statSync(partPath);
  if (expectedSize > 0 && finalStat.size !== expectedSize) {
    throw Error(
      `文件大小校验不一致（期望 ${expectedSize} 字节，实际 ${finalStat.size} 字节）`,
    );
  }
  if (expectedSha256) {
    const actualSha = await computeFileSha256(partPath);
    signal?.throwIfAborted();
    if (actualSha !== expectedSha256.toLowerCase()) {
      try {
        fs.unlinkSync(partPath);
      } catch {}
      throw Error(`SHA-256 完整性校验未通过（${path.basename(destPath)}）`);
    }
  }

  fs.renameSync(partPath, destPath);
  return destPath;
}

function downloadViaCurl({
  url,
  partPath,
  offset,
  expectedSize,
  token,
  proxy,
  signal,
  onProgress,
}) {
  return new Promise((resolve, reject) => {
    const args = [
      "-fSL",
      "--connect-timeout",
      "15",
      "--speed-limit",
      "32768",
      "--speed-time",
      "25",
      "--proxy",
      String(proxy).trim(),
    ];
    if (offset > 0) args.push("-C", "-");
    if (token) args.push("-H", `Authorization: Bearer ${String(token).trim()}`);
    args.push("-o", partPath, url);

    const proc = spawn("curl.exe", args, { windowsHide: true });
    const timer = setInterval(() => {
      try {
        if (fs.existsSync(partPath)) {
          onProgress?.(fs.statSync(partPath).size, expectedSize);
        }
      } catch {}
    }, 300);

    const onAbort = () => {
      clearInterval(timer);
      proc.kill();
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    proc.on("error", (err) => {
      clearInterval(timer);
      signal?.removeEventListener("abort", onAbort);
      reject(Error("启动 curl.exe 失败：" + err.message));
    });
    proc.on("close", (code) => {
      clearInterval(timer);
      signal?.removeEventListener("abort", onAbort);
      if (signal?.aborted) {
        reject(Object.assign(Error("已暂停"), { name: "AbortError" }));
        return;
      }
      if (code !== 0) {
        reject(Error(`代理下载中断 (curl ${code})，可点击继续断点续传`));
        return;
      }
      try {
        if (fs.existsSync(partPath)) {
          onProgress?.(fs.statSync(partPath).size, expectedSize);
        }
      } catch {}
      resolve();
    });
  });
}

function createDownloadManager({ onUpdate, onComplete }) {
  const jobs = new Map();
  const controllers = new Map();
  let runnerActive = false;

  function publicJob(job) {
    const { token, proxy, ...clean } = job;
    return clean;
  }

  function listJobs() {
    return Array.from(jobs.values()).map(publicJob);
  }

  function notify() {
    onUpdate?.(listJobs());
  }

  function checkSpaceBeforeStart(targetDir, requiredBytes, hasZip) {
    const disk = getDiskSpace(targetDir);
    const needed = Math.round(requiredBytes * (hasZip ? 2.05 : 1.05)) + 64 * 1024 * 1024;
    if (disk.freeBytes > 0 && requiredBytes > 0 && disk.freeBytes < needed) {
      const needGb = (needed / 1073741824).toFixed(2);
      const freeGb = (disk.freeBytes / 1073741824).toFixed(2);
      throw Error(
        `目标磁盘 (${disk.drive || targetDir}) 剩余空间不足（需预留 ${needGb} GB，当前仅剩 ${freeGb} GB），请更换下载盘符`,
      );
    }
  }

  function enqueueJob({
    title,
    targetDir,
    subfolderName,
    files,
    presetId = "",
    toolKey = "",
    autoUnpack = true,
    token = "",
    proxy = "",
  }) {
    const chosen = (files || []).filter((f) => f && f.selected !== false && f.url);
    if (!chosen.length) throw Error("请至少勾选一个要下载的文件");

    const baseRoot = path.resolve(targetDir);
    const finalRoot = subfolderName
      ? path.resolve(baseRoot, sanitizeSingleFileName(subfolderName))
      : baseRoot;
    const totalBytes = chosen.reduce((acc, f) => acc + (Number(f.size) || 0), 0);
    const hasZip = chosen.some((f) => f.relPath.toLowerCase().endsWith(".zip"));

    checkSpaceBeforeStart(finalRoot, totalBytes, hasZip);
    fs.mkdirSync(finalRoot, { recursive: true });

    const id = crypto.randomUUID();
    const job = {
      id,
      title: title || subfolderName || "模型下载",
      targetDir: finalRoot,
      presetId,
      toolKey,
      autoUnpack: autoUnpack !== false,
      token,
      proxy,
      status: "queued", // queued | downloading | paused | completed | error | cancelled
      error: "",
      totalBytes,
      downloadedBytes: 0,
      speedBps: 0,
      currentFile: "",
      createdAt: Date.now(),
      files: chosen.map((f) => {
        const cleanRel = sanitizeRepoRelativePath(f.relPath) || sanitizeSingleFileName(f.relPath);
        return {
          relPath: cleanRel,
          destPath: path.resolve(finalRoot, cleanRel),
          size: Number(f.size) || 0,
          doneBytes: 0,
          sha256: String(f.sha256 || "").toLowerCase(),
          url: f.url,
          done: false,
        };
      }),
      summary: null,
    };

    // Security boundary check: every file must stay within finalRoot
    for (const f of job.files) {
      const rel = path.relative(finalRoot, f.destPath);
      if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
        throw Error("无效的文件保存路径");
      }
    }

    jobs.set(id, job);
    notify();
    void pump();
    return publicJob(job);
  }

  async function pump() {
    if (runnerActive) return;
    runnerActive = true;
    try {
      while (true) {
        const nextJob = Array.from(jobs.values()).find((j) => j.status === "queued");
        if (!nextJob) break;
        await executeJob(nextJob);
      }
    } finally {
      runnerActive = false;
    }
  }

  async function executeJob(job) {
    job.status = "downloading";
    job.error = "";
    job.speedBps = 0;
    const ac = new AbortController();
    controllers.set(job.id, ac);
    notify();

    let lastTickTime = Date.now();
    let lastTickBytes = job.downloadedBytes;
    let lastEmit = 0;

    try {
      const producedFiles = [];
      for (const fileItem of job.files) {
        if (ac.signal.aborted) break;
        job.currentFile = fileItem.relPath;
        notify();

        await downloadFileResumable({
          url: fileItem.url,
          destPath: fileItem.destPath,
          expectedSize: fileItem.size,
          expectedSha256: fileItem.sha256,
          token: job.token,
          proxy: job.proxy,
          signal: ac.signal,
          onProgress(fileBytes, discoveredTotal) {
            if (ac.signal.aborted) return;
            if (!fileItem.size && discoveredTotal > 0) {
              fileItem.size = discoveredTotal;
              job.totalBytes = job.files.reduce((a, x) => a + (x.size || 0), 0);
            }
            fileItem.doneBytes = fileBytes;
            job.downloadedBytes = job.files.reduce(
              (a, x) => a + (x.done ? x.size || x.doneBytes : x.doneBytes || 0),
              0,
            );
            const now = Date.now();
            const dt = (now - lastTickTime) / 1000;
            if (dt >= 0.35) {
              const instant = Math.max(0, (job.downloadedBytes - lastTickBytes) / dt);
              job.speedBps = job.speedBps
                ? Math.round(job.speedBps * 0.55 + instant * 0.45)
                : Math.round(instant);
              lastTickTime = now;
              lastTickBytes = job.downloadedBytes;
            }
            if (now - lastEmit >= 220) {
              lastEmit = now;
              notify();
            }
          },
        });

        if (ac.signal.aborted) return;
        fileItem.done = true;
        if (!fileItem.size && fs.existsSync(fileItem.destPath)) {
          fileItem.size = fs.statSync(fileItem.destPath).size;
        }
        fileItem.doneBytes = fileItem.size;
        producedFiles.push(fileItem.destPath);

        if (job.autoUnpack && fileItem.destPath.toLowerCase().endsWith(".zip")) {
          job.currentFile = "正在安全解包 " + path.basename(fileItem.destPath);
          notify();
          const unpackDir =
            job.files.length === 1
              ? job.targetDir
              : path.join(
                  path.dirname(fileItem.destPath),
                  path.basename(fileItem.destPath, ".zip"),
                );
          const { extracted } = unpackSafeZip(fileItem.destPath, unpackDir);
          for (const ex of extracted) {
            producedFiles.push(ex.path);
          }
        }
      }

      if (ac.signal.aborted) {
        return;
      }

      job.speedBps = 0;
      job.currentFile = "";
      job.downloadedBytes = job.files.reduce((a, x) => a + (x.doneBytes || 0), 0);
      if (!job.totalBytes) job.totalBytes = job.downloadedBytes;

      if (onComplete) {
        const summary = await onComplete(job, [...new Set(producedFiles)], ac.signal);
        if (ac.signal.aborted) return;
        job.summary = summary;
      }
      job.status = "completed";
      notify();
    } catch (err) {
      if (ac.signal.aborted) return;
      job.speedBps = 0;
      if (err?.name === "AbortError") {
        if (job.status === "downloading") job.status = "paused";
        notify();
        return;
      }
      job.status = "error";
      job.error = String(err?.message || err);
      notify();
    } finally {
      controllers.delete(job.id);
      if (job.discardParts) removeParts(job);
    }
  }

  function pauseJob(id) {
    const job = jobs.get(id);
    if (!job) return;
    if (job.status === "queued" || job.status === "downloading") {
      job.status = "paused";
      job.speedBps = 0;
      controllers.get(id)?.abort();
      notify();
    }
  }

  function resumeJob(id) {
    const job = jobs.get(id);
    if (!job) return;
    if (job.status === "paused" || job.status === "error") {
      job.status = "queued";
      job.error = "";
      notify();
      void pump();
    }
  }

  function removeParts(job) {
    // Another queued/paused job may still need the same partial download.
    const retained = new Set();
    for (const other of jobs.values()) {
      if (other.status !== "completed")
        for (const file of other.files) retained.add(file.destPath.toLowerCase());
    }
    for (const file of job.files) {
      if (retained.has(file.destPath.toLowerCase())) continue;
      try {
        fs.unlinkSync(file.destPath + ".part");
      } catch {}
    }
  }

  function cancelJob(id, cleanupParts = true) {
    const job = jobs.get(id);
    if (!job) return;
    if (job.status === "completed") return removeFinishedJob(id);
    jobs.delete(id);
    job.status = "cancelled";
    job.speedBps = 0;
    const controller = controllers.get(id);
    // Hide the row now. An active writer must close before removing its .part.
    if (controller) {
      job.discardParts = cleanupParts;
      controller.abort();
    } else if (cleanupParts) removeParts(job);
    notify();
  }

  function removeFinishedJob(id) {
    const job = jobs.get(id);
    if (!job) return;
    if (["completed", "error", "cancelled"].includes(job.status)) {
      jobs.delete(id);
      notify();
    }
  }

  async function shutdown() {
    for (const [id, ac] of controllers) {
      const job = jobs.get(id);
      if (job && job.status === "downloading") job.status = "paused";
      ac.abort();
    }
    controllers.clear();
  }

  return {
    enqueueJob,
    pauseJob,
    resumeJob,
    cancelJob,
    removeFinishedJob,
    listJobs,
    shutdown,
  };
}

module.exports = {
  PRESET_AUDIO_MODELS,
  parseModelSource,
  inspectManifest,
  getDiskSpace,
  downloadFileResumable,
  createDownloadManager,
  quickClassifyWeight,
  parseReferenceAudioHints,
};
