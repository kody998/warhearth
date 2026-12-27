// Records bot-driven footage offline, one exact frame at a time. Needs Playwright, and `npm run dev` running on port 5199.
//   node tools/clip.cjs frames '<shot>' <first> <last> <outDir> [fps] [width] [height] [quality]
//   node tools/clip.cjs sound '[<shot>, ...]' <out.wav>
// A shot is {"seed": 21, "id": 0, "from": 16.5, "len": 18}, with "map" for any map but Corrow Close; tools/scout.ts finds good ones. Several `frames` runs can share one shot.
const { chromium } = require('playwright');
const fs = require('fs');
const [, , mode, json, ...rest] = process.argv;
const shot = JSON.parse(json);
const flags = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog'];
async function open(w, h, q) {
  const b = await chromium.launch({ args: flags });
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(600000);
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto(`http://127.0.0.1:5199/?dev&manual&gl&q=${q}`);
  await p.waitForFunction(() => document.title === 'ready' || document.title === 'error');
  if ((await p.title()) !== 'ready') throw new Error('the game did not start');
  await p.evaluate(async () => {
    window.C = await import('/dev/capture.ts');
  });
  await p.evaluate((m) => C.stage(m), (Array.isArray(shot) ? shot[0] : shot).map);
  return { b, p };
}
async function frames(first, last, dir, fps = 60, w = 1280, h = 720, q = 'high') {
  fs.mkdirSync(dir, { recursive: true });
  const { b, p } = await open(+w, +h, q);
  await p.evaluate(([s, f]) => C.begin(s, f), [shot, +fps]);
  // A few drawn frames of lead-in fill the anti-aliasing history.
  await p.evaluate((n) => {
    for (let i = n - 11; i <= n; i++) {
      C.seek(i);
      C.draw();
    }
  }, +first);
  for (let i = +first; i < +last; i++) {
    await p.evaluate((n) => {
      C.seek(n);
      C.draw();
    }, i);
    await p.screenshot({ path: `${dir}/${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 96 });
  }
  await b.close();
}
async function sound(out) {
  const { b, p } = await open(320, 180, 'low');
  const r = await p.evaluate((s) => C.sound(s), shot);
  const d = Buffer.from(r.b64, 'base64');
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + d.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(48000, 24);
  h.writeUInt32LE(192000, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(d.length, 40);
  fs.writeFileSync(out, Buffer.concat([h, d]));
  await b.close();
}
(mode === 'sound' ? sound : frames)(...rest).catch((e) => {
  console.error(e.message);
  process.exit(1);
});
