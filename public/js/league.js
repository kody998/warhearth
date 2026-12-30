// Your place in the rankings, your friends, and who's asking you to their table. Talks to the server and tells the screens what changed.
import { prefs as P, savePrefs, get, set } from './store.js';
import { OFFLINE } from './api.js';
import { isMine } from './pics.js';
import { newKey } from '../shared/ranks.js';
export const L = { me: null, acct: undefined, was: '', friends: [], asks: [], sent: [], calls: [], looking: {}, up: false };
const subs = new Set(), POLL = 20e3, IDLE = 10 * 60e3; let going = null, last = 0, busy = () => false;
export const on = f => { subs.add(f); return () => subs.delete(f); };
const tell = why => { for (const f of [...subs]) f(L, why); };
export async function send(path, body, method = body ? 'POST' : 'GET', key = P.key) {
  if (OFFLINE) throw new Error('Rankings and friends are in the full game.'); let r; try { r = await fetch('/api/' + path, { method, headers: { ...(body && { 'Content-Type': 'application/json' }), ...(key && { 'X-Player': key }) }, body: body && JSON.stringify(body) }); } catch { throw new Error('Can’t reach the game server. Check your connection.'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Try again.'), { code: r.status }); return j;
}
// Your own photo goes to the server when you sit down at a table, not just for looking around.
// `now`: you've changed how you look since this device last said so. Without it another device's choice would be undone every time this one says hello.
let told, naming = false; const mine = had => (told = P.face, { name: P.name?.trim() || undefined, face: isMine(P.face) ? undefined : P.face || '', now: (P.face || '') !== (P.faceSaid || ''), had, ...(pad() && { pad: true }) });
// An iPad says it's a Mac, but only one of them can be touched.
export const pad = () => /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
export function take(r, why, said) {
  const { key, ledger, rev, out, ...o } = r; if (key) savePrefs({ key }); if (said) savePrefs({ faceSaid: told });
  // Signed out from another device. What's here stays here, and signing in again picks up where it was.
  if (out) { savePrefs({ key: undefined, was: P.acct || undefined, acct: undefined, name: '', league: undefined }); why = 'out'; }
  // Your name is the one on your record. If somebody else has the one this device knew, or you changed it on another device, this one follows.
  const had = P.name?.trim(); if (r.me && had !== r.me.name && (!had || !said || had === said.name)) { savePrefs({ name: r.me.name }); if (had && said && !r.acct && !naming) { L.was = had; why = 'renamed'; } } if (r.me && r.acct && P.acct !== r.me.id) savePrefs({ acct: r.me.id }); if (r.me && !r.acct && P.acct) savePrefs({ acct: undefined });
  Object.assign(L, o, { up: true }); if (r.me && ledger) backup(ledger, rev); tell(why); return L; }
// A sealed copy of the rankings stays on this device. If the server ever loses its own, it gets this one back.
let copying; const backup = (ledger, rev) => { const h = P.league || {}; if (copying || h.ledger === ledger && rev === h.rev) return; copying = setTimeout(async () => { try { const k = await send('keep'); await set('league-keep', k); savePrefs({ league: { ledger: k.ledger, rev: k.rev } }); } catch { /* next time */ } finally { copying = null; } }, h.ledger === ledger ? 6000 : 600); };
async function run() {
  let s = mine(P.league?.ledger), r = await send('me', s); if (r.want) { const k = await get('league-keep'); if (k?.data) await send('restore', { data: k.data }).catch(() => {}); savePrefs({ league: null }); r = await send('me', s = mine()); }
  if (!P.key && !r.key && P.name?.trim()) { savePrefs({ key: newKey() }); r = await send('me', s = mine()); } return take(r, undefined, s);
}
// Says hello to the server: who you are, and what's new. Safe to call as often as you like.
export const hello = () => (OFFLINE ? Promise.resolve(L) : going ||= run().catch(() => L).finally(() => { going = null; last = Date.now(); }));
export const soon = ms => Promise.race([hello(), new Promise(r => setTimeout(r, ms))]);
// Asking whether a name is free, and going by another one. Two people never share one.
export const nameFree = n => send('name?n=' + encodeURIComponent(n));
export async function goBy(n) { if (!OFFLINE && P.key) { naming = true; try { take(await send('name', { name: n }), 'name'); } finally { naming = false; } } else { if (!OFFLINE) { const f = await nameFree(n).catch(() => ({ ok: true })); if (!f.ok) throw new Error(f.why); } savePrefs({ name: n }); if (!OFFLINE) await hello(); } }
export const friend = async (id, what) => take(await send('friend', { id, what }), 'friend');
export const invitation = (c, t) => send(`invite?c=${c}&t=${t}`), accept = async (c, t) => { const { id, tie, ...r } = await send('invite', { c, t }); take(r, 'friend'); return { id, tie }; };
export const call = id => send('call', { id }), hush = id => { L.calls = L.calls.filter(c => c.id !== id); return send('call', { id, off: true }).catch(() => {}); };
export const board = (b, who, by) => send(`board?b=${b}&who=${who}&by=${by}`), player = id => send('player?id=' + id), find = q => send('find?q=' + encodeURIComponent(q)).then(j => j.players);
export async function forget(password) { await send('forget', { password }); savePrefs({ key: undefined, league: undefined, acct: undefined, was: undefined, gone: undefined, name: '' }); await set('league-keep', null); Object.assign(L, { me: null, acct: null, friends: [], asks: [], sent: [], calls: [] }); tell(); }
// Takes on a player from another device.
export async function become(key) { savePrefs({ key, league: null }); await hello(); return L; }
// Looks for news while you're around. A page left open and forgotten stops asking, so the server can rest.
let stir = Date.now(); export function watch(app) { busy = () => !!app.net; for (const k of ['pointerdown', 'pointermove', 'keydown']) addEventListener(k, () => { const back = Date.now() - stir > IDLE; stir = Date.now(); if (back && !busy()) hello(); }, { passive: true }); const look = () => { if (!document.hidden && !busy() && P.key && Date.now() - stir < IDLE && Date.now() - last > POLL - 2000) hello(); }; setInterval(look, POLL); document.addEventListener('visibilitychange', () => { stir = Date.now(); look(); }); }
