import test from 'node:test';
import assert from 'node:assert/strict';
import { BY_ID, CARDS, PACK, RARITY, STARTER } from '../shared/cards.js';
import { act, BLOOD, checkDeck, create, DECK, idle, MOST, options, score, tellTo, view } from '../shared/engine.js';
import { think } from '../shared/bot.js';

const mix = a => a.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]), flat = { bets: 0, blood: 0, lastBet: false }, L = (...ids) => ids.map(x => x === null ? null : x.endsWith('*') ? { id: x.slice(0, -1), veiled: true } : { id: x, veiled: false });
const sum = (a, b, sa = {}, sb = {}) => score([L(...a), L(...b)], [{ ...flat, ...sa }, { ...flat, ...sb }]).total;
// A deck that starts with these cards.
const deck = (...first) => [...first, ...CARDS.map(c => c.id).filter(id => !first.includes(id))].slice(0, DECK);

test('the card list is sound', () => {
  assert.equal(new Set(CARDS.map(c => c.id)).size, CARDS.length); assert.equal(new Set(CARDS.map(c => c.name)).size, CARDS.length);
  for (const h of ['ash', 'grave', 'tide', 'gilt']) assert.equal(CARDS.filter(c => c.house === h).length, 8);
  for (const c of CARDS) assert.ok(c.cost >= 0 && c.cost <= 5 && RARITY[c.rarity], c.name);
  checkDeck(STARTER); assert.equal(Object.values(PACK.odds).reduce((a, b) => a + b).toFixed(6), '1.000000');
});
test('decks: twelve different cards that exist and that you own', () => {
  assert.throws(() => checkDeck(STARTER.slice(1)), /exactly/); assert.throws(() => checkDeck([...STARTER.slice(1), STARTER[1]]), /only one/); assert.throws(() => checkDeck([...STARTER.slice(1), '__proto__']), /exist/); assert.throws(() => checkDeck(STARTER, { brute: 1 }), /own/);
});
test('cards do what they say', () => {
  assert.deepEqual(sum(['whelp', 'brute', 'saint'], []), [1 + 2 + 1 + 6 + 1 + 7, 0]);
  assert.deepEqual(sum(['scorch'], ['brute']), [2, 4]); assert.deepEqual(sum(['tow'], ['whelp']), [6, 0], 'power stops at zero');
  assert.deepEqual(sum(['brute', 'torch'], []), [8 + 3, 0]); assert.deepEqual(sum(['torch', 'brute'], []), [9, 0]);
  assert.equal(sum(['fuse'], [])[0], 7); assert.equal(sum(['page', 'fuse'], [])[0], 4); assert.equal(sum(['page', null, 'brute', 'wright'], [])[0], 1 + 6 + 5);
  assert.equal(sum(['twin', 'torch'], [])[0], 3 + 3 + 2 + 3); assert.equal(sum(['widow*'], [])[0], 8); assert.equal(sum(['widow*', 'fog'], [])[0], 8 + 3 + 4);
  assert.equal(sum(['rites', null], ['brute', null])[0], 7); assert.equal(sum(['choir', 'page', 'knight'], [])[0], 10 + 1 + 10);
  assert.deepEqual(sum(['bearer'], ['deep']), [8, 9]); assert.deepEqual(sum(['bearer'], ['siren']), [8, 4]);
  assert.equal(sum(['still'], ['bearer'])[0], 4); assert.equal(sum(['still'], ['brute'])[0], 1); assert.deepEqual(sum(['bell'], ['brute', 'knight']), [2, 5 + 9]);
  assert.deepEqual(sum(['siren'], ['tow']), [4, 6]); assert.deepEqual(sum(['siren'], ['siren']), [4, 4]); assert.deepEqual(sum(['eel'], ['colossus']), [12, 12]); assert.deepEqual(sum(['eel'], ['eel']), [0, 0]);
  assert.equal(sum(['imp'], [], { bets: 2 }, { bets: 1 })[0], 3); assert.equal(sum(['miser'], [], { blood: 4 })[0], 7); assert.equal(sum(['fool'], [])[0], 5); assert.equal(sum(['fool', 'debt'], ['brute', 'brute'])[0], 2 + 5); assert.equal(sum(['debt'], ['tow'])[0], 5);
  assert.equal(sum(['reader'], [], {}, { bets: 2 })[0], 7); assert.equal(sum(['booker'], [], { bets: 2 })[0], 9); assert.equal(sum(['roller'], [], { lastBet: true })[0], 12); assert.equal(sum(['ox'], [], { blood: 2 }, { blood: 3 })[0], 9); assert.equal(sum(['ox'], [], { blood: 3 }, { blood: 3 })[0], 12);
});
test('reveal cards work once, not when silenced, and not when veiled', () => {
  const go = (a, b, veil) => { const s = create([deck(a), deck(b)]); act(s, 0, { do: 'play', card: a, veil }); act(s, 1, { do: 'play', card: b }); return s; };
  assert.equal(go('hag', 'brute').seats[0].blood, BLOOD - 3 + 1); assert.equal(go('hag', 'siren').seats[0].blood, BLOOD - 3); assert.equal(go('hag', 'brute', true).seats[0].blood, BLOOD - 3);
  assert.equal(go('page', 'brute').seats[0].hand.length, 5); const s = go('seer', 'brute'); assert.deepEqual(view(s, 0).peek.hand, s.seats[1].hand); assert.equal(view(s, 1).peek, null);
});
test('a betting round: check, bet, raise, then only call or fold', () => {
  const s = create([deck('brute'), deck('brute')]); act(s, 0, { do: 'play', card: 'brute' }); assert.throws(() => act(s, 0, { do: 'pass' }), /now/); act(s, 1, { do: 'pass' });
  assert.deepEqual(options(s, 1), []); assert.throws(() => act(s, 1, { do: 'bet' }), /now/); act(s, 0, { do: 'check' }); act(s, 1, { do: 'bet' }); act(s, 0, { do: 'raise' }); assert.deepEqual(options(s, 1), ['fold', 'call']); act(s, 1, { do: 'call' });
  assert.deepEqual(s.seats.map(p => p.put), [3, 3]); assert.equal(s.round, 1); assert.equal(s.phase, 'pick'); assert.deepEqual(idle(s, 0), { do: 'pass' });
});
test('blood, the veil and the hand are enforced', () => {
  const s = create([deck('colossus', 'deep', 'brute'), deck('brute')]); assert.throws(() => act(s, 0, { do: 'play', card: 'nope' }), /hand/);
  const quiet = (a, b = { do: 'pass' }) => { act(s, 0, a); act(s, 1, b); if (!s.over) { act(s, s.turn, { do: 'check' }); act(s, s.turn, { do: 'check' }); } };
  quiet({ do: 'play', card: 'colossus', veil: true }); quiet({ do: 'play', card: 'deep' }); assert.throws(() => act(s, 0, { do: 'play', card: 'brute' }), /blood/); const free = s.seats[0].hand.find(id => BY_ID[id].cost === 0); if (free) assert.throws(() => act(s, 0, { do: 'play', card: free, veil: true }), /veil/);
});
test('five hundred random matches: always end, never exceed the stake, and never leak a hidden card', () => {
  for (let g = 0; g < 500; g++) {
    const decks = [0, 1].map(() => mix(CARDS.map(c => c.id)).slice(0, DECK)), s = create(decks, g % 2); let n = 0;
    while (!s.over) {
      assert.ok(++n < 60);
      for (const p of [0, 1]) {
        const o = options(s, p).filter(x => x !== 'fold' || Math.random() < .15); if (!o.length) continue; let a = { do: o[Math.floor(Math.random() * o.length)] };
        if (a.do === 'play') { const can = s.seats[p].hand.filter(id => BY_ID[id].cost <= s.seats[p].blood); a = can.length ? { do: 'play', card: can[Math.floor(Math.random() * can.length)], veil: !s.seats[p].veiled && Math.random() < .4 } : { do: 'pass' }; }
        const events = act(s, p, a);
        for (const q of [0, 1]) {
          const foe = s.seats[1 - q], v = view(s, q), sent = JSON.stringify([{ ...v, me: null, peek: null }, tellTo(events, q).filter(e => e.who !== 'me')]), secret = [...foe.hand, ...foe.deck, foe.pick?.card, ...(s.shown ? [] : foe.line.filter(e => e?.veiled).map(e => e.id))].filter(Boolean);
          for (const id of secret) if (!foe.line.some(e => e && !e.veiled && e.id === id)) assert.ok(!sent.includes(`"${id}"`), `leaked ${id}: ${sent}`);
          assert.ok(!('hand' in v.foe) && !('pick' in v.foe));
        }
      }
    }
    for (const x of s.seats) { assert.ok(x.put <= MOST && x.blood >= 0); assert.ok(x.line.filter(e => e?.veiled).length <= 1); }
    if (s.over.how !== 'fold') assert.equal(s.seats[0].put, s.seats[1].put);
  }
});
test('after a fold, a veiled card stays secret', () => {
  const s = create([deck('brute'), deck('widow')]); act(s, 0, { do: 'play', card: 'brute' }); act(s, 1, { do: 'play', card: 'widow', veil: true }); act(s, 0, { do: 'bet' }); act(s, 1, { do: 'raise' }); act(s, 0, { do: 'fold' });
  assert.deepEqual(view(s, 0).foe.line, [{ veiled: true, cost: 2 }]); assert.equal(view(s, 0).over.winner, 'foe');
});
test('the practice bot only ever makes legal moves', () => {
  for (let g = 0; g < 25; g++) { const d = [STARTER, mix(CARDS.map(c => c.id)).slice(0, DECK)], s = create(d.map(mix)); while (!s.over) for (const p of [0, 1]) if (options(s, p).length) act(s, p, think(view(s, p), d[p], { tries: 4 })); }
});
