// Pictures people bring to the table, commanders in the deck search, and quick hands under full rules.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readdir, utimes, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sniff, keepPicture, sweep, initUploads } from '../server/uploads.js';
import { createState, addPlayer, act, view } from '../shared/engine.js';
import { RulesGame } from '../server/rules/game.js';
const PORT = 20000 + Math.floor(Math.random() * 20000), base = `http://localhost:${PORT}`; let dir, server;
const png = (w, h, salt = 0) => { const b = Buffer.alloc(64, salt); b.set([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]); b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
const jpg = (w, h) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc2, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, ...Array(20).fill(0)]);
const webp = (w, h) => { const b = Buffer.alloc(40); b.write('RIFF', 0, 'latin1'); b.write('WEBPVP8X', 8, 'latin1'); b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3); return b; };
before(async () => { dir = await mkdtemp(join(tmpdir(), 'wh-')); Object.assign(process.env, { PORT: String(PORT), DATA_DIR: dir, QUIET: '1', RULES_HOME: join(dir, 'none') }); ({ server } = await import('../server/index.js')); await new Promise(r => (server.listening ? r() : server.once('listening', r))); });
after(async () => { server.close(); server.closeAllConnections?.(); await rm(dir, { recursive: true, force: true }); setTimeout(() => process.exit(), 50).unref(); });

