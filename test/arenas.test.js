// The arenas: which one a game is played in, what stands on its table, and that everybody at the table sees the same.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs'; import { mkdtemp, rm } from 'node:fs/promises'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import WebSocket from 'ws';
import { ARENAS, PLACES, isPlace, choice, travel, placeOf, topOf, spots, touch } from '../shared/arenas.js'; import { createState, addPlayer, act, view } from '../shared/engine.js'; import { STARTERS } from './starters.js';
const at = p => new URL('../public/' + p, import.meta.url), json = p => JSON.parse(readFileSync(at(p), 'utf8'));

test('every arena has everything it is made of', () => {
  assert.equal(PLACES.length, 6); const every = PLACES.flatMap(k => ARENAS[k].kit); assert.equal(new Set(every).size, 18, 'no two arenas share a thing');
  for (const k of PLACES) { assert.ok(ARENAS[k].name && ARENAS[k].say && ARENAS[k].play); assert.ok(existsSync(at(`assets/arena/${k}/pic.webp`)), k + ' has a picture to choose it by'); 
    const need = [...['table', 'shine', 'hall', 'floor'].flatMap(x => [x + '.webp', x + '-s.webp']), 'things.bin', ...(k === 'vault' ? [] : ['air.mp3'])], dir = k === 'vault' ? 'assets/vault/' : `assets/arena/${k}/`; for (const f of need) assert.ok(existsSync(at(dir + f)), `${k}/${f}`);
    const b = readFileSync(at(dir + 'things.bin')), n = b.readUInt32LE(0), { kinds, n: pts, i: ix } = JSON.parse(b.subarray(4, 4 + n).toString()); assert.equal(b.length, 4 + n + pts * 24 + ix * 2, k + ' is whole'); assert.ok(ix / 3 < 64000, `${k}: ${ix / 3} triangles are few enough for a phone`);
    for (const t of ARENAS[k].kit) { const x = kinds[t]; assert.ok(x?.parts[''], `${k} has its ${t}`); for (const p of Object.keys(x.hinge)) if (p && !['clam_pearl', 'skulls_eyes', 'lantern_core', 'bloom_heart'].includes(`${t}_${p}`)) assert.ok(x.parts[p], `${t} has its ${p}`); } }
});
test('every sound the things on the table make is really there', () => {
  const src = readFileSync(at('js/arena.js'), 'utf8'), have = new Set([...Object.keys(json('assets/sfx/sfx.json')), ...Object.keys(json('assets/sfx/arena.json'))]), used = new Set([...src.matchAll(/snd\((?:[^'()]*\? *)?'([a-z]+)'(?: *: *'([a-z]+)')?/g)].flatMap(m => [m[1], m[2]].filter(Boolean)));
  assert.ok(used.size > 20); for (const n of used) assert.ok(have.has(n), n); for (const k of PLACES) for (const t of ARENAS[k].kit) assert.match(src, new RegExp(`^  ${t}: \\{`, 'm'), t);
});
test('a host can pick one place, or somewhere new every game', () => {
  assert.equal(choice('tide'), 'tide'); assert.equal(choice('any'), 'any'); for (const x of [null, undefined, 'moon', 7, {}, '__proto__', 'constructor', ['tide']]) { assert.equal(choice(x), 'vault'); assert.equal(isPlace(x), false); }
  const s = { arena: 'any' }, seen = new Set(); let was = null; for (let i = 0; i < 300; i++) { const p = travel(s); assert.ok(isPlace(p)); assert.notEqual(p, was, 'never the same twice in a row'); assert.equal(placeOf(s), p); seen.add(was = p); } assert.equal(seen.size, 6);
  s.arena = 'dawn'; assert.equal(travel(s), 'dawn'); assert.equal(travel(s), 'dawn'); assert.equal(placeOf({}), 'vault'); assert.equal(placeOf(null), 'vault'); assert.equal(placeOf({ arena: 'any' }), 'vault');
});
test('the same thing stands in the same gap for everybody', () => {
  const turn = a => ((a / (2 * Math.PI)) % 1 + 1) % 1; // chairs are spread evenly: chair k sits k/n of the way round
  for (let n = 1; n <= 6; n++) { const maps = []; for (let me = 0; me < n; me++) { const l = spots(n, me); assert.equal(new Set(l.map(x => x[4])).size, l.length, 'every thing has its own number'); assert.ok(l.length >= 3 && l.length <= 6); if (n > 1) assert.ok(new Set(l.map(x => x[2])).size === 3, `all three kinds at a table of ${n}`);
      maps.push(new Map(l.map(([a, d, k, z, id]) => [id, { w: turn(a - me * 2 * Math.PI / n), d, k, z }]))); }
    for (const m of maps) for (const [id, x] of m) { const y = maps[0].get(id), gap = Math.abs(x.w - y.w); assert.equal(x.k, y.k, `${n} players, thing ${id}`); assert.equal(x.d, y.d); assert.equal(x.z, y.z); assert.ok(Math.min(gap, 1 - gap) < 1e-9 , `${n} players, thing ${id} stands in one place`); } }
});
test('only a real touch is passed on', () => {
  assert.deepEqual(touch({ t: 'poke', i: 2, k: 1, v: 3, evil: 'x' }), { i: 2, k: 1, v: 3 }); assert.deepEqual(touch({ i: 0 }), { i: 0, k: 0, v: 0 });
  for (const m of [null, {}, { i: -1 }, { i: 99 }, { i: 1.5 }, { i: '1' }, { i: 1, k: 'x' }, { i: 1, v: 1e9 }, { i: NaN }]) assert.equal(touch(m), null, JSON.stringify(m));
});
test('the host sets the arena, and nobody else', () => {
  const s = createState('T'); for (const i of ['a', 'b']) { addPlayer(s, i, { name: i }); act(s, i, { a: 'setDeck', deck: STARTERS[0] }); act(s, i, { a: 'ready', v: true }); }
  act(s, 'a', { a: 'settings', arena: 'crypt' }); assert.equal(view(s, 'b').view.settings.arena, 'crypt'); try { act(s, 'b', { a: 'settings', arena: 'tide' }); } catch { /* told off */ } assert.equal(s.settings.arena, 'crypt');
  act(s, 'a', { a: 'start' }); assert.equal(placeOf(view(s, 'b').view.settings), 'crypt'); const life = s.players.b.life; act(s, 'a', { a: 'settings', arena: 'any' }); assert.notEqual(s.settings.place, 'crypt', 'moves on at once'); act(s, 'a', { a: 'settings', arena: 'grove' }); assert.equal(s.settings.place, 'grove'); assert.equal(s.players.b.life, life);
  act(s, 'a', { a: 'settings', arena: 'nowhere' }); assert.equal(s.settings.arena, 'vault');
});
test('any table can stand in any arena, and the host decides both', () => {
  const s = createState('T'); for (const i of ['a', 'b']) { addPlayer(s, i, { name: i }); act(s, i, { a: 'setDeck', deck: STARTERS[0] }); act(s, i, { a: 'ready', v: true }); } const at = () => { const x = view(s, 'b').view.settings; return `${placeOf(x)} ${topOf(x)}`; };
  act(s, 'a', { a: 'settings', arena: 'crypt' }); act(s, 'a', { a: 'settings', table: 'dawn' }); try { act(s, 'b', { a: 'settings', table: 'tide' }); } catch { /* told off */ } assert.equal(s.settings.table, 'dawn'); act(s, 'a', { a: 'start' }); assert.equal(at(), 'crypt dawn');
  act(s, 'a', { a: 'settings', table: 'grove' }); assert.equal(at(), 'crypt grove', 'only the table changes'); act(s, 'a', { a: 'settings', arena: 'ember' }); assert.equal(at(), 'ember grove', 'only the arena changes');
  act(s, 'a', { a: 'settings', table: 'own' }); assert.equal(at(), 'ember ember'); act(s, 'a', { a: 'settings', arena: 'tide' }); assert.equal(at(), 'tide tide', 'its own table comes along');
  act(s, 'a', { a: 'settings', table: 'nonsense' }); assert.equal(at(), 'tide tide'); act(s, 'a', { a: 'settings', table: 'any' }); assert.ok(isPlace(s.settings.top)); const top = s.settings.top; act(s, 'a', { a: 'settings', arena: 'vault' }); assert.equal(at(), `vault ${top}`);
  const x = { arena: 'any', table: 'any' }; for (let i = 0, was = {}; i < 200; i++) { travel(x); assert.notEqual(x.place, was.place); assert.notEqual(x.top, was.top); was = { ...x }; } assert.equal(topOf({}), 'vault'); assert.equal(topOf({ arena: 'any' }), 'vault'); assert.equal(topOf({ place: 'dawn' }), 'dawn');
});

// ---- over the network
const PORT = 20000 + Math.floor(Math.random() * 20000), base = `http://localhost:${PORT}`; let dir, server, code; const P = [];
class Player {
  constructor(name) { this.name = name; this.pokes = []; }
  open() { this.ws = new WebSocket(`ws://localhost:${PORT}/ws`); this.ws.on('open', () => this.send({ t: 'join', code, name: this.name })); this.ws.on('message', d => { const m = JSON.parse(d); if (m.t === 'joined') this.pid = m.pid; if (m.t === 'state') this.view = m.view; if (m.t === 'poke') this.pokes.push(m); }); return this.until(() => this.view); }
  send(m) { this.ws.send(JSON.stringify(m)); } act(a) { this.send({ t: 'act', act: a }); }
  async until(f, ms = 4000) { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error(`${this.name} timed out: ${f}`); await new Promise(r => setTimeout(r, 10)); } }
}
const rest = ms => new Promise(r => setTimeout(r, ms));
before(async () => { dir = await mkdtemp(join(tmpdir(), 'wh-')); Object.assign(process.env, { PORT: String(PORT), DATA_DIR: dir, QUIET: '1', RULES_HOME: join(dir, 'none') }); ({ server } = await import('../server/index.js')); await new Promise(r => (server.listening ? r() : server.once('listening', r))); code = (await (await fetch(base + '/api/rooms', { method: 'POST' })).json()).code; });
after(async () => { P.forEach(p => p.ws?.terminate()); server.close(); server.closeAllConnections?.(); await rm(dir, { recursive: true, force: true }); setTimeout(() => process.exit(), 50).unref(); });
test('touching a thing is seen by the others, but not by you, and can’t be spammed', async () => {
  for (const n of ['Ana', 'Bo', 'Cy']) { const p = new Player(n); P.push(p); await p.open(); } const [a, b, c] = P; a.act({ a: 'settings', arena: 'tide' }); await c.until(() => c.view.settings.arena === 'tide');
  a.send({ t: 'poke', i: 1, k: 0, v: 0 }); await rest(120); assert.equal(b.pokes.length, 0, 'there is no table yet in the lobby');
  P.forEach((p, i) => { p.act({ a: 'setDeck', deck: STARTERS[i] }); p.act({ a: 'ready', v: true }); }); await a.until(() => a.view.order.every(i => a.view.players[i].ready)); a.act({ a: 'start' }); for (const p of P) await p.until(() => p.view.status !== 'lobby'); for (const p of P) assert.equal(placeOf(p.view.settings), 'tide');
  a.send({ t: 'poke', i: 1, k: 2, v: 1, name: '<b>' }); await b.until(() => b.pokes.length); await c.until(() => c.pokes.length); assert.deepEqual(b.pokes[0], { t: 'poke', pid: a.pid, i: 1, k: 2, v: 1 }); assert.equal(a.pokes.length, 0);
  a.send({ t: 'poke', i: 'x' }); a.send({ t: 'poke' }); for (let i = 0; i < 40; i++) a.send({ t: 'poke', i: 2, k: 0, v: 0 }); await rest(250); assert.ok(b.pokes.length <= 4, `${b.pokes.length} got through`); c.send({ t: 'poke', i: 0, k: 0, v: 0 }); await a.until(() => a.pokes.length === 1);
});
