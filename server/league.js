// Who plays here, who is friends with whom, and how everyone's games went.
// A player is a long random key kept on their own device, and everybody else only ever sees the id made from it. Whoever wants a password on top makes an account (accounts.js).
import { DEEP, POPS, newly, pointsOf } from '../shared/rewards.js';
import { createHash, createHmac, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { gzipSync, gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { q, all, openDb, isOpen } from './db.js';
import { ABC, cleanKey, rankOf, scoreReal, scoreNpc } from '../shared/ranks.js';
import { tidyName, sameName, nameTrouble, numbered } from '../shared/names.js';
import { LEAGUES, CUPS, ENOUGH, boardOf, carry, leagueOf, monthsBetween, seasonEnds, seasonOf } from '../shared/seasons.js';
const LOG = 25, FRIENDS = 200, ASKS = 40, HERE = 45e3, INVITE = 10 * 60e3, GOOD = 30, PARTED = 60, DAY = 864e5, BIG = 3e5, sha = s => createHash('sha256').update(s);
let L, locks = [], timer, dirty = false, lasting = true, whereIs = () => null, kept = () => false, named = new Map(), codes = new Map(); const changed = new Set(), lists = new Map(); const seen = new Map(), calls = new Map();
const oops = (m, code = 400) => Object.assign(new Error(m), { code });
export const idOf = key => sha('player:' + key).digest('hex').slice(0, 20);
// Six letters a friend can type. Made from the id, so it never changes.
export const codeOf = id => { let n = parseInt(id.slice(0, 12), 16), s = ''; for (let i = 0; i < 6; i++) { s += ABC[n % 31]; n = Math.floor(n / 31); } return s; };
const blank = () => ({ p: 0, top: 0, n: 0, w: 0, run: 0, best: 0, cmd: {} }), int = (v, a, b) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, Math.trunc(+v))) : 0), str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n), isId = i => typeof i === 'string' && /^[0-9a-f]{20}$/.test(i);
const FACE = f => (typeof f === 'string' && (/^(wiz:[a-z]{2,10})?$/.test(f) || /^https:\/\/cards\.scryfall\.io\/[\w./?-]{1,200}$/.test(f) || /^\/uploads\/[a-z0-9]+\.(jpg|png|webp)$/.test(f)) ? f : ''), PIC = f => (FACE(f).startsWith('https:') ? f : '');

