const fs = require("fs"),
  path = require("path"),
  es = require("esbuild");
require("./icon.cjs");
const { version } = require("../package.json");
async function build() {
  const dir = "dist/resources/app";
  fs.mkdirSync(dir, { recursive: true });
  const manifest = dir + "/package.json";
  if (
    !fs.existsSync("dist/VoiceStudio.exe") ||
    !fs.existsSync(manifest) ||
    JSON.parse(fs.readFileSync(manifest, "utf8")).version !== version
  ) {
    fs.cpSync("work/electron", "dist", {
      recursive: true,
      filter: (s) => !s.endsWith("default_app.asar"),
    });
    const R = await import("resedit");
    const exe = R.NtExecutable.from(fs.readFileSync("dist/electron.exe"), {
      ignoreCert: true,
    });
    const res = R.NtExecutableResource.from(exe);
    const ico = R.Data.IconFile.from(
      fs.readFileSync("resources/VoiceStudio.ico"),
    );
    for (const g of R.Resource.IconGroupEntry.fromEntries(res.entries))
      R.Resource.IconGroupEntry.replaceIconsForResource(
        res.entries,
        g.id,
        g.lang,
        ico.icons.map((x) => x.data),
      );
    for (const v of R.Resource.VersionInfo.fromEntries(res.entries)) {
      const [major, minor, patch] = version.split(".").map(Number);
      v.setFileVersion(major, minor, patch, 0, 1033);
      v.setProductVersion(major, minor, patch, 0, 1033);
      v.setStringValues(
        { lang: 1033, codepage: 1200 },
        {
          FileDescription: "声屿",
          OriginalFilename: "VoiceStudio.exe",
          ProductName: "VoiceStudio",
          CompanyName: "VoiceStudio",
          InternalName: "VoiceStudio",
        },
      );
      v.outputToResourceEntries(res.entries);
    }
    res.outputResource(exe);
    fs.writeFileSync("dist/VoiceStudio.exe", Buffer.from(exe.generate()));
    fs.unlinkSync("dist/electron.exe");
  }
  fs.writeFileSync(
    dir + "/package.json",
    JSON.stringify({
      name: "VoiceStudio",
      productName: "声屿",
      main: "main.cjs",
      version,
    }),
  );
  for (const f of [
    "main.cjs",
    "host.cjs",
    "storage.cjs",
    "zip-safe.cjs",
    "downloader.cjs",
    "local-api.cjs",
    "engine-lifecycle.cjs",
    "preload.cjs",
    "index.html",
    "theme.js",
    "samples.js",
  ])
    fs.copyFileSync("src/" + f, dir + "/" + f);
  fs.cpSync("backend", "dist/Backend", {
    recursive: true,
    filter: (s) => !s.includes("__pycache__"),
  });
  fs.cpSync("resources", dir + "/art", { recursive: true });
  for (const lib of ["react", "react-dom", "lucide-react"]) {
    let license = fs
      .readdirSync("node_modules/" + lib)
      .find((x) => /^LICENSE/i.test(x));
    if (license)
      fs.copyFileSync(
        "node_modules/" + lib + "/" + license,
        dir + "/" + lib + "-LICENSE.txt",
      );
  }
  fs.copyFileSync("LICENSE", "dist/VoiceStudio-LICENSE.txt");
  fs.copyFileSync("THIRD-PARTY-NOTICES.md", "dist/THIRD-PARTY-NOTICES.md");
  es.buildSync({
    entryPoints: ["src/index.tsx"],
    bundle: true,
    outfile: dir + "/ui.js",
    loader: { ".svg": "dataurl" },
    minify: true,
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
  });
}
build().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
