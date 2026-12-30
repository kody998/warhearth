// Two devices with one account. Each is a program of its own with its own storage, talking to a real server.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, cp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
const PORT = 20000 + Math.floor(Math.random() * 20000), base = `http://localhost:${PORT}`; let dir, server, JS; const all = [];
const CODE = `const { parentPort, workerData: w } = require('node:worker_threads'); const real = globalThis.fetch; globalThis.fetch = (u, o) => globalThis.down ? Promise.reject(new Error('off')) : real(u[0] === '/' ? w.base + u : u, o);
(async () => { const [store, pics, lg, cloud] = await Promise.all(['store', 'pics', 'league', 'cloud'].map(m => import(w.js + m + '.js'))); const P = store.prefs, L = lg.L, PIC = 'data:image/jpeg;base64,' + 'QUJD'.repeat(200);
  const deck = (id, name, q = 1) => ({ id, name, cards: [{ q, def: { id: 'c1', name: 'Sol Ring' } }], tokens: [] }), names = async () => (await store.decks()).map(d => d.name).sort(), into = async r => { store.savePrefs({ key: r.key, name: r.me.name }); lg.take(r); return cloud.sync(); }; const F = Object.getPrototypeOf(async () => {}).constructor;
  parentPort.on('message', async ({ n, code, a }) => { try { parentPort.postMessage({ n, r: await new F('store', 'pics', 'lg', 'cloud', 'P', 'L', 'deck', 'names', 'into', 'PIC', 'a', code)(store, pics, lg, cloud, P, L, deck, names, into, PIC, a) }); } catch (e) { parentPort.postMessage({ n, e: e.stack }); } }); parentPort.postMessage({ n: 0 }); })();`;
async function device() { const w = new Worker(CODE, { eval: true, workerData: { base, js: JS } }); all.push(w); let n = 0; const wait = new Map(); await new Promise(r => { wait.set(0, { ok: r }); w.on('message', m => { const p = wait.get(m.n); wait.delete(m.n); m.e ? p.no(new Error(m.e)) : p.ok(m.r); }); }); return (code, a) => new Promise((ok, no) => { wait.set(++n, { ok, no }); w.postMessage({ n, code, a }); }); }
before(async () => { dir = await mkdtemp(join(tmpdir(), 'wh-')); const page = join(dir, 'page'), from = p => new URL('../' + p, import.meta.url); await cp(from('public/js'), join(page, 'js'), { recursive: true }); await cp(from('shared'), join(page, 'shared'), { recursive: true }); await writeFile(join(page, 'package.json'), '{"type":"module"}'); JS = pathToFileURL(join(page, 'js')).href + '/'; // laid out the way a browser sees it
  Object.assign(process.env, { PORT: String(PORT), DATA_DIR: dir, QUIET: '1', RULES_HOME: join(dir, 'none') }); ({ server } = await import('../server/index.js')); await new Promise(r => (server.listening ? r() : server.once('listening', r))); });
