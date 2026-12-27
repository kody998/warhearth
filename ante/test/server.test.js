// The whole thing over real sockets: two players find each other, play, and the chips add up.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { serve } from '../server/index.js';
import { BY_ID } from '../shared/cards.js';
import { check, newSeed } from '../shared/fair.js';

let dir, s, url; const on = () => { url = `http://localhost:${s.server.address().port}`; };
before(async () => { dir = mkdtempSync(join(tmpdir(), 'ante-')); s = serve({ data: dir, port: 0, key: 'k', pit: { clock: 400, away: 60, botPause: () => 1 } }); await once(s.server, 'listening'); on(); }); after(async () => { await s.close(); rmSync(dir, { recursive: true }); });
const call = async (path, token, body, h = {}) => { const r = await fetch(url + path, { method: body ? 'POST' : 'GET', headers: { ...(token && { Authorization: `Bearer ${token}` }), ...h }, body: body && JSON.stringify(body) }); return { code: r.status, ...await r.json() }; };

class Player {
  static async come(name) { const p = new Player(), j = await call('/api/join', null, { name, adult: true }); p.token = j.token; p.id = j.me.id; await p.line(); return p; }
  async line() { this.log = []; this.wake = []; this.ws = new WebSocket(url.replace('http', 'ws') + '/ws'); this.ws.on('message', d => { this.log.push(JSON.parse(d)); for (const w of this.wake.splice(0)) w(); }); await once(this.ws, 'open'); this.say({ t: 'enter', token: this.token }); await this.get(m => m.t === 'lobby' || m.t === 'match'); }
  say(m) { this.ws.send(JSON.stringify(m)); }
  async get(f, ms = 4000) { const end = Date.now() + ms; for (;;) { const i = this.log.findIndex(f); if (i >= 0) return this.log.splice(0, i + 1).at(-1); if (Date.now() > end) throw new Error('Nothing came: ' + JSON.stringify(this.log).slice(0, 400)); await Promise.race([new Promise(r => this.wake.push(r)), new Promise(r => setTimeout(r, 50))]); } }
  async sit(o) { this.say({ t: 'sit', ...o }); const { print } = await this.get(m => m.t === 'sealed'); this.print = print; this.seed = newSeed(); this.say({ t: 'ready', seed: this.seed }); }
  // Play to the end, betting whenever it's allowed.
  async play(how = v => v.options.includes('play') ? (c => c ? { do: 'play', card: c, veil: !v.me.veiled } : { do: 'pass' })(v.me.hand.find(id => BY_ID[id].cost <= v.me.blood)) : { do: ['bet', 'raise', 'call', 'check'].find(o => v.options.includes(o)) }, now) {
    for (;;) { const m = now?.view.options.length ? now : await this.get(x => x.t === 'match' && (x.end || x.view.options.length)); now = null; if (m.end) return m; const a = how(m.view); if (a) this.say({ t: 'act', a }); }
  }
  chips = async () => (await call('/api/me', this.token)).me.chips;
}

test('two players meet, play, and are paid; the shuffle checks out', async () => {
  const [a, b] = await Promise.all([Player.come('Ana'), Player.come('Bo')]); await a.sit({ ante: 10 }); await a.get(m => m.t === 'waiting'); await b.sit({ ante: 10 });
  const [x, y] = await Promise.all([a.play(), b.play()]); assert.ok(x.id && x.id === y.id); assert.equal(x.rival, 'Bo'); assert.equal(x.end.money.net + y.end.money.net, -x.end.money.fee); assert.deepEqual([await a.chips(), await b.chips()], [2000 + x.end.money.net, 2000 + y.end.money.net]);
  assert.equal(x.end.proof.print, a.print); assert.equal(x.end.proof.seed, a.seed); assert.ok(await check(x.end.proof)); assert.ok(await check(y.end.proof)); assert.ok(!JSON.stringify(x).includes(y.end.proof.secret)); assert.ok(s.house.ledger.audit().ok);
});
test('practice is free', async () => { const a = await Player.come('Cy'); await a.sit({ practice: true }); const m = await a.play(); assert.equal(m.end.money, null); assert.equal(m.practice, true); assert.equal(await a.chips(), 2000); });
test('someone who walks away is timed out, loses only what they put in, and can’t stall the match', async () => {
  const [a, b] = await Promise.all([Player.come('Dee'), Player.come('Eli')]); await a.sit({ ante: 10 }); await a.get(m => m.t === 'waiting'); await b.sit({ ante: 10 }); await b.get(m => m.t === 'match'); b.ws.terminate();
  const x = await a.play(); assert.equal(x.view.over.winner, 'me'); assert.equal(x.view.over.how, 'fold'); assert.equal(await b.chips(), 1990); assert.equal(s.pit.playing(b.id), false);
});
test('a player who drops out can come back to the same match', async () => {
  const a = await Player.come('Fay'); await a.sit({ practice: true }); await a.get(m => m.t === 'match'); a.ws.terminate(); await a.line(); a.say({ t: 'act', a: { do: 'pass' } }); const m = await a.get(x => x.t === 'match' && x.view.me.line.length); assert.equal(m.view.me.line[0], null); await a.play(undefined, m);
});
test('leaving the queue, spending while waiting, and nonsense', async () => {
  const [a, b] = await Promise.all([Player.come('Gus'), Player.come('Hal')]); await a.sit({ ante: 50 }); await a.get(m => m.t === 'waiting'); a.say({ t: 'leave' }); await a.get(m => m.t === 'lobby'); assert.equal(s.pit.waiting(a.id), false);
  await a.sit({ ante: 50 }); await a.get(m => m.t === 'waiting'); for (let i = 0; i < 5; i++) await call('/api/pack/buy', a.token, {}); await b.sit({ ante: 50 }); assert.match((await a.get(m => m.t === 'unseated')).why, /aside/); await b.get(m => m.t === 'waiting'); assert.equal(await b.chips(), 2000);
  for (const m of [{ t: 'act', a: { do: 'bet' } }, { t: 'ready', seed: 'x' }, { t: 'sit', ante: 250 }, { t: 'sit', ante: '__proto__' }]) { a.say(m); assert.ok((await a.get(x => x.t === 'no')).why); }
});
test('the door: age, tokens, the owner’s books, and files', async () => {
  assert.equal((await call('/api/join', null, { name: 'Kid' })).code, 403); assert.equal((await call('/api/me', 'wrong')).code, 401); assert.equal((await call('/api/pack/buy', null, {})).code, 401); assert.equal((await call('/api/house')).code, 403); assert.equal((await call('/api/house', null, null, { 'X-House-Key': 'kk' })).code, 403);
  const b = await call('/api/house', null, null, { 'X-House-Key': 'k' }); assert.equal(b.audit, true); assert.ok(b.players >= 8 && b.earned.table > 0 && b.earned.packs === 1500); assert.equal(b.days.reduce((n, d) => n + d.table + d.packs + d.market, 0), b.earned.table + b.earned.packs + b.earned.market);
  for (const p of ['/../server/index.js', '/%2e%2e/server/index.js', '/shared/../data/ante.db', '/fonts/bevan/..%2fpackage.json', '/data/ante.db', '/constructor']) assert.equal((await fetch(url + p)).status, 404, p); assert.equal((await fetch(url + '/shared/cards.js')).status, 200); assert.equal((await fetch(url + '/fonts/bevan/bevan-latin-400-normal.woff2')).status, 200);
});
