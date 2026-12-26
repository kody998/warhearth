// Splits the 4K HDRI into a sharp 8-bit sky dome (square-root encoded), a small HDR environment, and lighting data for the baker.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const id = 'wasteland_clouds_puresky';
const b = fs.readFileSync(`${root}/assets-src/polyhaven/hdri/${id}.hdr`);
let p = 0;
const line = () => {
  let s = '';
  while (b[p] !== 10) s += String.fromCharCode(b[p++]);
  p++;
  return s;
};
let l;
while ((l = line()) !== '');
const [, h, , w] = line().split(' ').map(Number);
const px = new Float32Array(w * h * 3),
  row = Buffer.alloc(w * 4);
for (let y = 0; y < h; y++) {
  p += 4;
  for (let c = 0; c < 4; c++)
    for (let x = 0; x < w;) {
      let n = b[p++];
      if (n > 128) {
        n -= 128;
        const v = b[p++];
        while (n--) row[x++ * 4 + c] = v;
      } else while (n--) row[x++ * 4 + c] = b[p++];
    }
  for (let x = 0; x < w; x++) {
    const e = row[x * 4 + 3],
      f = e ? 2 ** (e - 136) : 0;
    for (let c = 0; c < 3; c++) px[(y * w + x) * 3 + c] = row[x * 4 + c] * f;
  }
}
let best = 0,
  bi = 0;
for (let y = 4; y < h / 2; y += 1)
  for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3,
      L = px[i] + px[i + 1] + px[i + 2];
    if (L > best) {
      best = L;
      bi = y * w + x;
    }
  }
const dir = (x, y) => {
  const th = ((y + 0.5) / h) * Math.PI,
    ph = ((x + 0.5) / w) * 2 * Math.PI;
  return [-Math.sin(th) * Math.cos(ph), Math.cos(th), -Math.sin(th) * Math.sin(ph)];
}; // three.js equirect convention
const sun = dir(bi % w, (bi / w) | 0);
let avg = [0, 0, 0],
  ws = 0;
for (let y = 0; y < h / 2; y += 4)
  for (let x = 0; x < w; x += 4) {
    const s = Math.sin(((y + 0.5) / h) * Math.PI) * Math.cos(((y + 0.5) / h) * Math.PI),
      i = (y * w + x) * 3;
    ws += s;
    for (let c = 0; c < 3; c++) avg[c] += Math.min(px[i + c], 12) * s;
  }
avg = avg.map((v) => v / ws);
console.log({ w, h, sun, peak: best / 3, avg, elevation: Math.asin(sun[1]) * 57.3 });
const K = 6; // dome range: value = (texel^2) * K
const dh = Math.round(h * 0.53),
  out = Buffer.alloc(w * dh * 3);
for (let i = 0; i < w * dh * 3; i++) out[i] = Math.min(255, Math.sqrt(Math.min(px[i], K) / K) * 255 + Math.random());
fs.mkdirSync(`${root}/public/assets/sky`, { recursive: true });
await sharp(out, { raw: { width: w, height: dh, channels: 3 } })
  .webp({ quality: 93, smartSubsample: true })
  .toFile(`${root}/public/assets/sky/dome.webp`);
// 1024x512 linear environment, sun disc clamped: the sun itself is a separate shadowed light. Below the horizon is ground bounce.
const ew = 1024,
  eh = 512,
  k = w / ew,
  env = new Float32Array(ew * eh * 3);
for (let y = 0; y < eh; y++)
  for (let x = 0; x < ew; x++)
    for (let c = 0; c < 3; c++) {
      let s = 0;
      for (let j = 0; j < k; j++)
        for (let i = 0; i < k; i++) s += Math.min(px[((y * k + j) * w + x * k + i) * 3 + c], 14);
      s /= k * k;
      if (y > eh / 2) {
        const t = Math.min(1, (y - eh / 2) / 24);
        s = s * (1 - t) + avg[c] * [0.2, 0.185, 0.165][c] * t;
      }
      env[(y * ew + x) * 3 + c] = s;
    }
const rgbe = Buffer.alloc(ew * eh * 4);
for (let i = 0; i < ew * eh; i++) {
  const m = Math.max(env[i * 3], env[i * 3 + 1], env[i * 3 + 2], 1e-9),
    e = Math.ceil(Math.log2(m)),
    f = 2 ** -e * 255;
  for (let c = 0; c < 3; c++) rgbe[i * 4 + c] = Math.min(255, env[i * 3 + c] * f);
  rgbe[i * 4 + 3] = e + 128;
}
fs.writeFileSync(
  `${root}/public/assets/sky/env.hdr`,
  Buffer.concat([Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${eh} +X ${ew}\n`), rgbe]),
);
fs.writeFileSync(
  `${root}/src/sim/sky.json`,
  JSON.stringify({ sun: sun.map((v) => +v.toFixed(5)), avg: avg.map((v) => +v.toFixed(4)), domeK: K, domeV: dh / h }),
);
for (const f of ['dome.webp', 'env.hdr'])
  console.log(f, (fs.statSync(`${root}/public/assets/sky/${f}`).size / 1024) | 0, 'k');