after(async () => { await Promise.all(all.map(w => w.terminate())); server.close(); server.closeAllConnections?.(); await rm(dir, { recursive: true, force: true }); setTimeout(() => process.exit(), 50).unref(); });
const SYNC = 'await lg.hello(); return cloud.sync()', NAMES = 'return names()', PW = 'purple goblin teapot';
let a, b;
test('decks, cards, looks, pictures and dice made as a guest go into the account, and come out on another device', async () => {
  a = await device(); b = await device(); await a(`P.name = 'Ana'; P.face = 'wiz:red'; await lg.hello(); await store.saveDeck(deck('aa', 'Elves')); await store.saveDeck(deck('bb', 'Goblins')); await store.own({ id: 'x', oid: '1abc', name: 'Sol Ring' }, 3); await store.set('custom', [{ id: 'cu-1', name: 'Mine' }]); const id = await pics.keep('mat', PIC); store.savePrefs({ mat: id, sleeve: 'gang', looks: { 'of-1': { mat: id } }, handDice: true }); return into(await lg.send('account', { what: 'new', name: 'Ana', password: a }))`, PW);
  await b(`return into(await lg.send('account', { what: 'in', name: 'ana', password: a }))`, PW); assert.deepEqual(await b(NAMES), ['Elves', 'Goblins']);
  assert.deepEqual(await b(`return [P.sleeve, P.handDice, P.name, P.face, P.mat.startsWith('my-'), pics.picture(P.mat) === PIC, P.looks['of-1'].mat === P.mat, (await store.collection())['1abc'].q, (await store.customCards())[0].name, P.acct === L.me.id]`), ['gang', true, 'Ana', 'wiz:red', true, true, true, 3, 'Mine', true]);
  assert.equal(await b(`let n = 0; const f = fetch; globalThis.fetch = (u, o) => { if (/saves/.test(u) && o.body) n++; return f(u, o); }; await cloud.sync(); globalThis.fetch = f; return n`), 0, 'nothing goes back up that just came down');
});
test('a change on either device reaches the other, and so does throwing something out', async () => {
  await b(`const d = (await store.decks()).find(d => d.id === 'aa'); d.name = 'Elves and wolves'; await store.saveDeck(d); await store.deleteDeck('bb'); await store.own({ id: 'x', oid: '1abc', name: 'Sol Ring' }, -3); await pics.drop('mat', P.mat); ${SYNC}`); await a(SYNC); assert.deepEqual(await a(NAMES), ['Elves and wolves']); assert.deepEqual(await a('return [Object.keys(await store.collection()).length, pics.mine("mat").length, P.mat, P.gone?.length || 0]'), [0, 0, 'gang', 0]); assert.equal(await b('return P.gone.length'), 0);
  await a(`store.savePrefs({ face: 'wiz:gold' }); ${SYNC}`); await b(SYNC); assert.equal(await b('return P.face'), 'wiz:gold'); await b('await lg.hello()'); assert.equal(await a('await lg.hello(); return L.me.face'), 'wiz:gold', 'saying hello from the other device doesn’t change it back');
  await b('await lg.goBy("Ana Two")'); assert.equal(await a('await lg.hello(); return P.name'), 'Ana Two'); assert.equal(await b('await lg.hello(); return P.name'), 'Ana Two');
});
test('the same deck changed on two devices at once: the newer one stays, and the other is kept beside it', async () => {
  const edit = (q, wait) => `await new Promise(r => setTimeout(r, ${wait})); const d = structuredClone((await store.decks()).find(d => d.id === 'aa')); d.cards[0].q = ${q}; await store.saveDeck(d)`; await a(edit(5, 0)); await b(edit(7, 15)); await a(SYNC); await b(SYNC); await a(SYNC); const see = 'return (await store.decks()).map(d => [d.id === "aa", d.name, d.cards[0].q]).sort((x, y) => x[2] - y[2])', want = [[false, 'Elves and wolves (other version)', 5], [true, 'Elves and wolves', 7]]; assert.deepEqual(await a(see), want); assert.deepEqual(await b(see), want);
  await a('for (const d of await store.decks()) if (d.id !== "aa") await store.deleteDeck(d.id)'); await b(`const d = (await store.decks()).find(d => d.id !== 'aa'); d.name = 'Still wanted'; await store.saveDeck(d); ${SYNC}`); await a(SYNC); await b(SYNC); assert.deepEqual(await a(NAMES), ['Elves and wolves', 'Still wanted'], 'a deck somebody was still working on isn’t lost'); assert.deepEqual(await b(NAMES), await a(NAMES));
});
test('a device that lost what it had gets it back, and never empties the account', async () => {
  await a(`await store.set('decks', []); ${SYNC}`); assert.deepEqual(await a(NAMES), ['Elves and wolves', 'Still wanted']); await b(SYNC); assert.equal((await b(NAMES)).length, 2);
});
test('without a connection nothing is lost, and it all goes up later', async () => {
  await a('globalThis.down = true; await store.saveDeck(deck("cc", "Made on a train"))'); assert.equal(await a('return cloud.sync()'), false); assert.equal(await a('return cloud.pending()'), true); assert.equal(await a('return cloud.S.state'), 'off'); await a(`globalThis.down = false; ${SYNC}`); assert.equal(await a('return cloud.pending()'), false); await b(SYNC); assert.ok((await b(NAMES)).includes('Made on a train'));
});
test('two hundred things in several lots, with both devices saving at the same time', async () => {
  const fill = p => `for (let i = 0; i < 60; i++) await store.saveDeck({ ...deck('${p}' + i, '${p} ' + i), note: 'x'.repeat(40000) }); ${SYNC}`; await Promise.all([a(fill('left')), b(fill('right'))]); await a(SYNC); await b(SYNC); await a(SYNC); const x = await a(NAMES), y = await b(NAMES); assert.equal(x.length, 123); assert.deepEqual(x, y);
});
test('signed out from elsewhere, a device keeps what it has and says so', async () => {
  await a(`await lg.send('account', { what: 'others' })`); assert.deepEqual(await b('let why; lg.on((_, w) => { why = w || why; }); await lg.hello(); return [why, P.key || null, P.acct || null, P.name, P.was === a, (await store.decks()).length]', await a('return L.me.id')), ['out', null, null, '', true, 123]); await b('await store.saveDeck(deck("dd", "Made while signed out"))');
  await b(`return into(await lg.send('account', { what: 'in', name: 'Ana Two', password: a }))`, PW); await a(SYNC); assert.ok((await a(NAMES)).includes('Made while signed out')); assert.equal((await b(NAMES)).length, 124);
});
test('signing in sets aside what a guest had, and signing out puts it back', async () => {
  const c = await device(); await c(`P.name = 'Gil'; await lg.hello(); await store.saveDeck(deck('gg', 'Guest deck')); globalThis.k = P.key; await store.setAside(); await store.empty(); return into(await lg.send('account', { what: 'in', name: 'Ana Two', password: a }))`, PW); assert.equal((await c(NAMES)).length, 124); assert.equal(await c('return cloud.pending()'), false); await c('await store.putBack()'); assert.deepEqual(await c('return [await names(), P.name, P.key === k, P.acct || null]'), [['Guest deck'], 'Gil', true, null]); await a(SYNC); assert.equal((await a(NAMES)).length, 124);
});
test('when somebody else has the name, a guest hears about it and goes by the free one', async () => {
  const c = await device(); assert.deepEqual(await c(`let why; lg.on((_, w) => { why = w || why; }); P.name = 'ANA TWO'; await lg.hello(); return [P.name, why, L.was]`), ['ANA TWO 2', 'renamed', 'ANA TWO']); await assert.rejects(c('await lg.goBy("Ana-Two")'), /already goes by/); assert.equal(await c('let why; lg.on((_, w) => { why = w; }); await lg.goBy("Bela"); return P.name + why'), 'Belaname');
});
