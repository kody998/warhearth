// Putting a game right by hand, with the real engine: only when everyone agrees, only what everybody can see, and never in a match.
// Run it with: npm run test:rules   (it needs the rules engine in ./rules, or RULES_HOME)
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { open, shut, Table, HOME, wait } from './table.js';
const skip = !existsSync(join(HOME, 'engine.jar')) && 'the rules engine isn’t here', check = (name, f) => test(name, { skip, timeout: 60000 }, f); let T, A, B, C;
before(async () => { if (skip) return; await open(); T = await Table.of('Ana', 'Ben', 'Cy', '@bot'); [A, B, C] = T.seats; }); after(() => { if (skip) return; T?.close(); shut(); });
const ask = (s, m) => s.act({ a: 'mend', do: 'ask', m }), say = (s, yes = true) => s.act({ a: 'mend', do: yes ? 'yes' : 'no', id: s.view.mend?.id }), open1 = async () => T.until(() => [A, B, C].every(s => s.view.mend), 3000, () => 'nobody was asked: ' + [A, B, C].map(s => s.notes.at(-1))), gone = () => T.until(() => [A, B, C].every(s => !s.view.mend), 3000), told = s => s.notes.at(-1);
const all = async m => { ask(B, m); await open1(); say(A); say(C); }, dev = () => T.host.link.send('setSetting', { key: 'devMode', value: 'true' });

