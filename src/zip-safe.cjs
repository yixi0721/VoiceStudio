const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const ALLOWED_UNPACK_EXTS = new Set([
  "pth",
  "ckpt",
  "safetensors",
  "bin",
  "pt",
  "onnx",
  "wav",
  "flac",
  "mp3",
  "ogg",
  "m4a",
  "aac",
  "txt",
  "json",
  "yaml",
  "yml",
  "vocab",
  "model",
  "tiktoken",
  "png",
  "jpg",
  "jpeg",
  "webp",
]);

const BLOCKED_EXTS = new Set([
  "py",
  "pyc",
  "pyd",
  "pyo",
  "exe",
  "dll",
  "bat",
  "cmd",
  "ps1",
  "vbs",
  "js",
  "cjs",
  "mjs",
  "msi",
  "scr",
  "com",
  "sh",
  "lnk",
]);

const MAX_TOTAL_UNCOMPRESSED = 8 * 1024 * 1024 * 1024; // 8 GB safety cap
const MAX_ENTRIES = 1000;

function decodeEntryName(buf, isUtf8) {
  if (isUtf8) return buf.toString("utf8");
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    try {
      return new TextDecoder("gb18030").decode(buf);
    } catch {
      return buf.toString("latin1");
    }
  }
}

function sanitizeRelativeEntry(rawName) {
  const normalized = String(rawName || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "");
  if (!normalized || normalized.includes("\0") || normalized.endsWith("/")) {
    return null;
  }
  const parts = normalized.split("/").filter(Boolean);
  if (!parts.length) return null;
  for (const part of parts) {
    if (
      part === "." ||
      part === ".." ||
      part.includes(":") ||
      /^(?:__MACOSX|\.git|\.svn)$/i.test(part)
    ) {
      return null;
    }
    if (part.startsWith(".")) return null;
  }
  // Clean illegal Windows filename chars per segment
  const safeParts = parts.map((seg) =>
    seg.replace(/[<>:"|?*\x00-\x1f]/g, "_").trim(),
  );
  if (safeParts.some((s) => !s || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s))) {
    return null;
  }
  return safeParts.join("/");
}

function findEocdOffset(buf) {
  const minPos = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minPos; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      return i;
    }
  }
  return -1;
}

/**
 * Safely unpacks allowed model & audio assets from a .zip file into destDir.
 * Rejects path traversal (Zip-Slip), symlinks, executables/scripts, and Zip-Bombs.
 */
function unpackSafeZip(zipPath, destDir) {
  const buf = fs.readFileSync(zipPath);
  const eocd = findEocdOffset(buf);
  if (eocd < 0) {
    throw Error("压缩包格式无效或已损坏（未找到 ZIP 目录尾）");
  }
  const totalEntries = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (totalEntries > MAX_ENTRIES) {
    throw Error(`压缩包文件数过多（${totalEntries}），已拒绝解包`);
  }
  if (cdOffset === 0xffffffff || cdSize === 0xffffffff) {
    throw Error("超大 ZIP64 归档请先用系统解压工具解压后导入");
  }
  if (cdOffset + cdSize > buf.length) {
    throw Error("压缩包目录结构超出文件边界");
  }

  fs.mkdirSync(destDir, { recursive: true });
  const resolvedDest = fs.realpathSync(destDir);
  const extracted = [];
  const skipped = [];
  let cumulativeBytes = 0;
  let ptr = cdOffset;

  for (let i = 0; i < totalEntries && ptr < cdOffset + cdSize; i++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) {
      throw Error("压缩包中央目录签名损坏");
    }
    const flags = buf.readUInt16LE(ptr + 8);
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const uncompSize = buf.readUInt32LE(ptr + 24);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const extAttrs = buf.readUInt32LE(ptr + 38);
    const localHeaderOffset = buf.readUInt32LE(ptr + 42);

    const rawName = decodeEntryName(
      buf.subarray(ptr + 46, ptr + 46 + nameLen),
      (flags & 0x0800) !== 0,
    );
    ptr += 46 + nameLen + extraLen + commentLen;

    // Skip directories
    if (rawName.endsWith("/") || rawName.endsWith("\\")) continue;

    // Reject UNIX symlinks encoded in external attributes ((mode & 0o170000) === 0o120000)
    const unixMode = (extAttrs >>> 16) & 0xffff;
    if ((unixMode & 0xf000) === 0xa000) {
      skipped.push({ name: rawName, reason: "symlink" });
      continue;
    }

    const cleanRel = sanitizeRelativeEntry(rawName);
    if (!cleanRel) {
      skipped.push({ name: rawName, reason: "unsafe_path" });
      continue;
    }

    const ext = path.extname(cleanRel).toLowerCase().slice(1);
    if (BLOCKED_EXTS.has(ext) || !ALLOWED_UNPACK_EXTS.has(ext)) {
      skipped.push({ name: rawName, reason: "filtered_ext" });
      continue;
    }

    if (flags & 0x0001) {
      throw Error("不支持带密码加密的 ZIP 压缩包，请先在本地解压");
    }
    if (compSize === 0xffffffff || uncompSize === 0xffffffff) {
      throw Error("压缩包内单文件超过 4GB ZIP64 限制，请先本地解压后导入");
    }
    cumulativeBytes += uncompSize;
    if (cumulativeBytes > MAX_TOTAL_UNCOMPRESSED) {
      throw Error("压缩包解压总大小超过 8 GB 安全上限");
    }
    if (compSize > 0 && uncompSize / compSize > 120 && uncompSize > 32 * 1024 * 1024) {
      throw Error("检测到异常压缩比，已中止解包");
    }

    if (
      localHeaderOffset + 30 > buf.length ||
      buf.readUInt32LE(localHeaderOffset) !== 0x04034b50
    ) {
      throw Error("压缩包本地文件头损坏");
    }
    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > buf.length) {
      throw Error("压缩包数据块不完整");
    }

    const compressedSlice = buf.subarray(dataStart, dataEnd);
    let outBuf;
    if (method === 0) {
      outBuf = compressedSlice;
    } else if (method === 8) {
      outBuf = zlib.inflateRawSync(compressedSlice, {
        maxOutputLength: uncompSize + 1024,
      });
    } else {
      throw Error(`压缩包使用了不支持的压缩算法 (${method})，请先本地解压`);
    }

    if (outBuf.length !== uncompSize) {
      throw Error(`解压文件大小校验不一致：${cleanRel}`);
    }

    const targetPath = path.resolve(resolvedDest, cleanRel);
    const relCheck = path.relative(resolvedDest, targetPath);
    if (!relCheck || relCheck.startsWith("..") || path.isAbsolute(relCheck)) {
      throw Error("检测到越界解压路径，已拦截");
    }

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, outBuf);
    extracted.push({
      path: targetPath,
      relPath: cleanRel,
      ext,
      size: outBuf.length,
    });
  }

  return { extracted, skipped };
}

