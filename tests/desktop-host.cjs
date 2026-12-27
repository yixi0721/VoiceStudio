const fs = require("node:fs");
const path = require("node:path").win32;
const { createRequire } = require("node:module");
const { compileFunction } = require("node:vm");
const { openStorage } = require("../src/storage.cjs");

// Exercise the actual IPC handler without creating an Electron profile or a user database.
function desktopHost(t) {
  const storage = openStorage(":memory:");
  t.after(() => storage.close());
  const dialogs = [];
  const engine = "D:\\Audio\\GPT-SoVITS-V";
  const ffmpeg = "D:\\Audio\\ffmpeg";
  const dirs = new Set([engine, ffmpeg]);
  const files = new Set([
    path.join(engine, "runtime", "python.exe"),
    path.join(ffmpeg, "ffmpeg.exe"),
  ]);
  const dialog = {
    async showOpenDialog(_win, options) {
      if (
        options.defaultPath !== undefined &&
        typeof options.defaultPath !== "string"
      )
        throw TypeError("Default path must be a string");
      dialogs.push(options);
      return { filePaths: this.selection || [] };
    },
  };
  const file = require.resolve("../src/host.cjs");
  const local = createRequire(file);
  const mod = {};
  const load = compileFunction(fs.readFileSync(file, "utf8"), [
    "module",
    "require",
    "process",
  ]);
  load(
    mod,
    (id) => {
      if (id === "electron") return { dialog };
      if (id === "./storage.cjs") return { openStorage: () => storage };
      if (id === "node:path") return path;
      if (id === "node:fs")
        return {
          mkdirSync() {},
          readFileSync: () => "{}",
          existsSync: (p) => dirs.has(p) || files.has(p),
          statSync: (p) => ({
            isDirectory: () => dirs.has(p),
            isFile: () => files.has(p),
            size: files.has(p) ? 1 : 0,
          }),
        };
      return local(id);
    },
    { execPath: "D:\\Audio\\VoiceStudio\\VoiceStudio.exe", env: {}, argv: [] },
  );
  const choose = (type = "audio", multi = false) =>
    mod.exports.command("pick", { type, multi });
  return {
    storage,
    dialogs,
    dialog,
    choose,
    dirs,
    files,
    command: mod.exports.command,
  };
}

module.exports = { desktopHost };
