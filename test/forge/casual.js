// Two strangers find a casual game in real browsers, play it under the full rules, and nobody's rank moves.
// It needs Playwright and the rules engine (./rules, or RULES_HOME). Pictures go to $SHOT when that's set.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { newKey } from '../../shared/ranks.js';
import { mishaps } from '../../server/mishap.js';
const HOME = process.env.RULES_HOME || join(import.meta.dirname, '../../rules'), z = ms => new Promise(r => setTimeout(r, ms)), SIZE = { mac: [1366, 768], phone: [390, 844] }, PORT = 21000 + Math.floor(Math.random() * 20000), url = `http://127.0.0.1:${PORT}`;
const pw = (() => { for (const at of [import.meta.url, '/']) try { return createRequire(at)('playwright'); } catch { /* not here */ } return null; })(), skip = !pw ? 'Playwright isn’t installed' : !existsSync(join(HOME, 'engine.jar')) && 'the rules engine isn’t here'; let S, dir, chrome;
before(async () => {
  if (skip) return; dir = mkdtempSync(join(tmpdir(), 'wh-casual-')); Object.assign(process.env, { PORT: String(PORT), DATA_DIR: dir, QUIET: '1', RULES_HOME: HOME }); const { server } = await import('../../server/index.js'); S = { server, L: await import('../../server/league.js'), R: await import('../../server/rooms.js') }; if (!server.listening) await new Promise(r => server.once('listening', r));
  chrome = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
});
after(async () => { if (skip) return; if (mishaps.length) { console.error('MISHAPS', mishaps); process.exitCode = 1; } await chrome?.close(); S.server.close(); S.server.closeAllConnections?.(); rmSync(dir, { recursive: true, force: true }); setTimeout(() => process.exit(), 1500); });
async function page(kind, name, key = newKey()) {
  const touch = kind !== 'mac', [width, height] = SIZE[kind], c = await chrome.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' }), p = await c.newPage(), bad = []; p.on('pageerror', e => bad.push(e.message)); p.setDefaultTimeout(20000);
  await p.addInitScript(o => { if (!localStorage.getItem('warhearth')) localStorage.setItem('warhearth', JSON.stringify(o)); }, { name, key: key || undefined, quality: 'low', toyed: true, look: 3, learn: { done: true }, handDice: false, tips: ['fling', 'play', 'hold', 'seats', 'views', 'log', 'tidy'] }); await p.goto(url); await p.waitForFunction(() => globalThis.warhearth && document.querySelector('.plate.p2'));
  return { p, bad, id: key && S.L.idOf(key), shot: n => process.env.SHOT && p.screenshot({ path: join(process.env.SHOT, `casual-${kind}-${n}.png`) }), text: sel => p.evaluate(s => [...document.querySelectorAll(s)].at(-1)?.textContent || '', sel) };
}
test('two strangers meet for a casual game, and their ranks stay the same', { skip, timeout: 110000 }, async () => {
  const [a, b] = await Promise.all([page('phone', 'Umbra'), page('mac', 'Wren')]), both = f => Promise.all([a, b].map(f));
  await both(async o => { await o.p.click('.plate.p2'); await o.p.click('.way[data-way=casual]'); await o.p.click('.match .mgo .btn'); }); await both(o => o.p.waitForSelector('.mfound .btn.go', { timeout: 40000 })); await a.shot('found'); await b.shot('found');
  assert.match(await a.text('.mfound'), /casual, your rank stays the same/); assert.doesNotMatch(await a.text('.mfound'), /league/); await both(o => o.p.click('.mfound .btn.go')); await both(o => o.p.waitForFunction(() => /Casual game/.test(document.querySelector('.meet')?.textContent) || warhearth.net?.view?.status === 'playing')); await a.shot('meet');
  await both(o => o.p.waitForFunction(() => warhearth.net?.view?.status === 'playing' && warhearth.net.view.rules, null, { timeout: 40000 })); const room = await S.R.getRoom(await a.p.evaluate(() => warhearth.net.code)); assert.equal(room.s.match.casual, true);
  await both(o => o.p.waitForFunction(() => warhearth.game?.ready, null, { timeout: 30000 })); await z(2500); await b.p.evaluate(() => warhearth.game.menu()); await b.p.click('.slab.bad'); await z(400); assert.match(await b.text('.sheet.ask'), /Nobody’s rank changes/); Object.defineProperty(room.rules, 'turnN', { get: () => 9, set() {} }); /* as if it had been going for a while: giving up at once doesn’t count */ await b.p.click('.sheet.ask .btn.bad, .sheet.ask .bad');
  await a.p.waitForFunction(() => warhearth.net.view.result, null, { timeout: 25000 }); assert.deepEqual(await a.p.evaluate(() => { const v = warhearth.net.view, r = v.result, x = r.players?.[v.me]; return [r.fun, r.why, x?.won, x?.n, x?.d]; }), ['casual', undefined, true, 1, undefined]); await a.p.waitForFunction(() => /rank stays the same/.test(document.querySelector('.over')?.textContent || ''), null, { timeout: 25000 }); await z(1200); await a.shot('end'); assert.doesNotMatch(await a.text('.over'), /null|undefined|NaN/);
  for (const o of [a, b]) { const { me } = S.L.home(o.id); assert.deepEqual([me.real?.n || 0, me.real?.p || 0, Object.values(me.lg || {}).filter(x => x?.n).length, me.fun?.n], [0, 0, 0, 1], JSON.stringify(me).slice(0, 300)); assert.deepEqual(o.bad, []); }
});
test('somebody new can play the computer without a name, and is told what a name is for', { skip, timeout: 80000 }, async () => {
  const o = await page('phone', '', null), { p } = o; await p.click('.plate.p1'); await p.waitForSelector('.sheet.name'); await z(300); await o.shot('nameless'); assert.match(await o.text('.sheet.name'), /Your games count, and win prizes, once you have a name/); await p.click('.sheet.name .btn.quiet'); await p.waitForFunction(() => warhearth.net?.view?.order.length === 4); assert.equal(await p.evaluate(() => { const v = warhearth.net.view; return v.players[v.me].uid || null; }), null, 'nobody’s name was taken for it');
  await p.click('.startb .btn.go'); await p.waitForFunction(() => warhearth.net?.view?.status === 'playing', null, { timeout: 40000 }); await z(1000); assert.deepEqual(o.bad, []);
});
