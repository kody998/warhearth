// Red Ante's server: pages, a small JSON API, and a socket for matches. Play chips only. See README.md before adding any way to pay in or cash out.
import http from 'node:http';
import { mkdirSync, realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { MARKET_FEE, openHouse, TABLE_FEE, TABLES } from './house.js';
import { BUNDLES } from './orders.js';
import { openPit } from './pit.js';
import { MOST } from '../shared/engine.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const font = n => join(dirname(createRequire(import.meta.url).resolve(`@fontsource/${n}/package.json`)), 'files');
const bad = (why, code = 400) => Object.assign(new Error(why), { code }), digest = s => createHash('sha256').update(String(s)).digest();

export function serve({ data = process.env.ANTE_DATA || join(ROOT, 'data'), port = Number(process.env.PORT) || 3100, key = process.env.HOUSE_KEY || randomBytes(9).toString('base64url'), payments = process.env.PAYMENTS || 'off', pit: opt } = {}) {
  mkdirSync(data, { recursive: true });
  const house = openHouse(join(data, 'ante.db'), { payments }), { accounts, orders } = house, lines = new Map(), hits = new Map(), guesses = new Map(), FONTS = { bevan: font('bevan'), 'barlow-semi-condensed': font('barlow-semi-condensed') };
  const send = (id, m) => { const s = JSON.stringify(m); for (const w of lines.get(id) || []) if (w.readyState === 1) w.send(s); }, pit = openPit(house, send, opt);
  const sweep = setInterval(() => hits.clear(), 60000), forget = setInterval(() => guesses.clear(), 9e5); sweep.unref(); forget.unref();
  const ip = req => (process.env.TRUST_PROXY && req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket.remoteAddress, busy = (k, max) => { const n = (hits.get(k) || 0) + 1; hits.set(k, n); if (n > max) throw bad('Too many tries. Wait a minute.', 429); };
  const mine = req => { const w = accounts.who(/^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1]); if (!w) throw bad('Please sign in again.', 401); return w; }, me = req => mine(req).id;
  // Passwords cost real work to check, and guessing has to be slow: ten a minute from one place, twenty in fifteen minutes at one account.
  const guard = (req, who) => { busy('pass' + ip(req), 10); const k = String(who).trim().toLowerCase().slice(0, 40), n = (guesses.get(k) || 0) + 1; guesses.set(k, n); if (n > 20) throw bad('Too many tries at that account. Wait 15 minutes.', 429); return () => guesses.delete(k); };
  // Close the live connections of any device that has just been signed out.
  const cut = id => { for (const w of lines.get(id) || []) if (!accounts.alive(w.key)) w.terminate(); };
  const body = req => new Promise((ok, no) => { let s = ''; req.setEncoding('utf8'); req.on('data', d => { s += d; if (s.length > 5000) { no(bad('Too long.', 413)); req.destroy(); } }); req.on('end', () => { try { const j = JSON.parse(s || '{}'); ok(j && typeof j === 'object' ? j : {}); } catch { no(bad('Bad request.')); } }); req.on('error', no); });
  const home = (id, more) => ({ ...more, me: house.home(id) });

  const api = {
    'GET /api/health': () => ({ ok: true }),
    'GET /api/rules': () => ({ tables: TABLES, hold: MOST, fee: TABLE_FEE, marketFee: MARKET_FEE, bundles: orders.mode === 'off' ? null : BUNDLES }),
    'POST /api/join': async req => { busy('join' + ip(req), 10); const j = await body(req); if (j.adult !== true) throw bad('You need to be 21 or older to play.', 403); const { id, token } = house.join(j.name); return home(id, { token }); },
    'POST /api/account/save': async req => { const id = me(req), j = await body(req); busy('pass' + ip(req), 10); const code = await accounts.save(id, j.login, j.pass); return home(id, { code }); },
    'POST /api/account/in': async req => { const j = await body(req), ok = guard(req, j.login), { id, token } = await accounts.signIn(j.login, j.pass); ok(); return home(id, { token }); },
    'POST /api/account/rescue': async req => { const j = await body(req), ok = guard(req, j.login), { id, token, code } = await accounts.rescue(j.login, j.code, j.pass); ok(); cut(id); return home(id, { token, code }); },
    'POST /api/account/pass': async req => { const { id, key } = mine(req), j = await body(req), ok = guard(req, id); await accounts.changePass(id, key, j.old, j.pass); ok(); cut(id); return home(id); },
    'POST /api/account/code': async req => { const id = me(req), ok = guard(req, id), code = await accounts.freshCode(id, (await body(req)).pass); ok(); return home(id, { code }); },
    'POST /api/account/name': async req => { const id = me(req); house.rename(id, (await body(req)).name); return home(id); },
    'POST /api/account/out': req => { const { id, key } = mine(req); accounts.signOut(id, key); cut(id); return { ok: true }; },
    'POST /api/account/out-others': req => { const { id, key } = mine(req); accounts.signOutOthers(id, key); cut(id); return home(id); },
    'POST /api/account/close': async req => { const id = me(req), ok = guard(req, id); if (pit.playing(id)) throw bad('Finish your match first.', 409); await accounts.close(id, (await body(req)).pass); ok(); pit.leave(id); cut(id); return { ok: true }; },
    'POST /api/look/buy': async req => { const id = me(req); house.buyLook(id, String((await body(req)).item)); return home(id); },
    'POST /api/look/wear': async req => { const id = me(req); house.wear(id, String((await body(req)).item)); return home(id); },
    'POST /api/order': async req => { const id = me(req); return orders.start(id, (await body(req)).bundle); },
    'POST /api/order/pretend': async req => { const id = me(req); orders.pretend(id, (await body(req)).order); return home(id); },
    'GET /api/me': req => { const id = me(req); return home(id, { playing: pit.playing(id) }); },
    'POST /api/deck': async req => { const id = me(req); house.saveDeck(id, (await body(req)).deck); return home(id); },
    'POST /api/top-up': req => { const id = me(req); house.topUp(id); return home(id); },
    'POST /api/pack/buy': req => { const id = me(req); house.buyPack(id); return home(id); },
    'POST /api/pack/open': req => { const id = me(req), cards = house.openPack(id); return home(id, { cards }); },
    'GET /api/market': req => ({ offers: house.market(me(req)) }),
    'POST /api/market/offer': async req => { const id = me(req), j = await body(req); house.offer(id, String(j.card), j.price); return home(id, { offers: house.market(id) }); },
    'POST /api/market/take': async req => { const id = me(req), j = await body(req), got = house.take(id, j.id, j.price); return home(id, { ...got, offers: house.market(id) }); },
    'POST /api/limit': async req => { const id = me(req); house.setCap(id, (await body(req)).cap ?? null); return home(id); },
    'POST /api/away': async req => { const id = me(req); house.stepAway(id, (await body(req)).days); pit.leave(id); return home(id); },
    'GET /api/house': req => { busy('house' + ip(req), 20); if (!timingSafeEqual(digest(req.headers['x-house-key'] || ''), digest(key))) throw bad('That isn’t the house key.', 403); return { ...house.books(), now: pit.count() }; },
  };
  async function page(path, res) {
    const f = path === '/' ? join(ROOT, 'public/index.html') : path === '/house' ? join(ROOT, 'public/house.html') : /^\/shared\/\w+\.js$/.test(path) ? join(ROOT, path) : /^\/fonts\/([a-z-]+)\/([\w-]+\.woff2)$/.test(path) && Object.hasOwn(FONTS, RegExp.$1) ? join(FONTS[RegExp.$1], RegExp.$2) : join(ROOT, 'public', path);
    const real = (() => { try { return realpathSync(f); } catch { return ''; } })(); if (![join(ROOT, 'public'), join(ROOT, 'shared'), ...Object.values(FONTS)].some(d => real.startsWith(realpathSync(d) + sep))) throw bad('Not found', 404);
    res.writeHead(200, { 'Content-Type': TYPES[extname(real)] || 'application/octet-stream', 'Cache-Control': extname(real) === '.woff2' ? 'public, max-age=604800' : 'no-cache', 'Content-Security-Policy': CSP }); res.end(await readFile(real));
  }
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
    const json = (code, b) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(b)); };
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (!path.startsWith('/api/')) { if (req.method !== 'GET') throw bad('Not found', 404); return await page(path, res); }
      busy(ip(req), 300); const h = api[`${req.method} ${path}`]; if (!h) throw bad('Not found', 404); json(200, await h(req));
    } catch (e) { const known = e.rule || typeof e.code === 'number'; if (!known) console.error(req.url, e); if (!res.headersSent) json(e.rule ? 400 : known ? e.code : 500, { error: known ? e.message : 'Something went wrong. Try again.' }); }
  });

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
  wss.on('connection', (ws, req) => {
    let id = null, n = 0; const slow = setInterval(() => { n = 0; if (!ws.live) return ws.terminate(); ws.live = false; ws.ping(); }, 20000); ws.live = true; ws.on('pong', () => { ws.live = true; }); ws.on('error', () => {});
    const enter = setTimeout(() => { if (!id) ws.close(); }, 10000);
    ws.on('close', () => { clearInterval(slow); clearTimeout(enter); const set = lines.get(id); set?.delete(ws); if (set && !set.size) { lines.delete(id); pit.leave(id); } });
    ws.on('message', async raw => {
      if (++n > 100) return ws.close();
      try {
        const m = JSON.parse(raw); if (m?.t === 'enter' && !id) { const w = accounts.who(m.token); if (!w) return ws.close(4001); id = w.id; ws.key = w.key; if (!lines.has(id)) lines.set(id, new Set()); lines.get(id).add(ws); if (!pit.look(id)) ws.send('{"t":"lobby"}'); return; }
        if (!id) return ws.close();
        if (m?.t === 'sit') ws.send(JSON.stringify(await pit.sit(id, m))); else if (m?.t === 'ready') await pit.ready(id, m.seed); else if (m?.t === 'leave') { pit.leave(id); ws.send('{"t":"lobby"}'); } else if (m?.t === 'act') pit.act(id, m.a);
      } catch (e) { const known = e.rule || typeof e.code === 'number'; if (!known) console.error('socket', e); if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'no', why: known ? e.message : 'Something went wrong. Try again.' })); }
    });
  });
  server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is taken. Set PORT to another number.` : e.message); process.exitCode = 1; });
  server.listen(port);
  return { server, house, pit, key, close: () => new Promise(ok => { pit.stop(); clearInterval(sweep); clearInterval(forget); for (const w of wss.clients) w.terminate(); wss.close(); server.close(() => { house.ledger.close(); ok(); }); server.closeAllConnections(); }) };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = serve(); const lan = Object.values(networkInterfaces()).flat().find(a => a.family === 'IPv4' && !a.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))?.address;
  s.server.on('listening', () => console.log(`\n  Red Ante is running on play chips.${process.env.PAYMENTS === 'test' ? '\n  Chips are on sale with a PRETEND checkout. No money moves.' : ''}\n\n  Play:       http://localhost:${s.server.address().port}${lan ? `\n  On Wi-Fi:   http://${lan}:${s.server.address().port}` : ''}\n  The books:  http://localhost:${s.server.address().port}/house   key: ${process.env.HOUSE_KEY ? '(your HOUSE_KEY)' : s.key}\n`));
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => s.close().then(() => process.exit(0)));
}
