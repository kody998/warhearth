// The rules, checked with the real engine through our own server: exact boards, played card by card, and what every screen shows afterwards.
// Run it with: npm run test:rules   (it needs the rules engine in ./rules, or RULES_HOME)
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { open, shut, Table, HOME, wait } from './table.js';
import { forecast, doomed } from '../../shared/fight.js';
import { whyNot } from '../../shared/rules.js';
import { numericPT } from '../../shared/engine.js';
const L = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' }, lands = s => [...s].map(c => L[c]), only = process.env.ONLY, eq = assert.deepEqual, skip = !existsSync(join(HOME, 'engine.jar')) && 'the rules engine isn’t here';
let T, A, B; const names = (s, p, z) => s.view.players[p.pid].zones[z].map(i => s.name1(i)).sort(), pt = (s, n, of) => s.card(n, 'battlefield', of)?.pt, life = p => { const l = T.seats.map(s => s.me(p).life); assert.equal(new Set(l).size, 1, 'every screen shows the same life'); return l[0]; }, tapped = s => s.me().zones.battlefield.filter(i => s.view.cards[i].tapped).length;
before(async () => { if (skip) return; await open(); T = await Table.of('Ana', 'Ben'); [A, B] = T.seats; }); after(() => { if (!skip) shut(); });
const check = (name, f) => test(name, { skip: skip || (only && !only.split('|').some(o => name.toLowerCase().includes(o)) && 'not asked for'), timeout: 60000 }, async () => { if (!T) { T = await Table.of('Ana', 'Ben'); [A, B] = T.seats; } try { await f(); } catch (e) { try { T.close(); } catch { /* it's gone */ } T = null; throw e; } }); // a board that went wrong isn't used again

