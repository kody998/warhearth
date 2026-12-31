// Another game with the same people, with the real engine: who has to say so, what comes along, and how fast it starts.
// Run it with: npm run test:rules   (it needs the rules engine in ./rules, or RULES_HOME)
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { open, shut, Table, HOME, wait } from './table.js';
const skip = !existsSync(join(HOME, 'engine.jar')) && 'the rules engine isn’t here', check = (name, f) => test(name, { skip, timeout: 90000 }, f); let T, A, B, C;
before(async () => { if (skip) return; await open(); T = await Table.of('Ana', 'Ben', 'Cy', '@bot'); [A, B, C] = T.seats; }); after(() => { if (skip) return; T?.close(); shut(); });
const over = s => s.view.status === 'ended', finish = async (...l) => { for (const s of l) { s.act({ a: 'concede' }); await wait(120); } for (const s of l) await T.until(() => over(s), 20000, () => `the game never ended for ${s.name}: ${JSON.stringify([s.view.status, s.ask?.kind, s.ask?.text])}`); };
const began = async (l, ms = 25000) => { await T.until(() => l.every(s => s.view.status === 'playing' && s.view.next === undefined && s.ask), ms, () => 'the next game never began: ' + JSON.stringify(l.map(s => [s.view.status, s.view.starting, s.view.next, s.view.problems]))); for (let k = 0; k < 160 && !l.some(s => s.ask?.kind === 'priority' && !s.ask.opening && !s.ask.busy); k++) { for (const s of l) if (s.ask && !s.ask.busy && ['opening', 'starter'].includes(s.ask.kind) && s.ask.ok?.enabled) s.r({ do: 'ok' }); await wait(100); } };
const names = s => s.view.order.map(i => s.view.players[i].name).sort();

check('nobody is taken along: it starts when everyone at the table has said so, and not before', async () => {
  await finish(A, B, C); assert.equal(A.view.next, undefined); A.act({ a: 'rematch' }); await T.until(() => B.view.next?.[A.pid]?.in, 3000); assert.ok(C.view.next[A.pid].in); B.act({ a: 'rematch' }); await wait(2300); assert.ok(over(A) && over(C), 'one is still deciding');
  B.act({ a: 'rematch', on: false }); await T.until(() => A.view.next[B.pid]?.in === false, 3000); C.act({ a: 'rematch' }); await wait(2300); assert.ok(over(A), 'and one has changed their mind');
});
check('the same decks start again at once, from the same engine, with everything new', async () => {
  const was = T.room.rules.table, sat = names(A), t = Date.now(); B.act({ a: 'rematch' }); await T.until(() => A.view.status === 'playing', 12000); const ms = Date.now() - t; assert.ok(ms < 6500, `${ms} ms`); assert.equal(T.room.rules.table, was, 'the engine that was already running'); await began([A, B, C]); assert.deepEqual(names(B), sat); for (const s of [A, B, C]) { for (const o of [A, B, C]) assert.equal(s.me(o).life, 40); assert.ok(s.me().zones.hand.length >= 7); assert.equal(s.me().zones.graveyard.length, 0); }
  assert.ok(!B.raw?.length); assert.equal(T.room.s.next, undefined); assert.ok(!T.room.swaps);
});
// The engine looks for whoever takes the first turn when the opening hands are done, and it would go on looking for ever if they were gone by then.
// And taking somebody out while it's busy stops its game for good.
check('everyone gives up over the opening hands, whoever goes first before all others: the game is over, and the next one starts', async () => {
  for (const gap of [0, 60, 130, 220]) {
    await finish(A, B, C); for (const s of [A, B, C]) s.act({ a: 'rematch' }); await T.until(() => [A, B, C].every(s => s.view.status === 'playing' && s.ask) && T.room.rules.leads && !T.room.s.first, 20000, () => 'no opening hands: ' + JSON.stringify([A, B, C].map(s => [s.view.status, s.ask?.kind, s.ask?.opening, s.ask?.text])));
    const g = T.room.rules, first = [A, B, C].find(s => s.pid === g.leads), rest = [A, B, C].filter(s => s !== first), kept = new Set(); if (!first) continue; // the computer won the roll
    for (let k = 0; k < 300 && kept.size < 3; k++) { for (const s of [first, ...rest]) if (!kept.has(s) && s.ask?.opening === 'keep' && !s.ask.busy) { s.r({ do: 'ok' }); kept.add(s); } await wait(5); } assert.equal(kept.size, 3, 'everyone keeps');
    await wait(gap); for (const s of [first, ...rest]) { s.act({ a: 'concede' }); await wait(10); } await T.until(() => [A, B, C].every(over), 9000, () => `still going, ${gap} ms after the last hand was kept: ` + JSON.stringify([A, B, C].map(s => [s.view.status, s.ask?.kind, s.ask?.text])));
  }
  for (const s of [A, B, C]) s.act({ a: 'rematch' }); await began([A, B, C]);
});
check('when the engine never says that a game is over, the table does, and the next game gets a new engine', async () => {
  const g = T.room.rules, old = g.table; for (const s of old.seats.values()) { const send = s.link.send.bind(s.link); s.link.send = (k, d) => (k === 'concede' ? undefined : send(k, d)); } for (const s of [A, B, C]) s.act({ a: 'concede' }); await T.until(() => [A, B, C].every(over), 25000, () => 'nobody ended it'); const bot = A.view.order.find(i => A.view.players[i].bot); assert.equal(A.view.winner, bot, 'the one who’s left has won');
  for (const s of [A, B, C]) s.act({ a: 'rematch' }); await began([A, B, C]); assert.notEqual(T.room.rules.table, old); assert.equal(old.engine.dead, true); for (const s of [A, B, C]) assert.equal(s.me().life, 40);
});
check('another deck, and somebody who leaves: the others play on without them', async () => {
  await finish(A, B, C); const old = T.room.rules.table, { deck } = T.room.s.players[A.pid], other = { name: 'The other one', cards: deck.cards, tokens: {} }; A.act({ a: 'rematch', deck: other }); await T.until(() => B.view.next?.[A.pid]?.deck === 'The other one', 3000); assert.equal(B.me(A).deck?.name ?? deck.name, deck.name, 'the game that’s over keeps the deck it was played with'); B.act({ a: 'rematch' }); await wait(200); C.ws.send(JSON.stringify({ t: 'leave' }));
  await T.until(() => A.view.next?.[C.pid]?.left || A.view.starting || A.view.status !== 'ended', 3000); await began([A, B]); assert.equal(names(A).length, 3, 'Ana, Ben and the computer'); assert.ok(!names(A).includes('Cy')); assert.equal(T.room.s.players[A.pid].deck.name, 'The other one'); assert.notEqual(T.room.rules.table, old); assert.equal(old.engine.dead, true, 'the old engine is gone');
});
check('a lost connection holds nobody up for good, and whoever said yes keeps their seat', async () => {
  await finish(A, B); T.seats = [A, B]; B.ws.close(); await T.until(() => A.view.players[B.pid].connected === false, 3000); A.act({ a: 'rematch' }); await wait(2200); assert.ok(over(A), 'a phone may just have locked'); T.room.lost[B.pid] = Date.now() - 21000; await began([A]); assert.deepEqual(names(A).length, 2, 'Ana and the computer');
});
