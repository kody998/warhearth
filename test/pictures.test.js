// Every picture the menus ask for is really there, and none of them is the old look.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { MATS } from '../shared/mats.js';
const at = p => new URL('../public/' + p, import.meta.url), read = p => readFileSync(at(p), 'utf8');
test('every picture in the styles exists', () => {
  for (const f of ['app', 'menu']) for (const [, u] of read(`css/${f}.css`).matchAll(/url\(["']?([^)"']+)["']?\)/g)) if (!/^(?:data:|#|https?:)/.test(u)) assert.ok(existsSync(new URL(u.split('?')[0], at('css/'))), `${f}.css asks for ${u}`);
});
test('every picture the pages name exists', () => {
  for (const f of readdirSync(at('js/')).filter(f => f.endsWith('.js'))) for (const [, u] of read('js/' + f).matchAll(/'(assets\/[\w/.-]+\.(?:webp|jpg|png|glb))'/g)) assert.ok(existsSync(at(u)), `${f} asks for ${u}`);
  for (const [, u] of read('index.html').matchAll(/(assets\/[\w/.-]+\.(?:png|jpg))/g)) assert.ok(existsSync(at(u)), `the page asks for ${u}`); for (const i of JSON.parse(read('manifest.webmanifest')).icons) assert.ok(existsSync(at(i.src.split('?')[0])));
});
test('the menu has its box, its seal, three plates, and a table with its candles lit and out', () => { for (const n of ['box', 'seal0', 'seal1', 'plate1', 'plate2', 'plate3', 'drawer', 'tile', 'coin', 'desk', 'deskp', 'deskd', 'deskpd', 'flag', 'key']) assert.ok(existsSync(at(`assets/menu/${n}.webp`)), `no ${n}`); });
test('every playmat is there, big and small', () => { for (const m of MATS) for (const d of ['', 's/']) assert.ok(existsSync(at(`assets/mats/${d}${m.id}.jpg`)), `no mat ${d}${m.id}`); });
test('the game goes by its new name everywhere', () => {
  const old = /shadow wizard money|money gang|great ?card/i; for (const f of ['index.html', 'manifest.webmanifest', ...readdirSync(at('js/')).map(f => 'js/' + f)]) if (/\.(?:js|html|webmanifest)$/.test(f)) assert.doesNotMatch(read(f), old, f);
  assert.match(read('index.html'), /<title>Mana Mob<\/title>/); assert.equal(JSON.parse(read('manifest.webmanifest')).short_name, 'Mana Mob');
});
test('your setup is a page of its own, one tap from the menu and from the other pages', () => { assert.match(read('js/app.js'), /setup: \(\) => setupPage/); assert.match(read('js/menu.js'), /'Your Setup'/); assert.match(read('js/menu.js'), /\['setup', 'Setup'\]/); });
// A selector left without its rule swallows the rule after it.
test('no line of the styles stops at half a rule', () => { for (const f of ['app', 'menu']) read(`css/${f}.css`).split('\n').forEach((l, i) => { l = l.trim(); if (l) assert.match(l, /(?:[{},;]|\*\/)$/, `${f}.css line ${i + 1} ends with ${l.slice(-60)}`); }); });
