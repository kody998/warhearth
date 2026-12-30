// What an account keeps for its owner: decks, cards, looks and pictures.
// Every change moves the account's number up by one, so a device only ever asks for what's new since the number it last saw.
import { gzip, gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { q, all } from './db.js';
const zip = promisify(gzip), unzip = promisify(gunzip), oops = (m, code = 400) => Object.assign(new Error(m), { code });
export const MOST = 15e6, ITEMS = 1500, ONE = 3.5e6, REPLY = 1.2e6, GONE = 400; const ROOM = Number(process.env.SAVES_MOST) || 3.2e9;
const KEY = /^(?:d:[\w-]{1,60}|c:[0-9a-z]|x:[\w-]{1,60}|l:(?:me|looks|set)|p:(?:mat|sleeve|face|die):my-\w{1,40})$/;
let total = 0; export const initSaves = () => { total = q('SELECT total(bytes) n FROM accounts').get().n; };
const head = id => q('SELECT rev, bytes FROM accounts WHERE id = ?').get(id);
export const revOf = id => head(id)?.rev || 0;
export const usedBy = id => ({ bytes: head(id).bytes, most: MOST, decks: q("SELECT count(*) n FROM saves WHERE id = ? AND gone IS NULL AND k LIKE 'd:%'").get(id).n });
// Everything newer than `since`, oldest first. `more` means: ask again from the number you got.
export async function pull(id, since) {
  const { rev } = head(id), got = []; let n = 0, more = false; for (const r of q('SELECT k, rev, t, gone, bytes, d FROM saves WHERE id = ? AND rev > ? ORDER BY rev').iterate(id, since)) { if (n > REPLY) { more = true; break; } n += r.bytes; got.push(r); }
  const items = await Promise.all(got.map(async r => (r.gone ? { k: r.k, rev: r.rev, gone: 1 } : { k: r.k, rev: r.rev, t: r.t, d: JSON.parse((await unzip(r.d)).toString()) }))); return { rev: more ? items.at(-1).rev : rev, items, ...(more && { more }) };
}
// New and changed things. Refused when another device got in first: that one's changes have to be fetched and weighed up before.
export async function push(id, { rev, put, del }) {
  put = Array.isArray(put) ? put : []; del = Array.isArray(del) ? del : []; if (put.length + del.length > 400) throw oops('Too much at once.', 413); if (put.some(p => !KEY.test(p?.k) || p.d == null) || del.some(k => !KEY.test(k))) throw oops('Bad request.'); if (rev !== head(id).rev) return { stale: true, rev: head(id).rev };
  const packed = []; for (const p of put) { const s = JSON.stringify(p.d); if (s.length > ONE) throw oops('One of your decks or pictures is too big to save.', 413); packed.push({ k: p.k, t: Number.isFinite(p.t) ? Math.min(Date.now() + 6e5, Math.max(0, Math.trunc(p.t))) : 0, d: await zip(s) }); }
  let grew = 0; const r = all(() => {
    const h = head(id); if (!h) throw oops('Sign in first.', 401); if (rev !== h.rev) return { stale: true, rev: h.rev }; let n = rev; const was = k => q('SELECT bytes, gone FROM saves WHERE id = ? AND k = ?').get(id, k);
    for (const p of packed) { grew += p.d.length - (was(p.k)?.bytes || 0); q('INSERT INTO saves (id, k, rev, t, bytes, gone, d) VALUES (?, ?, ?, ?, ?, NULL, ?) ON CONFLICT (id, k) DO UPDATE SET rev = excluded.rev, t = excluded.t, bytes = excluded.bytes, gone = NULL, d = excluded.d').run(id, p.k, ++n, p.t, p.d.length, p.d); }
    for (const k of del) { const w = was(k); if (!w || w.gone) continue; grew -= w.bytes; q('UPDATE saves SET rev = ?, bytes = 0, gone = ?, d = NULL WHERE id = ? AND k = ?').run(++n, Date.now(), id, k); }
    if (grew > 0 && h.bytes + grew > MOST || q('SELECT count(*) n FROM saves WHERE id = ? AND gone IS NULL').get(id).n > ITEMS) throw oops('Your account is full. Remove a few of your own pictures or old decks to make room.', 413); if (grew > 0 && total + grew > ROOM) throw oops('The game server has no room left for more right now. Your changes stay on this device.', 507);
    q('DELETE FROM saves WHERE id = ? AND gone IS NOT NULL AND n NOT IN (SELECT n FROM saves WHERE id = ? AND gone IS NOT NULL ORDER BY rev DESC LIMIT ?)').run(id, id, GONE); q('UPDATE accounts SET rev = ?, bytes = ? WHERE id = ?').run(n, Math.max(0, h.bytes + grew), id); return { rev: n };
  }); if (!r.stale) total += grew; return r;
}
