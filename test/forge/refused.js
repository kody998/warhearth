// An attack or a block that isn't allowed: you're told why in plain words, your buttons come right back, and you can put it right.
// And before a mistake is made: the question what X is comes with the card it's for, so the window can say what your mana covers.
// Run it with: npm run test:rules   (it needs the rules engine in ./rules, or RULES_HOME)
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { mostX, unpaid } from '../../shared/rules.js';
import { ways } from '../../shared/ways.js';
import { open, shut, Table, HOME } from './table.js';
const skip = !existsSync(join(HOME, 'engine.jar')) && 'the rules engine isn’t here'; let T, A, B, C;
before(async () => { if (skip) return; await open(); T = await Table.of('Ana', 'Ben', 'Cy'); [A, B, C] = T.seats; }); after(() => { if (skip) return; T?.close(); shut(); });
const check = (name, f) => test(name, { skip, timeout: 60000 }, f), one = (s, n) => s.all(n, 'battlefield', s)[0], life = s => s.view.players[s.pid].life, blocks = () => B.view.combat[0]?.blocks.length;
const toBlock = () => T.until(() => { const s = T.seats.find(s => s.ask?.kind === 'priority' && !s.ask.busy); if (s) s.r({ do: 'ok' }); return B.ask?.kind === 'block' && !B.ask.busy; }, 9000, () => 'Ben is never asked to block');
// Presses the button that isn't allowed, and says how long the buttons were gone.
const refused = async s => { const t = Date.now(); s.r({ do: 'ok' }); await T.until(() => s.ask.busy || s.ask.request, 3000); await T.until(() => !s.ask.busy, 9000); return Date.now() - t; };