// ---- keeping it
// The records are kept in memory and in the database, one row for each player, and only the rows that changed are written. Where the disk is wiped by every update (a host with no storage attached), players' own devices hold a sealed copy and hand it back.
export async function initLeague(dir) {
  if (isOpen()) flush(); openDb(dir); changed.clear(); lists.clear(); const facts = q("SELECT v FROM facts WHERE k = 'league'").get(); let got = null;
  if (facts) { got = { ...JSON.parse(facts.v), players: {} }; for (const { id, j } of q('SELECT id, j FROM players').iterate()) got.players[id] = JSON.parse(j); }
  else { // the one big file from before there was a database moves over once, and stays where it is
    const file = join(dir, 'league.json'), read = async f => { const j = JSON.parse(await readFile(f, 'utf8')); if (!j?.players) throw 0; return j; }; got = await read(file).catch(() => read(file + '.bak').catch(() => null)); if (got) for (const id of Object.keys(got.players)) changed.add(id); }
  L = { id: randomBytes(8).toString('hex'), born: Date.now(), rev: 1, players: {}, lock: randomBytes(32).toString('hex'), ...got }; const E = process.env, host = E.RAILWAY_SERVICE_ID; lasting = !host || !!E.RAILWAY_VOLUME_MOUNT_PATH;
  // The host's own numbers are the only thing that outlives a wiped disk. They aren't secret, so a copy sealed with them is only ever used to fill gaps, never to change a record the server has.
  const own = Buffer.from(L.lock, 'hex'), shared = host && sha(`league:${E.RAILWAY_PROJECT_ID}:${E.RAILWAY_ENVIRONMENT_ID}:${host}`).digest(); locks = lasting ? [own, shared].filter(Boolean) : [shared]; for (const [k, p] of Object.entries(L.players)) if (!p.gone && !p.real.n && !p.npc.n && !Object.keys(p.friends).length && !kept(k) && Date.now() - p.seen > 60 * DAY) { delete L.players[k]; changed.add(k); } // looked in once and never played
  L.season ||= seasonOf(Date.now()); dirty = true; sortNames(); flush();
}
function flush() {
  clearTimeout(timer); timer = null; if (!dirty && !changed.size || !isOpen()) return; const ids = [...changed];
  try { all(() => { for (const id of ids) L.players[id] ? q('INSERT OR REPLACE INTO players (id, j) VALUES (?, ?)').run(id, JSON.stringify(L.players[id])) : q('DELETE FROM players WHERE id = ?').run(id); const { players, ...facts } = L; q("INSERT OR REPLACE INTO facts (k, v) VALUES ('league', ?)").run(JSON.stringify(facts)); }); dirty = false; for (const id of ids) changed.delete(id); } catch (e) { console.error('league:', e.message); timer = setTimeout(flush, 5000); timer.unref?.(); }
}
// Whoever changed is written down within a second.
const later = () => { timer ||= setTimeout(flush, 800); timer.unref?.(); }, save = p => { if (p) changed.add(p.id); L.rev++; dirty = true; later(); };
process.once('exit', () => { try { flush(); } catch { /* nowhere to put it */ } }); // an update of the server ends it with a signal, and rules/game.js turns that into an exit
export const setWhere = f => { whereIs = f; }, setKept = f => { kept = f; };
// `rev` tells a device when its sealed copy is out of date: after its own player changed, or, where nothing lasts, after anybody did.
export const stamp = id => ({ ledger: L.id, rev: lasting ? at(id)?.rev || 0 : L.rev });
export const mayRestore = () => !lasting || Date.now() - L.born < 14 * DAY;
export const keeps = () => ({ lasting, players: Object.values(L.players).filter(p => !p.gone).length });
// Nothing in a returned copy is believed as it stands: every field is rebuilt.
function rebuild(id, x) {
  const board = b => { const o = blank(), n = int(b?.n, 0, 1e6); Object.assign(o, { n, w: int(b?.w, 0, n), p: int(b?.p, 0, 1e5), run: int(b?.run, -1e6, 1e6), best: int(b?.best, 0, 1e6) }); o.top = Math.max(o.p, int(b?.top, 0, 1e5)); for (const [k, v] of Object.entries(b?.cmd || {}).slice(0, 60)) if (!(k in {})) o.cmd[str(k, 80)] = [int(v?.[0], 0, 1e6), int(v?.[1], 0, 1e6), PIC(v?.[2])]; return o; };
  const p = { id, name: tidyName(x.name) || 'Player', face: FACE(x.face), pic: PIC(x.pic), at: int(x.at, 0, 9e15), seen: int(x.seen, 0, 9e15), rev: int(x.rev, 1, 1e9), real: board(x.real), npc: board(x.npc), ...(x.fun?.n && { fun: board(x.fun) }), friends: {}, vs: {}, log: [] }; if (x.gone) p.gone = 1; if (Array.isArray(x.own) && x.own.length) p.own = [...DEEP, ...POPS].map(s => s.id).filter(i => x.own.includes(i)); if (x.cw) p.cw = int(x.cw, 0, 9999); if (x.lg) p.lg = { s: /^\d{4}-\d\d$/.test(x.lg.s) ? x.lg.s : L.season, ...Object.fromEntries(LEAGUES.filter(l => x.lg[l.b]).map(l => { const { cmd, ...b } = board(x.lg[l.b]); return [l.b, b]; })) }; const cups = (Array.isArray(x.cups) ? x.cups : []).filter(c => /^\d{4}-\d\d$/.test(c?.s) && leagueOf(c.b)).slice(0, 60).map(c => ({ s: c.s, b: +c.b, at: int(c.at, 1, CUPS), p: int(c.p, 0, 1e5) })); if (cups.length) p.cups = cups; for (const [k, v] of Object.entries(x.cut || {}).slice(-PARTED)) if (isId(k)) (p.cut ||= {})[k] = int(v, 0, 1e6);
  for (const [k, v] of Object.entries(x.friends || {}).slice(0, FRIENDS + ASKS * 4)) if (isId(k) && ['yes', 'in', 'out', 'no', 'block'].includes(v)) p.friends[k] = v; for (const [k, v] of Object.entries(x.vs || {}).slice(0, 300)) if (isId(k)) p.vs[k] = [0, 1, 2].map(i => int(v?.[i], 0, 1e6));
  for (const g of (Array.isArray(x.log) ? x.log : []).slice(0, LOG)) p.log.push({ t: int(g.t, 0, 9e15), b: g.b === 'npc' ? 'npc' : 'real', ...(leagueOf(g.l) && { l: +g.l, ld: int(g.ld, -999, 999) }), p: int(g.p, 1, 6), of: int(g.of, 2, 6), w: g.w ? 1 : 0, ...(g.f && { f: 1 }), d: int(g.d, -999, 999), cmd: str(g.cmd, 80), turn: int(g.turn, 0, 9999), mins: int(g.mins, 0, 9999), who: (Array.isArray(g.who) ? g.who : []).slice(0, 5).map(w => ({ n: str(w?.n, 24), p: int(w?.p, 1, 6), ...(isId(w?.i) && { i: w.i }), ...(w?.b && { b: 1 }) })) }); return p;
}
export function sealed(id) {
  if (!at(id)) throw oops('Choose a name first.'); let l = lasting ? [at(id)] : Object.values(L.players); if (!lasting && JSON.stringify(l).length > BIG) { const me = L.players[id], near = new Set([id, ...Object.keys(me?.friends || {}), ...Object.keys(me?.vs || {})]); l = l.filter(p => near.has(p.id)).slice(0, 120); }
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', locks[0], iv), b = Buffer.concat([c.update(gzipSync(JSON.stringify(l.map(({ old, ...p }) => (p.face.startsWith('/') ? { ...p, face: '' } : p))))), c.final()]); return { ...stamp(id), data: Buffer.concat([iv, c.getAuthTag(), b]).toString('base64') };
}
export function restore(data) {
  if (!mayRestore()) return 0; const b = Buffer.from(String(data || ''), 'base64'); let l; for (const k of locks) try { const d = createDecipheriv('aes-256-gcm', k, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); l = JSON.parse(gunzipSync(Buffer.concat([d.update(b.subarray(28)), d.final()]), { maxOutputLength: 3e7 })); break; } catch { /* sealed with another lock */ }
  if (!Array.isArray(l)) return 0; let n = 0; for (const x of l.slice(0, 20000)) { if (!isId(x?.id)) continue; const had = L.players[x.id], p = rebuild(x.id, x), games = q => q.real.n + q.npc.n + (q.fun?.n || 0), fresh = had && !had.gone && !had.old && !games(had); if (had && !(fresh ? games(p) || Object.keys(p.friends).length : had.old && p.rev > had.rev)) continue; if (fresh) { p.name = had.name; p.face = had.face; Object.assign(p.friends, had.friends); } p.old = 1; if (!had) codeFor(p.id); L.players[x.id] = p; changed.add(p.id); if (!p.gone && !(holder(p.name) === p)) callThem(p, fit(p.name, p.id)); n++; }
  // Two copies from different days can disagree about a friendship. One side is enough.
  for (const p of Object.values(L.players)) for (const [k, v] of Object.entries(p.friends)) if (v === 'yes' && L.players[k] && !L.players[k].gone && L.players[k].friends[p.id] !== 'yes') { L.players[k].friends[p.id] = 'yes'; changed.add(k); } if (n) save(); return n;
}

