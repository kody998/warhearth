// Six real network players at one table, against a real server.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { STARTERS } from './starters.js';
import { toss } from '../shared/dice.js';
const PORT = 20000 + Math.floor(Math.random() * 20000), base = `http://localhost:${PORT}`; let dir, server, code; const P = [];
class Player {
  constructor(name) { this.name = name; this.defs = {}; this.errors = []; this.events = []; }
  open(token = this.token) { this.token = token; this.raw = []; this.ws = new WebSocket(`ws://localhost:${PORT}/ws`); this.ws.on('open', () => this.ws.send(JSON.stringify({ t: 'join', code, token, name: this.name }))); this.ws.on('message', d => { const m = JSON.parse(d); if (m.t === 'joined') { this.token = m.token; this.pid = m.pid; } if (m.t === 'error') this.errors.push(m.message); if (m.t === 'state') { Object.assign(this.defs, m.defs); this.view = m.view; this.events.push(...(m.events || [])); this.raw.push(String(d)); } }); return this.until(() => this.view || this.errors.length); }
  act(a) { this.ws.send(JSON.stringify({ t: 'act', act: a })); }
  async until(f, ms = 4000) { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error(`${this.name} timed out: ${f}`); await new Promise(r => setTimeout(r, 10)); } }
}
before(async () => { dir = await mkdtemp(join(tmpdir(), 'wh-')); Object.assign(process.env, { PORT: String(PORT), DATA_DIR: dir, QUIET: '1', RULES_HOME: join(dir, 'none') }); // free-form play; rules.test.js covers the rules engine
  ({ server } = await import('../server/index.js')); await new Promise(r => (server.listening ? r() : server.once('listening', r))); code = (await (await fetch(base + '/api/rooms', { method: 'POST' })).json()).code; });
after(async () => { P.forEach(p => p.ws?.terminate()); server.close(); server.closeAllConnections?.(); await rm(dir, { recursive: true, force: true }); setTimeout(() => process.exit(), 50).unref(); });

