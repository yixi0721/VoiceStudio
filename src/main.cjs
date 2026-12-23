const {
    app,
    BrowserWindow,
    nativeTheme,
    Tray,
    Menu,
    ipcMain,
    session,
    screen,
    dialog,
  } = require("electron"),
  p = require("path"),
  fs = require("fs");
const root = p.dirname(process.execPath);
app.setPath("userData", p.join(root, "Data", "Chromium"));
app.setAppUserModelId("VoiceStudio.ShengYu");
app.commandLine.appendSwitch("disable-background-networking");
app.commandLine.appendSwitch("disable-component-update");
let win,
  tray,
  quitting = false,
  host;
const show = () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
};
// The renderer and its IPC bridge may not have initialized when startup fails.
async function showStartupError(error) {
  try {
    fs.appendFileSync(
      p.join(root, "startup.log"),
      String(error.stack || error) + "\n",
    );
  } catch {
    /* The installation directory may be read-only. */
  }
  const previous = win;
  const panel = new BrowserWindow({
    title: "声屿启动失败",
    width: 374,
    height: 252,
    frame: false,
    roundedCorners: true,
    resizable: false,
    show: false,
    minimizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#1b2424" : "#f6f8fd",
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win = panel;
  panel.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  panel.webContents.on("will-navigate", (e) => e.preventDefault());
  panel.once("closed", () => {
    win = null;
    app.quit();
  });
  if (previous && !previous.isDestroyed()) previous.destroy();
  await panel.loadFile(p.join(__dirname, "art", "startup-error.html"), {
    hash: encodeURIComponent(String(error.message || error).slice(0, 1600)),
  });
  panel.show();
}
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", show);
  app.on("before-quit", (e) => {
    if (!quitting && host) {
      e.preventDefault();
      quitting = true;
      host.cleanup().finally(() => app.quit());
    }
  });
  app
    .whenReady()
    .then(() => {
      host = require("./host.cjs");
      const icon = p.join(__dirname, "art", "VoiceStudio.ico");
      const b = host.get("bounds", {}),
        displays = screen.getAllDisplays();
      const valid = displays.some(
        (d) =>
          b.x >= d.workArea.x - 40 &&
          b.y >= d.workArea.y - 10 &&
          b.x < d.workArea.x + d.workArea.width - 100 &&
          b.y < d.workArea.y + d.workArea.height - 50,
      );
      const area = (
        valid ? screen.getDisplayMatching(b) : screen.getPrimaryDisplay()
      ).workArea;
      const width = Math.min(b.width || 1440, area.width),
        height = Math.min(b.height || 900, area.height);
      const useAcrylic =
        process.platform === "win32" &&
        Number(require("node:os").release().split(".")[2]) >= 22621;
      const initialStyle = host.options();
      let glass =
        useAcrylic && initialStyle.glass !== false && !initialStyle.lowPower;
      nativeTheme.themeSource = initialStyle.theme || "light";
      win = new BrowserWindow({
        title: "声屿",
        icon,
        show: false,
        width,
        height,
        minWidth: Math.min(area.width, 780),
        minHeight: Math.min(area.height, 510),
        ...(valid
          ? {
              x: Math.min(b.x, area.x + area.width - width),
              y: Math.min(b.y, area.y + area.height - height),
            }
          : {}),
        frame: false,
        roundedCorners: true,
        backgroundColor: useAcrylic ? "#00000000" : "#91969b",
        backgroundMaterial: glass ? "acrylic" : "none",
        webPreferences: {
          preload: p.join(__dirname, "preload.cjs"),
          contextIsolation: true,
          sandbox: true,
          nodeIntegration: false,
          backgroundThrottling: true,
          webSecurity: true,
          spellcheck: false,
        },
      });
      Menu.setApplicationMenu(null);
      const wc = win.webContents;
      const visibility = () => {
        if (!wc.isDestroyed())
          wc.send("notice", { hidden: win.isMinimized() || !win.isVisible() });
      };
      for (const key of ["minimize", "restore", "show", "hide"])
        win.on(key, visibility);
      wc.on("context-menu", (_event, params) => {
        if (!params.isEditable && !params.selectionText) return;
        const template = params.isEditable
          ? ["undo", "redo", "cut", "copy", "paste", "selectAll"]
          : ["copy", "selectAll"];
        const names = {
          undo: "撤销",
          redo: "重做",
          cut: "剪切",
          copy: "复制",
          paste: "粘贴",
          selectAll: "全选",
        };
        Menu.buildFromTemplate(
          template.map((role) => ({ role, label: names[role] })),
        ).popup({ window: win });
      });
      wc.setWindowOpenHandler(() => ({ action: "deny" }));
      wc.on("will-navigate", (e) => e.preventDefault());
      session.defaultSession.setPermissionRequestHandler((w, k, cb, d) =>
        cb(
          w === wc &&
            k === "media" &&
            d.mediaTypes?.every((x) => x === "audio"),
        ),
      );
      session.defaultSession.webRequest.onBeforeRequest(
        { urls: ["http://*/*", "https://*/*"] },
        (_, cb) => cb({ cancel: true }),
      );
      wc.on("console-message", (_, d) => {
        if (d.level === "error") host.log(d.message);
      });
      host.setSend((msg) => {
        if (!wc.isDestroyed()) wc.send("notice", msg);
      });
      const remember = () => {
        if (!win.isMinimized())
          host.put("bounds", {
            ...win.getNormalBounds(),
            max: win.isMaximized(),
          });
      };
      win.on("resized", remember);
      win.on("moved", remember);
      win.on("close", (e) => {
        remember();
        if (!quitting) {
          e.preventDefault();
          if (host.options().tray) win.hide();
          else app.quit();
        }
      });
      tray = new Tray(icon);
      tray.setToolTip("声屿 · VoiceStudio");
      tray.on("click", show);
      tray.setContextMenu(
        Menu.buildFromTemplate([
          { label: "打开声屿", click: show },
          { label: "退出", click: () => app.quit() },
        ]),
      );
      ipcMain.handle("studio", async (e, op, a) => {
        if (e.sender !== wc || e.senderFrame !== wc.mainFrame)
          throw Error("无效调用");
        switch (op) {
          case "appearance": {
            if (
              ["light", "dark", "system"].includes(a.theme) &&
              nativeTheme.themeSource !== a.theme
            )
              nativeTheme.themeSource = a.theme;
            const next = useAcrylic && a.glass !== false;
            if (next !== glass) {
              win.setBackgroundMaterial(next ? "acrylic" : "none");
              if (next) win.setBackgroundColor("#00000000");
              glass = next;
            }
            return;
          }
          case "min":
            return win.minimize();
          case "max":
            return win.isMaximized() ? win.unmaximize() : win.maximize();
          case "close":
            return win.close();
          case "zoom":
            wc.setZoomFactor(Math.max(0.75, Math.min(1.5, +a)));
            return;
          case "relaunch":
            app.relaunch();
            app.quit();
            return;
          default:
            return host.command(op, a, win);
        }
      });
      win.once("ready-to-show", () => {
        if (b.max) win.maximize();
        win.show();
      });
      const loading = win.loadFile(p.join(__dirname, "index.html"));
      if (
        process.env.STUDIO_QA === "capture" &&
        fs.existsSync(p.join(__dirname, "qa.cjs"))
      )
        require("./qa.cjs")({ win, wc, app, host, tray });
      return loading;
    })
    .catch(async (error) => {
      try {
        await showStartupError(error);
      } catch {
        // Last resort if Chromium itself or the error page is unavailable.
        dialog.showErrorBox("声屿启动失败", String(error.message || error));
        app.quit();
      }
    });
}