test('a picture is known by what is in it, not by its name', () => {
  assert.deepEqual(sniff(png(1600, 933)), { ext: 'png', w: 1600, h: 933 }); assert.deepEqual(sniff(jpg(549, 765)), { ext: 'jpg', w: 549, h: 765 }); assert.deepEqual(sniff(webp(384, 384)), { ext: 'webp', w: 384, h: 384 });
  for (const x of ['<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>', '<!doctype html><script>alert(1)</script>        ', 'GIF89a' + 'x'.repeat(40), '']) assert.equal(sniff(Buffer.from(x)), null, x);
});
test('pictures go up, come back, and the same one is kept once', async () => {
  const up = b => fetch(base + '/api/upload', { method: 'POST', body: b }), a = await (await up(png(300, 200, 1))).json(), b = await (await up(png(300, 200, 1))).json(), c = await (await up(png(300, 200, 2))).json(); assert.match(a.url, /^\/uploads\/[0-9a-f]{32}\.png$/); assert.equal(a.url, b.url); assert.notEqual(a.url, c.url);
  const back = await fetch(base + a.url); assert.equal(back.status, 200); assert.equal(back.headers.get('content-type'), 'image/png'); assert.equal((await back.arrayBuffer()).byteLength, 64);
  for (const [b, what] of [['<script>alert(1)</script>'.padEnd(80), /JPG, PNG or WebP/], [png(9000, 200), /too large/], [png(0, 0), /too large/]]) { const r = await up(b); assert.equal(r.status, 400); assert.match((await r.json()).error, what); }
});
test('nobody can fill the disk, and old pictures go', async () => {
  const d = await mkdtemp(join(tmpdir(), 'wh-')); await initUploads(d); const now = Date.now(); for (let i = 0; i < 60; i++) await keepPicture(png(10, 10 + i, 3), 'one', now); await assert.rejects(keepPicture(png(10, 200), 'one', now), e => e.code === 429); await keepPicture(png(10, 200), 'two', now); await keepPicture(png(10, 201), 'one', now + 11 * 60e3);
  const all = await readdir(d); assert.equal(all.length, 62); const t = new Date(now - 40 * 864e5); await utimes(join(d, all[0]), t, t); assert.equal(await sweep(now), 1); assert.equal((await readdir(d)).length, 61);
  await keepPicture(png(10, 10, 3), 'three', now + 5000); assert.ok((await stat(join(d, all[1]))).size > 0); await initUploads(join(dir, 'uploads')); await rm(d, { recursive: true, force: true });
});
test('only real pictures reach the table, and taking a move back never undoes a look', () => {
  const s = createState('PICS'), pic = '/uploads/' + 'a'.repeat(32) + '.webp', h = []; addPlayer(s, 'a', { name: 'Ana' }); addPlayer(s, 'b', { name: 'Bo' }); const p = s.players.a; assert.equal(p.face, '');
  act(s, 'a', { a: 'profile', face: pic, sleeve: 'pic:' + pic, mat: { id: 'custom', url: pic } }, h); assert.equal(p.face, pic); assert.equal(p.sleeve, 'pic:' + pic); assert.equal(p.mat.url, pic);
  for (const bad of ['javascript:alert(1)', 'https://example.com/me.png', '/uploads/../index.js', '/uploads/x.svg', '"><img src=x>', 7, {}]) { act(s, 'a', { a: 'profile', face: bad, sleeve: 'pic:' + bad }, h); assert.equal(p.face, pic, String(bad)); assert.equal(p.sleeve, 'pic:' + pic, String(bad)); }
  act(s, 'a', { a: 'profile', face: 'wiz:tiger' }, h); assert.equal(p.face, 'wiz:tiger'); act(s, 'a', { a: 'profile', face: '' }, h); assert.equal(p.face, ''); act(s, 'a', { a: 'profile', face: pic }, h); assert.equal(view(s, 'b').view.players.a.face, pic); s.status = 'playing'; s.turn.n = 1; act(s, 'a', { a: 'life', pid: 'a', d: -5 }, h); assert.equal(p.life, 35); act(s, 'a', { a: 'profile', face: 'wiz:tiger' }, h); const u = act(s, 'a', { a: 'undo' }, h); assert.ok(!u.error, u.error); assert.equal(s.players.a.life, 40); assert.equal(s.players.a.face, 'wiz:tiger'); assert.equal(s.players.a.sleeve, 'pic:' + pic);
});
// The rules engine needs a moment after every choice. A second card chosen in that moment waits instead of being lost.
test('quick hands lose no cards', () => {
  const g = Object.create(RulesGame.prototype), sent = []; g.tag = k => 'c' + k; g.keys = new Map([1, 2, 3].map(k => ['c' + k, k])); g.room = { s: {} }; g.loops = { on: null, asked() {}, heard() {}, used() {} }; g.mend = { on: null }; g.same = { chose() {}, pressed() {} }; g.send = (seat, what, d) => { seat.busy = true; sent.push([what, d.key]); };
  const seat = { promptN: 5, asks: new Map(), link: {}, mirror: {}, view: { ask: { kind: 'priority', n: 5, playable: ['c1', 'c2', 'c3'], cards: [], chosen: [] } } }; g.table = { seats: new Map([['me', seat]]) }; const card = (iid, n) => g.act('me', { a: 'r', do: 'card', iid, n }), next = ask => { seat.busy = false; seat.promptN++; Object.assign(seat.view.ask, { n: seat.promptN, busy: false }, ask); return g.grant(seat); };
  card('c1', 5); card('c1', 5); card('c2', 5); assert.deepEqual(sent, [['selectCard', 1]]); assert.equal(next({ playable: ['c2'] }), true); assert.deepEqual(sent.at(-1), ['selectCard', 2]); assert.equal(next({ playable: ['c1'] }), false); assert.equal(sent.length, 2);
  card('c3', seat.promptN); card('c1', seat.promptN); assert.equal(next({ kind: 'pay', cards: [], playable: ['c1'] }), false, 'a new question is never answered by an old click'); assert.equal(sent.length, 3); assert.equal(seat.wishes.length, 0);
});
// A spell that finds nothing to aim at goes back to the hand. Its owner hears why; nobody else hears its name.
test('a spell that never left the hand is only named to its owner', () => {
  const g = Object.create(RulesGame.prototype); g.pids = { Ana: 'a', Bo: 'b' }; g.names = { defs: { d1: { name: "Heliod's Intervention" } } }; const seat = (id, cards) => ({ p: { id }, log: [], view: { cards } });
  const mine = seat('b', { x: { iid: 'x', def: 'd1', zone: 'hand', owner: 'b', ctrl: 'b' } }), other = seat('a', { x: { iid: 'x', zone: 'hand', owner: 'b', ctrl: 'b', hidden: true } }), e = { type: 'STACK_ADD', message: "Heliod's Intervention - [Couldn't add to stack, failed to target] - Destroy X target artifacts and/or enchantments." };
  g.write(mine, e); g.write(other, e); assert.equal(other.log.length, 0); assert.equal(mine.log.length, 1); assert.equal(mine.log[0].pid, 'b'); assert.match(mine.log[0].text, /had nothing to aim Heliod's Intervention at/);
  g.write(other, { type: 'LIFE', message: 'Ana loses 2 life.' }); assert.equal(other.log.length, 1, 'everything else is still written');
});