test('six people sit down and a seventh is turned away', async () => {
  for (const n of ['Ana', 'Bo', 'Cy', 'Dee', 'Eli', 'Fay']) { const p = new Player(n); P.push(p); await p.open(); } await P[0].until(() => P[0].view.order.length === 6);
  const late = new Player('Gus'); await late.open(); assert.match(late.errors[0], /full|six/i); late.ws.close();
  P.forEach((p, i) => { p.act({ a: 'setDeck', deck: STARTERS[i % 3] }); p.act({ a: 'ready', v: true }); }); await P[0].until(() => P[0].view.order.every(i => P[0].view.players[i].ready));
  P[1].act({ a: 'start' }); await P[1].until(() => P[1].errors.length); assert.match(P[1].errors.pop(), /host/i);
  P[0].act({ a: 'start' }); await Promise.all(P.map(p => p.until(() => p.view.status === 'playing')));
});
test('everyone throws a die for the first turn, all six see the same numbers, and the highest starts', async () => {
  await Promise.all(P.map(async p => {
    p.top = {}; p.act({ a: 'tray' }); await p.until(() => p.view.first);
    while (p.view.first) { const f = p.view.first; Object.assign(p.top[f.k] ||= {}, f.got); if (!f.wait && f.who.includes(p.pid) && !f.got[p.pid] && p.asked !== f.k) { p.asked = f.k; const k = f.k; setTimeout(() => p.act({ a: 'throw', v: toss() }), k ? 1200 : 20); } await new Promise(r => setTimeout(r, 15)); }
  }));
  const last = Object.keys(P[0].top).at(-1), n = P[0].top[last], best = Math.max(...Object.values(n)); for (const p of P) { assert.deepEqual(p.top, P[0].top); assert.equal(p.view.turn.active, p.view.order[0]); } assert.equal(n[P[0].view.order[0]], best); assert.equal(Object.values(n).filter(x => x === best).length, 1); assert.equal(Object.keys(P[0].top[0]).length, 6);
});
test('the host names computer players and picks their decks, and nobody else can', async () => {
  const own = code, code2 = (await (await fetch(base + '/api/rooms', { method: 'POST' })).json()).code, A = new Player('Hob'), B = new Player('Ivy'); code = code2; try { await A.open(); await B.open(); } finally { code = own; }
  const bots = () => A.view.order.map(i => A.view.players[i]).filter(p => p.bot); A.act({ a: 'addBot', name: 'Mama Bones', deck: STARTERS[1] }); A.act({ a: 'addBot', name: 'ivy', deck: STARTERS[1] }); await A.until(() => bots().length === 2); assert.equal(bots()[0].name, 'Mama Bones'); assert.notEqual(bots()[1].name.toLowerCase(), 'ivy');
  const id = bots()[0].id; A.act({ a: 'editBot', pid: id, name: '  Big Osric ', deck: STARTERS[2] }); await B.until(() => B.view.players[id]?.name === 'Big Osric'); assert.equal(B.view.players[id].deck.name, STARTERS[2].name); assert.equal(B.view.players[id].ready, true);
  A.act({ a: 'editBot', pid: id, name: 'IVY' }); await A.until(() => A.errors.length); assert.match(A.errors.pop(), /already called/); B.act({ a: 'editBot', pid: id, name: 'Mine now' }); await B.until(() => B.errors.length); assert.match(B.errors.pop(), /host/i);
  A.act({ a: 'editBot', pid: B.pid, name: 'Not Ivy' }); await A.until(() => A.errors.length); assert.match(A.errors.pop(), /computer/); A.act({ a: 'editBot', pid: id, deck: { name: 'Nothing', cards: [] } }); await A.until(() => A.errors.length); assert.match(A.errors.pop(), /no cards/); assert.equal(A.view.players[id].name, 'Big Osric'); A.ws.close(); B.ws.close();
});
test('every official deck is one Commander allows: 100 cards, a commander, and one of each apart from basic lands', async () => {
  const { bundled, initPrecons, precon } = await import('../server/precons.js'), box = await bundled(), many = /any number of cards named|up to \w+ cards named/i, odd = []; await initPrecons(dir, box); const ids = Object.keys(box.decks); assert.ok(ids.length > 150);
  for (const id of ids) { const { cards } = await precon(id), n = {}; let sum = 0; for (const c of cards) { const def = box.cards[c.id]; sum += c.q; if (!/^Basic/.test(def.faces?.[0]?.type || def.type || '') && !many.test(JSON.stringify(def))) n[c.name] = (n[c.name] || 0) + c.q; } if (sum !== 100 || !cards.some(c => c.commander) || Object.values(n).some(q => q > 1)) odd.push([id, sum, ...Object.entries(n).filter(([, q]) => q > 1)]); }
  assert.deepEqual(odd, []);
});
test('nobody is sent what is in another hand or library', async () => {
  for (const p of P) { const v = p.view; for (const c of Object.values(v.cards)) if (c.zone === 'library' || (c.zone === 'hand' && c.owner !== p.pid)) assert.ok(c.hidden && !c.def, `${p.name} can see a ${c.zone} card`); for (const o of v.order) if (o !== p.pid) for (const i of v.players[o].zones.hand) assert.ok(!v.cards[i] || v.cards[i].hidden); assert.equal(typeof v.players[p.pid].zones.library, 'number'); }
  P.forEach(p => p.act({ a: 'keep', bottom: [] })); await Promise.all(P.map(p => p.until(() => p.view.turn.n === 1)));
});
test('a card played by one is seen by all six, and only the owner may play from a hand', async () => {
  const a = P.find(p => p.pid === P[0].view.turn.active), b = P.find(p => p !== a), i = a.view.players[a.pid].zones.hand[0];
  b.errors.length = 0; b.act({ a: 'cast', iid: i }); await b.until(() => b.errors.length);
  a.act({ a: 'cast', iid: i, force: true }); await Promise.all(P.map(p => p.until(() => p.view.stack.includes(i)))); const name = a.defs[a.view.cards[i].def].name; for (const p of P) assert.equal(p.defs[p.view.cards[i].def].name, name);
  b.act({ a: 'hold', iid: i }); await a.until(() => a.view.cards[i].cast.holds.includes(b.pid)); b.act({ a: 'hold', iid: i }); a.act({ a: 'resolve', iid: i }); await a.until(() => !a.view.stack.includes(i));
  for (let n = 0; n < 9 && a.view.stack.length; n++) { const top = a.view.stack.at(-1); a.act({ a: 'resolve', iid: top }); await a.until(() => !a.view.stack.includes(top)); } // the card may trigger something as it arrives
  await Promise.all(P.map(p => p.until(() => !p.view.stack.length)));
});
test('private moves never reveal the card in what others receive', async () => {
  const [a, b] = P, i = a.view.players[a.pid].zones.hand.at(-1), d = a.view.cards[i].def; b.raw = []; b.events = []; a.act({ a: 'move', iids: [i], to: 'library', pos: 'bottom', how: 'tuck' }); await b.until(() => b.events.length); const e = b.events.find(e => e.e === 'move'); assert.ok(e); assert.equal(e.type || '', '', 'the type of a hidden card was sent'); assert.ok(!JSON.stringify(b.view.log.at(-1)).includes(a.defs[d].name), 'the log named a hidden card'); a.act({ a: 'undo' });
});
test('dropping out and coming back keeps your seat, hand and life', async () => {
  const p = P[3]; await p.until(() => p.view.players[p.pid].zones.hand.length); const hand = [...p.view.players[p.pid].zones.hand], pid = p.pid, left = p.view.players[pid].life - 7; p.act({ a: 'life', d: -7 }); await P[0].until(() => P[0].view.players[pid].life === left); p.ws.terminate(); await P[0].until(() => !P[0].view.players[pid].connected);
  p.view = null; p.defs = {}; await p.open(); assert.equal(p.pid, pid); assert.deepEqual(p.view.players[pid].zones.hand, hand); assert.equal(p.view.players[pid].life, left); for (const i of hand) assert.ok(p.defs[p.view.cards[i].def], 'card details are sent again'); await P[0].until(() => P[0].view.players[pid].connected);
});
test('a refused move says why, a take-back is announced to all six, and can be put back', async () => {
  const a = P.find(p => p.pid === P[0].view.turn.active), other = P.find(p => p !== a), life = a.view.players[a.pid].life; other.errors.length = 0; other.act({ a: 'nextTurn' }); await other.until(() => other.errors.length); assert.match(other.errors[0], /turn/i);
  for (const p of P) p.events = []; a.act({ a: 'life', d: -3 }); await a.until(() => a.view.players[a.pid].life === life - 3 && a.view.back?.pid === a.pid); a.act({ a: 'undo' }); await Promise.all(P.map(p => p.until(() => p.view.players[a.pid].life === life && p.events.some(e => e.e === 'undo' && e.pid === a.pid)))); for (const p of P) assert.ok(p.view.log.some(l => l.kind === 'undo' && l.pid === a.pid), 'everyone reads it in the log');
  a.act({ a: 'redo' }); await Promise.all(P.map(p => p.until(() => p.view.players[a.pid].life === life - 3)));
});
test('attack, damage, commander damage and elimination reach everyone', async () => {
  const p = P[2], foe = P[4], full = p.view.players[foe.pid].life; for (const x of P) x.events = []; p.act({ a: 'token', n: 3, def: { id: 'tkx', name: 'Ox', token: true, faces: [{ name: 'Ox', type: 'Token Creature', p: '4', t: '4', text: '' }] } }); await p.until(() => p.view.players[p.pid].zones.battlefield.length >= 3); const ox = p.view.players[p.pid].zones.battlefield.slice(-3); p.act({ a: 'attack', list: ox.map(iid => ({ iid, target: foe.pid })), force: true }); p.act({ a: 'combatDamage', force: true }); await P[5].until(() => P[5].view.players[foe.pid].life === full - 12);
  foe.act({ a: 'concede' }); await Promise.all(P.map(x => x.until(() => x.view.players[foe.pid].out))); for (const x of P) assert.ok(x.events.some(e => e.e === 'out'));
});
test('bad input and strange requests do not break the table', async () => {
  const p = P[1]; for (const a of [null, 5, {}, { a: '__proto__' }, { a: 'constructor' }, { a: 'move', iids: 'x', to: 'nowhere' }, { a: 'life', d: 'NaN' }, { a: 'counter', iids: [{}], kind: { x: 1 } }, { a: 'setDeck', deck: { cards: 'no' } }]) p.act(a); p.ws.send('not json'); p.act({ a: 'chat', text: 'still here' }); await P[0].until(() => P[0].view.log.some(l => /still here/.test(JSON.stringify(l))));
  assert.equal((await fetch(base + '/..%2f..%2fpackage.json')).status, 404); assert.equal((await fetch(base + '/uploads/..%2frooms')).status, 404);
});
test('a report carries the public table for whoever sits there, and nothing for a made-up seat', async () => {
  const say = o => fetch(base + '/api/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'number', text: 'odd', mode: 'table', code, ...o }) }), read = async () => JSON.parse(await (await import('node:fs/promises')).readFile(join(dir, 'reports.json'), 'utf8'))[0], sat = P.find(p => p.ws?.readyState === 1 && p.token);
  const a = await say({ seat: sat.token }); assert.equal(a.status, 200); const { ref } = await a.json(); let r = await read(); assert.equal(r.id, ref); assert.equal(r.table.seats, r.table.players.length); assert.ok(r.table.players.some(p => p.me)); const raw = JSON.stringify(r); for (const p of P) { assert.ok(!raw.includes(p.token), 'no seat key'); } for (const i of sat.view.players[sat.pid].zones.hand) assert.ok(!raw.includes(i), 'no hand');
  const b = await say({ seat: 'x'.repeat(24) }); assert.equal(b.status, 200); r = await read(); assert.ok(!r.table); assert.equal((await say({ kind: 'junk' })).status, 400); assert.equal((await fetch(base + '/api/owner')).status, 403);
});
test('voices travel between people at the same table, and someone who is sent away hears and sees no more', async () => {
  const room = async () => (await (await fetch(base + '/api/rooms', { method: 'POST' })).json()).code, wait = async (f, ms = 4000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('timed out: ' + f); await new Promise(r => setTimeout(r, 10)); } }, sit = async (code, name) => { const p = { snd: [], msg: [], say: m => p.ws.send(typeof m === 'object' && !Buffer.isBuffer(m) ? JSON.stringify(m) : m) }; p.ws = new WebSocket(`ws://localhost:${PORT}/ws`); p.ws.on('open', () => p.say({ t: 'join', code, name })); p.ws.on('message', (d, bin) => { if (bin) return p.snd.push(d); const m = JSON.parse(d); p.msg.push(m); if (m.t === 'joined') p.pid = m.pid; if (m.t === 'voice') p.who = m.who; if (m.t === 'state') p.view = m.view; }); await wait(() => p.view); return p; };
  const one = await room(), a = await sit(one, 'Ana'), b = await sit(one, 'Bo'), c = await sit(await room(), 'Cy'), talk = p => { const x = Buffer.alloc(487); x[0] = 99; p.say(x); }; for (const p of [a, b, c]) p.say({ t: 'voice', on: true }); await wait(() => a.who?.length === 2 && b.who?.length === 2 && c.who?.length === 1);
  talk(a); await wait(() => b.snd.length === 1); assert.equal(b.snd[0][0], b.who.find(w => w.pid === a.pid).n, 'says who is talking, whatever the sender claims'); assert.equal(a.snd.length + c.snd.length, 0, 'not to yourself, not to another table'); const d = await sit(one, 'Dee'); await wait(() => d.who?.length === 2);
  a.say({ t: 'act', act: { a: 'kick', pid: b.pid } }); await wait(() => b.msg.some(m => m.t === 'error' && m.fatal && /removed/.test(m.message))); await wait(() => a.who.length === 1); const n = b.snd.length; talk(a); talk(b); await new Promise(r => setTimeout(r, 150)); assert.equal(b.snd.length, n); assert.equal(a.snd.length, 0); for (const p of [a, b, c, d]) p.ws.close();
});
test('when the host leaves, or is gone for a minute, the next person looks after the table', async () => {
  const { getRoom } = await import('../server/rooms.js'), own = code, code3 = (await (await fetch(base + '/api/rooms', { method: 'POST' })).json()).code, A = new Player('Hal'), B = new Player('Kit'), C = new Player('Lou'); code = code3; try {
  await A.open(); await B.open(); await C.open();
  const ps = [A, B, C], r = await getRoom(code3); await C.until(() => C.view.order.length === 3); assert.equal(C.view.host, A.pid); ps.forEach((p, i) => p.act({ a: 'setDeck', deck: STARTERS[i % 3] })); await A.until(() => A.view.order.every(i => A.view.players[i].deck)); A.act({ a: 'start' }); await C.until(() => C.view.status === 'playing');
  A.ws.close(); await B.until(() => !B.view.players[A.pid].connected); r.handOn(); assert.equal(r.s.host, A.pid, 'a phone that locks for a moment changes nothing'); r.handOn(Date.now() + 61e3); await C.until(() => C.view.host !== A.pid); const [N, L] = C.view.host === B.pid ? [B, C] : [C, B];
  N.ws.send(JSON.stringify({ t: 'leave' })); await L.until(() => L.view.host === L.pid); A.view = null; await A.open(); await A.until(() => A.view.host === L.pid); // whoever comes back finds the new host
  L.act({ a: 'toLobby' }); await L.until(() => L.view.status === 'lobby'); assert.equal(L.errors.length, 0); [A, L].forEach(p => p.ws.close());
  } finally { code = own; }
});
test('another game with the same people: everyone says so, decks can change, and someone who leaves isn’t waited for', async () => {
  const own = code, code4 = (await (await fetch(base + '/api/rooms', { method: 'POST' })).json()).code, A = new Player('Mia'), B = new Player('Ned'), C = new Player('Ola'), l = [A, B, C]; code = code4; try {
    for (const p of l) await p.open(); await C.until(() => C.view.order.length === 3); l.forEach((p, i) => { p.act({ a: 'setDeck', deck: STARTERS[i % 3] }); p.act({ a: 'ready', v: true }); }); await A.until(() => A.view.order.every(i => A.view.players[i].deck && A.view.players[i].ready)); A.act({ a: 'start' }); await C.until(() => C.view.status === 'playing');
    const dice = async () => { for (let k = 0; k < 200 && !(A.view.status === 'playing' && !A.view.first); k++) { for (const p of l) { const f = p.view.first; if (f && !f.wait && f.who.includes(p.pid) && !f.got[p.pid]) { p.act({ a: 'tray' }); p.act({ a: 'throw', v: toss() }); } } await new Promise(r => setTimeout(r, 60)); } }; await dice(); for (const p of l) p.errors = []; A.act({ a: 'rematch' }); B.act({ a: 'chat', text: 'good luck' }); await A.until(() => /good luck/.test(JSON.stringify(A.view.log))); assert.equal(A.view.next, undefined, 'not while a game is going on');
    B.act({ a: 'concede' }); C.act({ a: 'concede' }); await A.until(() => A.view.status === 'ended'); assert.equal(A.view.winner, A.pid); C.act({ a: 'rematch', deck: { cards: 'junk' } }); C.act({ a: 'rematch', deck: STARTERS[0] }); await A.until(() => A.view.next?.[C.pid]?.in); assert.equal(A.view.next[C.pid].deck, STARTERS[0].name); assert.ok(!JSON.stringify(A.view.next).includes('faces'), 'only the name of the deck'); A.act({ a: 'rematch' }); await new Promise(r => setTimeout(r, 500)); assert.equal(A.view.status, 'ended', 'Ned is still deciding');
    B.ws.send(JSON.stringify({ t: 'leave' })); await A.until(() => A.view.status === 'playing', 6000); await C.until(() => C.view.status === 'playing'); assert.equal(A.view.order.length, 2); assert.equal(C.view.players[C.pid].deck.name, STARTERS[0].name); assert.equal(A.view.players[A.pid].life, 40); assert.equal(A.view.next, undefined); assert.ok(!A.view.again); assert.deepEqual([...A.errors, ...C.errors].filter(e => !/deck/i.test(e)), []);
  } finally { l.forEach(p => p.ws.close()); code = own; }
});
