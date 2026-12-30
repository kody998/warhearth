// Your account's copy of everything you've made: decks, cards, looks and pictures. Every device you're signed in on keeps itself the same as that copy.
// Each thing travels on its own. What this device last agreed on with the server is remembered, so it always knows which side something changed on.
import * as store from './store.js';
import { adopt, mine, ready } from './pics.js';
import { L, on, send } from './league.js';
const P = store.prefs, KINDS = ['mat', 'sleeve', 'face', 'die'], FIT = /^[\w-]{1,60}$/, WAIT = 2500, ROUND = 1.6e6;
export const S = { state: 'idle', full: false, at: 0 }; // state: idle, busy, off (can't reach the server)
const subs = new Set(), fresh = new Set(); export const onState = f => { subs.add(f); return () => subs.delete(f); }, onFresh = f => { fresh.add(f); }; const tell = o => { Object.assign(S, o); for (const f of [...subs]) f(S); };
// A short fingerprint. Things that didn't change aren't read again.
export function print(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }
const memo = new WeakMap(), mark = (v, as = 0) => { const m = memo.get(v); if (m?.as === as) return m.h; const h = print(JSON.stringify(v)); memo.set(v, { as, h }); return h; }, shelves = new WeakMap();
const some = (o, ks) => Object.fromEntries(ks.filter(k => o[k] !== undefined && o[k] !== null).map(k => [k, o[k]]));
// Everything on this device that belongs in the account: its name there, its fingerprint, and when it was changed.
export async function here() {
  await ready; const out = new Map(), add = (k, v, t, h = mark(v)) => out.set(k, { v, t, h }); add('l:me', some(P, store.LOOK)); if (P.looks) add('l:looks', P.looks, 0, print(JSON.stringify(P.looks))); add('l:set', some(P, store.SET));
  for (const d of await store.decks()) if (FIT.test(d.id)) add('d:' + d.id, d, d.updated, mark(d, d.updated)); const c = await store.collection(); if (!shelves.has(c)) { const s = {}; for (const [k, v] of Object.entries(c)) if (/^[0-9a-z]/.test(k)) (s[k[0]] ||= {})[k] = v; shelves.set(c, s); } for (const [k, v] of Object.entries(shelves.get(c))) add('c:' + k, v);
  for (const x of await store.customCards()) if (FIT.test(x.id)) add('x:' + x.id, x); for (const k of KINDS) for (const x of mine(k)) if (FIT.test(x.id)) add(`p:${k}:${x.id}`, x, 0, k === 'die' ? print(JSON.stringify(x)) : mark(x)); return out;
}
// Puts things from the account where the game keeps them. [name, thing], or [name, null] for something to throw out.
let quiet = false; async function lay(l) {
  if (!l.length) return; quiet = true; try {
    const of = p => l.filter(([k]) => k.startsWith(p)).map(([k, v]) => [k.slice(p.length), v]), ds = of('d:'), cs = of('c:'), xs = of('x:');
    const list = (now, ch) => { const m = new Map(ch), left = now.filter(x => m.get(x.id) !== null).map(x => m.get(x.id) || x), had = new Set(now.map(x => x.id)); return [...ch.filter(([i, v]) => v && !had.has(i)).map(([, v]) => v), ...left]; };
    if (ds.length) { const good = ds.filter(([, v]) => v === null || Array.isArray(v?.cards)), was = await store.decks(), now = list(was, good); if (!was.length) now.sort((a, b) => (b.updated || 0) - (a.updated || 0)); await store.set('decks', now); }
    if (cs.length) { const c = { ...await store.collection() }; for (const [k, v] of cs) { for (const i of Object.keys(c)) if (i[0] === k) delete c[i]; Object.assign(c, v); } await store.set('collection', c); } if (xs.length) await store.set('custom', list(await store.customCards(), xs));
    for (const k of KINDS) { const p = of(`p:${k}:`); if (p.length) await adopt(k, p.filter(([, v]) => v).map(([, v]) => v), p.filter(([, v]) => !v).map(([i]) => i)); }
    for (const [k, v] of of('l:')) if (v) { const o = k === 'looks' ? { looks: v } : Object.fromEntries((k === 'me' ? store.LOOK : store.SET).map(x => [x, v[x]])); if (k === 'me') { o.mat ||= 'gang'; o.sleeve ||= 'classic'; o.faceSaid = o.face; } store.savePrefs(o); }
  } finally { quiet = false; } const what = new Set(l.map(([k]) => k[0] === 'l' ? k : k[0])); for (const f of fresh) f(what, l.map(([k]) => k));
}
const back = k => { if (P.gone?.includes(k)) store.savePrefs({ gone: P.gone.filter(x => x !== k) }); }, plays = d => JSON.stringify([d.name, d.cards]);
// Works out what one thing from the account means for this device. `now` is what's here, `c.at` what was agreed on last: [number, fingerprint].
export function weigh(i, now, c, gone, put) {
  const { k } = i, was = c.at[k], loc = now.get(k); if (i.gone) { if (loc && was && loc.h === was[1]) put.push([k, null]); delete c.at[k]; return 'gone'; } // changed here since it was thrown out there? Then it stays, and goes up again.
  if (!loc && gone && !(was && i.rev > was[0])) { c.at[k] ||= [i.rev, '']; return 'out'; } const h = print(JSON.stringify(i.d)), agree = () => { c.at[k] = [i.rev, h]; };
  if (!loc) { put.push([k, i.d]); agree(); return 'new'; } if (loc.h === h) { agree(); return 'same'; } if (was && loc.h === was[1]) { put.push([k, i.d]); agree(); return 'theirs'; } if (was && i.rev <= was[0]) return 'ours'; agree();
  // Changed on both sides. The newer deck keeps its place, and the other one is kept beside it if it plays differently.
  if (k[0] === 'd') { const ours = (loc.t || 0) >= (i.t || 0), [win, lose] = ours ? [loc.v, i.d] : [i.d, loc.v]; if (!ours) put.push([k, i.d]); if (plays(win) !== plays(lose)) { const id = store.newId(); put.push(['d:' + id, { ...lose, id, name: `${lose.name} (other version)`.slice(0, 80) }]); } return 'both'; }
  if (k[0] === 'c') { const m = { ...loc.v }; for (const [o, x] of Object.entries(i.d)) m[o] = { ...x, q: Math.max(x.q || 1, m[o]?.q || 0) }; put.push([k, m]); return 'both'; } if (k === 'l:looks') { put.push([k, { ...loc.v, ...i.d, ...(was && loc.v) }]); return 'both'; } if (k[0] === 'l' && was) return 'both'; put.push([k, i.d]); return 'both';
}
const refused = new Map();
async function run() {
  const id = L.me?.id; let c = await store.get('cloud'); if (c?.id !== id) c = { id, rev: 0, at: {} }; const keep = () => store.set('cloud', c);
  for (let go = 0; go < 8; go++) {
    let now = await here(); const lost = Object.keys(c.at).filter(k => !now.has(k) && !P.gone?.includes(k) && !c.at[k][2]); if (lost.length) { for (const k of lost) delete c.at[k]; c.rev = 0; }
    for (let more = true; more;) { const r = await send('saves?since=' + c.rev); if (L.me?.id !== id) return; now = await here(); if (r.rev < c.rev) { c = { id, rev: 0, at: {} }; continue; } const put = []; for (const i of r.items) weigh(i, now, c, P.gone?.includes(i.k), put); await lay(put); for (const [k] of put) back(k); const then = await here(); for (const [k, v] of put) if (v && !then.has(k) && c.at[k]) c.at[k][2] = 1; /* no room for it here */ c.rev = r.rev; more = !!r.more; await keep(); }
    now = await here(); const up = [...now].filter(([k, x]) => x.h !== c.at[k]?.[1] && refused.get(k) !== x.h).sort(([a], [b]) => 'ldcxp'.indexOf(a[0]) - 'ldcxp'.indexOf(b[0])).map(([k, x]) => ({ k, t: x.t || 0, h: x.h, s: JSON.stringify(x.v) })), del = (P.gone || []).filter(k => !now.has(k) && c.at[k]); for (const k of P.gone || []) if (now.has(k) || !c.at[k]) back(k);
    let stale = false; const give = async (l, d) => { // one lot of changes. If the account can't take it, it's tried in halves, so one big picture never holds up a deck.
      try { const r = await send('saves', { rev: c.rev, put: l.map(({ k, t, s }) => ({ k, t, d: JSON.parse(s) })), del: d }); if (r.stale) { stale = true; return; } for (const x of l) { c.at[x.k] = [r.rev, x.h]; refused.delete(x.k); } for (const k of d) { delete c.at[k]; back(k); } c.rev = r.rev; await keep(); }
      catch (e) { if (e.code !== 413) throw e; if (d.length) throw e; if (l.length < 2) { for (const x of l) refused.set(x.k, x.h); return; } const n = l.length >> 1; await give(l.slice(0, n), []); if (!stale) await give(l.slice(n), []); }
    };
    if (del.length) await give([], del); for (let i = 0; i < up.length && !stale;) { const l = []; let n = 0; while (i < up.length && l.length < 100 && (!l.length || n + up[i].s.length < ROUND)) { n += up[i].s.length; l.push(up[i++]); } await give(l, []); } if (!stale) break;
  } if (L.acct) L.acct.rev = c.rev; seenRev = c.rev; await keep();
}
let going = null, again = false, timer, seenRev = -1, done; export const settled = new Promise(r => { done = r; });
// Makes this device and the account the same. Resolves to false when it couldn't.
export function sync() {
  clearTimeout(timer); if (!L.acct || !P.key || !L.me) return Promise.resolve(false); if (going) { again = true; return going; } tell({ state: 'busy' });
  return going = (async () => { try { do { again = false; await run(); } while (again); tell({ state: 'idle', full: refused.size > 0, at: Date.now() }); done(); return true; } catch (e) { tell({ state: 'off', why: e.message }); return false; } finally { going = null; } })();
}
// Whether something here hasn't reached the account yet.
export async function pending() { if (!P.acct) return false; const c = await store.get('cloud'), now = await here(); return c?.id !== P.acct || [...now].some(([k, x]) => x.h !== c.at[k]?.[1]); }
export function watch() {
  store.onChange(k => { if (quiet || !P.acct || k === 'cloud' || k === 'league-keep' || k === 'aside') return; clearTimeout(timer); timer = setTimeout(sync, WAIT); if (S.state === 'idle') tell({ state: 'wait' }); }); on(() => { if (L.acct && !going && (L.acct.rev !== seenRev || S.state === 'off')) sync(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && S.state === 'wait') sync(); });
}
