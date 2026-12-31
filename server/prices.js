// What cards cost. Scryfall puts out a file of every printing once a day, with TCGplayer's market prices in it.
// It's read once a day in a thread of its own, a line at a time, so games carry on undisturbed, and only the numbers are kept.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { join } from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { addDay, dayOf, historyFile, catchUp } from './history.js';
const LIST = 'https://api.scryfall.com/bulk-data', HEAD = { 'User-Agent': 'warhearth-tabletop/1.0', Accept: 'application/json' }, DAY = 864e5, STALE = 5 * DAY;
const num = v => (v == null ? 0 : Math.round(Number(v) * 100) || 0);
// The cheapest way to buy one printing: [cents, TCGplayer's product number]. Etched foils are a product of their own there.
export function offer(c) { const p = c.prices || {}, l = [[num(p.usd), c.tcgplayer_id], [num(p.usd_foil), c.tcgplayer_id], [num(p.usd_etched), c.tcgplayer_etched_id || c.tcgplayer_id]].filter(x => x[0] > 0 && x[1]); return l.length ? l.sort((a, b) => a[0] - b[0])[0] : null; }
// Real cards you can sit down and play with. Not the online ones, the giant ones, or the gold-bordered copies.
const real = c => c && !c.digital && !c.oversized && (!c.games || c.games.includes('paper')) && c.border_color !== 'gold' && !/^(memorabilia|token)$/.test(c.set_type) && !/token|emblem|art_series/.test(c.layout || '');
// Goes through all of it. `any`: the cheapest printing of each card, by oracle id. `one`: each printing, by its own id. `day`: what each printing sells for in normal and in foil, for the history.
export async function tally(lines) {
  const any = {}, one = {}, day = {}; for await (let s of lines) {
    s = s.trim().replace(/,$/, ''); if (s[0] !== '{') continue; let c; try { c = JSON.parse(s); } catch { continue; } if (!real(c)) continue; const pr = c.prices || {}, nf = [num(pr.usd), num(pr.usd_foil) || num(pr.usd_etched)]; if (nf[0] || nf[1]) day[c.id] = nf; const o = offer(c), k = c.oracle_id || c.card_faces?.[0]?.oracle_id; if (!o || !k) continue;
    one[c.id] = o; const en = !c.lang || c.lang === 'en', had = any[k]; if (!had || en && !had[2] || en === !!had[2] && o[0] < had[0]) any[k] = [...o, en ? 1 : 0]; // a card in English comes first
  }
  for (const k in any) any[k].length = 2; return { any, one, day };
}
if (!isMainThread && workerData?.prices) {
  const r = await fetch(workerData.prices, { headers: HEAD, signal: AbortSignal.timeout(24e4) }); if (!r.ok || !r.body) throw new Error('prices: ' + r.status);
  const raw = Readable.fromWeb(r.body), out = raw.pipe(createGunzip()); raw.on('error', e => out.destroy(e)); const { any, one, day } = await tally(createInterface({ input: out, crlfDelay: Infinity })); parentPort.postMessage({ any, one });
  if (workerData.past && Object.keys(day).length > 20000) await addDay(workerData.past, dayOf(Date.now()), day).catch(e => console.error('history:', e.message)); parentPort.postMessage('done');
}

let file, P = { at: 0, any: {}, one: {} }, going = null, asked = 0;
const some = p => p && Object.keys(p.any || {}).length > 0;
export async function initPrices(dir) { file = join(dir, 'prices.json'); try { const j = JSON.parse(await readFile(file, 'utf8')); if (some(j)) P = j; } catch { /* first run */ } }
// Puts new prices in, unless they look broken.
export function take(p, at = Date.now()) { const n = Object.keys(p?.any || {}).length; if (!n || n < Object.keys(P.any).length * .8) throw new Error('prices: that file looks incomplete'); P = { at, any: p.any, one: p.one }; return n; }
// Today's prices are in use as soon as they're read. The thread then adds them to the history, and is done.
const read = url => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { prices: url, past: historyFile() }, resourceLimits: { maxOldGenerationSizeMb: 384 } }); w.on('message', m => { if (m !== 'done') return ok(m); w.terminate(); }); w.once('error', no); w.once('exit', c => no(new Error('prices: stopped ' + c))); });
// Fetches today's prices if ours are older than a day. After a failed try it waits an hour.
export function refresh(now = Date.now()) {
  if (now - P.at < DAY || now - asked < 36e5) return going || Promise.resolve(false); asked = now;
  return (going ||= (async () => {
    const r = await fetch(LIST, { headers: HEAD, signal: AbortSignal.timeout(2e4) }), j = r.ok && await r.json(), f = j?.data?.find(x => x.type === 'default_cards'), url = f?.jsonl_download_uri || f?.download_uri; if (!/^https:\/\/[\w.-]*scryfall\.(io|com)\//.test(url || '')) throw new Error('prices: no file today');
    take(await read(url), now); await writeFile(file + '.new', JSON.stringify(P)); await rename(file + '.new', file); return true;
  })().catch(e => { console.error(e.message.startsWith('prices') ? e.message : 'prices: ' + e.message); return false; }).finally(() => { going = null; }));
}
export function keepFresh() { const go = () => refresh().then(() => catchUp()); go(); setInterval(go, 20 * 60e3).unref(); }
// When these prices are from, or 0 when there are none worth showing.
export const pricedAt = (now = Date.now()) => (P.at && now - P.at < STALE ? P.at : 0);
// For each [printing, card]: [cents, product] of the cheapest printing, then the same for exactly this one. null: nobody sells it, or not yet.
export const prices = l => l.map(([id, oid]) => { const a = P.any[oid], b = P.one[id]; return a || b ? [...(a || b), ...(b || [0, 0])] : null; });
// What a whole deck comes to with the cheapest printing of everything, in dollars. Basic lands don't count. Nothing when too much of it has no price.
export function total(cards) { if (!pricedAt()) return undefined; let c = 0, n = 0, miss = 0; for (const { q, def } of cards) { if (!def || /\bBasic\b/.test(def.faces?.[0]?.type || '')) continue; const p = P.any[def.oid] || P.one[def.id]; if (p) { c += p[0] * q; n += q; } else miss += q; } return n && miss <= n * .1 ? Math.max(1, Math.round(c / 100)) : undefined; }