check('nothing changes until everybody has said yes, and one no is enough to leave it', async () => {
  await T.board([{ hand: ['Forest'], battlefield: ['Grizzly Bears', 'Sol Ring'] }, { life: 31, battlefield: ['Serra Angel'] }, {}, {}]); ask(B, { k: 'life', pid: B.pid, n: 28 }); await open1(); assert.equal(A.view.mend.text, 'Set Ben’s life from 31 to 28'); assert.deepEqual([A.view.mend.by, A.view.mend.yes, A.view.mend.left.sort()], [B.pid, [B.pid], [A.pid, C.pid].sort()]); say(A); await T.until(() => C.view.mend?.yes.length === 2, 3000); await wait(500); assert.equal(A.me(B).life, 31, 'one is still to say'); say(C, false); await gone(); await wait(400); assert.equal(A.me(B).life, 31); assert.match(told(B), /^Cy would rather leave it/); assert.ok(!T.room.s.mended);
});
check('life, for anybody, and the game goes on from there', async () => {
  await all({ k: 'life', pid: B.pid, n: 28 }); await T.until(() => [A, B, C].every(s => s.me(B).life === 28), 6000, () => 'life never changed'); await gone(); assert.equal(T.room.s.mended, 1); for (const s of [A, B, C]) assert.ok(s.view.log.some(l => l.kind === 'mend' && /everyone agreed: Set Ben’s life from 31 to 28/.test(l.text)), 'it’s in everybody’s history'); await T.calm(); assert.equal(A.ask.kind, 'priority', 'and it’s still the same player’s move'); assert.ok(A.ask.playable.some(i => A.name1(i) === 'Forest')); await A.play('Forest'); assert.ok(B.card('Forest'));
});
check('counters: on, more, fewer and off, and a creature that’s left with nothing dies by the rules', async () => {
  const bear = A.all('Grizzly Bears')[0], n = () => A.view.cards[A.all('Grizzly Bears')[0]]?.counters['+1/+1'] || 0; await all({ k: 'counters', iid: bear, c: '+1/+1', n: 3 }); await T.until(() => n() === 3, 6000, () => 'no counters'); await T.until(() => [A, B, C].every(s => '' + s.card('Grizzly Bears').pt === '5,5'), 1000, () => 'not a 5/5 on every screen: ' + [A, B, C].map(s => s.card('Grizzly Bears').pt).join(' ')); await gone(); await all({ k: 'counters', iid: bear, c: '+1/+1', n: 15 }); await T.until(() => n() === 15, 6000, () => 'not more'); await gone(); await all({ k: 'counters', iid: bear, c: '+1/+1', n: 1 }); await T.until(() => n() === 1, 6000, () => 'not fewer'); await gone(); await all({ k: 'counters', iid: bear, c: '+1/+1', n: 0 }); await T.until(() => n() === 0, 6000, () => 'not off'); await gone();
  await all({ k: 'counters', iid: bear, c: '-1/-1', n: 2 }); await T.until(() => C.view.cards[bear]?.counters['-1/-1'] === 2 || !C.all('Grizzly Bears').length, 6000, () => 'no curse'); await gone();
});
check('tapped and untapped, on anybody’s side', async () => {
  const angel = A.all('Serra Angel')[0], ring = A.all('Sol Ring')[0]; for (const [i, on] of [[angel, true], [angel, false], [ring, true], [ring, false]]) { await all({ k: 'tap', iid: i, on }); await T.until(() => [A, B, C].every(s => !!s.view.cards[i].tapped === on), 6000, () => `never ${on}: ${JSON.stringify([T.host.prompt?.message, T.rules.mend.on])}`); await gone(); await T.calm(); } await A.asks('priority'); assert.ok(!A.ask.request);
});
check('taking something off the table', async () => {
  const angel = A.all('Serra Angel')[0]; await all({ k: 'exile', iid: angel }); await T.until(() => !A.all('Serra Angel').length && A.all('Serra Angel', 'exile').length, 6000, () => 'still there'); await gone(); assert.ok(![A, B, C].some(s => s.view.log.some(l => /Dev Cheat/i.test(l.text))));
});
check('what can’t be asked for', async () => {
  const no = async (s, m, re) => { const n = s.notes.length; ask(s, m); await T.until(() => s.notes.length > n, 3000, () => `no answer to ${JSON.stringify(m)}`); assert.match(told(s), re); assert.ok(!A.view.mend); };
  await no(A, { k: 'win', pid: A.pid }, /can’t be put right/); await no(A, { k: 'life', pid: B.pid, n: 0 }, /from 1 up/); await no(A, { k: 'life', pid: 'nobody', n: 5 }, /not in this game/); await no(A, { k: 'life', pid: B.pid, n: 28 }, /already/); await no(A, { k: 'exile', iid: A.me().zones.command?.[0] || 'c' }, /isn’t on the table/); await no(A, { k: 'counters', iid: A.all('Sol Ring')[0], c: '<b>', n: 2 }, /kind of counter/); await no(A, { k: 'constructor' }, /can’t be put right/); await no(A, null, /can’t be put right/); await no(A, { k: 'counters', iid: A.all('Sol Ring')[0], c: 'charge', n: 2.5 }, /how many/); await no(A, { k: 'life', pid: B.pid, n: 1e9 }, /from 1 up/); await no(A, { k: 'life', pid: '__proto__', n: 5 }, /not in this game/);
  const h = A.me().zones.library; assert.equal(typeof h, 'number', 'nobody even knows a name for a hidden card');
});
check('somebody who isn’t there can’t be passed over, and whoever is asked can come back to the question', async () => {
  C.ws.close(); await wait(400); const n = B.notes.length; ask(B, { k: 'life', pid: B.pid, n: 20 }); await T.until(() => B.notes.length > n, 3000); assert.match(told(B), /Everyone has to agree, and Cy isn’t here/); await C.join(T.code); await T.until(() => C.view?.ask, 9000); ask(B, { k: 'life', pid: B.pid, n: 20 }); await open1(); say(A); await C.drop(); assert.equal(C.view.mend?.text, 'Set Ben’s life from 28 to 20'); say(C); await T.until(() => A.me(B).life === 20, 6000); await gone();
});
check('it waits for a quiet moment, and nobody can move while it happens', async () => {
  dev(); await wait(150); await T.board([{ hand: ['Lightning Bolt'], battlefield: ['Mountain', 'Grizzly Bears'] }, { battlefield: ['Serra Angel'] }, {}, {}]); await A.does({ do: 'card', iid: A.all('Lightning Bolt', 'hand', A)[0] }); assert.equal(A.ask.kind, 'pick'); await all({ k: 'life', pid: C.pid, n: 33 }); await wait(700); assert.equal(B.me(C).life, 40, 'Ana is halfway through a choice'); await A.does({ do: 'player', pid: C.pid }); await A.settle({ until: () => A.view.stack.length || A.ask?.kind === 'priority' }); await T.until(() => B.me(C).life === 33 || B.me(C).life === 30, 9000, () => 'never happened'); await gone(); await T.resolve(); await T.until(() => B.me(C).life === 30, 6000, () => `the bolt still lands: ${B.me(C).life}`);
});
check('on somebody else’s turn, with something on the table that doubles life', async () => {
  dev(); await wait(150); await T.board([{ battlefield: ['Sol Ring', 'Alhammarret\'s Archive'] }, { battlefield: ['Serra Angel', 'Forest'], hand: ['Llanowar Elves'] }, { battlefield: ['Mind Stone'] }, {}], { active: 1 }); assert.equal(A.view.turn.active, B.pid); assert.equal(B.ask.kind, 'priority');
  await all({ k: 'life', pid: A.pid, n: 47 }); await T.until(() => [A, B, C].every(s => s.me(A).life === 47), 7000, () => `life is ${A.me().life}; ${told(A)}`); await gone(); const angel = A.all('Serra Angel')[0], stone = A.all('Mind Stone')[0];
  for (const [i, on] of [[angel, true], [stone, true], [angel, false], [stone, false]]) { await all({ k: 'tap', iid: i, on }); await T.until(() => [A, B, C].every(s => !!s.view.cards[i].tapped === on), 6000, () => `never ${on}`); await gone(); await T.calm(); assert.equal(B.ask.kind, 'priority', 'still Ben’s move'); assert.equal(A.ask.kind, 'wait'); assert.match(A.ask.text, /Ben/); assert.equal(B.view.turn.raw, 'MAIN1'); }
  await all({ k: 'counters', iid: stone, c: 'charge', n: 4 }); await T.until(() => [A, B, C].every(s => s.view.cards[stone].counters.charge === 4), 6000); await gone(); assert.equal(B.view.turn.raw, 'MAIN1'); await B.play('Llanowar Elves'); await T.resolve(); assert.ok(A.card('Llanowar Elves'));
});
check('nobody can give the engine its own commands, and a match can’t be changed by hand', async () => {
  for (const s of [A, B]) { s.act({ a: 'dev', action: 'winGame' }); s.act({ a: 'r', n: s.ask?.n, do: 'dev', action: 'winGame' }); s.act({ a: 'setSetting', key: 'devMode', value: 'true' }); s.act({ a: 'mend', do: 'yes', id: 999 }); } await wait(500); assert.equal(A.view.status, 'playing'); assert.equal(A.me().life, 47);
  T.room.s.match = { casual: true }; const n = B.notes.length; ask(B, { k: 'life', pid: B.pid, n: 99 }); await T.until(() => B.notes.length > n, 3000); assert.match(told(B), /In a match the rules decide/); assert.ok(!B.view.mend); delete T.room.s.match;
});
check('a game that was put right doesn’t count', async () => { for (const s of [B, C]) { s.act({ a: 'concede' }); await wait(150); } T.host.link.send('setSetting', { key: 'devMode', value: 'true' }); await wait(200); A.act({ a: 'concede' }); await T.until(() => A.view.status === 'ended', 20000, () => 'never ended'); assert.equal(A.view.result?.why, 'mended'); assert.ok(!A.view.result.players); });
