// Somebody loses their connection at a table of friends, holding cards they could play. The others can let them sit out, and they carry on when they're back.
// Run it with: npm run test:rules   (it needs the rules engine in ./rules, or RULES_HOME)
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { open, shut, Table, HOME, wait } from './table.js';
const skip = !existsSync(join(HOME, 'engine.jar')) && 'the rules engine isn’t here', check = (name, f) => test(name, { skip, timeout: 60000 }, f); let T, A, B, C;
before(async () => { if (skip) return; await open(); T = await Table.of('Ana', 'Ben', 'Cy'); [A, B, C] = T.seats; }); after(() => { if (skip) return; T?.close(); shut(); });
const ago = s => { T.room.lost[C.pid] = Date.now() - s * 1000; }, sit = async (s, re) => { const n = s.notes.length; s.act({ a: 'sitout', pid: C.pid }); if (re) { await T.until(() => s.notes.length > n, 3000, () => 'no answer'); assert.match(s.notes.at(-1), re); } };
// Ana and Ben pass whenever they're asked, until `f`.
const pass = async (f, ms = 30000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('it stands still: ' + [A, B].map(s => `${s.view.turn.n} ${s.view.turn.raw} ${s.ask?.kind} ${s.ask?.text}`)); const s = [A, B].find(s => s.ask && !s.ask.busy && (s.ask.request || ['priority', 'attack', 'block'].includes(s.ask.kind))); if (!s) { await wait(40); continue; } if (s.ask.request) await s.settle({ most: 1 }); else await s.does({ do: 'ok' }); } };

check('everyone is told who the game is really waiting for', async () => {
  await T.board([{ battlefield: ['Forest'] }, { hand: ['Lightning Bolt'], battlefield: ['Mountain'] }, { hand: ['Lightning Bolt'], battlefield: ['Mountain'] }]); await A.asks('priority'); await wait(400); for (const s of [B, C]) assert.equal(s.ask.text, 'Waiting for Ana...'); await A.does({ do: 'ok' }); await B.asks('priority'); await wait(400); for (const s of [A, C]) assert.equal(s.ask.text, 'Waiting for Ben...'); await B.does({ do: 'ok' }); await C.asks('priority'); await wait(400); for (const s of [A, B]) assert.equal(s.ask.text, 'Waiting for Cy...');
});
check('nobody is passed over right away, and the others are only asked when the game waits for them', async () => {
  await T.board([{ hand: ['Grizzly Bears'], battlefield: ['Forest', 'Forest', 'Serra Angel'] }, {}, { hand: ['Counterspell', 'Lightning Bolt'], battlefield: ['Island', 'Island', 'Mountain', 'Hill Giant'] }]); for (const s of T.seats) s.act({ a: 'auto', v: true }); await sit(A, /Cy is here/); C.ws.close(); await T.until(() => A.me(C).connected === false, 4000); await sit(A, /Give Cy a moment/); ago(40); await wait(1300); assert.equal(A.view.absent, undefined, 'it’s Ana’s own move');
  await A.play('Grizzly Bears'); await A.asks('priority'); await A.does({ do: 'ok' }); if (B.ask?.kind === 'priority') await B.does({ do: 'ok' }); await T.until(() => A.view.absent?.offer === C.pid && B.view.absent?.offer === C.pid, 5000, () => 'nobody was asked: ' + JSON.stringify([A.view.absent, A.ask?.text])); assert.equal(A.view.stack.length, 1, 'and nothing has gone on without them');
});
check('they sit out: they pass, don’t block, and keep their cards', async () => {
  const hand = A.me(C).zones.hand.length; await sit(B); await T.until(() => A.view.absent?.sits.includes(C.pid) && !A.view.absent.offer, 3000); assert.ok(A.view.log.some(l => l.kind === 'away' && l.pid === C.pid && /sits out until they’re back \(Ben asked for it\)/.test(l.text))); await T.until(() => !A.view.stack.length && A.all('Grizzly Bears').length === 1, 8000, () => 'the bear never came'); assert.equal(A.me(C).zones.hand.length, hand);
  await T.toAttack(A); A.r({ do: 'player', pid: C.pid }); await T.calm(200); if (!A.view.combat.length) await A.does({ do: 'card', iid: A.ask.playable.find(i => A.name1(i) === 'Serra Angel') }); await A.does({ do: 'ok' }); await pass(() => A.me(C).life < 40); assert.equal(A.me(C).life, 36); assert.equal(A.all('Hill Giant').length, 1);
});
check('their own turn goes by, too many cards are put away, and the others play on', async () => {
  await pass(() => A.view.turn.active === C.pid, 40000); await pass(() => A.view.turn.active === A.pid && A.view.turn.raw === 'MAIN1', 40000); assert.ok(A.me(C).zones.hand.length <= 7); assert.equal(A.me(C).out, false);
});
check('when they’re back they play on at once, and are told', async () => {
  C.defs = {}; C.view = null; const n = C.notes.length; await C.join(T.code); await T.until(() => C.view?.ask && !A.view.absent, 6000, () => 'they still sit out'); await T.until(() => C.notes.slice(n).some(x => /You’re back/.test(x)), 3000, () => 'nothing was said: ' + C.notes.slice(n)); assert.ok(C.view.log.some(l => /is back and plays on/.test(l.text)));
  await A.does({ do: 'ok' }); if (A.ask?.kind === 'attack') await A.does({ do: 'ok' }); await wait(1500); await pass(() => C.ask?.kind === 'priority' && C.ask.playable.length > 0, 20000); await wait(1200); assert.equal(C.ask.kind, 'priority', 'nobody passes for them any more'); assert.ok(C.ask.playable.length > 0);
});
check('in a match the clock decides, and nobody else does', async () => { T.room.s.match = { kind: 'casual' }; try { await sit(A, /the clock takes care/); } finally { delete T.room.s.match; } });