// ---- players
const at = id => { const p = L.players[id]; return p && !p.gone ? p : null; }, bump = p => { p.rev++; delete p.old; save(p); }, codeFor = id => { const c = codeOf(id), l = codes.get(c); l ? l.push(id) : codes.set(c, [id]); }, coded = c => (codes.get(c) || []).map(at).filter(Boolean);
// ---- leagues
// A player's standing in one league this season. Everything from before has already been halved by turn().
const inLeague = (p, b) => (p?.lg && p.lg.s === L.season && p.lg[b]) || null;
// A new month: the best three of each league get their trophies, and everyone goes on with half their points.
export function turn(now = Date.now()) {
  const s = seasonOf(now); if (!L.season) L.season = s; if (s <= L.season) return; const gap = monthsBetween(L.season, s), all = Object.values(L.players).filter(p => !p.gone), last = { s: L.season };
  for (const { b } of LEAGUES) { const l = all.filter(p => inLeague(p, b)?.n >= ENOUGH).sort((x, y) => y.lg[b].p - x.lg[b].p || y.lg[b].w - x.lg[b].w || x.at - y.at).slice(0, CUPS); last[b] = l.map(p => ({ id: p.id, p: p.lg[b].p, w: p.lg[b].w, n: p.lg[b].n })); l.forEach((p, i) => { p.cups = [{ s: L.season, b, at: i + 1, p: p.lg[b].p }, ...p.cups || []].slice(0, 60); bump(p); }); }
  for (const p of all) if (p.lg) { const lg = { s }, months = monthsBetween(p.lg.s, s); for (const { b } of LEAGUES) { const n = carry(p.lg[b]?.p || 0, months); if (n) lg[b] = { p: n, top: n, n: 0, w: 0, run: 0, best: 0 }; } p.lg = lg; changed.add(p.id); } if (gap === 1) L.last = last; else delete L.last; L.season = s; save();
}
// ---- names. Everybody's is their own, so nobody can pass for somebody else. Without an account it's held until 30 days after the last visit. With one it stays theirs.
const HELD = 30 * DAY, holder = n => { const k = sameName(n), p = at(named.get(k)); return p && sameName(p.name) === k ? p : null; }, open = (n, id) => { const p = holder(n); return !p || p.id === id || !kept(p.id) && Date.now() - p.seen > HELD && !whereIs(p.id); };
const next = n => numbered(n, x => !holder(x)), fit = (n, id) => { n = nameTrouble(n) ? 'Wizard' : tidyName(n); return open(n, id) ? n : next(n); };
function callThem(p, n) { const k = sameName(n), was = holder(n); if (named.get(sameName(p.name)) === p.id) named.delete(sameName(p.name)); p.name = n; named.set(k, p.id); if (was && was !== p) { was.name = next(n); named.set(sameName(was.name), was.id); bump(was); } }
// Names from before they were anybody's own: whoever has an account, or played the most, keeps theirs. The others get a number.
function sortNames() { named = new Map(); codes = new Map(); for (const id of Object.keys(L.players)) codeFor(id); const games = p => p.real.n + p.npc.n + (p.fun?.n || 0), rest = [], hold = p => named.set(sameName(p.name), p.id); for (const p of Object.values(L.players).filter(p => !p.gone).sort((a, b) => kept(b.id) - kept(a.id) || games(b) - games(a) || a.at - b.at)) holder(p.name) ? rest.push(p) : hold(p); for (const p of rest) { p.name = next(p.name); p.rev++; changed.add(p.id); hold(p); } }
export const byName = n => holder(n)?.id || null;
// Whether somebody could go by a name: what's wrong with it, and one that's free.
export function nameFor(n, id) { const why = nameTrouble(n); return why ? { ok: false, why } : open(n, id) ? { ok: true, name: tidyName(n) } : { ok: false, why: `Somebody already goes by “${holder(n).name}”.`, next: next(n) }; }
// What somebody without a player is called at a table.
export const guest = n => fit(n, null);
// Taking a name on purpose. A new player gets exactly that one or none.
export function goBy(id, n) { const f = nameFor(n, id); if (!f.ok) throw oops(f.next ? `${f.why} “${f.next}” is free.` : f.why, 409); const p = at(id) || touch(id, { name: f.name }); if (p.name !== f.name) { callThem(p, f.name); bump(p); } return p; }
// Remembers somebody who's here. The name only counts the first time: after that they change it with goBy().
export function touch(id, { name, face } = {}) {
  let p = L.players[id]; const now = Date.now(); if (!p || p.gone) { if (!tidyName(name)) return null; p = L.players[id] = { id, name: '', face: FACE(face), pic: '', at: now, seen: now, rev: (p?.rev || 0) + 1, real: blank(), npc: blank(), friends: {}, vs: {}, log: [] }; callThem(p, fit(name, id)); if (!codes.get(codeOf(id))?.includes(id)) codeFor(id); save(p); return p; }
  const f = face == null ? p.face : FACE(face); if (f !== p.face) { p.face = f; p.rev++; save(p); } if (now - p.seen > 36e5) { p.seen = now; changed.add(p.id); later(); } return p;
}
export const nameOf = id => at(id)?.name || null;
export const here = id => { seen.set(id, Date.now()); if (seen.size > 5000) for (const [k, t] of seen) if (Date.now() - t > HERE) seen.delete(k); };
export const ranks = (id, band) => { const p = at(id); return p ? { real: p.real.n ? p.real.p : null, npc: p.npc.n ? p.npc.p : null, ...(leagueOf(band) && { lg: inLeague(p, band)?.p || 0, band }) } : null; };
export const pointsIn = (id, band) => inLeague(at(id), band)?.p || 0;
export const blockedBy = id => new Set(Object.entries(at(id)?.friends || {}).filter(([, v]) => v === 'block').map(([k]) => k));
const shut = v => v === 'no' || v === 'block';
const short = b => ({ p: b.p, n: b.n, w: b.w, run: b.run, best: b.best }), tie = (a, b) => (a && b && a.friends[b.id] === 'yes' ? 'yes' : (a && a.friends[b.id] === 'out' && 'out') || (a && a.friends[b.id] === 'in' && 'in') || null);
// How someone looks to someone else. Their own photo is only for friends.
const face = (p, me) => (p.face.startsWith('/') && p !== me && tie(me, p) !== 'yes' ? '' : p.face) || p.pic, card = (p, me) => ({ id: p.id, name: p.name, face: face(p, me), real: short(p.real), npc: short(p.npc), ...(p.fun && p === me && { fun: short(p.fun) }), lg: Object.fromEntries(LEAGUES.map(l => [l.b, inLeague(p, l.b)]).filter(x => x[1]).map(([b, x]) => [b, short(x)])), ...(p.cups?.length && { cups: p.cups }), ...(p === me ? { me: true } : tie(me, p) && { tie: tie(me, p) }) });
// Where a friend is: at a table, looking around, or away.
const place = p => { const w = whereIs(p.id); return w ? { on: true, table: { status: w.status, n: w.n, ...(w.open && { code: w.code }) } } : Date.now() - (seen.get(p.id) || 0) < HERE ? { on: true } : { on: false, seen: p.seen }; };
// What decides which prizes somebody has won (shared/rewards.js). How many commanders they've won with never goes down, even when old ones are dropped from the list.
const wonWith = p => { p.cw = Math.max(p.cw || 0, new Set([p.real, p.npc, p.fun || blank()].flatMap(b => Object.entries(b.cmd).filter(([, c]) => c[1]).map(([k]) => k))).size); return p.cw; };
const feats = p => ({ real: short(p.real), npc: short(p.npc), ...(p.fun && { fun: short(p.fun) }), cw: wonWith(p), cups: p.cups || [], top: { real: p.real.top, npc: p.npc.top }, ...(p.own && { own: p.own }) });
export const feat = id => { const p = at(id); return p ? feats(p) : null; };
const best = b => Object.entries(b.cmd).map(([name, [n, w, pic]]) => ({ name, n, w, pic })).sort((a, b) => b.n - a.n || b.w - a.w).slice(0, 5);
export function home(id) {
  turn();  const me = at(id); if (!me) return { me: null }; const l = k => Object.entries(me.friends).filter(([i, v]) => v === k && at(i)).map(([i]) => at(i)), now = Date.now(), mine = (calls.get(id) || []).filter(c => now - c.at < INVITE && at(c.from) && whereIs(c.from)?.code === c.code && whereIs(c.from).status === 'lobby'); mine.length ? calls.set(id, mine) : calls.delete(id);
  const friends = l('yes').map(p => ({ ...card(p, me), ...place(p) })).sort((a, b) => b.on - a.on || (b.seen || 0) - (a.seen || 0) || a.name.localeCompare(b.name));
  return { me: { ...card(me, me), code: codeOf(id), invite: inviteOf(id), top: { real: me.real.top, npc: me.npc.top }, cw: wonWith(me) }, friends, asks: l('in').map(p => card(p, me)), sent: l('out').map(p => card(p, me)), calls: mine.map(c => ({ ...card(at(c.from), me), table: c.code, n: whereIs(c.from).n, at: c.at })) };
}
// Everything about one player: both records, who they play, and how it went between the two of you.
export function profile(id, meId) {
  const p = at(id), me = at(meId); if (!p) throw oops('That player isn’t here any more.', 404); const own = p === me, near = own || tie(me, p) === 'yes', vs = me && !own && me.vs[id];
  turn(); return { ...card(p, me), since: p.at, top: { real: p.real.top, npc: p.npc.top }, cmds: { real: best(p.real), npc: best(p.npc) }, ...(near && !own && place(p)), ...(vs && { vs }), ...(me?.friends[id] === 'block' && { blocked: true }), ...(near && { log: p.log.map(g => ({ ...g, who: g.who.map(w => ({ ...w, i: w.i && at(w.i) ? w.i : undefined })) })) }), ...(own && { code: codeOf(id), rivals: Object.entries(p.vs).filter(([i]) => at(i)).map(([i, [n, w, l]]) => ({ ...card(at(i), me), vs: [n, w, l] })).sort((a, b) => b.vs[0] - a.vs[0]).slice(0, 30) }) };
}
export function board(which, scope, meId, sort) {
  turn(); const lg = boardOf(which), b = lg ? which : which === 'npc' ? 'npc' : 'real', of = p => (lg ? inLeague(p, lg.b) : p[b]), me = at(meId), by = { wins: (x, y) => of(y).w - of(x).w || of(y).p - of(x).p, rate: (x, y) => of(y).w / of(y).n - of(x).w / of(x).n || of(y).n - of(x).n }[sort] || ((x, y) => of(y).p - of(x).p || of(y).w - of(x).w), row = p => ({ ...card(p, me), ...(lg && { [b]: short(of(p)) }) });
  const sorted = l => l.filter(p => !p.gone && of(p)?.n).sort((x, y) => by(x, y) || x.at - y.at), key = `${b}:${sort}`; let kept = lists.get(key); // with a lot of players the whole order is worked out once every few seconds, not for everybody who looks
  const list = scope === 'friends' ? sorted([me, ...Object.entries(me?.friends || {}).filter(([, v]) => v === 'yes').map(([i]) => at(i))].filter(Boolean)) : kept && Date.now() < kept.until ? kept.l : sorted(Object.values(L.players)); if (scope !== 'friends' && !(kept?.l === list)) lists.set(key, { l: list, until: Date.now() + (list.length > 500 ? 5000 : 0) });
  const rows = list.slice(0, 100).map((p, i) => ({ ...row(p), at: i + 1 })), i = me ? list.indexOf(me) : -1;
  return { rows, total: list.length, ...(i >= 100 && { mine: { ...row(me), at: i + 1 } }), ...(lg && { season: L.season, ends: seasonEnds(L.season), last: L.last && { s: L.last.s, top: (L.last[lg.b] || []).filter(x => at(x.id)).map(x => ({ ...card(at(x.id), me), won: x })) } }) };
}
export function find(what, meId) {
  const w = str(what, 24).toLowerCase(), me = at(meId), code = w.toUpperCase().replace(/[^A-Z0-9]/g, ''), byCode = new Set(coded(code)); if (w.length < 2) return []; const hit = [];
  for (const p of Object.values(L.players)) { if (p.gone || p === me) continue; const n = p.name.toLowerCase(), s = byCode.has(p) ? 0 : n === w ? 1 : n.startsWith(w) ? 2 : n.includes(w) ? 3 : 9; if (s < 9) hit.push([s, p]); } return hit.sort((a, b) => a[0] - b[0] || b[1].seen - a[1].seen).slice(0, 12).map(([, p]) => card(p, me));
}
// ---- friends
const count = (p, k) => Object.values(p.friends).filter(v => v === k).length;
export function befriend(meId, id, what) {
  const me = at(meId), p = at(id); if (!me) throw oops('Choose a name first.'); if (!p) throw oops('That player isn’t here any more.', 404); if (p === me) throw oops('That’s you.'); const mine = me.friends[id], theirs = p.friends[meId];
  if (what === 'add' || what === 'yes') {
    if (mine === 'yes') return 'yes'; if (count(me, 'yes') >= FRIENDS) throw oops(`You already have ${FRIENDS} friends.`); if (mine === 'in' || theirs === 'out') { me.friends[id] = p.friends[meId] = 'yes'; bump(me); bump(p); return 'yes'; }
    if (count(me, 'out') >= ASKS) throw oops('You have a lot of requests waiting. Let some of them answer first.'); me.friends[id] = 'out'; if (!shut(theirs) && count(p, 'in') < ASKS * 3) { p.friends[meId] = 'in'; bump(p); } bump(me); return 'out'; // someone who said no isn't asked twice, and the asker isn't told
  }
  if (what === 'no') { me.friends[id] = 'no'; bump(me); return null; } // their request stays open on their side
  // Someone blocked can't ask to be friends, and the two are never matched. They aren't told.
  if (what === 'block') { me.friends[id] = 'block'; if (theirs === 'yes' || theirs === 'in') { delete p.friends[meId]; bump(p); } bump(me); return null; } if (what === 'unblock' && mine !== 'block') return tie(me, p);
  if (mine === 'yes') me.cut = Object.fromEntries([...Object.entries(me.cut || {}).filter(([k]) => k !== id), [id, today()]].slice(-PARTED)); delete me.friends[id]; if (!shut(theirs)) delete p.friends[meId]; bump(me); bump(p); return null;
}
// An invite sent by text. Whoever sends one has already said yes, so the other person only taps once. It works for a month.
const today = () => Math.floor(Date.now() / DAY), letters = (n, k) => { let s = ''; for (; k--; n = Math.floor(n / 31)) s += ABC[n % 31]; return s; }, seal = (id, day) => letters(parseInt(createHmac('sha256', L.lock).update(`invite:${id}:${day}`).digest('hex').slice(0, 12), 16), 8);
const inviteOf = id => letters(today(), 3) + seal(id, today());
const opened = (code, token) => { const all = coded(code), day = [...String(token).slice(0, 3)].reduceRight((n, c) => n * 31 + ABC.indexOf(c), 0), age = today() - day, p = age >= 0 && age <= GOOD && all.find(p => seal(p.id, day) === String(token).slice(3)); if (!all.length) throw oops('That invite doesn’t work any more. Ask for a new one.', 404); return { p: p || all[0], ok: !!p, day }; };
export const invitation = (code, token, meId) => { const { p, ok } = opened(code, token), me = at(meId); return { ok, who: { ...card(p, me), ...(ok && { face: p.face || p.pic }) } }; };
export function accept(meId, code, token) {
  const { p, ok, day } = opened(code, token), me = at(meId); if (!me) throw oops('Choose a name first.'); if (p === me) throw oops('That’s your own invite. Send it to a friend.'); if (me.friends[p.id] === 'yes') return { id: p.id, tie: 'yes' };
  if (!ok || shut(p.friends[meId]) || p.cut?.[meId] >= day || count(p, 'yes') >= FRIENDS || count(me, 'yes') >= FRIENDS) return { id: p.id, tie: befriend(meId, p.id, 'add') }; // too old, or they've parted since: ask first, like anybody else
  me.friends[p.id] = p.friends[meId] = 'yes'; bump(me); bump(p); return { id: p.id, tie: 'yes' };
}
export function call(meId, id) { const me = at(meId), p = at(id), w = me && whereIs(meId); if (!me || !p || tie(me, p) !== 'yes') throw oops('You can only invite friends.'); if (!w || w.status !== 'lobby') throw oops('Sit down at a table first.'); calls.set(id, [{ from: meId, code: w.code, at: Date.now() }, ...(calls.get(id) || []).filter(c => c.from !== meId)].slice(0, 5)); return !!place(p).on; }
export const uncall = (meId, from) => { const l = (calls.get(meId) || []).filter(c => c.from !== from); l.length ? calls.set(meId, l) : calls.delete(meId); };
export function forget(id) { const p = at(id); if (!p) return; lists.clear(); if (holder(p.name) === p) named.delete(sameName(p.name)); for (const o of Object.values(L.players)) if (o.friends[id] || o.vs[id]) { delete o.friends[id]; delete o.vs[id]; for (const g of o.log) for (const w of g.who) if (w.i === id) { delete w.i; w.n = 'Someone'; } o.rev++; delete o.old; changed.add(o.id); } L.players[id] = { ...rebuild(id, { rev: p.rev + 1 }), name: 'Player', gone: 1 }; seen.delete(id); calls.delete(id); save(L.players[id]); }