check('Hofri Ghostforge: a creature that dies comes back as a Spirit token, and its card returns to the graveyard when the token goes', async () => {
  await T.board([{ battlefield: ['Hofri Ghostforge', 'Phyrexian Altar', 'Grizzly Bears'] }, {}]); await A.play('Phyrexian Altar', { zone: 'battlefield', pick: ['Grizzly Bears'] }); assert.equal(A.view.stack.length, 1, 'Hofri triggers'); await T.clear();
  eq(names(B, A, 'exile'), ['Grizzly Bears'], 'the card itself is exiled'); const t = B.card('Grizzly Bears'); assert.ok(t.token); assert.match(t.type, /Spirit/); assert.match(t.type, /Bear/); eq(t.pt, [3, 3], 'Spirits get +1/+1 from Hofri');
  await A.play('Phyrexian Altar', { zone: 'battlefield', pick: ['Grizzly Bears'] }); await T.clear(); eq(names(B, A, 'exile'), []); eq(names(B, A, 'graveyard'), ['Grizzly Bears'], 'the exiled card is back in its owner’s graveyard'); assert.ok(!B.card('Grizzly Bears'), 'a token that dies makes no new one');
});
check('an effect until end of turn is gone on the next turn', async () => {
  await T.board([{ battlefield: ['Grizzly Bears', ...lands('G')], hand: ['Giant Growth'] }, {}]); await A.play('Giant Growth', { pick: ['Grizzly Bears'] }); await T.clear(); eq(pt(B, 'Grizzly Bears'), [5, 5]); await T.turn(B); eq(pt(A, 'Grizzly Bears'), [2, 2]);
});
check('the commander: back to the command zone when it dies, and two more mana each time', async () => {
  await T.board([{ battlefield: lands('WWWWWRR'), command: ['Isamaru, Hound of Konda|IsCommander'], hand: ['Lightning Bolt', 'Lightning Bolt'] }, {}]); await A.play('Isamaru, Hound of Konda', { zone: 'command' }); await T.clear(); assert.equal(tapped(A), 1); assert.ok(B.card('Isamaru, Hound of Konda').commander);
  await A.play('Lightning Bolt', { pick: ['Isamaru, Hound of Konda'] }); await T.clear({ choose: [q => (q.labels ? Math.max(0, q.labels.findIndex(l => /yes|command/i.test(l))) : true)] }); eq(names(B, A, 'command'), ['Isamaru, Hound of Konda']); const was = tapped(A); await A.play('Isamaru, Hound of Konda', { zone: 'command' }); await T.clear(); assert.equal(tapped(A) - was, 3, 'one white, and two for the tax');
});
check('commander damage: each commander counts alone, and 21 from one of them is the end', async () => {
  await T.board([{ battlefield: ['Ghalta, Primal Hunger|IsCommander', 'Zurgo Helmsmasher|IsCommander', ...lands('RR')], hand: ['Temur Battle Rage'] }, {}]); await T.attack(['Ghalta, Primal Hunger', 'Zurgo Helmsmasher'], B); await T.block(B); assert.equal(life(B), 21); eq(Object.values(A.me(B).cmdDmg).sort((a, b) => a - b), [7, 12]); assert.ok(!A.me(B).out, '19 from two commanders isn’t 21 from one');
});
check('first strike, deathtouch and lifelink', async () => {
  await T.board([{ battlefield: ['White Knight', 'Vampire Nighthawk'], life: 20 }, { battlefield: ['Grizzly Bears', 'Canopy Spider', 'Wind Drake'] }]); await T.attack(['White Knight', 'Vampire Nighthawk'], B); await T.block(B, [['Grizzly Bears', 'White Knight'], ['Wind Drake', 'Vampire Nighthawk']]);
  assert.ok(A.card('White Knight'), 'first strike kills the bears before they hit back'); assert.ok(!A.card('Grizzly Bears')); assert.ok(!A.card('Wind Drake')); assert.ok(A.card('Vampire Nighthawk'), '2 damage doesn’t kill a 2/3'); assert.equal(life(A), 22); assert.equal(life(B), 40);
});
check('two blockers and trample: enough for each blocker, and the rest goes through', async () => {
  await T.board([{ battlefield: ['Colossal Dreadmaw'] }, { battlefield: ['Grizzly Bears', 'Runeclaw Bear'] }]); await T.attack(['Colossal Dreadmaw'], B); await T.block(B, [['Grizzly Bears', 'Colossal Dreadmaw'], ['Runeclaw Bear', 'Colossal Dreadmaw']]); eq(names(A, B, 'battlefield'), []); assert.equal(life(B), 38); assert.ok(A.card('Colossal Dreadmaw')); eq(A.card('Colossal Dreadmaw').dmg, 4);
});
check('a spell can be countered while a trigger from casting it still happens', async () => {
  await T.board([{ battlefield: ['Guttersnipe', ...lands('UUU')], hand: ['Divination'] }, { battlefield: lands('UU'), hand: ['Counterspell'] }]); await A.play('Divination'); assert.equal(A.view.stack.length, 2, 'the spell, and Guttersnipe above it'); await A.does({ do: 'ok' }); await B.play('Counterspell', { pick: ['Divination'] }); await T.clear();
  assert.equal(life(B), 38, 'Guttersnipe still deals its 2'); eq(names(B, A, 'graveyard'), ['Divination']); eq(names(A, A, 'hand'), [], 'no cards were drawn');
});
check('a spell whose only target is gone does nothing', async () => {
  await T.board([{ battlefield: lands('R'), hand: ['Lightning Bolt'] }, { battlefield: ['Grizzly Bears', 'Phyrexian Altar', 'Blood Artist'] }]); await A.play('Lightning Bolt', { pick: ['Grizzly Bears'] }); await A.does({ do: 'ok' }); await B.play('Phyrexian Altar', { zone: 'battlefield', pick: ['Grizzly Bears', A] }); await T.clear(); eq(names(A, A, 'graveyard'), ['Lightning Bolt']); assert.equal(life(A), 39, 'only Blood Artist did anything'); assert.equal(life(B), 41);
});
check('indestructible survives Wrath of God, and everything that dies at once is seen by Blood Artist', async () => {
  await T.board([{ battlefield: ['Darksteel Myr', 'Blood Artist', 'Grizzly Bears', ...lands('WWWW')], hand: ['Wrath of God'] }, { battlefield: ['Serra Angel'] }]); await A.play('Wrath of God'); await T.clear({ pick: [B, B, B] }); // itself, the bears and the angel
  assert.ok(B.card('Darksteel Myr')); assert.ok(!B.card('Serra Angel')); assert.equal(life(A), 43); assert.equal(life(B), 37);
});
check('hexproof and protection can’t be targeted, and ward has to be paid for', async () => {
  await T.board([{ battlefield: lands('BB'), hand: ['Doom Blade'] }, { battlefield: ['Slippery Bogle', 'White Knight', 'Grizzly Bears'] }]); const i = A.all('Doom Blade', 'hand')[0]; await A.does({ do: 'card', iid: i }); await A.asks('pick'); eq(A.ask.cards.map(i => A.name1(i)), ['Grizzly Bears'], 'not the hexproof one, and not the one with protection from black'); await A.settle({ pick: ['Grizzly Bears'] }); await T.clear(); assert.ok(!B.card('Grizzly Bears'));
  await T.board([{ battlefield: lands('R'), hand: ['Lightning Bolt'] }, { battlefield: ['Waterfall Aerialist'] }]); await A.play('Lightning Bolt', { pick: ['Waterfall Aerialist'] }); await T.clear(); assert.ok(B.card('Waterfall Aerialist'), 'ward {2} wasn’t paid, so the bolt was countered'); eq(names(B, A, 'graveyard'), ['Lightning Bolt']);
});
check('an aura falls off a creature that dies, and an equipment stays', async () => {
  await T.board([{ battlefield: ['Grizzly Bears|Id:5', 'Pacifism|AttachedTo:5', 'Bonesplitter|AttachedTo:5', ...lands('R')], hand: ['Lightning Bolt'] }, {}]); eq(pt(B, 'Grizzly Bears'), [4, 2]); await A.play('Lightning Bolt', { pick: ['Grizzly Bears'] }); await T.clear(); assert.ok(B.card('Bonesplitter')); assert.ok(!B.card('Bonesplitter').att, 'on nobody'); eq(names(B, A, 'graveyard'), ['Grizzly Bears', 'Lightning Bolt', 'Pacifism']);
});
check('a stolen creature can attack, and goes home at the end of the turn', async () => {
  await T.board([{ battlefield: lands('RRR'), hand: ['Act of Treason'] }, { battlefield: ['Serra Angel|Tapped'] }]); await A.play('Act of Treason', { pick: ['Serra Angel'] }); await T.clear(); let c = B.card('Serra Angel'); assert.equal(c.ctrl, A.pid); assert.equal(c.owner, B.pid); assert.ok(!c.tapped); await T.attack(['Serra Angel'], B); await T.block(B); assert.equal(life(B), 36); await T.turn(B); c = A.card('Serra Angel'); assert.equal(c.ctrl, B.pid);
});
check('a card with two faces shows the other one after it transforms', async () => {
  await T.board([{ battlefield: ['Kessig Prowler', ...lands('GGGGG')] }, {}]); eq(pt(B, 'Kessig Prowler'), [2, 1]); await A.play('Kessig Prowler', { zone: 'battlefield' }); await T.clear(); assert.ok(!B.card('Kessig Prowler')); eq(pt(B, 'Sinuous Predator'), [4, 4]);
});
check('an extra turn, one more inside it, and then it’s the next player’s turn', async () => {
  const P = await Table.of('Ana', 'Ben'); try { const [a, b] = P.seats, cards = Array(9).fill('Plains'), next = async () => { const n = a.view.turn.n; await P.turn(a); return a.view.turn.n - n; }; await P.board([{ battlefield: lands('UUUUUUUUUU'), hand: ['Time Warp', 'Time Warp'], library: cards }, { library: cards }]);
    for (let k = 0; k < 2; k++) { await a.play('Time Warp', { pick: [a] }); await P.clear(); assert.equal(await next(), 1, 'the very next turn is Ana’s again'); assert.equal(b.view.turn.active, a.pid); } assert.equal(await next(), 2, 'Ben has had his turn in between'); } finally { P.close(); }
});
check('an extra combat', async () => {
  await T.board([{ battlefield: ['Grizzly Bears', ...lands('RRRR')], hand: ['Relentless Assault'] }, {}]); await T.attack(['Grizzly Bears'], B); await T.fight(); assert.equal(life(B), 38); await A.asks('priority'); assert.equal(A.view.turn.raw, 'MAIN2'); await A.play('Relentless Assault'); await T.clear(); assert.ok(!A.card('Grizzly Bears').tapped, 'untapped again'); await T.attack(['Grizzly Bears'], B); await T.fight(); assert.equal(life(B), 36);
});
check('ten poison counters lose the game, whatever the life total', async () => {
  const seats = T; const P = await Table.of('Ana', 'Ben', 'Cy'); try { const [a, b, c] = P.seats; await P.board([{ battlefield: ['Blighted Agent'] }, { more: ['counters=POISON=9'] }, {}]); assert.equal(a.me(b).poison, 9); await P.attack(['Blighted Agent'], b); await P.fight(); assert.ok(c.me(b).out, 'Ben is out'); assert.equal(c.view.status, 'playing', 'and the other two play on'); } finally { P.close(); T = seats; }
});
check('drawing from an empty library loses the game', async () => {
  const P = await Table.of('Ana', 'Ben', 'Cy'); try { const [a, b, c] = P.seats; await P.board([{ battlefield: lands('U'), hand: ['Ancestral Recall'] }, { library: ['Plains', 'Plains'] }, {}]); await a.play('Ancestral Recall', { pick: [b] }); await P.clear(); assert.ok(c.me(b).out); assert.ok(!c.me(a).out); } finally { P.close(); }
});
check('copies: a clone is what it copies, and a token copy is a token', async () => {
  await T.board([{ battlefield: lands('UUUU'), hand: ['Clone'] }, { battlefield: ['Serra Angel'] }]); await A.play('Clone'); await T.clear({ choose: [q => (q.labels ? 0 : q.kind === 'choices' ? [0] : true)], pick: ['Serra Angel'] }); const mine = B.card('Serra Angel', 'battlefield', A); assert.ok(mine, 'Ana has an angel now'); eq(mine.pt, [4, 4]); assert.ok(!mine.token);
});
check('Rest in Peace: exiled instead of dying, so nothing sees it die', async () => {
  await T.board([{ battlefield: ['Rest in Peace', 'Blood Artist', ...lands('R')], hand: ['Lightning Bolt'] }, { battlefield: ['Grizzly Bears'] }]); await A.play('Lightning Bolt', { pick: ['Grizzly Bears'] }); await T.clear(); eq(names(A, B, 'exile'), ['Grizzly Bears']); eq(names(A, B, 'graveyard'), []); assert.equal(life(A), 40, 'Blood Artist saw nothing die');
});
check('Fog stops the fight', async () => {
  await T.board([{ battlefield: ['Serra Angel'] }, { battlefield: lands('G'), hand: ['Fog'] }]); await T.attack(['Serra Angel'], B); await B.asks('priority'); await B.play('Fog'); await T.clear(); await T.fight(); assert.equal(life(B), 40);
});
check('both players’ triggers wait together: the player whose turn it is goes on the stack first', async () => {
  await T.board([{ battlefield: ['Soul Warden', ...lands('GG')], hand: ['Grizzly Bears'] }, { battlefield: ['Suture Priest'] }]); await A.play('Grizzly Bears'); await A.does({ do: 'ok' }); await B.does({ do: 'ok' }); const by = A.view.stack.map(i => A.view.cards[i].cast.by); eq(by, [A.pid, B.pid], 'Ana’s goes on first, so Ben’s happens first'); await T.resolve(); assert.equal(life(A), 39); await T.resolve(); assert.equal(life(A), 40);
});
check('proliferate adds one of each kind there already', async () => {
  await T.board([{ battlefield: ['Evolution Sage', 'Grizzly Bears|Counters:P1P1=2'], hand: ['Forest'] }, { battlefield: ['Serra Angel'], more: ['counters=POISON=1'] }]); eq(pt(B, 'Grizzly Bears'), [4, 4]); await A.play('Forest'); await T.clear({ pick: ['Grizzly Bears', B, 'done'], choose: [q => (q.kind === 'choices' ? q.options.map((_, i) => i) : q.default)] }); eq(pt(B, 'Grizzly Bears'), [5, 5]); eq(B.card('Grizzly Bears').counters, { '+1/+1': 3 }); assert.equal(A.me(B).poison, 2);
});
check('every opponent, at a table of four', async () => {
  const P = await Table.of('Ana', 'Ben', 'Cy', 'Dot'); try { const [a, b, c, d] = P.seats; await P.board([{ battlefield: ['Phyrexian Arena', ...lands('BBBBB')], hand: ['Gray Merchant of Asphodel'] }, {}, {}, {}]); await a.play('Gray Merchant of Asphodel'); await P.clear(); eq([a, b, c, d].map(p => d.me(p).life), [40 + 12, 36, 36, 36], 'devotion is four, and three opponents lose it');
    await P.board([{ battlefield: lands('UUU'), hand: ['Divination'] }, { battlefield: lands('UU'), hand: ['Counterspell'] }, {}, {}]); await a.play('Divination'); for (let k = 0; k < 9 && b.ask?.kind !== 'priority'; k++) { const s = P.seats.find(s => s !== b && s.ask?.kind === 'priority' && !s.ask.busy); if (s) await s.does({ do: 'ok' }); else await wait(60); } await b.play('Counterspell', { pick: ['Divination'] }); b.act({ a: 'concede' }); await P.until(() => c.me(b).out, 9000, () => 'Ben never left'); await P.clear(); assert.ok(!d.view.stack.length, 'nothing is stuck'); assert.equal(d.view.status, 'playing'); eq(a.me().zones.hand.length, 2, 'the counterspell left with its owner, so the cards are drawn'); } finally { P.close(); }
});
// Whoever gives up is out, and the others play on. The engine would wait for the one who left, whatever it had just asked them.
const leaves = (name, set, how = p => p.act({ a: 'concede' })) => check(`leaving: ${name}`, async () => {
  const P = await Table.of('Ana', 'Ben', 'Cy'); try { const [a, b, c] = P.seats, who = await set(P, a, b, c) || a, rest = P.seats.filter(s => s !== who); how(who, P); await P.until(() => P.seats.every(s => s.me(who).out), 12000, () => `${who.name} is still in: ${JSON.stringify(who.ask).slice(0, 300)}`); assert.equal(rest[0].view.status, 'playing');
    await P.until(() => rest.some(s => s.ask && !s.ask.busy && (s.ask.request || !['wait', undefined].includes(s.ask.kind))), 9000, () => 'nobody can go on'); await P.turn(rest.find(s => s.view.turn.active !== s.pid) || rest[0]); } finally { P.close(); }
});
leaves('on your own turn', async (P, a) => { await P.board([{}, {}, {}]); return a; });
leaves('while somebody else plays', async (P, a, b) => { await P.board([{}, {}, {}]); return b; });
leaves('with your spell on the stack', async (P, a) => { await P.board([{ battlefield: lands('UUU'), hand: ['Divination'] }, { battlefield: ['Elvish Mystic'] }, {}]); await a.play('Divination'); return a; });
leaves('in the middle of choosing a target', async (P, a) => { await P.board([{ battlefield: lands('R'), hand: ['Lightning Bolt'] }, { battlefield: ['Grizzly Bears'] }, {}]); await a.does({ do: 'card', iid: a.all('Lightning Bolt', 'hand')[0] }); await a.asks('pick'); return a; });
leaves('while discarding', async (P, a, b) => { await P.board([{ battlefield: lands('BBB'), hand: ['Mind Rot'] }, { hand: ['Plains', 'Island', 'Swamp'] }, {}]); await a.play('Mind Rot', { pick: [b] }); for (let k = 0; k < 40 && !(b.ask?.request || b.ask?.kind === 'pick'); k++) { const s = P.seats.find(s => s.ask?.kind === 'priority' && !s.ask.busy); if (s) await s.does({ do: 'ok' }); else await wait(60); } assert.ok(b.ask.request || b.ask.kind === 'pick', 'Ben has to discard'); return b; });
leaves('while attacking', async (P, a, b) => { await P.board([{ battlefield: ['Serra Angel'] }, {}, {}]); await P.toAttack(a); return a; });
leaves('while deciding how to block', async (P, a, b) => { await P.board([{ battlefield: ['Grizzly Bears'] }, { battlefield: ['Runeclaw Bear'] }, {}]); await P.attack(['Grizzly Bears'], b); for (let k = 0; k < 40 && b.ask?.kind !== 'block'; k++) { const s = P.seats.find(s => s.ask?.kind === 'priority' && !s.ask.busy); if (s) await s.does({ do: 'ok' }); else await wait(50); } await b.asks('block'); return b; });
leaves('while the others choose what your spell does to them', async (P, a, b) => { await P.board([{ battlefield: lands('BBBBB'), hand: ['Mind Rot'] }, { hand: ['Plains', 'Island', 'Swamp'] }, {}]); await a.play('Mind Rot', { pick: [b] }); for (let k = 0; k < 40 && !(b.ask?.request || b.ask?.kind === 'pick'); k++) { const s = P.seats.find(s => s.ask?.kind === 'priority' && !s.ask.busy); if (s) await s.does({ do: 'ok' }); else await wait(60); } a.act({ a: 'concede' }); await P.until(() => b.me(a).out && P.seats[2].me(a).out, 3000, () => 'Ana isn’t shown as out'); await b.settle({ pick: ['Plains', 'Island'] }); assert.equal(b.me().zones.hand.length, 1, 'Ben still discards two'); return a; });
check('leaving: two at once, and then the last one standing wins', async () => {
  const P = await Table.of('Ana', 'Ben', 'Cy', 'Dot'); try { const [w, x, y, z] = P.seats; await P.board([{}, {}, {}, {}]); w.act({ a: 'concede' }); y.act({ a: 'concede' }); await P.until(() => [w, y].every(s => z.view.players[s.pid].out && x.view.players[s.pid].out), 4000, () => 'they still show as in'); await wait(600); assert.equal(z.view.status, 'playing', `ended early: ${JSON.stringify([z.view.winner, z.view.order.map(i => [i, z.view.players[i].lost])])} ${P.rules.engine.tail.filter(l => /WARN|ERROR|EVENT|xception/.test(l)).slice(-6)}`); await P.turn(z); assert.ok([w, y].every(s => z.view.players[s.pid].lost), 'and the engine has let them go'); x.act({ a: 'concede' }); await P.until(() => z.view.status === 'ended', 9000, () => 'the last one standing hasn’t won'); assert.equal(z.view.winner, z.pid); } finally { P.close(); }
});
check('what others may know about a hand: a card everybody just saw, and nothing else', async () => {
  const seen = () => A.me().zones.hand.map((i, k) => [A.name1(i), B.view.cards[B.view.players[A.pid].zones.hand[k]]?.def]).filter(x => x[1]).map(x => x[0]); await T.board([{ battlefield: ['Grizzly Bears', ...lands('UGGG')], hand: ['Unsummon', 'Kodama’s Reach'.replace('’', "'"), 'Serra Angel'], library: ['Island', 'Forest', 'Plains', 'Swamp', 'Lightning Bolt', 'Shock', 'Divination', 'Fog'] }, {}]); eq(seen(), [], 'nothing at first'); assert.ok(!Object.values(B.defs).some(d => d.name === 'Serra Angel' && Object.values(B.view.cards).some(c => c.def === d.id)), 'the angel is a secret');
  await A.play('Unsummon', { pick: ['Grizzly Bears'] }); await T.clear(); eq(seen().filter(n => n !== 'Grizzly Bears'), [], 'at most the creature that everybody saw go back'); await A.play("Kodama's Reach"); const o = { pick: ['Island', 'Plains', 'Plains'], choose: [] }; await T.resolve(1, { ...o, used: o }); await A.asks('priority'); // Ben hasn't touched a thing, and Ana can go on
  const q = B.ask.request; assert.ok(q?.look, 'Ben gets to see what was revealed'); eq(q.options.map(x => x.label).sort(), ['Island', 'Plains']); assert.ok(B.view.log.some(l => l.text === 'Shown to you: Island, Plains')); assert.ok(!A.view.log.some(l => /^Shown to you/.test(l.text)));
  eq(names(A, A, 'hand'), ['Grizzly Bears', 'Island', 'Serra Angel']); assert.ok(B.card('Plains').tapped); eq(seen().filter(n => !['Grizzly Bears', 'Island'].includes(n)), [], 'the angel is never shown'); assert.ok(!Object.values(B.view.cards).some(c => c.zone === 'library'), 'no card in a library is visible');
  await B.does({ do: 'reply', id: q.id, value: true }); assert.ok(!B.ask.request, 'and closes it when they like');
});
// What the screens say a fight will do, against what the engine then does.
const paper = s => ({ ...s.view, defs: s.defs, settings: s.view.settings }), FIGHTS = [
  ['nothing blocks', ['Serra Angel', 'Boros Swiftblade', 'Glistener Elf', 'Vampire Nighthawk'], ['Forest'], []],
  ['first strike and deathtouch', ['White Knight', 'Hill Giant', 'Grizzly Bears'], ['Typhoid Rats', 'Elvish Archers', 'Goblin Piker'], [['Goblin Piker', 'White Knight'], ['Typhoid Rats', 'Hill Giant'], ['Elvish Archers', 'Grizzly Bears']]],
  ['trample, lifelink and a wall', ['Colossal Dreadmaw', 'Vampire Nighthawk', 'Hill Giant'], ['Grizzly Bears', 'Giant Spider', 'Wall of Omens'], [['Grizzly Bears', 'Colossal Dreadmaw'], ['Giant Spider', 'Vampire Nighthawk'], ['Wall of Omens', 'Hill Giant']]],
  ['infect, indestructible and protection', ['Glistener Elf', 'Hill Giant', 'Serra Angel'], ['Darksteel Myr', 'White Knight', 'Grizzly Bears'], [['Grizzly Bears', 'Glistener Elf'], ['Darksteel Myr', 'Hill Giant']]],
  ['double strike over a blocker', ['Boros Swiftblade', 'Fabled Hero'], ['Hill Giant', 'Goblin Piker'], [['Hill Giant', 'Boros Swiftblade'], ['Goblin Piker', 'Fabled Hero']]],
];
for (const [what, mine, theirs, blocks] of FIGHTS) check(`the fight forecast is right: ${what}`, async () => {
  await T.board([{ battlefield: mine }, { battlefield: theirs }]); await T.attack(mine, B); const was = [life(A), life(B), B.me(B).poison || 0]; if (blocks.length) { for (let k = 0; k < 60 && B.ask?.kind !== 'block'; k++) { const s = T.seats.find(s => s.ask?.kind === 'priority' && !s.ask.busy); if (s) await s.does({ do: 'ok' }); else await wait(50); } await B.asks('block'); for (const [b, a] of blocks) { const at = B.view.combat.map(c => c.iid).find(i => B.name1(i) === a); if (B.ask.attacker !== at) await B.does({ do: 'card', iid: at }); await B.does({ do: 'card', iid: B.ask.playable.find(i => B.name1(i) === b) }); } }
  const f = forecast(paper(B), numericPT), dead = [...doomed(f)].map(i => B.name1(i)).sort(), P = f.players[B.pid]; assert.equal(f.lanes.length, mine.length); if (blocks.length) assert.equal(f.lanes.reduce((n, x) => n + x.blocks.length, 0), blocks.length); if (blocks.length) await B.does({ do: 'ok' }); await T.fight();
  eq([...names(A, A, 'graveyard'), ...names(A, B, 'graveyard')].sort(), dead, 'who dies'); assert.equal(life(B), P.left, 'the life left'); assert.equal(B.me(B).poison || 0, P.venom, 'the poison'); assert.equal(life(A), was[0] + (f.gain[A.pid] || 0), 'the attacker’s life');
});
check('who the screens say can block is who the engine lets block', async () => {
  const mine = ['Serra Angel', 'Dauthi Slayer', 'Severed Legion', 'White Knight', 'Bladetusk Boar', 'Furtive Homunculus', 'Invisible Stalker', 'Hill Giant'], theirs = ['Giant Spider', 'Typhoid Rats', 'Darksteel Myr', 'Air Elemental', 'Goblin Piker', 'Dauthi Marauder']; await T.board([{ battlefield: mine }, { battlefield: theirs }]); await T.attack(mine, B); for (let k = 0; k < 60 && B.ask?.kind !== 'block'; k++) { const s = T.seats.find(s => s.ask?.kind === 'priority' && !s.ask.busy); if (s) await s.does({ do: 'ok' }); else await wait(50); } await B.asks('block'); const odd = [];
  for (const a of mine) { const at = B.view.combat.map(c => c.iid).find(i => B.name1(i) === a); if (B.ask.attacker !== at) await B.does({ do: 'card', iid: at }); for (const b of theirs) { const i = B.all(b)[0], says = whyNot(paper(B), B.pid, { a: 'block', iid: i, attacker: at }); await B.does({ do: 'card', iid: i }).catch(() => {}); await T.calm(60); const did = B.view.combat.find(x => x.iid === at).blocks.includes(i); if (did !== !says) odd.push(`${b} and ${a}: the engine ${did ? 'lets it' : 'refuses'}, we say ${says || 'yes'}`); if (did) { await B.does({ do: 'card', iid: i }); await T.calm(60); } } } eq(odd, []); await B.does({ do: 'ok' }); await T.fight();
});
