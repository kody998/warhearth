// The rules of a match. No clock, no network, no money and no randomness: the caller passes in shuffled decks.
// Stakes are counted in antes. The server turns antes into chips.
import { BY_ID } from './cards.js';

export const ROUNDS = 4, HAND = 5, BLOOD = 10, DECK = 12;
export const BET = [1, 1, 2, 2];       // the size of a bet in each round
export const BETS_A_ROUND = 2;         // one bet and one raise
export const MOST = 1 + BETS_A_ROUND * BET.reduce((a, b) => a + b); // the most one player can put in, so it can be set aside up front

const other = seat => 1 - seat;
const no = why => { throw Object.assign(new Error(why), { rule: true }); };

export function checkDeck(ids, owned) {
  if (!Array.isArray(ids) || ids.length !== DECK) no(`A deck has exactly ${DECK} cards.`);
  if (new Set(ids).size !== DECK) no('A deck can hold only one of each card.');
  for (const id of ids) { if (!Object.hasOwn(BY_ID, id)) no('That deck has a card that doesn’t exist.'); if (owned && !(owned[id] > 0)) no(`You don’t own ${BY_ID[id].name}.`); }
  return ids;
}

export function create(decks, first = 0) {
  return {
    round: 0, phase: 'pick', first, turn: null, bets: 0, checks: 0, lastBet: null, over: null,
    seats: decks.map(d => ({ hand: d.slice(0, HAND), deck: d.slice(HAND), line: [], blood: BLOOD, veiled: false, pick: null, put: 1, bets: 0, peek: null })),
  };
}

// ---- power

const seen = (lines, sides, seat, i) => {
  const me = lines[seat], foe = lines[other(seat)], e = me[i], house = BY_ID[e.id].house, mates = me.filter((x, j) => x?.id && j !== i).map(x => BY_ID[x.id]), s = sides[seat], r = sides[other(seat)];
  return {
    i, veiled: e.veiled, mates, kin: mates.filter(m => m.house === house).length, facing: foe[i]?.id ? BY_ID[foe[i].id] : foe[i] ? { cost: foe[i].cost } : null,
    passed: [...me, ...foe].filter(x => x === null).length, bets: s.bets, rivalBets: r.bets, lastBet: s.lastBet, blood: s.blood, rivalBlood: r.blood,
  };
};

// lines: two lists of { id, veiled } or null for a passed round. A card the viewer can't see has a cost and no id: it counts for nothing yet.
// sides: { bets, blood, lastBet } for each seat.
export function score(lines, sides) {
  const def = e => e?.id ? BY_ID[e.id] : null, cards = lines.map(l => l.map(e => e && { power: 0, silent: false }));
  for (const p of [0, 1]) lines[p].forEach((e, i) => { const d = def(e); if (d) cards[p][i].silent = !d.steady && !!def(lines[other(p)][i])?.silence; });
  const does = (p, i) => cards[p][i]?.silent ? null : def(lines[p][i]);
  for (const p of [0, 1]) lines[p].forEach((e, i) => {
    const d = def(e); if (!d) return; const on = does(p, i), ctx = seen(lines, sides, p, i), face = def(lines[other(p)][i]);
    let n = on?.copy ? (face?.copy ? 0 : face?.power || 0) : d.power;
    if (on?.self) n += on.self(ctx);
    lines[p].forEach((m, j) => { const f = j !== i && does(p, j); if (f?.aura) n += f.aura({ i: j }, { i, house: d.house, veiled: e.veiled }); });
    if (!d.steady) lines[other(p)].forEach((m, j) => { const f = does(other(p), j); if (f?.all) n -= f.all; if (f?.across && j === i) n -= f.across; });
    cards[p][i].power = Math.max(0, n);
  });
  return { cards, total: cards.map(l => l.reduce((n, c) => n + (c?.power || 0), 0)) };
}
const sides = s => s.seats.map((x, i) => ({ bets: x.bets, blood: x.blood, lastBet: s.lastBet === i }));

// ---- playing

export function options(s, seat) {
  const me = s.seats[seat], due = s.seats[other(seat)].put - me.put;
  if (s.phase === 'pick' && !me.pick) return ['play', 'pass'];
  if (s.phase === 'bet' && s.turn === seat) return [...(due ? ['fold', 'call'] : ['check']), ...(s.bets < BETS_A_ROUND ? [due ? 'raise' : 'bet'] : [])];
  return [];
}

