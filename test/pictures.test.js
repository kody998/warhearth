// Every picture the menus ask for is really there, in both looks of the first screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const at = p => new URL('../public/' + p, import.meta.url), read = p => readFileSync(at(p), 'utf8');
test('every picture in the styles exists', () => {
  for (const f of ['app', 'menu']) for (const [, u] of read(`css/${f}.css`).matchAll(/url\(["']?([^)"']+)["']?\)/g)) if (!/^(?:data:|#|https?:)/.test(u)) assert.ok(existsSync(new URL(u, at('css/'))), `${f}.css asks for ${u}`);
});
test('the card menu has a frame for every colour a deck can be, and its own table and coins', () => {
  for (const c of 'wubrgmc') assert.ok(existsSync(at(`assets/menu/card-${c}.webp`)), `no frame for ${c}`); for (const n of ['play', 'wide', 'small', 'coin2', 'desk2', 'deskp2', 'deskd2', 'deskpd2']) assert.ok(existsSync(at(`assets/menu/${n}.webp`)), `no ${n}`);
});
test('both looks can be chosen in the settings, and a link can switch', () => { assert.match(read('js/menu.js'), /'Magic card'/); assert.match(read('js/app.js'), /q\.get\('menu'\)/); });
