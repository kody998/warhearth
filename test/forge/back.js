// Taking a move back, with the real engine. The game is only put aside for those who are about to do something, and nobody may notice.
// Run it with: npm run test:rules   (it needs the rules engine in ./rules, or RULES_HOME)
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { open, shut, Table, HOME, wait } from './table.js';
const skip = !existsSync(join(HOME, 'engine.jar')) && 'the rules engine isn’t here', check = (name, f) => test(name, { skip, timeout: 60000 }, f); let T, A, B, C;
before(async () => { if (skip) return; await open(); T = await Table.of('Ana', 'Ben', 'Cy'); [A, B, C] = T.seats; }); after(() => { if (skip) return; T?.close(); shut(); });
const hand = (s, n) => s.all(n, 'hand', s).length, can = s => /^Undo/.test(s.ask?.cancel?.label || ''), back = async (s, f) => { await T.until(() => can(s), 3000, () => `${s.name} can’t take it back: ${JSON.stringify([s.ask, s.view.log.slice(-4).map(l => l.text), T.rules.back.is])}`); await s.does({ do: 'undo' }); await T.until(f, 5000, () => 'it wasn’t taken back'); await T.calm(); }, mode = () => T.rules.back.is;

check('on your own turn: a land, a spell that’s been paid for, and the first thing after somebody else had their say', async () => {
  await T.board([{ hand: ['Forest', 'Grizzly Bears'], battlefield: ['Forest', 'Forest'] }, { hand: ['Counterspell'], battlefield: ['Island', 'Island'] }, {}]); await A.play('Forest'); await T.until(() => !hand(A, 'Forest'), 3000); await back(A, () => hand(A, 'Forest') === 1);
  await A.play('Grizzly Bears'); await T.until(() => A.view.stack.length === 1, 3000); await back(A, () => hand(A, 'Grizzly Bears') === 1 && !A.view.stack.length); assert.ok(A.all('Forest', 'battlefield', A).every(i => !A.view.cards[i].tapped), 'and the lands are untapped again'); assert.ok(C.view.log.some(l => l.kind === 'undo' && l.pid === A.pid), 'everybody can see that it was taken back');
  await A.play('Grizzly Bears'); await T.clear(); assert.equal(A.all('Grizzly Bears', 'battlefield', A).length, 1); await A.asks('priority'); await A.play('Forest'); await T.until(() => !hand(A, 'Forest'), 3000); await back(A, () => hand(A, 'Forest') === 1);
});
check('tapping Pay twice pays once, and doesn’t give away the chance to respond', async () => {
  const pays = []; let how = 'auto'; A.ws.on('message', () => { const a = A.ask; if (a?.kind === 'pay' && !a.busy && a.ok?.enabled && A.view.stack.length) pays.push(`${how}: ${a.n} ${a.text}`); });
  for (const twice of [0, 40, 120]) { // the second tap comes right away, or a moment later
    await T.board([{ hand: ['Grizzly Bears'], battlefield: ['Forest', 'Forest'] }, { hand: ['Counterspell'], battlefield: ['Island', 'Island'] }, {}]); await A.asks('priority'); A.r({ do: 'card', iid: A.all('Grizzly Bears', 'hand', A)[0] }); await A.asks('pay'); const n = A.ask.n; A.r({ do: 'ok' }); await wait(twice); A.act({ a: 'r', n: A.ask.kind === 'pay' ? A.ask.n : n, do: 'ok' });
    await T.until(() => A.view.stack.length === 1, 5000); await wait(500); assert.equal(A.ask.kind, 'priority', `still Ana’s, ${twice} ms after`); assert.ok(can(A), 'and it can be taken back'); assert.equal(B.ask.kind, 'wait'); await back(A, () => hand(A, 'Grizzly Bears') === 1);
  }
  // Land by land it goes on after each of them.
  how = 'by hand';
  await A.does({ do: 'card', iid: A.all('Grizzly Bears', 'hand', A)[0] }); for (let k = 0; k < 2; k++) { await A.asks('pay'); await A.does({ do: 'card', iid: A.all('Forest', 'battlefield', A).find(i => !A.view.cards[i].tapped) }); } await A.asks('priority'); assert.equal(A.view.stack.length, 1); assert.deepEqual(pays, [], 'nobody is asked to pay for what’s been paid'); await T.clear(); assert.equal(A.all('Grizzly Bears', 'battlefield', A).length, 1);
});
check('an answer on somebody else’s turn', async () => {
  await T.board([{ hand: ['Grizzly Bears'], battlefield: ['Forest', 'Forest'] }, { hand: ['Counterspell'], battlefield: ['Island', 'Island'] }, {}]); await A.play('Grizzly Bears'); await A.asks('priority'); await A.does({ do: 'ok' }); await B.asks('priority'); await B.play('Counterspell', { pick: ['Grizzly Bears'] }); await T.until(() => B.view.stack.length === 2, 3000);
  await back(B, () => hand(B, 'Counterspell') === 1 && B.view.stack.length === 1); await T.clear(); assert.equal(A.all('Grizzly Bears', 'battlefield', A).length, 1, 'the bear gets through after all');
});
check('a spell that was called off is nothing to take back: what came before it goes, by name', async () => {
  await T.board([{ hand: ['Forest', 'Grizzly Bears', 'Island'], battlefield: ['Forest', 'Forest'] }, {}, {}]); await A.play('Forest'); await T.until(() => !hand(A, 'Forest'), 3000); await A.asks('priority');
  const off = async () => { await A.does({ do: 'card', iid: A.all('Grizzly Bears', 'hand', A)[0] }); await A.asks('pay'); await A.does({ do: 'cancel' }); await A.asks('priority'); await wait(150); assert.equal(hand(A, 'Grizzly Bears'), 1); }, told = () => C.view.log.filter(l => l.kind === 'undo').at(-1)?.text;
  await off(); await off(); await back(A, () => hand(A, 'Forest') === 1); assert.match(told(), /^takes back: played Forest/); await A.asks('priority'); assert.ok(!can(A), 'and that was all'); await off(); assert.ok(!can(A), 'calling a spell off leaves nothing to take back');
  await A.play('Forest'); await T.until(() => !hand(A, 'Forest'), 3000); await A.play('Grizzly Bears'); await T.until(() => A.view.stack.length === 1, 3000); await back(A, () => hand(A, 'Grizzly Bears') === 1); assert.match(told(), /^takes back: cast/); await back(A, () => hand(A, 'Forest') === 1); assert.match(told(), /^takes back: played Forest/);
});
check('a spell that has come through goes back step by step, and passing on somebody else’s leaves nothing to take back', async () => {
  await T.board([{ hand: ['Grizzly Bears', 'Forest'], battlefield: ['Forest', 'Forest'] }, { hand: ['Counterspell'], battlefield: ['Island', 'Island'] }, {}]); for (const s of T.seats) s.act({ a: 'auto', v: true }); await A.play('Forest'); await T.until(() => !hand(A, 'Forest'), 3000); await back(A, () => hand(A, 'Forest') === 1); assert.ok(!can(A), 'that was all there was');
  await A.play('Forest'); await T.until(() => !hand(A, 'Forest'), 3000); await A.play('Grizzly Bears'); await T.until(() => A.view.stack.length === 1, 3000); await back(A, () => hand(A, 'Grizzly Bears') === 1 && !A.view.stack.length); await back(A, () => hand(A, 'Forest') === 1); assert.ok(!can(A));
  await A.play('Grizzly Bears'); await A.asks('priority'); await A.does({ do: 'ok' }); await B.asks('priority'); assert.ok(!can(B), 'Ben has done nothing yet'); await B.does({ do: 'ok' }); await T.until(() => A.all('Grizzly Bears', 'battlefield', A).length === 1, 5000); await A.asks('priority'); assert.ok(!can(A), 'Ben had his say, so it stays'); assert.ok(!can(B));
});
(process.env.RULES_STEADY === '0' ? check : () => {})('nothing is put aside while people with nothing to do are passed by, and it’s ready again for whoever’s turn it is', async () => {
  await T.board([{ hand: ['Forest'], battlefield: ['Grizzly Bears'] }, { hand: ['Swamp'] }, { hand: ['Mountain'] }]); for (const s of T.seats) s.act({ a: 'auto', v: true }); const seen = new Set(), t = setInterval(() => seen.add(A.view.turn.raw + ' ' + mode()), 5);
  try { await A.asks('priority'); assert.equal(mode(), 'Free'); await A.does({ do: 'ok' }); await T.until(() => A.view.turn.active === B.pid && B.view.turn.raw === 'MAIN1' && B.ask.kind === 'priority' && !B.ask.busy || A.ask?.kind === 'attack', 20000, () => 'it stopped at ' + [A, B, C].map(s => `${s.view.turn.raw} ${s.ask?.kind}`)); if (A.ask?.kind === 'attack') { await A.does({ do: 'ok' }); await A.asks(a => a.kind === 'priority' && A.view.turn.raw === 'MAIN2'); await A.does({ do: 'ok' }); } await T.until(() => B.view.turn.active === B.pid && B.view.turn.raw === 'MAIN1' && B.ask.kind === 'priority' && !B.ask.busy, 20000, () => 'Ben’s turn never came'); } finally { clearInterval(t); }
  assert.ok([...seen].some(x => / Off$/.test(x)), 'it was off for a while: ' + [...seen]); assert.equal(mode(), 'Free'); await B.play('Swamp'); await T.until(() => !hand(B, 'Swamp'), 3000); await back(B, () => hand(B, 'Swamp') === 1);
});
