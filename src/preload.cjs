const { ipcRenderer, contextBridge, webUtils } = require("electron");
contextBridge.exposeInMainWorld("studio", {
  call: (op, a) => ipcRenderer.invoke("studio", op, a),
  on: (fn) => ipcRenderer.on("notice", (_, x) => fn(x)),
  path: (f) => webUtils.getPathForFile(f),
});
