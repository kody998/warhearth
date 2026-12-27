// Draws the picture of every gun used on the menus, from the game's own models. Needs Playwright, and `npm run dev` running on port 5199.
//   node tools/thumbs.cjs [gun ...]
// Each gun is lit on the armoury bench with the room switched off; darkness outside its outline becomes transparency.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, '../public/assets/ui/guns');
const flags = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog'];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: flags });
  const p = await b.newPage({ viewport: { width: 1024, height: 512 } });
  p.setDefaultTimeout(180000);
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('http://127.0.0.1:5199/dev/bench.html?cut&x=0&y=0&fill=0.94');
  await p.waitForFunction(() => ['ready', 'error'].includes(document.title));
  const all = await p.evaluate(() => window.guns);
  const want = process.argv.slice(2);
  for (const g of all.filter((x) => !want.length || want.includes(x))) {
    const url = await p.evaluate((x) => window.cut(x), g);
    const png = path.join(out, g + '.png');
    fs.writeFileSync(png, Buffer.from(url.split(',')[1], 'base64'));
    execFileSync('python3', [
      '-c',
      `from PIL import Image\nim=Image.open(${JSON.stringify(png)})\nim.resize((512,256),Image.LANCZOS).save(${JSON.stringify(path.join(out, g + '.webp'))},quality=84,method=6)`,
    ]);
    fs.unlinkSync(png);
  }
  await b.close();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