// ---- games
// seats: [{ pid, id, name, bot, place, cmd, pic }], winner: a pid or null. Returns what the game did for each person at the table.
// `fun`: a friendly or casual game. It's written down and it wins prizes, but nobody's rank moves.
export function record({ board: b, seats, winner, turn: turns, mins, league, fun }) {
  turn(); const lg = b === 'real' && !fun && leagueOf(league)?.b;
  const people = seats.filter(s => s.id && at(s.id)), out = {}, bots = seats.filter(s => s.bot).length, w = seats.find(s => s.pid === winner), moved = fun ? {} : b === 'real' ? scoreReal(people.map(s => ({ id: s.id, p: at(s.id).real.p, place: s.place })), w?.id || null) : people[0] && { [people[0].id]: scoreNpc(at(people[0].id).npc.p, people[0] === w, bots, !w) }, up = m => rankOf(m.now).level - rankOf(m.was).level;
  const inLg = lg && scoreReal(people.map(s => ({ id: s.id, p: inLeague(at(s.id), lg)?.p || 0, place: s.place })), w?.id || null);
  for (const s of people) {
    const p = at(s.id), was = feats(p), B = fun ? p.fun ||= blank() : p[b], won = s === w, m = moved[s.id]; B.n++; if (m) { B.p = m.now; B.top = Math.max(B.top, B.p); } if (won) { B.w++; B.run = Math.max(0, B.run) + 1; B.best = Math.max(B.best, B.run); } else if (w || b === 'real' && s.place > 1) B.run = Math.min(0, B.run) - 1;
    if (lg) { const q = inLg[s.id]; if (p.lg?.s !== L.season) p.lg = { s: L.season }; const G = p.lg[lg] ||= { p: 0, top: 0, n: 0, w: 0, run: 0, best: 0 }; G.n++; G.p = q.now; G.top = Math.max(G.top, G.p); if (won) { G.w++; G.run = Math.max(0, G.run) + 1; G.best = Math.max(G.best, G.run); } else if (w || s.place > 1) G.run = Math.min(0, G.run) - 1; }
    if (s.cmd && !(s.cmd in {})) { const k = str(s.cmd, 80), c = B.cmd[k] ||= [0, 0, '']; c[0]++; if (won) c[1]++; if (PIC(s.pic)) p.pic = c[2] = PIC(s.pic); const all = Object.entries(B.cmd); if (all.length > 60) delete B.cmd[all.sort((x, y) => x[1][0] - y[1][0])[0][0]]; }
    if (b === 'real') for (const o of people) if (o !== s) { const v = p.vs[o.id] ||= [0, 0, 0]; v[0]++; if (won) v[1]++; if (o === w) v[2]++; }
    p.log = [{ t: Date.now(), b, ...(lg && { l: lg, ld: inLg[s.id].d }), p: s.place, of: seats.length, w: won ? 1 : 0, ...(fun && { f: 1 }), d: m?.d || 0, cmd: str(s.cmd, 80), turn: turns, mins, who: seats.filter(o => o !== s).map(o => ({ n: o.name, p: o.place, ...(o.id && { i: o.id }), ...(o.bot && { b: 1 }) })) }, ...p.log].slice(0, LOG); const is = feats(p), got = newly(was, is).map(x => x.id); out[s.pid] = { place: s.place, won, pts: pointsOf(is), ...(got.length && { got }), ...(m ? { ...m, up: up(m), first: B.n === 1 } : { fun: 1, n: B.n, w: B.w }), ...(lg && { lg: { b: lg, ...inLg[s.id], up: up(inLg[s.id]), first: p.lg[lg].n === 1 } }) }; bump(p);
  }
  return out;
}
export { cleanKey };
