// Six players who all answer the moment they're asked. The engine then sends out news from several threads at once, and they have to take turns:
// before rules/steady.jar they tripped over each other here, which cost clicks and now and then the whole game.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { open, shut, Table, HOME, wait } from './table.js';
const skip = !existsSync(join(HOME, 'engine.jar')) && 'the rules engine isn’t here';
before(async () => { if (!skip) await open(); }); after(() => { if (!skip) shut(); });
const FOR = Number(process.env.STEADY_FOR) || 40;
test('six players who answer at once: every click counts, and the game goes on', { skip, timeout: 240000 }, async () => {
  const T = await Table.of('Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay'), G = T.rules;
  try {
    const from = T.seats[0].view.turn.n, hear = G.hear.bind(G); let asked = 0, last = Date.now(), stop = false, still = 0, turn = 0;
    // A land if there's one to play, then the commander, a land or two tapped for nothing in particular, and on: each click right behind the one before.
    const click = (q, i) => q.link.send('selectCard', { key: G.keys.get(i), menu: false, x: 0, y: 0 }), answer = (q, m) => {
      if (stop || m.opening || m.starterChoice) return; const s = T.seats.find(s => s.pid === q.p.id), z = s.view.players[s.pid].zones; clearTimeout(q.picks); if (!m.ok?.enabled) { if (m.selectable?.length) q.picks = setTimeout(() => { if (q.prompt !== m || stop) return; const k = m.selectable[turn++ % m.selectable.length]; q.link.send('selectCard', { key: k.ref ?? k.key ?? k, menu: false, x: 0, y: 0 }); }, 40); return; } /* a choice is made one click at a time, as our own server sees to */
      asked++; still = Math.max(still, Date.now() - last); last = Date.now(); if (m.priority) { const play = s.ask?.playable?.[turn++ % (s.ask.playable.length || 1)]; if (play && turn % 4) return click(q, play); const l = z.battlefield; if (l.length && turn % 2) click(q, l[turn % l.length]); } q.link.send('ok');
    };
    G.hear = (id, m, q) => { const r = hear(id, m, q); if (m.t === 'prompt') answer(q, m); return r; };
    for (const q of G.table.seats.values()) if (q.prompt) answer(q, q.prompt);
    for (const end = Date.now() + FOR * 1000; Date.now() < end && Date.now() - last < 15000;) { await wait(500); if (Date.now() - last > 1000) for (const q of G.table.seats.values()) if (q.prompt) answer(q, q.prompt); }
    stop = true; const log = readFileSync(join(G.engine.dir, '.forge/forge.log'), 'utf8'), n = re => log.match(re)?.length || 0;
    const seen = { asked, turns: T.seats[0].view.turn.n - from, still, trips: n(/java\.util\.ConcurrentModificationException$/gm), lost: n(/InvocationTargetException in |WebUI task failed/g), failed: n(/for a player failed|Walk failed \d/g), resent: n(/Resync requested/g), died: n(/^Game-\d+ > /gm) };
    console.log(JSON.stringify(seen)); if (seen.lost + seen.failed + seen.died) for (const x of log.split(/\n(?=\d\d:\d\d:\d\d |Game-\d+ > )/).filter(x => /^Game-\d+ > |\[ERROR\]/.test(x) && /\n\tat /.test(x) && !/WebDecks/.test(x)).slice(0, 3)) console.log(x.split('\n').filter(l => !/java\.base/.test(l)).slice(0, 12).join('\n'));
    assert.ok(!G.closed, 'the game is still going'); assert.equal(seen.died, 0, 'the thread that plays the game is alive'); assert.equal(seen.lost, 0, 'no click was lost'); assert.equal(seen.failed, 0, 'every update went out'); assert.ok(seen.turns >= 6, `the game moved on: ${seen.turns} turns`);
  } finally { T.close(); }
});
// Paying by itself hands the seat to the engine's own computer player for a moment, while the window for it is still being drawn. Whoever pressed Pay that very instant had a click that crashed, and a window that never answered again.
test('pressing Pay the instant it lights up: the spell is paid for, every time', { skip, timeout: 240000 }, async () => {
  const T = await Table.of('Ana', 'Ben', 'Cy'), [A] = T.seats, G = T.rules, hear = G.hear.bind(G); let on = false, casts = 0;
  try {
    G.hear = (id, m, q) => { if (on && m.t === 'prompt' && m.paying && m.ok?.enabled) { on = false; q.link.send('ok'); q.busy = true; } return hear(id, m, q); };
    const rocks = ['Sol Ring', 'Mind Stone', "Commander's Sphere", 'Hedron Archive', 'Thran Dynamo', 'Pristine Talisman', 'Unstable Obelisk', 'Arcane Signet', 'Talisman of Conviction', 'Boros Signet', 'Gilded Lotus', 'Llanowar Elves', 'Elvish Mystic', 'Fyndhorn Elves', 'Birds of Paradise'], free = () => A.ask?.kind === 'priority' && !A.ask.busy && !A.view.stack.length && A.view.turn.raw === 'MAIN1', bears = () => A.all('Runeclaw Bear', 'battlefield', A).reduce((n, i) => n + (A.view.cards[i].n || 1), 0); /* equal ones lie in one pile */
    for (let round = 0; round < 3; round++) {
      await T.board([{ hand: Array(12).fill('Runeclaw Bear'), battlefield: [...rocks, ...rocks, ...Array(30).fill('Forest'), ...Array(20).fill('Myr Enforcer')] }, { battlefield: ['Forest'] }, { battlefield: ['Island'] }]);
      for (let k = 0; k < 12; k++) {
        await T.until(free, 9000, () => `no turn to cast number ${casts + 1}`); const i = A.all('Runeclaw Bear', 'hand')[0], there = bears(); on = true; A.r({ do: 'card', iid: i }); await T.until(() => A.view.cards[i]?.zone !== 'hand' && A.ask?.kind !== 'pay' && !A.ask?.busy, 9000, () => `payment ${casts + 1} stood still: ${JSON.stringify(A.ask).slice(0, 300)}`); casts++;
        const t = Date.now(); while (bears() === there) { const s = A.view.stack.length && T.seats.find(s => s.ask?.kind === 'priority' && !s.ask.busy); if (s) await s.does({ do: 'ok' }); else await wait(30); assert.ok(Date.now() - t < 15000, `bear ${casts} never came`); }
      }
    }
    const log = readFileSync(join(G.engine.dir, '.forge/forge.log'), 'utf8'), lost = log.match(/InvocationTargetException in .*/g) || []; assert.deepEqual(lost, [], 'no click crashed'); assert.equal(casts, 36);
  } finally { T.close(); }
});
test('should the engine trip all the same, everybody hears it at once, and the same table can play again', { skip, timeout: 120000 }, async () => {
  const T = await Table.of('Ana', 'Ben', 'Cy'), G = T.rules, proc = G.engine.proc, err = console.error; console.error = () => {};
  try {
    for (const l of ['Game-0 > java.lang.IllegalStateException: something nobody thought of', '\tat forge.game.phase.PhaseHandler.mainLoopStep(PhaseHandler.java:1215)', '\tat forge.gamemodes.match.HostedMatch.lambda$startGame$4(HostedMatch.java:339)']) G.engine.trip(l);
    await T.until(() => T.seats.every(s => s.view.status === 'lobby'), 3000, () => 'nobody was told'); for (const s of T.seats) assert.match(s.view.problems.join(' '), /tripped over something.*start again right away/); await T.until(() => proc.exitCode !== null || proc.signalCode !== null, 6000, () => 'the old engine still runs');
    for (const s of T.seats) s.act({ a: 'ready', v: true }); await wait(200); T.seats[0].act({ a: 'start' }); await T.until(() => T.seats.every(s => s.view.rules && s.view.status === 'playing' && s.view.players[s.pid].zones.hand.length === 7), 60000, () => 'it didn’t start again: ' + T.seats[0].view.problems);
  } finally { console.error = err; T.close(); }
});
