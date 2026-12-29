// What other people play with the same commander, counted over a couple of dozen public decks. It's what makes the advice on swapping cards good.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { archidekt, search } from './imports.js';
const DAY = 864e5, FRESH = 45 * DAY, WANT = 24, plain = s => String(s || '').toLowerCase().split(' // ')[0].replace(/[^a-z0-9]+/g, ' ').trim();
let file, kept = {}, shipped = {}, official = () => []; const now = new Map(), missed = new Map();
export async function initCompany(dir, sold) {
  file = join(dir, 'company.json'); try { kept = JSON.parse(await readFile(file, 'utf8')); } catch { /* first run */ } if (sold) official = sold;
  try { shipped = JSON.parse(gunzipSync(await readFile(new URL('data/company.json.gz', import.meta.url)))); } catch { /* then it's all looked up */ }
}
// Counts decks, not copies: how many of them play each card. Basic lands say nothing, and an official deck nobody changed says nothing either.
export function tally(decks, names, sold = []) {
  const want = names.map(plain), leads = d => want.every(n => d.cards.some(c => c.commander && plain(c.name) === n)), bare = d => new Set(d.cards.map(c => plain(c.name))), known = sold.map(bare), mine = decks.filter(leads), both = mine.filter(d => { const s = bare(d); return !known.some(k => [...k].filter(n => s.has(n)).length >= k.size - 2); });
  const n = {}, by = new Set(), use = both.filter(d => !d.by || !by.has(d.by) && by.add(d.by)); // one deck for each person
  for (const d of use) for (const c of new Map(d.cards.map(c => [c.def?.oid || c.name, c])).values()) { const o = c.def?.oid?.slice(0, 8); if (!o || /\bBasic\b/.test(c.def.faces[0].type)) continue; (n[o] ||= [0, c.id])[0]++; }
  return { n: use.length, cards: Object.fromEntries(Object.entries(n).filter(([, x]) => x[0] > 1 || use.length < 6).sort((a, b) => b[1][0] - a[1][0]).slice(0, 700)) };
}
async function gather(names) {
  const ids = [...new Set((await Promise.all(['-viewCount', '-updatedAt'].map(order => search({ commander: `"${names[0]}"`, order, size: 48 })))).flatMap(l => l.filter(d => d.size === 100).slice(0, WANT)).map(d => d.id))], decks = []; let k = 0;
  const pick = ids.filter((_, i) => i % 2 === 0).concat(ids.filter((_, i) => i % 2)).slice(0, WANT + 6), work = async () => { while (k < pick.length && decks.length < WANT) { const d = await archidekt(pick[k++], true).catch(() => null); if (d) decks.push(d); } }; await Promise.all([work(), work(), work()]);
  return { t: Date.now(), ...tally(decks, names, official()) };
}
export async function company(names) {
  names = names.map(n => String(n).split(' // ')[0].slice(0, 80)).filter(Boolean).slice(0, 2); if (!names.length) return null; const key = names.map(plain).sort().join('+'), had = kept[key] || shipped[key]; if (had && Date.now() - had.t < (had.n < 6 ? 6 * DAY : FRESH)) return had; if (Date.now() - (missed.get(key) || 0) < 6e5) return had || null;
  const go = now.get(key) || now.size < 3 && gather(names).then(c => { const l = Object.entries(kept); if (l.length > 1500) kept = Object.fromEntries(l.sort((a, b) => b[1].t - a[1].t).slice(0, 1200)); kept[key] = c; if (file) writeFile(file, JSON.stringify(kept)).catch(() => {}); return c; }).catch(() => { missed.set(key, Date.now()); if (missed.size > 500) missed.clear(); return null; }).finally(() => now.delete(key)); if (!go) return had || null; now.set(key, go);
  return had || go; // an old answer is better than a wait; the new one is there next time
}
