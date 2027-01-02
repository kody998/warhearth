// The doors on the way into a game fill the whole screen: every cut of them has to be as large as the screens it's for, and the page has to fetch the one it shows.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, statSync } from 'node:fs';
const dir = new URL('../public/', import.meta.url), file = n => new URL(`assets/ui/${n}.webp`, dir);
const size = n => { const b = readFileSync(file(n)); assert.equal(b.toString('latin1', 12, 16), 'VP8 ', n); return [b.readUInt16LE(26) & 16383, b.readUInt16LE(28) & 16383]; };
test('the doors are as sharp as the screens they’re for', () => {
  const [w, h] = size('gates'), [mw, mh] = size('gates-m'), [pw, ph] = size('gates-p');
  assert.ok(w >= 3456, `a 16-inch MacBook shows 3456 across, the picture has ${w}`); assert.ok(ph >= 2796, `a big iPhone shows 2796 from top to bottom, the picture has ${ph}`); assert.ok(mh >= 2600, `an iPad: ${mh}`);
  assert.ok(Math.abs(w / h - 10 / 6.72) < .005 && Math.abs(mw / mh - 10 / 12) < .005 && Math.abs(pw / ph - 6.8 / 12) < .005, 'each has the shape the page gives it');
  for (const [n, most] of [['gates', 1800], ['gates-m', 1500], ['gates-p', 1100], ['gates-s', 60]]) assert.ok(statSync(file(n)).size < most * 1024, `${n} is a quick download`);
});
test('the page fetches ahead of time the same cut of the doors that it shows', () => {
  const css = readFileSync(new URL('css/app.css', dir), 'utf8'), js = readFileSync(new URL('js/show.js', dir), 'utf8');
  assert.match(css, /@media\(min-aspect-ratio:3\/2\)\{\.gates\{[^}]*ui\/gates\.webp/); assert.match(css, /@media\(max-aspect-ratio:14\/25\)\{\.gates\{[^}]*ui\/gates-p\.webp/); assert.match(css, /\.gates\{--gk:1;[^}]*ui\/gates-m\.webp/);
  assert.match(js, /min-aspect-ratio:3\/2\)'\)\.matches \? '' : matchMedia\('\(max-aspect-ratio:14\/25\)'\)\.matches \? '-p' : '-m'/);
});
