// Makes a screenshot's PNG file smaller without any dependency: the picture is rewritten
// with a palette of at most 256 colours (screens of flat colour and text need no more) and
// packed as tightly as zlib can. Reads the 8-bit RGB / RGBA files that Chromium writes.
import zlib from "node:zlib";
import { crc32 } from "./release.mjs";

export const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// -> { width, height, pixels: Uint32Array of 0xRRGGBB }
export function decodePng(file) {
  if (!file.subarray(0, 8).equals(SIGNATURE)) throw new Error("not a PNG file");
  let width = 0, height = 0, channels = 0;
  const data = [];
  for (let at = 8; at < file.length;) {
    const length = file.readUInt32BE(at);
    const type = file.toString("latin1", at + 4, at + 8);
    const body = file.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      channels = { 2: 3, 6: 4 }[body[9]];
      if (body[8] !== 8 || !channels || body[12] !== 0) throw new Error("only 8-bit RGB or RGBA PNG files, not interlaced");
    } else if (type === "IDAT") data.push(body);
    at += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const pixels = new Uint32Array(width * height);
  let before = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = Uint8Array.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? line[i - channels] : 0;
      const b = before[i];
      const c = i >= channels ? before[i - channels] : 0;
      if (filter === 1) line[i] += a;
      else if (filter === 2) line[i] += b;
      else if (filter === 3) line[i] += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        line[i] += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
    }
    for (let x = 0; x < width; x++) pixels[y * width + x] = (line[x * channels] << 16) | (line[x * channels + 1] << 8) | line[x * channels + 2];
    before = line;
  }
  return { width, height, pixels };
}

// Median cut: the colours are sorted into at most `limit` boxes, splitting each time the
// box that holds the widest spread of the most pixels. -> Map(colour -> index), palette
function buildPalette(pixels, limit = 256) {
  const counts = new Map();
  for (const p of pixels) counts.set(p, (counts.get(p) || 0) + 1);
  const part = (c, ch) => (c >> (16 - 8 * ch)) & 255;
  const measure = (colours) => {
    let best = 0, spread = -1, weight = 0;
    for (let ch = 0; ch < 3; ch++) {
      let lo = 255, hi = 0;
      for (const c of colours) { const v = part(c, ch); if (v < lo) lo = v; if (v > hi) hi = v; }
      if (hi - lo > spread) { spread = hi - lo; best = ch; }
    }
    for (const c of colours) weight += counts.get(c);
    return { colours, channel: best, spread, weight };
  };
  const boxes = [measure([...counts.keys()])];
  while (boxes.length < limit) {
    let pick = -1, score = 0;
    boxes.forEach((b, i) => { const s = b.spread * Math.sqrt(b.weight); if (b.colours.length > 1 && s > score) { score = s; pick = i; } });
    if (pick < 0) break;
    const box = boxes[pick];
    const sorted = box.colours.sort((x, y) => part(x, box.channel) - part(y, box.channel));
    let cut = 1, seen = 0;
    for (let i = 0; i < sorted.length - 1; i++) { seen += counts.get(sorted[i]); cut = i + 1; if (seen >= box.weight / 2) break; }
    boxes.splice(pick, 1, measure(sorted.slice(0, cut)), measure(sorted.slice(cut)));
  }
  const index = new Map();
  const palette = boxes.map((box, i) => {
    const sum = [0, 0, 0];
    for (const c of box.colours) { index.set(c, i); for (let ch = 0; ch < 3; ch++) sum[ch] += part(c, ch) * counts.get(c); }
    return sum.map((v) => Math.round(v / box.weight));
  });
  return { index, palette };
}

export function chunk(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, "latin1");
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, tail]);
}

// A PNG file's bytes in, a smaller PNG file's bytes out (the same file if it would not be smaller).
export function shrinkPng(file) {
  const { width, height, pixels } = decodePng(file);
  const { index, palette } = buildPalette(pixels);
  const raw = Buffer.alloc((width + 1) * height); // each line: filter 0, then one palette index per pixel
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) raw[y * (width + 1) + 1 + x] = index.get(pixels[y * width + x]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bits per pixel
  header[9] = 3; // palette
  const out = Buffer.concat([SIGNATURE, chunk("IHDR", header), chunk("PLTE", Buffer.from(palette.flat())), chunk("IDAT", zlib.deflateSync(raw, { level: 9, memLevel: 9 })), chunk("IEND", Buffer.alloc(0))]);
  return out.length < file.length ? out : file;
}