/**
 * Fast non-unpickling SoVITS / GPT weight detector from file bytes/filename.
 * Used as fallback or pre-classifier before Python inspect.
 */
function quickClassifyWeight(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const base = path.basename(filePath);
  const kind = ext === ".ckpt" ? "GPT" : ext === ".pth" ? "SoVITS" : "";
  if (!kind) return null;

  const lower = base.toLowerCase();
  let version = "";
  if (lower.includes("v5turbo") || lower.includes("v5_turbo") || lower.includes("v5-turbo")) {
    version = "v5turbo";
  } else if (lower.includes("v5dev") || lower.includes("v5_dev") || lower.includes("v5-dev") || lower.includes("s2gv5")) {
    version = "v5dev";
  } else if (lower.includes("v2proplus") || lower.includes("v2_pro_plus")) {
    version = "v2ProPlus";
  } else if (lower.includes("v2pro") || lower.includes("v2_pro")) {
    version = "v2Pro";
  } else if (lower.includes("v4")) {
    version = "v4";
  } else if (lower.includes("v3")) {
    version = "v3";
  } else if (lower.includes("v2")) {
    version = "v2";
  } else if (lower.includes("v1")) {
    version = "v1";
  }
  return {
    path: filePath,
    name: base,
    kind,
    guessedVersion: version,
    size: fs.statSync(filePath).size,
  };
}

/**
 * Extract emotion label and reference prompt text from community reference audio naming conventions,
 * e.g. `【开心】今天天气真好.wav`, `[愤怒]站住！.wav`, `开心_今天天气真好.wav`, or sidecar `.txt`.
 */
function parseReferenceAudioHints(audioPath) {
  const dir = path.dirname(audioPath);
  const ext = path.extname(audioPath);
  const stem = path.basename(audioPath, ext).trim();

  let sidecarText = "";
  const sidecar = path.join(dir, stem + ".txt");
  if (fs.existsSync(sidecar)) {
    try {
      sidecarText = fs.readFileSync(sidecar, "utf8").trim();
    } catch {}
  }

  let label = "";
  let text = "";

  // Pattern 1: 【情绪】参考文本 or [情绪]参考文本
  const bracketMatch = /^(?:【([^【】]{1,12})】|\[([^\[\]]{1,12})\])\s*(.*)$/.exec(stem);
  if (bracketMatch) {
    label = (bracketMatch[1] || bracketMatch[2] || "").trim();
    text = (bracketMatch[3] || "").trim();
  } else {
    // Pattern 2: （情绪）参考文本 or (情绪)参考文本
    const parenMatch = /^(?:（([^（）]{1,12})）|\(([^()]{1,12})\))\s*(.*)$/.exec(stem);
    if (parenMatch) {
      label = (parenMatch[1] || parenMatch[2] || "").trim();
      text = (parenMatch[3] || "").trim();
    } else {
      // Pattern 3: 情绪_参考文本 (when prefix is a short emotion word <= 6 chars and remainder >= 3 chars)
      const splitMatch = /^([^_\-\s]{1,6})[_\-](.{3,})$/.exec(stem);
      if (splitMatch && !/^\d+$/.test(splitMatch[1])) {
        label = splitMatch[1].trim();
        text = splitMatch[2].trim();
      } else if (!/^(ref|reference|audio|sample|vocal|voice|\d+)$/i.test(stem)) {
        text = stem;
      }
    }
  }

  if (sidecarText) text = sidecarText;
  // Clean leading numeric ordering like "01_" from extracted text
  text = text.replace(/^\d{1,3}[_\-.\s]+/, "").trim();

  const isDefault =
    !label || /^(默认|平静|常规|普通|default|normal|neutral)$/i.test(label);

  return {
    path: audioPath,
    label: isDefault ? "" : label,
    text,
    isDefault,
  };
}

module.exports = {
  unpackSafeZip,
  quickClassifyWeight,
  parseReferenceAudioHints,
  ALLOWED_UNPACK_EXTS,
  BLOCKED_EXTS,
};
