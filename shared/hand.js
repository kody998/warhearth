// A true word about an opening hand: how many lands it has, what else makes mana early, and how likely the next draws are to bring another. It never says what to do.
const front = d => d.faces?.[0] || d, type = f => f?.type || '';
export const isLand = d => /\bLand\b/.test(type(front(d)) || d.type || '');
// Cards with a land on the back can be played as one.
export const landBack = d => !isLand(d) && d.layout === 'modal_dfc' && /\bLand\b/.test(type(d.faces?.[1]));
// Something for two mana or less that keeps making mana.
export const early = d => !isLand(d) && (d.cmc ?? 99) <= 2 && /Artifact|Creature|Enchantment/.test(type(front(d))) && /\{T\}[^.\n"]*:\s*Add\b/i.test((front(d).text || '').split('"')[0]);
const many = (n, w) => `${n} ${n === 1 ? w : w + 's'}`;
// The chance that at least one of the next `k` cards is one of `good`, out of `all` still in the deck.
export const within = (good, all, k) => { if (good <= 0 || all <= 0) return 0; let no = 1; for (let i = 0; i < Math.min(k, all); i++) no *= Math.max(0, all - good - i) / (all - i); return 1 - no; };
// `deck`: every card that isn't a commander, as { q, def }, when it's known.
export function handNote(hand, { deck } = {}) {
  if (!hand.length || hand.some(d => !d)) return null; const lands = hand.filter(isLand).length, backs = hand.filter(landBack).length, mana = hand.filter(early).length, n = hand.length, low = lands + backs < 3, high = n - lands < 2; let say = lands === n ? `All ${n} cards are lands.` : `${lands ? many(lands, 'land') : 'No lands'} in these ${n} cards.`;
  if (backs) say += ` ${backs === 1 ? 'One more can be played as a land' : `${backs} more can be played as lands`}.`; if (mana) say += ` ${mana === 1 ? 'One cheap card makes' : `${mana} cheap cards make`} mana.`;
  if (low && deck) { const all = deck.reduce((a, c) => a + c.q, 0) - n, good = deck.reduce((a, c) => a + (isLand(c.def) || landBack(c.def) ? c.q : 0), 0) - lands - backs, ten = Math.round(within(good, all, 3) * 10); if (all > 0) say += ` Your next 3 draws bring ${lands ? 'another' : 'a'} land ${ten > 9 ? 'nearly every time' : ten < 1 ? 'hardly ever' : `about ${ten} ${ten === 1 ? 'time' : 'times'} in 10`}.`; }
  return { level: low ? 'low' : high ? 'high' : 'fine', lands, backs, mana, say };
}
// What the next mulligan costs, after `n` of them when the first `free` cost nothing. `tight` is for small screens.
export function mullSays(n, free, tight) { const left = Math.max(0, 7 - Math.max(0, n + 1 - free)); return left > 6 ? (tight ? 'Mulligan (free)' : 'Mulligan (first is free)') : tight ? `Mulligan (${left} card${left === 1 ? '' : 's'})` : `Mulligan (down to ${['zero', 'one', 'two', 'three', 'four', 'five', 'six'][left]})`; }
