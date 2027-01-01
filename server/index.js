import http from 'node:http';
import { readFile, writeFile, mkdir, stat, readdir, unlink } from 'node:fs/promises';
import { join, extname, normalize, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';
import { initCards, ship, resolveCards, tokensFor, search, prints, allNames, art } from './cards.js';
import { importUrl, archidekt, discover, leaders, initLeaders, resting } from './imports.js';
import { bundled, FEATURED, initPrecons, precon, preconList, sold } from './precons.js';
import { initCompany, company } from './company.js';
import { initPower, changers, officialPower, officialCost, officialTypes } from './power.js';
import { initPrices, keepFresh, pricedAt, prices } from './prices.js';
import { initHistory, pastOf } from './history.js';
import { initRooms, createRoom, createSolo, getRoom, onSocket, machine, lastStart, roomFor, meetAt, peek } from './rooms.js';
import { Matcher, seeker } from './match.js';
import { unknownCards } from './rules/table.js';
import { grade, bandOf } from '../shared/power.js';
import { problems } from '../shared/legal.js';
import { WANTS } from '../shared/seasons.js';
import { rulesReady } from './rules/game.js';
import { initUploads, keepPicture } from './uploads.js';
import * as league from './league.js';
import * as accounts from './accounts.js';
import * as saves from './saves.js';
import { newKey } from '../shared/ranks.js';
import * as gallery from './gallery.js';
import * as owner from './owner.js';
import * as reports from './reports.js';
import { guard } from './mishap.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), PORT = Number(process.env.PORT) || 3000, DATA = process.env.DATA_DIR || join(ROOT, 'data');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.gz': 'application/gzip', '.txt': 'text/plain; charset=utf-8' };
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://cards.scryfall.io https://backs.scryfall.io https://svgs.scryfall.io; connect-src 'self' data: blob: https://cards.scryfall.io; media-src 'self' blob:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'";
const files = new Map(), buckets = new Map();
let publicUrl = process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '';
const rules = await rulesReady(process.env.RULES_HOME || join(ROOT, 'rules'));
const box = await bundled(); ship(box?.cards); league.setKept(accounts.isAccount); accounts.initAccounts(DATA, league.byName); saves.initSaves();
await Promise.all([initCards(DATA), initPrecons(DATA, box), initRooms(DATA), league.initLeague(DATA), mkdir(join(DATA, 'uploads'), { recursive: true }), mkdir(join(DATA, 'sync'), { recursive: true })]); initHistory(DATA); await Promise.all([initPrices(DATA), owner.initOwner(DATA), reports.initReports(DATA), gallery.initGallery(DATA, { nameOf: league.nameOf, showNow: () => owner.settings().open })]); await Promise.all([initUploads(join(DATA, 'uploads')), initPower(DATA), initCompany(DATA, sold), initLeaders(DATA)]);
// A transfer holds somebody's whole player, so it goes as soon as its day is over.
const tidySync = async () => { for (const f of await readdir(join(DATA, 'sync')).catch(() => [])) if (/^[A-Z2-9]{12}\.json$/.test(f)) { const p = join(DATA, 'sync', f), s = await stat(p).catch(() => null); if (s && Date.now() - s.mtimeMs > 864e5) await unlink(p).catch(() => {}); } }; tidySync(); setInterval(tidySync, 36e5).unref();
setInterval(() => buckets.clear(), 60000).unref();

