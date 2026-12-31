// What each card has been selling for, day by day. The first three months come from MTGJSON's price file, which is read once.
// After that every day's prices are added as they come in, so the past grows by itself. It lives in a small database of its own, next to the others.
// A card's line is packed: the first day, then one step per day, so a price that didn't move takes a single byte.
import { DatabaseSync } from 'node:sqlite';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { join } from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const BOOK = 'https://mtgjson.com/api/v5/AllPrices.json.gz', NAMES = 'https://mtgjson.com/api/v5/csv/cardIdentifiers.csv.gz', HEAD = { 'User-Agent': 'tabletop-prices/1.0' }, MOST = 400, GAP = 4;
export const dayOf = t => Math.floor(t / 864e5), dateOf = d => new Date(d * 864e5).toISOString().slice(0, 10);

// { from: first day, v: [cents, …] } with 0 for a day nobody sold it.
export function pack({ from, v }) {
  const b = [from & 255, from >> 8 & 255]; let last = 0; const put = n => { while (n > 127) { b.push(n % 128 + 128); n = Math.floor(n / 128); } b.push(n); };
  for (const c of v) { if (!c) { b.push(0); continue; } const d = c - last; put((d < 0 ? -d * 2 - 1 : d * 2) + 1); last = c; } return Uint8Array.from(b);
}
export function unpack(b) {
  if (!b?.length) return null; const v = []; let last = 0, i = 2; while (i < b.length) { let n = 0, k = 1, x; do { x = b[i++]; n += (x & 127) * k; k *= 128; } while (x > 127); if (!n) { v.push(0); continue; } n--; last += n % 2 ? -(n + 1) / 2 : n / 2; v.push(last); } return { from: b[0] | b[1] << 8, v };
}
// Puts days into a line. New days win, holes stay holes, and only the last year or so is kept.
export function lay(old, more) {
  if (!old?.v.length) return trim(more); if (!more?.v.length) return old; const from = Math.min(old.from, more.from), end = Math.max(old.from + old.v.length, more.from + more.v.length), v = new Array(end - from).fill(0);
  old.v.forEach((c, i) => { v[old.from - from + i] = c; }); more.v.forEach((c, i) => { if (c) v[more.from - from + i] = c; }); return trim({ from, v });
}
const trim = l => { if (!l) return null; let a = 0, z = l.v.length; while (z && !l.v[z - 1]) z--; a = Math.max(0, z - MOST); while (a < z && !l.v[a]) a++; return a < z ? { from: l.from + a, v: l.v.slice(a, z) } : null; };
// { "2026-10-01": 1.25, … } as a line.
export function line(days) { const l = Object.entries(days || {}).map(([d, p]) => [dayOf(Date.parse(d)), Math.round(p * 100)]).filter(([d, c]) => d > 0 && c > 0); if (!l.length) return null; const from = Math.min(...l.map(x => x[0])), v = new Array(Math.max(...l.map(x => x[0])) - from + 1).fill(0); for (const [d, c] of l) v[d - from] = c; return { from, v }; }

