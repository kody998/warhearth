// Fuzzy card-name matching for the scanner.
export const norm = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const grams = s => { const t = ` ${s} `, o = []; for (let i = 0; i < t.length - 1; i++) o.push(t.slice(i, i + 2)); return o; };
export function buildIndex(names) { const list = [], map = new Map(); for (const name of names) for (const [k, part] of name.split(' // ').slice(0, 2).entries()) { const n = norm(part); if (!n) continue; const i = list.push({ name, n, back: k, g: n.length + 1 }) - 1; for (const g of new Set(grams(n))) { let a = map.get(g); if (!a) map.set(g, a = []); a.push(i); } } return { list, map }; }
function lev(a, b) { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c; } return p[b.length]; }
// Best matches for a noisy reading. Also tries dropping stray words at either end, where mana symbols and borders get
// misread. Dropping words costs a little, and a card's own front name beats the same name on another card's second half.
export function match(ix, text, n = 4) {
  const words = norm(text).split(' ').filter(Boolean); if (!words.length) return []; const tries = new Set(); for (let a = 0; a < Math.min(3, words.length); a++) for (let b = 0; b < Math.min(4, words.length - a); b++) { const t = words.slice(a, words.length - b).join(' '); if (t.length >= 3) tries.add(t); } const best = new Map(), full = words.join(' ').length;
  for (const t of tries) { const c = new Map(), gs = [...new Set(grams(t))]; for (const g of gs) for (const i of ix.map.get(g) || []) c.set(i, (c.get(i) || 0) + 1); const top = [...c].map(([i, k]) => [i, 2 * k / (gs.length + ix.list[i].g)]).sort((a, b) => b[1] - a[1]).slice(0, 14); for (const [i] of top) { const e = ix.list[i], s = 1 - lev(t, e.n) / Math.max(t.length, e.n.length), sc = s - .35 * (1 - t.length / full) - (e.back ? .04 : 0); if (sc > (best.get(e.name) || 0)) best.set(e.name, sc); } }
  return [...best].map(([name, score]) => ({ name, score })).sort((a, b) => b.score - a.score).slice(0, n);
}