const json = (res, code, body) => { const s = JSON.stringify(body), big = s.length > 1500 && /gzip/.test(res.req.headers['accept-encoding'] || ''), b = big ? gzipSync(s, { level: 4 }) : Buffer.from(s); res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(big && { 'Content-Encoding': 'gzip' }) }); res.end(b); };
const body = (req, max) => new Promise((ok, no) => { const c = []; let n = 0; req.on('data', d => { n += d.length; if (n > max) { no(Object.assign(new Error('That file is too large.'), { code: 413 })); req.destroy(); } else c.push(d); }); req.on('end', () => ok(Buffer.concat(c))); req.on('error', no); });
const readJson = async (req, max = 3e6) => { try { return JSON.parse(await body(req, max)); } catch (e) { throw e.code ? e : Object.assign(new Error('Bad request.'), { code: 400 }); } };
// Just enough of a card to show it.
const face = d => d && { id: d.id, name: d.name, faces: d.faces.slice(0, 1).map(({ name, type, img, small, big }) => ({ name, type, img, small, big })) };
const ipOf = req => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0];
const bad = (m, code = 400) => Object.assign(new Error(m), { code });
const keyOf = req => accounts.cleanPass(req.headers['x-player']), idIf = req => accounts.whoIs(keyOf(req)), who = req => { const id = idIf(req); if (!id) throw bad(accounts.signedOut(keyOf(req)) ? 'You’ve been signed out. Sign in again.' : 'Choose a name first.', 401); return id; }, member = req => { const id = who(req); if (!accounts.isAccount(id)) throw bad('Sign in first.', 401); return id; }, boss = req => { const id = idIf(req); if (!owner.isOwner(id)) throw bad('Only the owner can do that.', 403); return id; };

// A cookie keeps a copy of who you are, because phones clear a site's own storage after a while.
const cookie = (req, res, key) => res.setHeader('Set-Cookie', `wizard=${key || ''}; Path=/; Max-Age=${key ? 34560000 : 0}; HttpOnly; SameSite=Lax${/https/.test(req.headers['x-forwarded-proto'] || '') ? '; Secure' : ''}`);
// Which version of the game this is, so a report says what it is about.
const BUILD = (process.env.RAILWAY_GIT_COMMIT_SHA || '').slice(0, 7) || 'local', office = () => ({ ...owner.settings(), ...gallery.desk(), reports: reports.list() });
// Everything a device needs to know about who's using it.
const mine = id => ({ ...league.stamp(id), ...league.home(id), looking: matcher.counts(), acct: accounts.isAccount(id) ? { rev: saves.revOf(id) } : null, ...(owner.isOwner(id) && { boss: gallery.waiting() + reports.count() }) });

export function lanUrl() { for (const l of Object.values(networkInterfaces())) for (const a of l) if (a.family === 'IPv4' && !a.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(a.address)) return `http://${a.address}:${PORT}`; return `http://localhost:${PORT}`; }
export const setPublicUrl = u => { publicUrl = u; };