const open = file => { const db = new DatabaseSync(file, { timeout: 20000 }); db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; CREATE TABLE IF NOT EXISTS past (id TEXT PRIMARY KEY, n BLOB, f BLOB) WITHOUT ROWID; CREATE TABLE IF NOT EXISTS about (k TEXT PRIMARY KEY, v INTEGER NOT NULL);'); return db; };
const note = (db, k, v) => db.prepare('INSERT INTO about VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v').run(k, v);
// Adds lines to the ones already there: an iterable of [printing, normal, foil]. A few thousand at a time, so anyone reading never waits.
async function write(db, rows) {
  const had = db.prepare('SELECT n, f FROM past WHERE id = ?'), put = db.prepare('INSERT INTO past VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET n = excluded.n, f = excluded.f'); let part = [], n = 0;
  const flush = () => { db.exec('BEGIN IMMEDIATE'); try { for (const [id, a, b] of part) { const o = had.get(id), x = lay(unpack(o?.n), a), y = lay(unpack(o?.f), b); if (x || y) { put.run(id, x && pack(x), y && pack(y)); n++; } } db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } part = []; };
  for await (const r of rows) { part.push(r); if (part.length >= 4000) { flush(); await new Promise(r => setImmediate(r)); } } flush(); return n;
}
// One day's prices for everything: { printing: [normal, foil] } in cents.
export async function addDay(file, day, all) { const db = open(file); try { const one = c => (c ? { from: day, v: [c] } : null), n = await write(db, (function* () { for (const id in all) yield [id, one(all[id][0]), one(all[id][1])]; })()); if (n) note(db, 'last', day); return n; } finally { db.close(); } }

// Takes the cards out of a price file one by one, without ever holding the whole thing: it's well over a gigabyte once unpacked.
export async function* cardsIn(chunks) {
  let depth = 0, parts = [], key = '', tail = '', on = false; for await (const c of chunks) {
    let from = on ? 0 : -1, word = 0; for (let i = 0; i < c.length; i++) {
      const x = c[i]; if (x === 123) { depth++; if (depth === 3) { key = (tail + c.toString('latin1', Math.max(word, i - 60), i)).match(/"([^"]+)"\s*:\s*$/)?.[1] || ''; from = i; on = true; } }
      else if (x === 125) { if (depth === 3 && on) { parts.push(c.subarray(from, i + 1)); if (key) yield [key, Buffer.concat(parts).toString('utf8')]; parts = []; on = false; from = -1; tail = ''; word = i + 1; } depth--; }
    } if (on) parts.push(Buffer.from(c.subarray(Math.max(0, from)))); else tail = (tail + c.toString('latin1', Math.max(word, c.length - 60))).slice(-60);
  }
}
// Which printing each of MTGJSON's cards is, from its list of names.
export async function printings(lines) { const m = new Map(); let a = -1, b = -1; for await (const s of lines) { const c = s.split(','); if (a < 0) { a = c.indexOf('uuid'); b = c.indexOf('scryfallId'); if (a < 0 || b < 0) throw new Error('history: the list of names has changed'); continue; } if (c[b]?.length === 36) m.set(c[a], c[b]); } return m; }
export async function* past(chunks, who) { for await (const [k, s] of cardsIn(chunks)) { const id = who.get(k), at = id ? s.indexOf('"tcgplayer"') : -1; if (at < 0) continue; let p; try { p = JSON.parse(s).paper?.tcgplayer; } catch { continue; } if (p?.currency !== 'USD') continue; const n = line(p.retail?.normal), f = line(p.retail?.foil || p.retail?.etched); if (n || f) yield [id, n, f]; } }

const flow = async url => { const r = await fetch(url, { headers: HEAD, signal: AbortSignal.timeout(9e5) }); if (!r.ok || !r.body) throw new Error('history: ' + r.status); const raw = Readable.fromWeb(r.body), out = raw.pipe(createGunzip()); raw.on('error', e => out.destroy(e)); return out; };
if (!isMainThread && workerData?.history) {
  const { file, book, names, day } = workerData.history, db = open(file); try { const who = await printings(createInterface({ input: await flow(names), crlfDelay: Infinity })), n = await write(db, past(await flow(book), who)); if (n < (workerData.history.least ?? 20000)) throw new Error('history: that file looks incomplete'); note(db, 'whole', day); note(db, 'last', Math.max(day - 1, db.prepare("SELECT v FROM about WHERE k = 'last'").get()?.v || 0)); parentPort.postMessage(n); } finally { db.close(); }
}

let file, db, going = null, asked = 0;
export function initHistory(dir) { closeHistory(); file = join(dir, 'history.db'); try { db = open(file); } catch (e) { console.error('history:', e.message); db = null; } }
export function closeHistory() { try { db?.close(); } catch { /* already closed */ } db = null; }
export const historyFile = () => (db ? file : null);
const about = k => db?.prepare('SELECT v FROM about WHERE k = ?').get(k)?.v || 0;
// The past of one printing: { n, f }, normal and foil, each { from: 'YYYY-MM-DD', v: [cents, …] } or missing.
export function pastOf(id) { if (!db) return {}; const r = db.prepare('SELECT n, f FROM past WHERE id = ?').get(id), o = {}; for (const k of ['n', 'f']) { const l = unpack(r?.[k]); if (l) o[k] = { from: dateOf(l.from), v: l.v }; } return o; }
// Reads the big file if there's no past yet, or if days are missing because the server was away. Never more than once a day.
export function catchUp(now = Date.now(), from = {}) {
  if (!db || going || now - asked < 864e5) return going || Promise.resolve(false); const today = dayOf(now); if (about('whole') && today - about('last') < GAP) return Promise.resolve(false); asked = now;
  return (going = new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { history: { file, book: BOOK, names: NAMES, day: today, ...from } }, resourceLimits: { maxOldGenerationSizeMb: 384 } }); w.once('message', n => ok(n)); w.once('error', no); w.once('exit', c => no(new Error('history: stopped ' + c))); }).catch(e => { console.error(e.message.startsWith('history') ? e.message : 'history: ' + e.message); return false; }).finally(() => { going = null; }));
}
