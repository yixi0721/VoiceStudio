// QA only: capture exactly our own HWND, never a display or loopback.
const { desktopCapturer, ipcMain } = require("electron"),
  fs = require("fs");
module.exports = async function record(win, file) {
  const wc = win.webContents;
  const sources = await desktopCapturer.getSources({
    types: ["window"],
    thumbnailSize: { width: 0, height: 0 },
  });
  const our =
    sources.find((x) => x.id === win.getMediaSourceId()) ||
    sources.find(
      (x) => x.id.split(":")[1] === win.getMediaSourceId().split(":")[1],
    );
  if (!our) throw Error("测试窗口未列入捕获源 " + win.getMediaSourceId());
  wc.session.setDisplayMediaRequestHandler((r, reply) =>
    reply(r.frame === wc.mainFrame ? { video: our } : {}),
  );
  wc.session.setPermissionRequestHandler((w, kind, reply) =>
    reply(w === wc && kind === "display-capture"),
  );
  const out = fs.createWriteStream(file);
  ipcMain.handle("record-frame", async (event, b) => {
    if (event.sender === wc)
      await new Promise((ok) => out.write(Buffer.from(b), ok));
  });
  const info = await wc.executeJavaScript(
    "(async()=>{" +
      make.toString() +
      ";return make().catch(e=>({error:String(e)}))})()",
    true,
  );
  if (info.error) throw Error(info.error);
  return {
    info,
    stop: async () => {
      await wc.executeJavaScript("window.finishRealCapture()");
      await new Promise((ok) => out.end(ok));
      ipcMain.removeHandler("record-frame");
      wc.session.setDisplayMediaRequestHandler(null);
    },
  };
};
async function make() {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: { ideal: 30, max: 30 } },
    audio: false,
  });
  const a = document.querySelector("audio");
  let ctx;
  if (a) {
    ctx = new AudioContext();
    await ctx.resume();
    const src = ctx.createMediaElementSource(a),
      sink = ctx.createMediaStreamDestination();
    src.connect(sink);
    stream.addTrack(sink.stream.getAudioTracks()[0]);
  }
  const recorder = new MediaRecorder(stream, {
    mimeType: a ? "video/webm;codecs=vp8,opus" : "video/webm;codecs=vp8",
    videoBitsPerSecond: 5500000,
  });
  let flush = Promise.resolve();
  recorder.ondataavailable = (e) => {
    flush = flush.then(async () =>
      window.sendFrame(new Uint8Array(await e.data.arrayBuffer())),
    );
  };
  recorder.start(700);
  window.finishRealCapture = () =>
    new Promise((ok) => {
      recorder.onstop = async () => {
        await flush;
        stream.getTracks().forEach((t) => t.stop());
        if (ctx) await ctx.close();
        ok(true);
      };
      recorder.stop();
    });
  return stream.getVideoTracks()[0].getSettings();
}