// The official starter decks, loaded from the web once and then kept.
let starting = null;
const official = async id => { const { cards, ...d } = await precon(id); return { ...await buildDeck(cards, { name: d.name }), id: 'of-' + id, year: d.year, starter: true }; };
const starters = () => (starting ||= (async () => { const out = []; for (const id of FEATURED) { const d = await official(id).catch(e => { console.error(id, e.message); return null; }); if (d?.cards.some(c => c.commander)) out.push(d); } if (!out.length) throw new Error('Couldn’t load the official decks. Check the internet connection.'); return out; })().finally(() => { setTimeout(() => { starting = null; }, 6e5).unref(); }).catch(e => { starting = null; throw e; }));
async function buildDeck(lines, meta) {
  const main = lines.filter(l => l.q > 0).slice(0, 400), defs = await resolveCards(main), missing = [], cards = [];
  main.forEach((l, i) => { if (!defs[i]) return missing.push(l.name); const at = cards.find(c => c.def.id === defs[i].id && !!c.commander === !!l.commander); if (at) at.q += l.q; else cards.push({ q: l.q, commander: l.commander, def: defs[i] }); });
  // Many cards point at different printings of the same token; keep one of each.
  const all = await tokensFor(cards.map(c => c.def)), first = {}, same = {};
  for (const t of all) { const f = t.faces[0], k = [t.name, f.p, f.t, f.text, t.colors].join('|'); same[t.id] = (first[k] ||= t).id; }
  for (const c of cards) c.def = { ...c.def, tokens: [...new Set(c.def.tokens.map(i => same[i]).filter(Boolean))] };
  return { ...meta, cards, tokens: Object.values(first), missing };
}
const api = {
  'GET /api/health': async () => ({ ok: true, build: BUILD, rules, machine: machine(), league: league.keeps(), lastStart }),
  'GET /api/info': async () => ({ lan: lanUrl(), url: publicUrl, rules }),
  'GET /api/names': async () => ({ names: await allNames() }),
  'GET /api/search': async q => search(String(q.get('q') || '').slice(0, 300), Math.max(1, +q.get('page') || 1), ['edhrec', 'name', 'cmc', 'usd', 'released'].includes(q.get('order')) ? q.get('order') : 'edhrec', String(q.get('name') || '').slice(0, 160)),
  'GET /api/art': async q => ({ art: await art(String(q.get('q') || 'is:commander').slice(0, 200)) }),
  'GET /api/prints': async q => { const o = q.get('oid') || ''; if (!/^[0-9a-f-]{36}$/.test(o)) throw bad('Unknown card.'); return { prints: await prints(o) }; },
  'POST /api/resolve': async (q, req) => { const j = await readJson(req); const lines = (Array.isArray(j.lines) ? j.lines : []).slice(0, 2000).map(l => ({ q: Math.min(99, Math.max(1, l.q | 0 || 1)), name: String(l.name || '').slice(0, 200), id: /^[0-9a-f-]{36}$/.test(l.id) ? l.id : undefined, set: /^[a-z0-9]{2,6}$/i.test(l.set) ? l.set : undefined, cn: l.cn && String(l.cn).slice(0, 10), commander: !!l.commander || undefined })); if (j.tokens === false) return { defs: await resolveCards(lines) }; return buildDeck(lines, { name: String(j.name || '').slice(0, 80) }); },
  'GET /api/import': async q => { const d = q.get('archidekt') && /^\d+$/.test(q.get('archidekt')) ? await archidekt(q.get('archidekt')) : await importUrl(String(q.get('url') || '').slice(0, 400)); const { cards, ...meta } = d; return buildDeck(cards, meta); },
  'GET /api/starters': async () => ({ decks: await starters() }),
  'GET /api/precon': async q => official(String(q.get('id') || '')),
  'GET /api/precons': async () => { const l = await preconList(), defs = await resolveCards(l.flatMap(d => d.cmd)), power = await officialPower(); let k = 0; return { decks: l.map(d => { const lead = d.cmd.map(() => defs[k++]).filter(Boolean); return { id: d.id, name: d.name, year: d.year, cmd: d.cmd.map(c => c.name).join(' and '), lead: lead.map(face), power: power(d.id), usd: officialCost(d.id), types: officialTypes(d.id), colors: 'WUBRG'.split('').filter(c => lead.some(x => x.ci.includes(c))) }; }) }; },
  'GET /api/discover': async q => discover({ commander: (q.get('commander') || '').slice(0, 120), name: (q.get('name') || '').slice(0, 80), type: q.get('type'), bracket: q.get('bracket'), page: Math.max(1, +q.get('page') || 1) }),
  // The commanders of up to 24 public decks, in the order asked. null where a deck couldn't be read.
  'GET /api/leaders': async q => { const ids = String(q.get('ids') || '').split(',').filter(x => /^\d{1,12}$/.test(x)).slice(0, 24), l = await leaders(ids), defs = await resolveCards(l.flatMap(x => x?.who || [])); let k = 0; return { decks: l.map(x => x && { lead: x.who.map(() => face(defs[k++])).filter(Boolean), power: x.power, usd: x.usd || undefined }), busy: resting() }; },
  // What one printing sells for, and what it has been selling for: { at, aff, low, one, n, f }, with n and f the days in normal and in foil.
  'GET /api/worth': async q => { const id = x => (/^[0-9a-f-]{36}$/.test(x || '') ? x : ''), at = pricedAt(), p = at && prices([[id(q.get('id')), id(q.get('oid'))]])[0]; return { at, aff: owner.shopLink(), low: p ? [p[0], p[1]] : null, one: p?.[3] ? [p[2], p[3]] : null, ...(at ? pastOf(id(q.get('id'))) : {}) }; },
  // What cards cost: [[printing, card], …] in, and out come [cents, product] pairs for the cheapest printing and for that exact one.
  'POST /api/prices': async (q, req) => { const j = await readJson(req), id = x => (/^[0-9a-f-]{36}$/.test(x) ? x : ''), at = pricedAt(); return { at, aff: owner.shopLink(), p: at ? prices((Array.isArray(j.cards) ? j.cards : []).slice(0, 1500).map(c => [id(c?.[0]), id(c?.[1])])) : [] }; },
  // What other people's decks with this commander play: how many decks were counted, and in how many of them each card turned up.
  'GET /api/company': async q => (await company(String(q.get('names') || '').slice(0, 200).split('|'))) || { n: 0, cards: {} },
  'GET /api/changers': async () => ({ names: await changers() }),
  'POST /api/rooms': async (q, req) => { const b = await readJson(req, 1000).catch(() => null); if (b?.solo) { const r = createSolo(); return r ? { code: r.code } : { busy: true }; } return { code: createRoom(b?.open).code }; },
  // What somebody sees of a table before they sit down.
  'POST /api/table': async (q, req) => { const b = await readJson(req, 400); return (await peek(b?.code, b?.seat)) || { gone: true }; },
  'GET /api/room': async q => { const r = await getRoom(q.get('code')); if (!r) throw bad('No table has that code.', 404); return { code: r.code, status: r.s.status, seats: r.s.order.length }; },
  // ---- rankings and friends. A player shows who they are with their key, or what signing in gave them, in a header.
  'POST /api/me': async (q, req, res) => {
    const j = await readJson(req, 4000), own = keyOf(req); let key = own || accounts.cleanPass(/(?:^|;\s*)wizard=([A-Z0-9]+)/.exec(req.headers.cookie || '')?.[1]); if (!key) return { me: null, acct: null, ...league.stamp() };
    const id = accounts.whoIs(key); if (!id) { cookie(req, res, ''); return { me: null, acct: null, out: true, ...league.stamp() }; } if (j.had && j.had !== league.stamp().ledger && league.mayRestore()) return { want: true, ...league.stamp() };
    const known = !!league.ranks(id); if (j.name || known) league.touch(id, { name: j.name, face: known && j.now === false ? undefined : j.face }); league.here(id);
    if (accounts.isAccount(id) && !accounts.isDevice(key)) key = accounts.upgrade(id, device(req, j)); // this player before there was an account
    cookie(req, res, key); return { ...(key !== own && { key }), ...mine(id) };
  },
  'GET /api/name': async (q, req) => league.nameFor(String(q.get('n') || ''), idIf(req)),
  'POST /api/name': async (q, req) => { const j = await readJson(req, 1000), id = who(req); league.goBy(id, j.name); return mine(id); },
  'GET /api/player': async (q, req) => league.profile(String(q.get('id') || ''), idIf(req)),
  'GET /api/board': async (q, req) => league.board(q.get('b'), q.get('who'), idIf(req), q.get('by')),
  'GET /api/find': async (q, req) => ({ players: league.find(q.get('q'), who(req)) }),
  'POST /api/friend': async (q, req) => { const j = await readJson(req, 1000), id = who(req); if (!['add', 'yes', 'no', 'drop', 'block', 'unblock'].includes(j.what)) throw bad('Bad request.'); const tie = league.befriend(id, String(j.id || ''), j.what); return { tie, ...mine(id) }; },
  'GET /api/invite': async (q, req) => league.invitation(String(q.get('c') || ''), String(q.get('t') || ''), idIf(req)),
  'POST /api/invite': async (q, req) => { const j = await readJson(req, 1000), id = who(req), r = league.accept(id, String(j.c || ''), String(j.t || '')); return { ...r, ...mine(id) }; },
  'POST /api/call': async (q, req) => { const j = await readJson(req, 1000), id = who(req); if (j.off) { league.uncall(id, String(j.id)); return { ok: true }; } return { on: league.call(id, String(j.id || '')) }; },
  // Takes a player out for good. Someone with an account types their password first, and everything the account kept goes too.
  'POST /api/forget': async (q, req, res) => { const j = await readJson(req, 1000), id = who(req); if (accounts.isAccount(id)) { await accounts.check(id, j.password, ipOf(req)); } await gallery.forget(id); await owner.leave(id); league.forget(id); accounts.drop(id); saves.initSaves(); cookie(req, res, ''); return { ok: true }; },
  // ---- accounts: signing up, signing in, and what an account keeps for you
  'GET /api/account': async (q, req) => { const id = member(req); return { name: league.nameOf(id), ...accounts.account(id, keyOf(req)), ...saves.usedBy(id) }; },
  'POST /api/account': async (q, req, res) => {
    const j = await readJson(req, 4000), ip = ipOf(req), ua = device(req, j), pw = typeof j.password === 'string' ? j.password : '', into = async ({ key, id, ...o }) => { cookie(req, res, key); league.here(id); return { ...o, key, ...mine(id) }; };
    if (j.what === 'new') { const id = idIf(req) || league.idOf(newKey()), f = league.nameFor(j.name, id); if (!f.ok) throw bad(f.next ? `${f.why} “${f.next}” is free.` : f.why, 409); return into({ id, ...await accounts.create(id, { name: f.name, password: pw, claim: () => league.goBy(id, f.name), ua, ip }) }); }
    if (j.what === 'in') return into(await accounts.enter({ name: j.name, password: pw, ua, ip })); if (j.what === 'forgot') return into(await accounts.recover({ name: j.name, code: j.code, password: pw, ua, ip }));
    if (j.what === 'out') { accounts.leave(keyOf(req)); cookie(req, res, ''); return { ok: true }; } const id = member(req);
    if (j.what === 'password') { await accounts.change(id, { old: j.old, password: pw, name: league.nameOf(id), here: keyOf(req), ip }); return { ok: true }; } if (j.what === 'code') return { code: await accounts.newCode(id, { password: pw, ip }) }; if (j.what === 'others') { accounts.others(id, keyOf(req)); return { ok: true }; } throw bad('Bad request.');
  },
  'GET /api/saves': async (q, req) => saves.pull(member(req), Math.max(0, Math.trunc(+q.get('since')) || 0)),
  'POST /api/saves': async (q, req) => { const id = member(req); return saves.push(id, await readJson(req, 9e6)); },
  'GET /api/keep': async (q, req) => league.sealed(who(req)),
  'POST /api/restore': async (q, req) => { who(req); return { back: league.restore((await readJson(req, 12e6)).data) }; },
  'POST /api/upload': async (q, req) => ({ url: await keepPicture(await body(req, 4e6), ipOf(req)) }),
  // ---- the community's pictures, and what only the owner can do
  'GET /api/gallery': async (q, req) => gallery.browse({ kind: q.get('kind'), sort: q.get('sort'), page: +q.get('page') || 1, me: idIf(req) }),
  'POST /api/gallery': async (q, req) => { const j = await readJson(req, 4000), id = who(req); return j.what === 'use' ? gallery.use(j.id, id) : j.what === 'tell' ? gallery.tell(j.id, id, j.why) : j.what === 'back' ? gallery.takeBack(j.id, id) : gallery.share(id, ipOf(req), j); },
  'GET /api/owner': async (q, req) => { boss(req); return office(); },
  'POST /api/report': async (q, req) => { const j = await readJson(req, 6000), r = j.code ? await getRoom(j.code) : null; return reports.add(idIf(req), ipOf(req), j, r?.scene(String(j.seat || '')), BUILD); },
  'POST /api/owner': async (q, req) => { const j = await readJson(req, 4000); if (j.code) { await owner.claim(who(req), j.code); return office(); } boss(req); if (j.fixed) await reports.done(j.fixed); else if (j.id) await gallery.judge(j.id, j.what); else await owner.change(j); return office(); },
  // Carries decks and collection from one of your devices to another. The code is the only key, so it is long and random.
  'POST /api/sync': async (q, req) => { const b = await body(req, 12e6); JSON.parse(b); const code = Array.from(randomBytes(12), x => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[x % 31]).join(''); await writeFile(join(DATA, 'sync', code + '.json'), b); return { code: code.replace(/(.{4})(?=.)/g, '$1-') }; },
  'GET /api/sync': async q => { const c = (q.get('code') || '').toUpperCase().replace(/[^A-Z2-9]/g, ''); if (c.length !== 12) throw bad('That transfer code should have 12 characters.'); const f = join(DATA, 'sync', c + '.json'); try { if (Date.now() - (await stat(f)).mtimeMs > 864e5) throw 0; return JSON.parse(await readFile(f, 'utf8')); } catch { throw bad('That transfer code has expired or doesn’t exist.', 404); } },
};
// What kind of device this is, for the list of places you're signed in. An iPad calls itself a Mac, so the page says when it's one.
const device = (req, j) => (j?.pad ? 'iPad' : String(req.headers['user-agent'] || '').slice(0, 300));
async function handle(req, res) {
  const u = new URL(req.url, 'http://x'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
  if (u.pathname.startsWith('/api/')) {
    const ip = ipOf(req), n = (buckets.get(ip) || 0) + 1; buckets.set(ip, n); if (n > 240) return json(res, 429, { error: 'Too many requests. Wait a minute and try again.' });
    if (u.pathname === '/api/qr') { const t = (u.searchParams.get('text') || '').slice(0, 300); res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'max-age=86400' }); return res.end(await QRCode.toString(t || ' ', { type: 'svg', margin: 1, color: { dark: '#1b120c', light: '#f6ecd4' } })); }
    const h = api[`${req.method} ${u.pathname}`]; if (!h) return json(res, 404, { error: 'Not found' });
    try { return json(res, 200, await h(u.searchParams, req, res)); } catch (e) { if (!e.code && !/[.?’]$/.test(e.message)) console.error(u.pathname, e.message); return json(res, typeof e.code === 'number' ? e.code : 502, { error: /[.?]$/.test(e.message) ? e.message : 'Something went wrong. Check the connection and try again.' }); }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
  let p; try { p = normalize(decodeURIComponent(u.pathname)); } catch { return res.writeHead(400).end(); } if (p.endsWith(sep)) p += 'index.html';
  const base = p.startsWith('/uploads/') ? DATA : p.startsWith('/shared/') ? ROOT : join(ROOT, 'public'), f = join(base, p);
  if (!f.startsWith(base + sep) || p.includes('\0')) return res.writeHead(403).end();
  try {
    const st = await stat(f); if (!st.isFile()) throw 0; const tag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`, ext = extname(f), text = /\.(html|js|mjs|css|json|svg|webmanifest|glb|wasm|bin)$/.test(ext), long = /^\/(vendor|uploads)\//.test(p);
    const head = { 'Content-Type': TYPES[ext] || 'application/octet-stream', ...(ext === '.mp3' && { 'Accept-Ranges': 'bytes' }), ETag: tag, 'Cache-Control': long ? 'public, max-age=604800' : 'no-cache', ...(ext === '.html' && { 'Content-Security-Policy': CSP }) };
    if (req.headers['if-none-match'] === tag) return res.writeHead(304, head).end();
    let c = files.get(f); if (c?.tag !== tag) { const raw = await readFile(f); c = { tag, raw, gz: text && raw.length > 900 ? gzipSync(raw) : null }; if (raw.length < 12e6 && !p.startsWith('/uploads/')) files.set(f, c); }
    // Safari only plays music from a server that can send part of a file.
    const part = /^bytes=(\d*)-(\d*)$/.exec(ext === '.mp3' ? req.headers.range || '' : ''); if (part && (part[1] || part[2])) { const n = c.raw.length, a = part[1] ? +part[1] : Math.max(0, n - part[2]), b = Math.min(n - 1, part[1] && part[2] ? +part[2] : n - 1); if (a > b) return res.writeHead(416, { 'Content-Range': `bytes */${n}` }).end(); res.writeHead(206, { ...head, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${a}-${b}/${n}`, 'Content-Length': b - a + 1 }); return res.end(req.method === 'HEAD' ? undefined : c.raw.subarray(a, b + 1)); }
    const gz = c.gz && /gzip/.test(req.headers['accept-encoding'] || ''); res.writeHead(200, { ...head, Vary: 'Accept-Encoding', ...(gz && { 'Content-Encoding': 'gzip' }), 'Content-Length': (gz ? c.gz : c.raw).length }); res.end(req.method === 'HEAD' ? undefined : gz ? c.gz : c.raw);
  } catch { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); }
}
export const server = http.createServer((q, r) => handle(q, r).catch(e => { console.error(e); if (!r.headersSent) r.writeHead(500); r.end(); }));
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4e6, perMessageDeflate: { threshold: 2048 } });
// ---- finding a match. The deck is looked up and graded here, so what decides the league is the server's own word.
const matcher = new Matcher({ seat: meetAt, free: roomFor }); setInterval(() => matcher.tick(), 1000).unref();
const seek = seeker(matcher, async m => {
  const id = accounts.whoIs(m.key), p = id && league.touch(id, { name: m.name, face: m.face }); if (!p) throw bad('Choose a name first.'); const l = Array.isArray(m.deck?.cards) ? m.deck.cards.slice(0, 200).map(c => ({ q: Math.min(99, Math.max(1, Math.trunc(c.q) || 1)), name: String(c.def?.name || '').slice(0, 200), id: String(c.def?.id || '').slice(0, 60), commander: !!c.commander })) : []; if (!l.length) throw bad('Pick a deck first.');
  const defs = await resolveCards(l).catch(() => { throw bad('The card database didn’t answer. Try again in a moment.'); }), lost = l.filter((_, i) => !defs[i]), cards = l.map((c, i) => ({ q: c.q, commander: c.commander, def: defs[i] })).filter(c => c.def); if (lost.length) throw bad(`“${lost[0].name}” isn’t an official Magic card, so this deck can’t be used in a match.`);
  const no = problems({ cards }).filter(x => !/may not be able/.test(x)); if (no.length) throw bad(`This deck can’t be used in a match yet. ${no[0]}.`); const odd = await unknownCards({ cards }); if (odd.length) throw bad(`The rules engine doesn’t have “${odd[0]}” yet. Swap it to use this deck in a match.`);
  const g = grade(cards), band = bandOf(g.power); return { id, name: p.name, points: league.pointsIn(id, band), band, power: g.power, deck: { name: String(m.deck.name || 'Deck').slice(0, 80), cards, tokens: Array.isArray(m.deck.tokens) ? m.deck.tokens.slice(0, 60) : [] }, want: WANTS[m.want] ? m.want : 'any', near: !!m.near, casual: !!m.casual, blocked: league.blockedBy(id) };
});
wss.on('connection', (ws, req) => (/[?&]look\b/.test(req.url) ? seek(ws) : onSocket(ws))); wss.on('error', () => {});
setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 25000).unref();
server.on('error', e => { console.log(e.code === 'EADDRINUSE' ? `\n  Mana Mob is already running, or something else is using port ${PORT}.\n  Open http://localhost:${PORT}, or close the other window and try again.\n` : e.message); process.exit(1); });
if (/server[\\/](index|online)\.js$/.test(process.argv[1] || '')) guard(server);
server.listen(PORT, () => { if (!process.env.QUIET) { starters().catch(() => {}); setTimeout(() => { officialPower().catch(() => {}); changers(); }, 4000).unref(); setTimeout(keepFresh, 15000).unref(); } if (!process.env.QUIET) console.log(`\n  Mana Mob is running.\n\n  On this computer:        http://localhost:${PORT}\n  Phones on your Wi-Fi:    ${lanUrl()}\n`); });
