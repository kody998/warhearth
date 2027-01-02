// An OK that comes a blink too late: the second land of Cultivate ends the choice by itself, and the next question is already there. The player has to be able to answer it at once.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync } from 'node:fs'; import { join } from 'node:path'; import { open, shut, Table, wait, HOME } from './table.js';
const skip = !existsSync(join(HOME, 'engine.jar')) && 'the rules engine isn’t here'; let T, A;
before(async () => { if (skip) return; await open(); T = await Table.of('Ana', 'Ben', 'Cy'); [A] = T.seats; }); after(() => { T?.close(); shut(); });
test('choosing the last card and pressing OK right after it doesn’t leave anybody waiting', { skip, timeout: 120000 }, async () => {
  let worst = 0, two = 0; for (const gap of [0, 0, 5, 12, 20, 30]) { await T.board([{ hand: ['Cultivate', 'Opt'], battlefield: ['Forest', 'Forest', 'Forest', 'Forest'], library: ['Forest', 'Plains', 'Island', 'Forest', 'Plains', 'Swamp', 'Forest', 'Opt'] }, {}, {}]); await A.asks('priority');
    A.r({ do: 'card', iid: A.all('Cultivate', 'hand', A)[0] }); let last = '', at = Date.now(); const end = at + 20000;
    while (Date.now() < end) { await wait(4); for (const s of T.seats) { const q = s.ask.request; if (q && s.did !== q.id) { s.did = q.id; s.r({ do: 'reply', id: q.id, value: q.default ?? true }); } } for (const s of T.seats) if (s !== A && s.ask.kind === 'priority' && !s.ask.busy && s.sn !== s.ask.n) { s.sn = s.ask.n; s.r({ do: 'ok' }); }
      const a = A.ask; if (a.busy || a.request) continue; const sig = [a.n, a.kind, a.text, a.chosen?.length].join('|'); if (sig === last) continue; last = sig; worst = Math.max(worst, Date.now() - at); at = Date.now(); if (gap) await wait(gap);
      if (a.kind === 'pay') A.r({ do: 'ok' }); else if (a.kind === 'pick') { const l = a.cards.filter(c => !a.chosen?.includes(c)); if (l.length && (a.chosen?.length || 0) < 2) A.r({ do: 'card', iid: l[0] }); else A.r({ do: 'ok' }); } else if (a.kind === 'priority' && A.view.stack.length) A.r({ do: 'ok' }); else if (a.kind === 'priority' && A.view.stack.length === 0 && !A.all('Cultivate', 'hand', A).length && A.all('Cultivate', 'graveyard', A).length) break; }
    assert.ok(Date.now() < end, 'it came to an end'); two += A.view.players[A.pid].zones.battlefield.length === 5 && A.view.players[A.pid].zones.hand.length === 2; }
  assert.equal(two, 6, 'one land on the table and one in the hand, every time'); assert.ok(worst < 3000, `nobody waits for long (${worst} ms)`);
});
