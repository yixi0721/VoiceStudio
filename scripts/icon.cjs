const fs = require("fs"),
  z = require("zlib");
const bars = [9, 18, 28, 17, 8];
fs.writeFileSync(
  "resources/VoiceStudio.svg",
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs><linearGradient id="a" x2="1" y2="1"><stop stop-color="#40baff"/><stop offset="1" stop-color="#3446ed"/></linearGradient></defs><rect width="48" height="48" rx="12" fill="url(#a)"/>' +
    bars
      .map(
        (h, i) =>
          '<rect x="' +
          (10 + 6 * i) +
          '" y="' +
          (24 - h / 2) +
          '" width="4" height="' +
          h +
          '" rx="2" fill="white"/>',
      )
      .join("") +
    "</svg>",
);
function png(n) {
  const u = (i) => {
    const b = Buffer.alloc(4);
    b.writeUInt32BE(i >>> 0);
    return b;
  };
  const chunk = (s, d) => {
    let b = Buffer.concat([Buffer.from(s), d]);
    return Buffer.concat([u(d.length), b, u(z.crc32(b))]);
  };
  const img = Buffer.alloc(n * (4 * n + 1));
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let x = ((i + 0.5) * 48) / n,
        y = ((j + 0.5) * 48) / n,
        f = (x + y) / 96;
      const aa = (d) => Math.min(1, Math.max(0, 0.5 - (d * n) / 48));
      const a = aa(
        Math.hypot(
          Math.max(0, Math.abs(x - 24) - 12),
          Math.max(0, Math.abs(y - 24) - 12),
        ) - 12,
      );
      let w = Math.max(
        ...bars.map((h, k) =>
          aa(
            Math.hypot(
              x - 12 - k * 6,
              Math.max(0, Math.abs(y - 24) - h / 2 + 2),
            ) - 2,
          ),
        ),
      );
      img.set(
        [
          ...[64 - 12 * f, 186 - 116 * f, 255 - 18 * f].map(
            (v) => v + (255 - v) * w,
          ),
          a * 255,
        ],
        j * (n * 4 + 1) + 1 + i * 4,
      );
    }
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", Buffer.concat([u(n), u(n), Buffer.from([8, 6, 0, 0, 0])])),
    chunk("IDAT", z.deflateSync(img)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
let sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256],
  head = Buffer.alloc(6 + 16 * sizes.length),
  pics = [],
  offset = head.length;
head[2] = 1;
head[4] = sizes.length;
sizes.forEach((n, i) => {
  let p = 6 + i * 16,
    b = png(n);
  head[p] = head[p + 1] = n;
  head[p + 4] = 1;
  head[p + 6] = 32;
  head.writeUInt32LE(b.length, p + 8);
  head.writeUInt32LE(offset, p + 12);
  offset += b.length;
  pics.push(b);
});
fs.writeFileSync("resources/VoiceStudio.ico", Buffer.concat([head, ...pics]));
