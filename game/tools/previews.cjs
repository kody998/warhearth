// Makes the pictures and clips the menus show. Needs Playwright, ffmpeg, and `npm run dev` running on port 5199.
//   node tools/previews.cjs maps <map> [view ...]        four stills of a map, from the camera spots it lists
//   node tools/previews.cjs mode '<shot>' <first> <last> <dir>    frames of a bot match; the shot is as in tools/clip.cjs, with "mode"
//   node tools/previews.cjs join <mode> <dir>             the frames as a silent clip, with its first frame as the poster
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const UI = path.join(__dirname, '../public/assets/ui');
const PORT = process.env.PORT || 5199;
const FPS = 24;
const flags = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog'];
async function open(w, h, q) {
  const b = await chromium.launch({ args: flags });
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.setDefaultTimeout(300000);
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto(`http://127.0.0.1:${PORT}/?dev&manual&gl&q=${q}`);
  await p.waitForFunction(() => document.title === 'ready' || document.title === 'error');
  await p.evaluate(async () => (window.C = await import('/dev/capture.ts')));
  return { b, p };
}
async function maps(id, ...views) {
  const { b, p } = await open(1280, 720, 'high');
  await p.evaluate((m) => C.stage(m), id);
  fs.mkdirSync(path.join(UI, 'maps'), { recursive: true });
  for (const n of views.length ? views.map(Number) : [0, 1, 2, 3]) {
    await p.evaluate((n) => C.view(n), n);
    const png = path.join(UI, `maps/${id}-${n}.png`);
    await p.screenshot({ path: png });
    execFileSync('python3', [
      '-c',
      `from PIL import Image\nImage.open(${JSON.stringify(png)}).convert('RGB').save(${JSON.stringify(png.replace('.png', '.webp'))},quality=80,method=6)`,
    ]);
    fs.unlinkSync(png);
  }
  await b.close();
}
async function mode(json, first, last, dir) {
  const shot = JSON.parse(json);
  fs.mkdirSync(dir, { recursive: true });
  const { b, p } = await open(800, 450, 'medium');
  await p.evaluate((m) => C.stage(m), shot.map);
  // Only what says how the mode works: objectives and names, no counters too small to read.
  await p.addStyleTag({
    content:
      '#hud > :not(.marks):not(.tags):not(.cross):not(.scope):not(.hits){display:none!important}#hud{--u:.72px!important}',
  });
  await p.evaluate(([s, f]) => C.begin(s, f), [shot, FPS]);
  await p.evaluate((n) => {
    for (let i = n - 6; i <= n; i++) {
      C.seek(i);
      C.draw();
    }
  }, +first);
  for (let i = +first; i < +last; i++) {
    await p.evaluate((n) => {
      C.seek(n);
      C.draw();
    }, i);
    await p.screenshot({ path: `${dir}/${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 95 });
  }
  await b.close();
}
function join(id, dir) {
  const out = path.join(UI, 'modes');
  fs.mkdirSync(out, { recursive: true });
  const enc = (pass) =>
    execFileSync('ffmpeg', [
      ...['-y', '-loglevel', 'error', '-framerate', String(FPS), '-pattern_type', 'glob', '-i', `${dir}/*.jpg`],
      ...[
        '-c:v',
        'libvpx-vp9',
        '-b:v',
        '0',
        '-crf',
        '41',
        '-deadline',
        'good',
        '-cpu-used',
        '3',
        '-row-mt',
        '1',
        '-pix_fmt',
        'yuv420p',
        '-an',
      ],
      ...[
        '-pass',
        String(pass),
        '-passlogfile',
        `${dir}/pass`,
        ...(pass === 1 ? ['-f', 'null', '-'] : [`${out}/${id}.webm`]),
      ],
    ]);
  enc(1);
  enc(2);
  const first = path.join(
    dir,
    fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.jpg'))
      .sort()[0],
  );
  execFileSync('python3', [
    '-c',
    `from PIL import Image\nImage.open(${JSON.stringify(first)}).save(${JSON.stringify(`${out}/${id}.webp`)},quality=78,method=6)`,
  ]);
}
const [, , what, ...a] = process.argv;
Promise.resolve({ maps, mode, join }[what](...a)).catch((e) => {
  console.error(e.message);
  process.exit(1);
});
