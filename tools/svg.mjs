// Draws the brand SVGs (assets/brand/) to pixels with no dependencies, so the icons come
// out byte for byte the same on every machine. It reads only what those files use:
// <path> with M L H V C Q Z (either case), a solid fill, fill-opacity, and a
// <clipPath id> holding one path.
const CURVE_STEPS = 24;

// Path data -> closed outlines, each a list of [x, y] in viewBox units.
export function outlines(d) {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)/g);
  const out = [];
  let line = [], x = 0, y = 0, at = 0, command = "";
  const number = () => {
    const n = Number(tokens[at++]);
    if (Number.isNaN(n)) throw new Error(`bad path data: ${d}`);
    return n;
  };
  const close = () => { if (line.length) out.push(line); line = []; };
  while (at < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[at])) command = tokens[at++];
    const kind = command.toUpperCase(), ox = command === kind ? 0 : x, oy = command === kind ? 0 : y;
    const point = () => [ox + number(), oy + number()];
    if (kind === "Z") { [x, y] = line[0]; close(); continue; }
    if (kind === "M") { close(); [x, y] = point(); command = command === "M" ? "L" : "l"; }
    else if (kind === "L") [x, y] = point();
    else if (kind === "H") x = ox + number();
    else if (kind === "V") y = oy + number();
    else if (kind === "C" || kind === "Q") {
      let p = [[x, y], point(), point()];
      if (kind === "C") p.push(point());
      else p = [p[0], ...[0, 2].map((end) => [0, 1].map((i) => p[end][i] + (2 / 3) * (p[1][i] - p[end][i]))), p[2]]; // the same curve as a cubic
      for (let n = 1; n < CURVE_STEPS; n++) {
        const t = n / CURVE_STEPS, s = 1 - t;
        line.push([0, 1].map((i) => s ** 3 * p[0][i] + 3 * s * s * t * p[1][i] + 3 * s * t * t * p[2][i] + t ** 3 * p[3][i]));
      }
      [x, y] = p[3];
    } else throw new Error(`path command ${command} is not supported`);
    line.push([x, y]);
  }
  close();
  return out;
}

const attribute = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

export function parseSvg(text) {
  const [left, top, width, height] = attribute(text, "viewBox").split(/\s+/).map(Number);
  const clips = new Map();
  const rest = text.replace(/<clipPath[\s\S]*?<\/clipPath>/g, (clip) => {
    clips.set(attribute(clip, "id"), outlines(attribute(clip.match(/<path[^>]*>/)[0], "d")));
    return "";
  });
  const unknown = rest.match(/<(?!\/?svg\b|path\b|!--)[^>]*>/);
  if (unknown) throw new Error(`${unknown[0]} is not supported`);
  const shapes = [...rest.matchAll(/<path[^>]*>/g)].map(([tag]) => {
    const hex = attribute(tag, "fill").match(/^#([0-9a-f]{6})$/i)[1];
    return {
      outlines: outlines(attribute(tag, "d")),
      colour: [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)),
      opacity: Number(attribute(tag, "fill-opacity") ?? 1),
      clip: clips.get(attribute(tag, "clip-path")?.match(/#([^)]+)/)[1]),
    };
  });
  return { left, top, width, height, shapes };
}

// Which of the `n` x `n` sample points lie inside the outlines (nonzero winding).
function cover(lines, n, toX, toY) {
  const mask = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) {
    const crossings = [];
    for (const line of lines) line.forEach((a, i) => {
      const b = line[(i + 1) % line.length], ay = toY(a[1]), by = toY(b[1]), y = j + 0.5;
      if ((ay <= y) === (by <= y)) return;
      const ax = toX(a[0]);
      crossings.push([ax + ((y - ay) / (by - ay)) * (toX(b[0]) - ax), by > ay ? 1 : -1]);
    });
    crossings.sort((p, q) => p[0] - q[0]);
    let winding = 0;
    crossings.forEach(([x, turn], i) => {
      winding += turn;
      if (winding && crossings[i + 1]) for (let k = Math.max(0, Math.ceil(x - 0.5)); k < Math.min(n, crossings[i + 1][0] - 0.5); k++) mask[j * n + k] = 1;
    });
  }
  return mask;
}

// -> Buffer of size x size RGBA pixels, the drawing inset by `padding` pixels.
export function renderSvg(text, size, padding = 0) {
  const SS = 8, n = size * SS;
  const { left, top, width, height, shapes } = parseSvg(text);
  const scale = ((size - 2 * padding) * SS) / Math.max(width, height);
  const toX = (x) => (x - left) * scale + padding * SS, toY = (y) => (y - top) * scale + padding * SS;
  // Shapes are laid over each other at every sample point, so two that share an edge leave no seam.
  const colour = new Float64Array(n * n * 3), alpha = new Float64Array(n * n); // premultiplied
  for (const shape of shapes) {
    const inside = cover(shape.outlines, n, toX, toY);
    const allowed = shape.clip && cover(shape.clip, n, toX, toY);
    for (let i = 0; i < n * n; i++) {
      if (!inside[i] || (allowed && !allowed[i])) continue;
      for (let c = 0; c < 3; c++) colour[i * 3 + c] = shape.colour[c] * shape.opacity + colour[i * 3 + c] * (1 - shape.opacity);
      alpha[i] = shape.opacity + alpha[i] * (1 - shape.opacity);
    }
  }
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const sum = [0, 0, 0];
    let a = 0;
    for (let j = 0; j < SS; j++) for (let k = 0; k < SS; k++) {
      const i = (y * SS + j) * n + x * SS + k;
      for (let c = 0; c < 3; c++) sum[c] += colour[i * 3 + c];
      a += alpha[i];
    }
    if (!a) continue;
    const at = (y * size + x) * 4;
    for (let c = 0; c < 3; c++) out[at + c] = Math.round(sum[c] / a);
    out[at + 3] = Math.round((a / (SS * SS)) * 255);
  }
  return out;
}
