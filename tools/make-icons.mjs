// Draws the icon PNGs from the brand SVGs in assets/brand/, with no dependencies:
//
//   node tools/make-icons.mjs
//
// The mark is "Bound Leaves": loose sheets gathered and tied with one band.
//   idle   the bundle (toolbar, a page not saved)
//   saved  the middle sheet taller, in ochre (this page is in the library)
//   done   that sheet in green with a tick (just saved)
//   brand  the bundle, for the manifest "icons" (extensions page, store)
// 16 and 32 px have cuts of their own, drawn on whole pixels: scaled down, the full
// drawing's band and shading blur. 48 px and up use the full drawing.
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderSvg } from "./svg.mjs";
import { SIGNATURE, chunk } from "./png.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SIZES = [16, 32, 48, 128];
const DRAWING = { idle: "", saved: "-saved", done: "-done", brand: "" };
const STORE_PADDING = 8; // clear space around the 128 px extension icon

function png(size, rgba) {
  const stride = size * 4, raw = Buffer.alloc((stride + 1) * size); // filter 0 on every row
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bits per channel
  header[9] = 6; // RGBA
  return Buffer.concat([SIGNATURE, chunk("IHDR", header), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

// -> [[path from the repository root, PNG bytes], ...]
export function icons() {
  const draw = (cut, state, size, padding) => png(size, renderSvg(fs.readFileSync(path.join(root, `assets/brand/mark${cut}${state}.svg`), "utf8"), size, padding));
  const files = [];
  for (const [kind, state] of Object.entries(DRAWING)) for (const size of SIZES) {
    const cut = size <= 32 ? `-${size}` : "";
    files.push([`assets/icons/${kind}-${size}.png`, draw(cut, state, size, kind === "brand" && size === 128 ? STORE_PADDING : 0)]);
  }
  files.push(["docs/icon.png", draw("", "", 128, 0)]); // the website's logo and tab icon
  return files;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [file, bytes] of icons()) fs.writeFileSync(path.join(root, file), bytes);
}
