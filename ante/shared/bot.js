// The practice opponent. It sees only what a player in its seat would see, and never plays for chips.
import { BY_ID, CARDS } from './cards.js';
import { ROUNDS, score } from './engine.js';

const rand = n => Math.floor(Math.random() * n), pickOne = a => a[rand(a.length)];
const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// A plausible card to play next: spend blood evenly, prefer strength.
function sensible(hand, blood, left) {
  const can = hand.filter(id => BY_ID[id].cost <= blood); if (!can.length) return null;
  const even = left === 1 ? blood : Math.max(1, Math.ceil(blood / left * 1.35)), fit = can.filter(id => BY_ID[id].cost <= even), from = fit.length ? fit : can;
  return [pickOne(from), pickOne(from), pickOne(from)].sort((a, b) => BY_ID[b].cost - BY_ID[a].cost)[0];
}

// Play the rest of the match out once with guesses for everything hidden. 1 for a win, 0 for a loss.
function guess(v, me, foePool, myPool, move) {
  const lines = [v.me.line.slice(), []], pool = mix(foePool), mine = mix(myPool), at = move ? v.round : v.round + (v.phase === 'bet' ? 1 : 0);
  lines[1] = v.foe.line.map(e => { if (!e || e.id) return e; const k = pool.findIndex(id => BY_ID[id].cost === e.cost); return { id: k < 0 ? pickOne(CARDS.filter(c => c.cost === e.cost)).id : pool.splice(k, 1)[0], veiled: true }; });
  const hands = [[...me], pool.splice(0, v.foe.cards)], blood = [v.me.blood, v.foe.blood], veil = [v.me.veiled, v.foe.veiled];
  for (let r = at; r < ROUNDS; r++) for (const p of [0, 1]) {
    if (r > at || (!move && r > v.round)) hands[p].push((p ? pool : mine).pop());
    let id = p === 0 && r === at && move ? move.card : sensible(hands[p].filter(Boolean), blood[p], ROUNDS - r), hide = p === 0 && r === at && move ? move.veil : false;
    if (!id) { lines[p].push(null); continue; }
    if (!hide && !veil[p] && r === ROUNDS - 1 && !(p === 0 && r === at && move)) hide = true;
    if (hide) veil[p] = true; hands[p].splice(hands[p].indexOf(id), 1); blood[p] -= BY_ID[id].cost; if (!hide && BY_ID[id].reveal === 'blood') blood[p]++; lines[p].push({ id, veiled: hide });
  }
  const { total } = score(lines, [v.me, v.foe].map((x, p) => ({ ...x, blood: blood[p] }))), d = total[0] - total[1] || blood[0] - blood[1];
  return d > 0 ? 1 : d < 0 ? 0 : .5;
}

export function think(v, deck, { tries = 60, bluff = .1 } = {}) {
  const shown = new Set(v.foe.line.map(e => e?.id)), pool = CARDS.map(c => c.id).filter(id => !shown.has(id)), used = new Set([...v.me.hand, ...v.me.line.map(e => e?.id)]), rest = deck.filter(id => !used.has(id));
  const odds = (move, n) => { let w = 0; for (let i = 0; i < n; i++) w += guess(v, v.me.hand, pool, rest, move); return w / n; };
  if (v.phase === 'pick') {
    const moves = [{ card: null, veil: false }, ...v.me.hand.filter(id => BY_ID[id].cost <= v.me.blood).flatMap(card => v.me.veiled ? [{ card, veil: false }] : [{ card, veil: false }, { card, veil: true }])];
    const best = moves.map(m => ({ m, w: odds(m, tries) + (m.veil && v.round < 2 ? -.02 : 0) })).sort((a, b) => b.w - a.w)[0].m;
    return best.card ? { do: 'play', card: best.card, veil: best.veil } : { do: 'pass' };
  }
  const w = odds(null, tries * 3), more = v.options.find(o => o === 'bet' || o === 'raise'), nerve = Math.random();
  if (!v.due) return { do: more && (w > .6 || nerve < bluff) ? more : 'check' };
  if (more && (w > .72 || nerve < bluff / 2)) return { do: more };
  return { do: w > v.due / (v.me.put + v.foe.put + v.due) + .02 ? 'call' : 'fold' };
}
