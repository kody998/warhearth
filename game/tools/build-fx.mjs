// Builds the effect atlases from the CC0 sprites in assets-src/oga (Kenney particle pack, bullet hole by musdasch).
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
const K = 'assets-src/oga/x_kenney_particlePack/PNG/',
  OUT = 'public/assets/fx/';
mkdirSync(OUT, { recursive: true });
const gray = async (p, n, rot = 0) => {
  const { data } = await sharp(p)
    .rotate(rot, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .resize(n, n, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const g = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) g[i] = ((data[i * 4] / 255) * data[i * 4 + 3]) / 255;
  return g;
};
const save = (px, w, h, f, q = 92) =>
  sharp(Buffer.from(px.buffer), { raw: { width: w, height: h, channels: 4 } })
    .webp({ quality: q, alphaQuality: 95, effort: 6 })
    .toFile(OUT + f);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
let seed = 77;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const atlas = async (cells, n, cols, shade, f, q) => {
  const rows = Math.ceil(cells.length / cols),
    W = n * cols,
    o = new Uint8ClampedArray(W * n * rows * 4);
  for (let c = 0; c < cells.length; c++) {
    const ox = (c % cols) * n,
      oy = ((c / cols) | 0) * n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const v = shade(cells[c], y * n + x, x / n - 0.5, y / n - 0.5, c);
        o.set(
          v.map((k) => k * 255),
          ((oy + y) * W + ox + x) * 4,
        );
      }
  }
  await save(o, W, n * rows, f, q);
  console.log(f, W, n * rows);
};
/** Burning powder: deep orange at the edge, white-hot in the middle. */
const heat = (v) => [clamp(v * 2.6), clamp(v * 1.9 - 0.16), clamp(v * 1.7 - 0.62)];
{
  const n = 256,
    s = await Promise.all(['scorch_01', 'scorch_02', 'scorch_03', 'fire_01'].map((f) => gray(K + f + '.png', n)));
  const m = await gray(K + 'fire_01.png', n, 90);
  await atlas(
    s,
    n,
    2,
    (g, i, x, y, c) => {
      const r = Math.hypot(x, y) * 2,
        core = Math.exp(-r * r * 14) * 0.8,
        v = clamp((g[i] * (c === 3 ? 0.9 : 1.25) + m[i] * 0.35 * (1 - r) + core) * clamp(1.15 - r));
      return [...heat(v), 1];
    },
    'flash.webp',
  );
}
{
  const n = 256,
    s = await Promise.all(['muzzle_01', 'muzzle_02', 'muzzle_03', 'muzzle_05'].map((f) => gray(K + f + '.png', n)));
  await atlas(
    s,
    n,
    2,
    (g, i, x, y) => {
      const v = clamp(g[i] * 1.15 * clamp((0.5 - Math.abs(x)) * 8) * clamp((0.5 - Math.abs(y)) * 10));
      return [...heat(v), 1];
    },
    'flashside.webp',
  );
}
{
  const n = 256,
    s = await Promise.all(['smoke_01', 'smoke_04', 'smoke_07', 'smoke_08'].map((f) => gray(K + f + '.png', n)));
  await atlas(
    s,
    n,
    2,
    (g, i, x, y) => {
      const r = Math.hypot(x, y) * 2,
        a = clamp(g[i] * 1.35 * clamp((1 - r) * 3));
      const l = 0.62 + 0.38 * clamp(g[i] * 1.2 - y * 0.5);
      return [l, l, l, a];
    },
    'smoke.webp',
    88,
  );
}
{
  const n = 128,
    s = await Promise.all(['dirt_01', 'dirt_02', 'dirt_03', 'dirt_01'].map((f, i) => gray(K + f + '.png', n, i * 90)));
  await atlas(
    s,
    n,
    2,
    (g, i) => {
      const a = clamp(g[i] * 1.5);
      return [0.6 + 0.4 * g[i], 0.6 + 0.4 * g[i], 0.6 + 0.4 * g[i], a];
    },
    'debris.webp',
  );
}
// Decals: chipped masonry, punched steel, split wood, blood.
{
  const n = 256,
    hole = await sharp('assets-src/oga/bullet_hole_0.png').resize(n, n).ensureAlpha().raw().toBuffer(),
    d = await gray(K + 'dirt_02.png', n),
    d3 = await gray(K + 'dirt_03.png', n),
    sm = await gray(K + 'smoke_08.png', n);
  const ang = Array.from({ length: 64 }, rnd),
    jag = (a, k) => {
      const u = (a / 6.28318 + 0.5) * k,
        i = Math.floor(u),
        f = u - i,
        s = f * f * (3 - 2 * f);
      const m = (j) => ang[((j % k) + k) % k];
      return m(i) * (1 - s) + m(i + 1) * s;
    };
  await atlas(
    [0, 1, 2, 3],
    n,
    2,
    (_, i, x, y, c) => {
      const r = Math.hypot(x, y) * 2,
        a = Math.atan2(y, x);
      if (c === 0) {
        const L = hole[i * 4] / 255,
          al = hole[i * 4 + 3] / 255,
          chip = 0.34 + 0.3 * jag(a, 13),
          rim = clamp((chip - r) * 9),
          dark = clamp((0.17 + 0.05 * jag(a, 9) - r) * 14),
          dust = clamp((0.95 - r) * 1.1) * 0.32;
        const v = 0.5 + 0.3 * jag(a + r * 0.6, 21) - 0.22 * clamp(-(x + y) * 3) + L * 0.25;
        const col = v * (1 - dark) + 0.02 * dark;
        return [col, col * 0.96, col * 0.9, Math.max(dark, rim * 0.95, dust * al)];
      }
      if (c === 1) {
        const R = 0.16 + 0.025 * jag(a, 7),
          dark = clamp((R - r) * 26),
          lip = clamp(1 - Math.abs(r - R - 0.035) * 22),
          scr = clamp((0.52 + 0.3 * jag(a, 29) - r) * 5) * clamp((r - R) * 20),
          v = 0.62 + 0.3 * (-(x + y) * 2) * lip;
        const col = dark ? v * (1 - dark) + 0.01 * dark : v;
        return [col, col * 0.98, col * 0.95, Math.max(dark, lip, scr * 0.42)];
      }
      if (c === 2) {
        const e = Math.hypot(x * 2.1, y * 0.85) * 2,
          R = 0.2 + 0.2 * jag(a, 19),
          dark = clamp((0.17 - Math.hypot(x * 1.2, y) * 2) * 18),
          sp = clamp((R * 1.9 - e) * 8),
          v = 0.58 + 0.28 * jag(a, 41);
        const col = v * (1 - dark);
        return [col, col * 0.78, col * 0.52, Math.max(dark, sp * 0.92)];
      }
      const v = clamp(
        d[i] * 1.5 + d3[i] * 0.5 * clamp(1 - r) + clamp((0.45 + 0.2 * jag(a, 11) - r) * 6) * (0.7 + 0.3 * sm[i]),
      );
      return [0.23 - 0.08 * sm[i], 0.008, 0.006, clamp(v * clamp((1 - r) * 5)) * 0.92];
    },
    'decals.webp',
  );
}