// Changes the state and returns what happened. Throws an error with .rule set if the move isn't allowed.
export function act(s, seat, a) {
  if (!options(s, seat).includes(a?.do)) no('You can’t do that now.');
  const me = s.seats[seat], foe = s.seats[other(seat)], due = foe.put - me.put, out = [];
  if (s.phase === 'pick') {
    if (a.do === 'pass') me.pick = { pass: true };
    else {
      if (!me.hand.includes(a.card)) no('That card isn’t in your hand.');
      if (BY_ID[a.card].cost > me.blood) no('You don’t have enough blood for that card.');
      if (a.veil && me.veiled) no('You can veil only one card in a match.');
      me.pick = { card: a.card, veil: !!a.veil };
    }
    if (foe.pick) turnUp(s, out);
    return out;
  }
  if (a.do === 'fold') { out.push({ k: 'fold', seat }); finish(s, { how: 'fold', winner: other(seat) }, out); return out; }
  if (a.do === 'check') { out.push({ k: 'check', seat }); if (++s.checks === 2) next(s, out); else s.turn = other(seat); return out; }
  if (a.do === 'call') { me.put += due; out.push({ k: 'call', seat, n: due }); next(s, out); return out; }
  me.put += due + BET[s.round]; me.bets++; s.bets++; s.lastBet = seat; s.turn = other(seat); out.push({ k: a.do, seat, n: BET[s.round] });
  return out;
}

// What happens when a player runs out of time: never spend more of their money.
export const idle = (s, seat) => { const o = options(s, seat); return o.includes('pass') ? { do: 'pass' } : o.includes('check') ? { do: 'check' } : o.length ? { do: 'fold' } : null; };

function turnUp(s, out) {
  for (const p of s.seats) {
    const { card, veil } = p.pick; p.pick = null; if (!card) { p.line.push(null); continue; }
    p.hand.splice(p.hand.indexOf(card), 1); p.blood -= BY_ID[card].cost; if (veil) p.veiled = true; p.line.push({ id: card, veiled: veil });
  }
  const i = s.round, vis = s.seats.map(p => p.line.map(e => e && (e.veiled ? { cost: BY_ID[e.id].cost, veiled: true } : e))), sc = score(vis, sides(s));
  out.push({ k: 'reveal', round: i });
  s.seats.forEach((p, seat) => {
    const e = p.line[i], what = e && !e.veiled && !sc.cards[seat][i].silent && BY_ID[e.id].reveal; if (!what) return;
    if (what === 'blood') p.blood++;
    if (what === 'draw' && p.deck.length) p.hand.push(p.deck.shift());
    if (what === 'peek') p.peek = { round: i, hand: [...s.seats[other(seat)].hand] };
    out.push({ k: what, seat, card: e.id });
  });
  s.phase = 'bet'; s.bets = 0; s.checks = 0; s.turn = (s.first + i) % 2;
}
function next(s, out) {
  if (s.round === ROUNDS - 1) return showdown(s, out);
  s.round++; s.phase = 'pick'; s.turn = null; for (const p of s.seats) if (p.deck.length) p.hand.push(p.deck.shift());
}
function showdown(s, out) {
  const { total } = score(s.seats.map(p => p.line), sides(s)), [a, b] = s.seats, d = total[0] - total[1] || a.blood - b.blood;
  s.shown = true; out.push({ k: 'showdown', total });
  finish(s, { how: total[0] !== total[1] ? 'power' : d ? 'blood' : 'tie', winner: d > 0 ? 0 : d < 0 ? 1 : null, total }, out);
}
function finish(s, over, out) { s.phase = 'over'; s.turn = null; s.over = over; out.push({ k: 'over', ...over }); }

// ---- what one player may know. Seats become 'me' and 'foe', and nothing hidden leaves the server.
export function view(s, seat) {
  const side = (p, own) => ({
    line: p.line.map(e => e && (own || !e.veiled || s.shown ? { ...e } : { veiled: true, cost: BY_ID[e.id].cost })), blood: p.blood, veiled: p.veiled, put: p.put, bets: p.bets,
    ready: !!p.pick, deck: p.deck.length, cards: p.hand.length, lastBet: s.lastBet === s.seats.indexOf(p), ...(own && { hand: [...p.hand], pick: p.pick }),
  });
  const me = s.seats[seat], foe = s.seats[other(seat)];
  return {
    round: s.round, phase: s.phase, me: side(me, true), foe: side(foe, false), options: options(s, seat), due: Math.max(0, foe.put - me.put), bet: BET[s.round], peek: me.peek,
    turn: s.turn === null ? null : s.turn === seat ? 'me' : 'foe', leads: (s.first + s.round) % 2 === seat ? 'me' : 'foe', over: s.over && { how: s.over.how, winner: s.over.winner === null ? null : s.over.winner === seat ? 'me' : 'foe', total: s.over.total && [s.over.total[seat], s.over.total[other(seat)]] },
  };
}
export const viewScore = v => score([v.me.line, v.foe.line], [v.me, v.foe]);
export const tellTo = (events, seat) => events.map(({ seat: at, winner, total, ...e }) => ({ ...e, ...(at !== undefined && { who: at === seat ? 'me' : 'foe' }) })).filter(e => e.k !== 'over');