check('one blocker for a creature with menace: told why, and free to add another', async () => {
  await T.board([{ battlefield: ['Alley Strangler'] }, { battlefield: ['Grizzly Bears', 'Hill Giant'] }, {}]); await T.attack(['Alley Strangler'], B); await toBlock(); await B.does({ do: 'card', iid: one(B, 'Grizzly Bears') }); assert.equal(blocks(), 1);
  const ms = await refused(B); assert.ok(ms < 2000, `the buttons were gone for ${ms} ms`); assert.equal(B.notes.at(-1), 'Alley Strangler can’t be blocked by just one creature.'); assert.equal(B.ask.kind, 'block');
  await B.does({ do: 'card', iid: one(B, 'Hill Giant') }); assert.equal(blocks(), 2); await B.does({ do: 'ok' }); await T.fight(); assert.equal(life(B), 40); assert.equal(A.all('Alley Strangler', 'graveyard', A).length, 1);
});
check('or to take the blocker back', async () => {
  await T.board([{ battlefield: ['Alley Strangler'] }, { battlefield: ['Grizzly Bears', 'Hill Giant'] }, {}]); await T.attack(['Alley Strangler'], B); await toBlock(); await B.does({ do: 'card', iid: one(B, 'Grizzly Bears') }); assert.ok(await refused(B) < 2000); assert.equal(B.view.cards[B.view.combat[0].iid].dmg || 0, 0);
  await B.does({ do: 'card', iid: one(B, 'Grizzly Bears') }); assert.equal(blocks(), 0); await B.does({ do: 'ok' }); await T.fight(); assert.equal(life(B), 38);
});
check('a creature that has to attack: told why, and free to send it', async () => {
  await T.board([{ battlefield: ['Juggernaut', 'Grizzly Bears'] }, {}, {}]); await T.toAttack(A); await refused(A); const q = A.ask.request; assert.equal(q?.message, 'Juggernaut attacks each combat if able.'); assert.equal(A.ask.kind, 'attack');
  const t = Date.now(); A.r({ do: 'reply', id: q.id, value: 0 }); await T.until(() => !A.ask.request, 3000); await T.until(() => !A.ask.busy, 9000); assert.ok(Date.now() - t < 2000, `the buttons were gone for ${Date.now() - t} ms`);
  await A.does({ do: 'card', iid: one(A, 'Juggernaut') }); await A.does({ do: 'ok' }); await T.fight(); assert.equal(T.seats.slice(1).reduce((n, s) => n + life(s), 0), 75);
});
check('and shown an attack that would be allowed, in plain words', async () => {
  await T.board([{ battlefield: ['Juggernaut', 'Grizzly Bears'] }, {}, {}]); await T.toAttack(A); await refused(A); const q = A.ask.request; assert.equal(q.labels?.length, 2, JSON.stringify(q)); A.r({ do: 'reply', id: q.id, value: 1 }); await T.until(() => /^This would be allowed:/.test(A.notes.at(-1) || ''), 5000, () => JSON.stringify(A.notes.slice(-3))); assert.match(A.notes.at(-1), /\n• Juggernaut attacks (Ben|Cy)/);
  await T.until(() => !A.ask.busy, 9000); await A.does({ do: 'card', iid: one(A, 'Juggernaut') }); await A.does({ do: 'ok' }); await T.fight();
});
check('a creature that can’t attack by itself: told that nobody may attack, and the button that calls it back', async () => {
  await T.board([{ battlefield: ['Mogg Flunkies'] }, {}, {}]); await T.toAttack(A); await A.does({ do: 'card', iid: one(A, 'Mogg Flunkies') }); await T.until(() => A.view.combat.length === 1, 3000); await refused(A); const q = A.ask.request; A.notes.length = 0; A.r({ do: 'reply', id: q.id, value: 1 }); await T.until(() => /^This would be allowed:/.test(A.notes.at(-1) || ''), 5000, () => JSON.stringify(A.notes.slice(-3))); assert.match(A.notes.at(-1), /\n• Nobody attacks$/);
  await T.until(() => !A.ask.busy && A.ask.cancel?.enabled, 9000); await A.does({ do: 'cancel' }); await T.until(() => !A.view.combat.length, 3000); await A.does({ do: 'ok' }); await T.fight(); assert.equal(life(B) + life(C), 80);
});
check('what X is: the question says which card it’s for, and the highest X it offers can really be paid', async () => {
  const mana = (l, n) => Array(n).fill(l), ask = async (name, zone) => { await A.asks('priority'); A.r({ do: 'card', iid: A.all(name, zone, zone === 'graveyard' ? A : undefined)[0] }); await T.until(() => A.ask.request?.kind === 'number', 5000, () => `no X asked for ${name}`); return A.ask.request; };
  const most = u => mostX({ ...A.view, defs: A.defs }, A.pid, { ...u, owner: A.pid, ctrl: A.pid }, { face: u.face });
  await T.board([{ hand: ['Stream of Life'], battlefield: [...mana('Forest', 7), 'Sol Ring'] }, {}, {}]); let q = await ask('Stream of Life', 'hand'); assert.equal(q.use?.zone, 'hand'); assert.equal(A.defs[q.use.def].name, 'Stream of Life'); const m = most(q.use); assert.deepEqual([m.have, m.x, m.sure], [9, 8, true]);
  await A.does({ do: 'reply', id: q.id, value: m.x }); await A.settle({ pick: [A], until: () => A.view.stack.length === 1 }); assert.equal(A.view.stack.length, 1); await T.resolve(); assert.equal(life(A), 48);
  // One more than that can't be paid, and it can be called off.
  await T.board([{ hand: ['Walking Ballista'], battlefield: mana('Island', 5) }, {}, {}]); q = await ask('Walking Ballista', 'hand'); assert.equal(most(q.use).x, 2); await A.does({ do: 'reply', id: q.id, value: 3 }); await A.asks('pay'); assert.equal(A.ask.ok?.enabled, false); await A.does({ do: 'cancel' }); await A.asks('priority'); assert.equal(A.all('Walking Ballista', 'hand', A).length, 1);
});
check('one card, more than one way to use it: each has a name and a price, and picking one asks for that price', async () => {
  for (const [name, mine, want, k, price, bare] of [['Cyclonic Rift', ['Island', 'Island'], ['Cast it {1}{U}', 'Overload {6}{U} Needs 7 mana. You can make 2.'], 0, '{1}{U}'], ['Fire // Ice', ['Island', 'Mountain'], ['Cast Fire {1}{R}', 'Cast Ice {1}{U}'], 1, '{1}{U}', [null, null]], ['Bonecrusher Giant', ['Mountain', 'Mountain', 'Mountain'], ['Cast Bonecrusher Giant {2}{R}', 'Cast Stomp {1}{R}'], 0, '{2}{R}', ['Cast it {2}{R}', null]]]) /* the last list is for a card nobody has looked up yet: without its two halves, the engine’s words stay */ {
    await T.board([{ hand: [name], battlefield: mine }, { battlefield: ['Grizzly Bears'] }, {}]); await A.asks('priority'); A.r({ do: 'card', iid: A.view.players[A.pid].zones.hand[0] }); await T.until(() => A.ask.request?.kind === 'choices', 5000, () => `nothing asked for ${name}`); const q = A.ask.request, u = q.use; assert.ok(u, `the question doesn’t say it’s about ${name}`); const l = ways(A.defs[u.def], q.options.map(o => o.label)), s = { ...A.view, defs: A.defs };
    assert.deepEqual(l.map(w => w && [w.title, w.cost, unpaid(s, A.pid, { ...u, owner: A.pid, ctrl: A.pid }, w)].filter(Boolean).join(' ')), u.def.startsWith('x:') && bare || want); await A.does({ do: 'reply', id: q.id, value: [k] }); for (let n = 0; n < 6 && A.ask.kind !== 'pay'; n++) { await A.asks('pick', 'pay'); if (A.ask.kind === 'pick') await A.does({ do: 'card', iid: B.all('Grizzly Bears')[0] }); if (A.ask.kind === 'pick' && A.ask.ok?.enabled) await A.does({ do: 'ok' }); }
    assert.ok(A.ask.text.endsWith(`Pay Mana Cost: ${price}`), A.ask.text); await A.does({ do: 'cancel' }); await A.asks('priority'); assert.equal(A.view.players[A.pid].zones.hand.length, 1);
  }
});
