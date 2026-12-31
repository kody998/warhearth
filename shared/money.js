// Prices, the parts that are only sums: budgets for decks, and how a card's price is drawn.
// What you're willing to spend on a deck, in dollars.
export const BUDGETS = [['', 'Any price'], ['25', 'Under $25'], ['50', 'Under $50'], ['100', 'Under $100'], ['200', 'Under $200'], ['500', 'Under $500'], ['500+', 'Over $500']];
export const fits = (b, dollars) => !b || !!dollars && (b.endsWith('+') ? dollars >= parseInt(b, 10) : dollars < +b);
// Any list of decks by price. One without a price comes last either way, and equals stay as they were.
export const BY_PRICE = [['low', 'Cheapest first'], ['high', 'Most expensive first']];
export function byPrice(list, by, price) { if (by !== 'low' && by !== 'high') return [...list]; const p = new Map(list.map(x => [x, price(x) || 0])); return [...list].sort((a, b) => !p.get(a) - !p.get(b) || (by === 'low' ? p.get(a) - p.get(b) : p.get(b) - p.get(a))); }
// Where a newcomer goes in a list that's already in order.
export const slotFor = (prices, by, p) => { const i = prices.findIndex(x => (p ? !x || (by === 'low' ? x > p : x < p) : false)); return i < 0 ? prices.length : i; };
// Round numbers to put lines at, three or so.
export function ticks(lo, hi) { const raw = (hi - lo) / 3 || 1, p = 10 ** Math.floor(Math.log10(raw)), step = Math.max(1, [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= raw)), out = []; for (let x = Math.ceil(lo / step) * step; x <= hi + 1e-9; x += step) out.push(Math.round(x)); return [...new Set(out)]; }
// How far up and down to show. A card that hardly moved should look like it, so the picture always covers a fifth of its price or more.
export function reach(cents) { const lo = Math.min(...cents), hi = Math.max(...cents), need = Math.max(hi * .2, 8), pad = Math.max((hi - lo) * .12, (need - (hi - lo)) / 2, 0); return [Math.max(0, lo - pad), hi + pad]; }
