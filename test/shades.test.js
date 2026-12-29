// The Dragon Shield colors, the Magic card sleeves, and what the server lets through.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { SHADES, CARDART, shade, shadesOf } from '../shared/shades.js';
import { MATS } from '../shared/mats.js';
import { createState, addPlayer, act } from '../shared/engine.js';
test('every shade has its own id, a name and a real color', () => { const all = Object.keys(SHADES).flatMap(shadesOf); assert.equal(all.length, 75); assert.equal(new Set(all.map(t => t.id)).size, all.length); for (const t of all) { assert.match(t.id, /^ds:[a-z]+-[a-z-]+$/); assert.ok(t.name); assert.match(t.color, /^(?:#[0-9a-f]{6}|clear|smoke)$/); if (t.inside) assert.match(t.inside, /^#[0-9a-f]{6}$/); assert.equal(shade(t.id), t); } for (const [k, [, l]] of Object.entries(SHADES)) assert.equal(new Set(l.map(x => x[1])).size, l.length, k); assert.equal(shade('ds:matte-nope'), undefined); });
test('two-colored sleeves have a color inside', () => { for (const t of shadesOf('dual')) assert.ok(t.inside, t.name); });
test('card sleeves name the artist and use a picture the game accepts', () => { const l = CARDART.flatMap(([, x]) => x); assert.equal(l.length, 31); for (const [n, by, u] of l) { assert.ok(n && by); assert.match(u, /^https:\/\/cards\.scryfall\.io\/art_crop\/[\w./?-]{1,200}$/); } });
test('every painting is there, big and small', () => { for (const m of MATS) for (const f of [`${m.id}.jpg`, `s/${m.id}.jpg`]) assert.ok(existsSync(new URL('../public/assets/mats/' + f, import.meta.url)), f); });
test('the server takes every sleeve in the list and nothing else', () => { const s = createState('TEST'), h = []; addPlayer(s, 'a', { name: 'Umbra' }); const p = s.players.a, put = v => { act(s, 'a', { a: 'profile', sleeve: v }, h); return p.sleeve; }; for (const v of ['ds:dual-soul-petrol', 'ds:clear-smoke', 'mat:hunters', 'art:' + CARDART[0][1][0][2]]) assert.equal(put(v), v); for (const v of ['ds:matte-nope', 'ds:', 'ds:<img>', 'ds:__proto__']) assert.notEqual(put(v), v); });
