// Signing in, looks, the switched-off checkout, and bringing an older database up to date.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { openHouse } from '../server/house.js';
import { serve } from '../server/index.js';
import { STEPS } from '../server/schema.js';
import { STARTER } from '../shared/cards.js';
import { LOOK, LOOKS } from '../shared/looks.js';

const GOOD = 'three brown owls', sound = h => assert.deepEqual(h.ledger.audit(), { ok: true, total: 0, off: [] }), rich = (h, id, n = 50000) => h.ledger.move('gift', id + n, [['mint', -n], ['p:' + id, n]]);
async function open(o, fn) { const dir = mkdtempSync(join(tmpdir(), 'ante-')), s = serve({ data: dir, port: 0, key: 'k', ...o }); await once(s.server, 'listening'); const url = `http://localhost:${s.server.address().port}`; try { await fn(async (path, token, body) => { const r = await fetch(url + '/api/' + path, { method: body ? 'POST' : 'GET', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: body && JSON.stringify(body) }); return { code: r.status, ...Object.fromEntries(Object.entries(await r.json()).map(([k, v]) => k === 'code' ? ['rescue', v] : [k, v])) }; }, s, url); } finally { await s.close(); rmSync(dir, { recursive: true }); } }

test('a guest becomes an account, and signs in on another device', async () => {
  const h = openHouse(':memory:'), { id, token } = h.join('Ana'), code = await h.accounts.save(id, ' Ana.K ', GOOD); assert.match(code, /^([A-Z2-9]{5}-){3}[A-Z2-9]{5}$/); assert.equal(h.home(id).login, 'ana.k');
  const two = await h.accounts.signIn('ANA.K', GOOD); assert.equal(two.id, id); assert.equal(h.who(two.token), id); assert.equal(h.who(token), id); assert.equal(h.home(id).devices, 2);
  await assert.rejects(h.accounts.signIn('ana.k', 'three brown owl'), /don’t match/); await assert.rejects(h.accounts.signIn('nobody', GOOD), /don’t match/); await assert.rejects(h.accounts.signIn(undefined, undefined), /don’t match/); await assert.rejects(h.accounts.save(id, 'other', GOOD), /already/);
  const b = h.join('Bo'); await assert.rejects(h.accounts.save(b.id, 'ana.k', GOOD), /Somebody/); for (const l of ['a', 'a b c', '-ab', 'é'.repeat(5), 'x'.repeat(25), null]) await assert.rejects(h.accounts.save(b.id, l, GOOD), /sign-in name/); for (const p of ['short', '12345678', 'aaaaaaaaaa', 'Password1', 'mybo.name1', null]) await assert.rejects(h.accounts.save(b.id, 'bo.name', p), /password/i);
  const kept = JSON.stringify([h.ledger.db.prepare('SELECT * FROM players').all(), h.ledger.db.prepare('SELECT * FROM sessions').all()]); for (const s of [GOOD, code, token, two.token]) assert.ok(!kept.includes(s), 'nothing secret is stored as it is');
});
test('two people asking for one name at once: one gets it', async () => { const h = openHouse(':memory:'), r = await Promise.allSettled(['Ana', 'Bo', 'Cy'].map(n => h.accounts.save(h.join(n).id, 'same', GOOD))); assert.equal(r.filter(x => x.status === 'fulfilled').length, 1); for (const x of r) if (x.reason) assert.match(x.reason.message, /Somebody/); });
test('a recovery code works once, and signs out whoever else was in', async () => {
  const h = openHouse(':memory:'), { id, token } = h.join('Ana'), code = await h.accounts.save(id, 'ana', GOOD); await assert.rejects(h.accounts.rescue('ana', 'AAAAA-AAAAA-AAAAA-AAAAA', 'four grey cats'), /don’t match/); await assert.rejects(h.accounts.rescue('ana', code, 'short'), /8/); assert.equal(h.who(token), id, 'a failed try changes nothing');
  const r = await h.accounts.rescue('Ana', code.toLowerCase().replaceAll('-', ' '), 'four grey cats'); assert.equal(h.who(token), undefined); assert.equal(h.who(r.token), id); assert.notEqual(r.code, code); await assert.rejects(h.accounts.rescue('ana', code, 'five red foxes'), /don’t match/); await assert.rejects(h.accounts.signIn('ana', GOOD), /match/); assert.ok(await h.accounts.signIn('ana', 'four grey cats'));
});
test('changing the password, and signing out', async () => {
  const h = openHouse(':memory:'), { id, token } = h.join('Ana'); assert.throws(() => h.accounts.signOut(id, h.accounts.who(token).key), /Save/, 'a guest who signed out would lose everything'); await h.accounts.save(id, 'ana', GOOD); const other = await h.accounts.signIn('ana', GOOD), { key } = h.accounts.who(token);
  await assert.rejects(h.accounts.changePass(id, key, 'wrong one', 'four grey cats'), /isn’t your password/); await h.accounts.changePass(id, key, GOOD, 'four grey cats'); assert.equal(h.who(other.token), undefined); assert.equal(h.who(token), id); h.accounts.signOut(id, key); assert.equal(h.who(token), undefined);
});
test('closing an account removes the person and keeps the books straight', async () => {
  const h = openHouse(':memory:'), { id, token } = h.join('Ana'), b = h.join('Bo').id; await h.accounts.save(id, 'ana', GOOD); rich(h, id); h.buyLook(id, 'viper'); const m = h.open(10, id, b); await assert.rejects(h.accounts.close(id, GOOD), /match/); h.settle(m, { put: [3, 3], winner: 0, how: 'power', round: 3 });
  await assert.rejects(h.accounts.close(id, 'nope nope'), /password/); await h.accounts.close(id, GOOD); assert.equal(h.who(token), undefined); assert.equal(h.player(id), undefined); assert.equal(h.ledger.balance('p:' + id), 0); assert.ok(!JSON.stringify(h.ledger.db.prepare('SELECT * FROM players').all()).includes('Ana')); await assert.rejects(h.accounts.signIn('ana', GOOD), /match/); assert.ok(await h.accounts.save(b, 'ana', GOOD), 'the name is free again'); assert.equal(h.books().matches, 1); sound(h);
});
test('looks: paid for once, worn at once, and only what you own', () => {
  const h = openHouse(':memory:'), { id } = h.join('Ana'); assert.deepEqual(h.home(id).wear, { back: 'house', cloth: 'plain' }); assert.throws(() => h.buyLook(id, 'money'), /enough/); assert.throws(() => h.wear(id, 'viper'), /own/); for (const x of ['__proto__', 'nope', 'constructor']) { assert.throws(() => h.buyLook(id, x), /No such/); assert.throws(() => h.wear(id, x), /No such/); }
  h.buyLook(id, 'viper'); assert.equal(h.home(id).chips, 2000 - LOOK.viper.price); assert.equal(h.home(id).wear.back, 'viper'); assert.throws(() => h.buyLook(id, 'viper'), /already/); assert.throws(() => h.buyLook(id, 'house'), /already/); h.wear(id, 'house'); h.wear(id, 'viper'); assert.equal(h.books().earned.looks, LOOK.viper.price); assert.equal(h.books().days[0].looks, LOOK.viper.price); sound(h);
  assert.equal(new Set(LOOKS.map(l => l.id)).size, LOOKS.length);
});
test('payments are off unless switched on, and can only be switched to a test', async () => {
  assert.throws(() => openHouse(':memory:', { payments: 'live' }), /No payment company/);
  await open({}, async call => { const { token } = await call('join', null, { name: 'Ana', adult: true }); await call('account/save', token, { login: 'ana', pass: GOOD }); assert.equal((await call('rules')).bundles, null); assert.equal((await call('order', token, { bundle: 'stack' })).code, 404); assert.equal((await call('order/pretend', token, { order: 'x' })).code, 404); });
});
test('the test checkout: accounts only, credited once, and never counted as income', async () => {
  await open({ payments: 'test' }, async (call, s) => {
    const { token, me } = await call('join', null, { name: 'Ana', adult: true }), b = await call('join', null, { name: 'Bo', adult: true }); assert.equal((await call('rules')).bundles.length, 3); assert.equal((await call('order', token, { bundle: 'stack' })).code, 403); await call('account/save', token, { login: 'ana', pass: GOOD });
    const o = await call('order', token, { bundle: 'stack' }); assert.equal((await call('me', token)).me.chips, 2000); assert.equal((await call('order/pretend', b.token, { order: o.order })).code, 404); for (let i = 0; i < 3; i++) await call('order/pretend', token, { order: o.order }); assert.equal((await call('me', token)).me.chips, 5000);
    const x = s.house.orders.start(me.id, 'pocket'); assert.throws(() => s.house.orders.paid(x.order, 'test:' + o.order), /UNIQUE/, 'one payment can’t pay for two orders'); assert.equal((await call('me', token)).me.chips, 5000); assert.deepEqual(JSON.parse(JSON.stringify(s.house.books().sales)), { test: { n: 1, cents: 499 }, live: { n: 0, cents: 0 } });
    assert.equal((await call('order', token, { bundle: 'nope' })).code, 400); await call('away', token, { days: 7 }); assert.equal((await call('order', token, { bundle: 'pocket' })).code, 403); sound(s.house);
  });
});
test('guessing is slow, and a signed-out device is cut off at once', async () => {
  await open({}, async (call, s, url) => {
    const { token } = await call('join', null, { name: 'Ana', adult: true }); await call('account/save', token, { login: 'ana', pass: GOOD }); const two = await call('account/in', null, { login: 'ana', pass: GOOD }), ws = new WebSocket(url.replace('http', 'ws') + '/ws'); await once(ws, 'open'); ws.send(JSON.stringify({ t: 'enter', token })); await once(ws, 'message');
    const gone = once(ws, 'close'); await call('account/out-others', two.token, {}); await gone; assert.equal((await call('me', token)).code, 401); const again = new WebSocket(url.replace('http', 'ws') + '/ws'); await once(again, 'open'); again.send(JSON.stringify({ t: 'enter', token })); assert.equal((await once(again, 'close'))[0], 4001);
    const codes = await Promise.all(Array.from({ length: 12 }, () => call('account/in', null, { login: 'ana', pass: 'wrong wrong' }))); assert.ok(codes.some(c => c.code === 429)); assert.ok(codes.every(c => c.code === 403 || c.code === 429));
  });
});
test('a database from the first version opens with everybody still in it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ante-')), f = join(dir, 'a.db'), db = new DatabaseSync(f), key = '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918'; STEPS[0](db); // the SHA-256 of "admin"
  db.prepare("INSERT INTO players (id, name, token, at, deck, packs) VALUES ('a1', 'Ana', ?, 5, ?, 2)").run(key, JSON.stringify(STARTER)); db.exec("INSERT INTO owned VALUES ('a1', 'deep', 1); INSERT INTO offers VALUES ('o', 'a1', 'brute', 9, 5)"); db.close();
  for (let i = 0; i < 2; i++) { const h = openHouse(f); assert.equal(h.who('admin'), 'a1'); const me = h.home('a1'); assert.deepEqual([me.name, me.packs, me.login, me.owned.deep, me.wear.back], ['Ana', 2, null, 1, 'house']); assert.equal(h.market('a1').length, 1); assert.throws(() => h.ledger.db.exec("INSERT INTO owned VALUES ('ghost', 'deep', 1)"), /FOREIGN KEY/); h.ledger.close(); }
  rmSync(dir, { recursive: true });
});
