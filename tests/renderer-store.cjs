const path = require("node:path");
const { buildSync } = require("esbuild");

// Load a fresh renderer store per case. Only the DOM and IPC boundary are stubbed.
const code = buildSync({
  entryPoints: [path.join(__dirname, "../src/store.ts")],
  bundle: true,
  external: ["react"],
  platform: "node",
  write: false,
}).outputFiles[0].text;
const load = new Function(
  "require",
  "module",
  "window",
  "document",
  "Audio",
  "setTimeout",
  code,
);

function loadStore(ipc) {
  const mod = { exports: {} };
  const noop = () => {};
  const studio = { call: async (op, arg) => ipc[op](arg) };
  load(
    require,
    mod,
    { studio, addEventListener: noop },
    {
      body: { append: noop },
      addEventListener: noop,
      querySelector: noop,
      dispatchEvent: noop,
    },
    class Audio {},
    noop,
  );
  return mod.exports;
}

module.exports = { loadStore };
