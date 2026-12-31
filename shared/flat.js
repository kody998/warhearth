// How the full table is laid out: which mat goes where, and how big the cards on it can be. Numbers only, so it can be checked without a screen.

// Everybody from your seat on, in turn order.
export const order = (ids, me) => { const i = Math.max(0, ids.indexOf(me)); return [...ids.slice(i), ...ids.slice(0, i)]; };

// A place for each of n players in a box, in the order they sit: you at the bottom, the next player to your left, and so on around the table like a clock.
export function cell(n, W, H, gap = 6) {
  const wide = W > H * 1.15, put = (x, y, w, h) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
  // Rows from the top down, each with the players in it from left to right.
  const rows = n <= 1 ? [[0]] : n === 2 ? (wide && H < 330 ? [[0, 1]] : [[1], [0]]) : n === 3 ? (wide && H < 330 ? [[1, 0, 2]] : [[1, 2], [0]]) : n === 4 ? [[1, 2], [0, 3]] : n === 5 ? (wide ? [[1, 2, 3], [0, 4]] : [[2, 3], [1, 4], [0]]) : wide ? [[2, 3, 4], [1, 0, 5]] : [[2, 3], [1, 4], [0, 5]];
  const out = [], hh = (H - gap * (rows.length - 1)) / rows.length; rows.forEach((r, j) => { const ww = (W - gap * (r.length - 1)) / r.length; r.forEach((k, i) => { out[k] = put(i * (ww + gap), j * (hh + gap), ww, hh); }); }); return out;
}

// What's on a mat, sorted the way a table usually is: creatures in front, everything else behind them, lands nearest their owner. What's attached to a card comes right after it.
export function bands(cards, type) {
  const on = new Map(), ids = new Set(cards.map(c => c.iid)); for (const c of cards) if (c.att && ids.has(c.att)) on.set(c.att, [...(on.get(c.att) || []), c]); const add = (l, c, deep = 0) => { l.push(c.iid); if (deep < 4) for (const a of on.get(c.iid) || []) add(l, a, deep + 1); };
  const front = [], back = [], land = []; for (const c of cards) { if (c.att && ids.has(c.att)) continue; const t = type(c) || ''; add(/Creature|Planeswalker|Battle/.test(t) || c.hidden || c.down ? front : /Land/.test(t) ? land : back, c); }
  return [{ kind: 'front', ids: front }, { kind: 'back', ids: back }, { kind: 'land', ids: land }].filter(x => x.ids.length);
}

// The biggest size at which everything fits, and where each card goes. Lands are smaller. Lines are centered, and what's left over is shared out between them.
// On a wide mat, what stands behind the creatures shares one line, if that leaves the cards bigger.
export const FLAT = .8, LAND = .74; // how tall a tile is for its width, and how big a land is beside the rest
export function pack(sets, W, H, { max = 90, min = 15, gap = 4 } = {}) {
  sets = sets.filter(s => s.length); if (!sets.length || W < 10 || H < 10) return [];
  const wide = t => (w => (t.land ? Math.max(min, Math.round(w * LAND)) : w));
  // The same cards in lines, at this size.
  const lines = (rows, w) => { const out = []; rows.forEach((row, r) => { let l = null; for (const t of row) { const a = wide(t)(w); if (!l || l.w + gap + a > W) out.push(l = { r, w: -gap, h: 0, l: [] }); l.l.push([t, a]); l.w += gap + a; l.h = Math.max(l.h, Math.round(a * FLAT)); } }); return out; }, tall = l => l.reduce((n, x) => n + x.h + gap, -gap);
  const best = rows => { let w = Math.floor(Math.min(max, W, H / FLAT)); while (w > min && tall(lines(rows, w)) > H) w--; return w; }; let rows = sets, w = best(sets); if (sets.length > 2) { const two = [sets[0], sets.slice(1).flat()], v = best(two); if (v > w) { rows = two; w = v; } }
  const ls = lines(rows, w), extra = Math.max(0, H - tall(ls)), between = Math.min(extra / (rows.length + 1), w * .3), out = []; let y = Math.max(0, (extra - between * (rows.length - 1)) / 2), r = 0;
  for (const l of ls) { if (l.r !== r) { r = l.r; y += between; } let x = (W - l.w) / 2; for (const [t, a] of l.l) { const b = Math.round(a * FLAT); out.push({ ...t, x: Math.round(x), y: Math.round(y + l.h - b), w: a, h: b }); x += a + gap; } y += l.h + gap; } return out;
}
