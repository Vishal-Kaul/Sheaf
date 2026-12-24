import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import zlib from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { icons } from "../tools/make-icons.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const SIZES = [16, 32, 48, 128];

// Decodes the 8-bit RGBA PNGs the generator writes (filter 0 on every row).
function pixels(file, buf = fs.readFileSync(path.join(root, file))) {
  const size = buf.readUInt32BE(16);
  assert.equal(buf.readUInt32BE(20), size, `${file} is square`);
  const idat = [];
  for (let p = 8; p < buf.length;) {
    const len = buf.readUInt32BE(p);
    if (buf.toString("latin1", p + 4, p + 8) === "IDAT") idat.push(buf.subarray(p + 8, p + 8 + len));
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const at = (x, y) => [...raw.subarray(y * (size * 4 + 1) + 1 + x * 4, y * (size * 4 + 1) + 5 + x * 4)];
  return { size, at };
}
const near = (c, [r, g, b], slack = 6) => Math.abs(c[0] - r) <= slack && Math.abs(c[1] - g) <= slack && Math.abs(c[2] - b) <= slack && c[3] === 255;
const INK = [0x1c, 0x1b, 0x18], PAPER = [0xfb, 0xfa, 0xf6], OCHRE = [0xef, 0xae, 0x2e], GREEN = [0x1f, 0x8f, 0x5f];
const isRed = ([r, g, b, a]) => a === 255 && r > 150 && g < 130 && b < 100 && r - g > 80;

test("every icon the manifest and the worker name exists at its stated size", () => {
  for (const kind of ["idle", "saved", "done", "brand"]) {
    for (const s of SIZES) assert.equal(pixels(`assets/icons/${kind}-${s}.png`).size, s);
  }
  for (const s of SIZES) {
    assert.equal(manifest.icons[s], `assets/icons/brand-${s}.png`);
    assert.equal(manifest.action.default_icon[s], `assets/icons/idle-${s}.png`);
  }
});

test("the committed icons are what the generator draws from the brand SVGs", () => {
  const files = icons();
  assert.equal(files.length, 17); // four kinds at four sizes, and the website's
  // Pixels, not file bytes: how tightly zlib packs them may differ between Node versions.
  for (const [file, bytes] of files) {
    const drawn = pixels(file, bytes), kept = pixels(file);
    for (let y = 0; y < drawn.size; y++) for (let x = 0; x < drawn.size; x++) assert.deepEqual(kept.at(x, y), drawn.at(x, y), `${file} at ${x},${y}`);
  }
});

test("the band is solid ink on whole pixels under a paper edge, at 16 and 32 px, in every state", () => {
  for (const kind of ["idle", "saved", "done", "brand"]) {
    const small = pixels(`assets/icons/${kind}-16.png`), large = pixels(`assets/icons/${kind}-32.png`);
    for (let x = 5; x < 11; x++) {
      assert.ok(near(small.at(x, 10), PAPER, 0), `${kind}-16 paper edge at ${x}`);
      for (const y of [11, 12]) assert.ok(near(small.at(x, y), INK, 0), `${kind}-16 band at ${x},${y}`);
    }
    for (let x = 11; x < 21; x++) {
      for (const y of [21, 26]) assert.ok(near(large.at(x, y), PAPER, 0), `${kind}-32 paper edge at ${x},${y}`);
      for (let y = 22; y < 26; y++) assert.ok(near(large.at(x, y), INK, 0), `${kind}-32 band at ${x},${y}`);
    }
  }
});

test("the middle sheet tells the states apart: red, taller in ochre, taller in green with a tick", () => {
  for (const [size, x, y] of [[16, 8, 5], [32, 16, 9]]) {
    const at = (kind) => pixels(`assets/icons/${kind}-${size}.png`).at;
    assert.ok(isRed(at("idle")(x, y)), `idle at ${size}px`);
    assert.ok(near(at("saved")(x, y), OCHRE), `saved at ${size}px`);
    assert.ok(near(at("done")(x, y), GREEN), `done at ${size}px`);
    assert.equal(at("idle")(x, 0)[3], 0, "idle leaves the top row clear");
    for (const kind of ["saved", "done"]) assert.equal(at(kind)(x, 0)[3], 255, `${kind} reaches the top row`);
    let tick = 0;
    for (let j = 0; j < size / 3; j++) for (let i = 0; i < size; i++) if (near(at("done")(i, j), PAPER, 0)) tick++;
    assert.ok(tick >= 7, `the tick is solid at ${size}px: ${tick} pixels`);
  }
});

test("unsaved, the five sheets get lighter from left to right, the middle one included", () => {
  for (const kind of ["idle", "brand"]) for (const [size, y, xs] of [[16, 4, [2, 5, 7, 11, 13]], [32, 9, [4, 9, 15, 20, 27]]]) {
    const { at } = pixels(`assets/icons/${kind}-${size}.png`);
    const light = xs.map((x) => at(x, y)).map(([r, g, b]) => r + g + b);
    for (let i = 1; i < light.length; i++) assert.ok(light[i] > light[i - 1], `${kind}-${size}: ${light}`);
  }
});

test("the icons are transparent around the mark, and the store icon has clear space", () => {
  for (const kind of ["idle", "saved", "done", "brand"]) for (const s of SIZES) {
    const { at } = pixels(`assets/icons/${kind}-${s}.png`);
    for (const [x, y] of [[0, 0], [s - 1, 0], [0, s - 1], [s - 1, s - 1]]) assert.equal(at(x, y)[3], 0, `${kind}-${s} corner`);
  }
  const { at } = pixels("assets/icons/brand-128.png");
  for (let i = 0; i < 128; i++) for (const k of [0, 7, 120, 127]) assert.equal(at(i, k)[3] + at(k, i)[3], 0);
});
