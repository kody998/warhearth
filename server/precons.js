// Wizards' official preconstructed Commander decks, card for card, from MTGJSON's open data (mtgjson.com, MIT licence).
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
const BASE = 'https://mtgjson.com/api/v5/', HEAD = { 'User-Agent': 'warhearth-tabletop/1.0' }, DAY = 864e5;
// The six that everyone starts with: one for each color, plus a famous three-color one.
export const FEATURED = ['ReignOfDragons_FDC', 'CallingAllAngels_FDC', 'TramplesaurusRex_FDC', 'WretchedRanks_FDC', 'KeenEngineering_FDC', 'VampiricBloodlust_C17'];
let file, db = { t: 0, list: [], decks: {} }, listing = null;
const gone = () => new Error('The official deck list didn’t answer. Try again in a moment.');
export async function initPrecons(dir, box) {
  file = join(dir, 'precons.json'); try { db = JSON.parse(await readFile(file, 'utf8')); } catch { /* first run */ } if (!box) return; const n = {};
  for (const [id, d] of Object.entries(box.decks)) n[id] = db.decks[id] ||= { ...d, cards: d.cards.map(([c, q, commander]) => ({ q, id: c, name: box.cards[c].name.split(' // ')[0], commander: commander ? true : undefined })) };
  if (!db.list.length) { db.list = Object.entries(n).sort((a, b) => b[1].date.localeCompare(a[1].date)).map(([id, { cards, ...d }]) => ({ id, ...d, cmd: cards.filter(c => c.commander) })); db.t = 1; }
}
// Every official deck ships with the game, so they're complete from the first minute, with or without the internet.
export async function bundled() { try { return JSON.parse(gunzipSync(await readFile(new URL('data/official.json.gz', import.meta.url)))); } catch { return null; } }
const save = () => writeFile(file, JSON.stringify(db)).catch(() => {});
async function get(path) { const r = await fetch(BASE + path + '.gz', { headers: HEAD, signal: AbortSignal.timeout(25000) }).catch(() => null); if (!r?.ok) throw gone(); return JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer()))).data; }
async function load(id) {
  if (db.decks[id]) return db.decks[id];
  const d = await get(`decks/${id}.json`), line = (c, commander) => ({ q: c.count, id: c.identifiers?.scryfallId, name: c.name.split(' // ')[0], commander: commander || undefined });
  return (db.decks[id] = { name: d.name, year: +d.releaseDate.slice(0, 4), date: d.releaseDate, cards: [...d.commander.map(c => line(c, true)), ...d.mainBoard.map(c => line(c))] });
}
// Upgrades Unleashed was printed with a second Mossfire Valley where a basic land should be, which Commander doesn't allow. The spare is a Mountain here.
const legal = (id, d) => { if (id !== 'UpgradesUnleashed_NEC') return d; const two = d.cards.find(c => c.name === 'Mossfire Valley' && c.q === 2), land = d.cards.find(c => c.name === 'Mountain'); return two && land ? { ...d, cards: d.cards.map(c => (c === two ? { ...c, q: 1 } : c === land ? { ...c, q: c.q + 1 } : c)) } : d; };
export const sold = () => Object.values(db.decks);
export async function precon(id) { if (!/^\w{3,90}$/.test(id)) throw new Error('Unknown deck.'); const had = !!db.decks[id], d = await load(id); if (!had) save(); return legal(id, d); }
// Every released one, newest first. Reprints of a whole deck and foil editions are left out.
export function preconList() {
  if (db.list.length && Date.now() - db.t < 3 * DAY) return Promise.resolve(db.list);
  const fetched = listing ||= (async () => {
    const today = new Date().toISOString().slice(0, 10), seen = new Set(), all = (await get('DeckList.json')).filter(d => d.type === 'Commander Deck' && d.releaseDate <= today && !/collector.s edition/i.test(d.name)).sort((a, b) => a.releaseDate.localeCompare(b.releaseDate)).filter(d => !seen.has(d.name) && seen.add(d.name));
    const todo = all.map(d => d.fileName), work = async () => { for (let id; (id = todo.pop());) await load(id).catch(() => {}); }; await Promise.all(Array.from({ length: 6 }, work));
    const list = all.filter(d => db.decks[d.fileName]).map(d => ({ id: d.fileName, ...db.decks[d.fileName] })).reverse().map(({ cards, ...d }) => ({ ...d, cmd: cards.filter(c => c.commander) })); if (!list.length) throw gone();
    db.list = list; db.t = Date.now(); save(); return list;
  })().catch(e => { if (db.list.length) { db.t = Date.now() - 2.9 * DAY; return db.list; } throw e; }).finally(() => { listing = null; });
  return db.list.length ? Promise.resolve(db.list) : fetched; // what we have now; newer decks turn up next time
}
