import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, readdir, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import * as g from '../server/gallery.js';
import { initUploads, keepPicture, sweep } from '../server/uploads.js';
const CODE = 'AAAA-BBBB-CCCC-DDDD-EEEE', { createHash } = await import('node:crypto'); process.env.OWNER_CODE_HASH = createHash('sha256').update('owner:' + CODE.replace(/-/g, '')).digest('hex'); const owner = await import('../server/owner.js');
// The start of a PNG is all that's looked at: what it is and how big.
let n = 0; const png = (w, h) => { const b = Buffer.alloc(80); b.write('\x89PNG\r\n\x1a\n', 0, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); b.writeUInt32BE(++n, 60); return b; };
const id = k => String(k).padStart(20, '0'), A = id(1), B = id(2), names = { [A]: 'Umbra', [B]: 'Vesper', [id(3)]: 'Three', [id(4)]: 'Four', [id(5)]: 'Five' }; let dir, open = false;
test.before(async () => { dir = await mkdtemp(join(tmpdir(), 'wh-')); await mkdir(join(dir, 'uploads')); await initUploads(join(dir, 'uploads')); await g.initGallery(dir, { nameOf: i => names[i] || null, showNow: () => open }); await owner.initOwner(dir); }); test.after(() => rm(dir, { recursive: true, force: true }));
const up = (w, h, who = 'x') => keepPicture(png(w, h), who), mat = async (by, name = 'Mat', ip = by) => g.share(by, ip, { kind: 'mat', name, url: await up(1600, 933, ip), small: await up(480, 280, ip) }), list = (me, o) => g.browse({ kind: 'mat', me, ...o }).items.map(i => i.name);

test('a shared picture is only its owner’s to see until it’s approved', async () => {
  const i = await mat(A, '  Moonlit <b>Hunt\n'); assert.equal(i.name, 'Moonlit b Hunt'); assert.equal(i.ok, 0); assert.deepEqual(list(B), []); assert.deepEqual(list(A), []); assert.deepEqual(list(A, { sort: 'mine' }), ['Moonlit b Hunt']); assert.equal(g.waiting(), 1); assert.equal(g.desk().waiting[0].who, A);
  await g.judge(i.id, 'yes'); assert.deepEqual(list(B), ['Moonlit b Hunt']); assert.equal(g.waiting(), 0); const seen = g.browse({ kind: 'mat', me: B }).items[0]; assert.equal(seen.by, 'Umbra'); for (const k of ['who', 'told', 'used', 'ok', 'mine']) assert.ok(!(k in seen), k + ' stays private');
  assert.deepEqual([await g.use(i.id, B), await g.use(i.id, B), await g.use(i.id, A)], [{ uses: 1 }, { uses: 1 }, { uses: 1 }]);
});
test('only the right kind of picture can be shared, and only once', async () => {
  const url = await up(1600, 933), small = await up(480, 280), say = o => g.share(A, 'a', { kind: 'mat', name: 'X', url, small, ...o }); await assert.rejects(say({ name: '  ' }), /name first/); await assert.rejects(say({ kind: 'face' }), /playmat or a card back/); await assert.rejects(say({ url: '/uploads/../league.json' }), /Send the picture/); await assert.rejects(say({ url: '/uploads/00000000000000000000000000000000.jpg' }), /Send the picture/);
  await assert.rejects(say({ kind: 'sleeve' }), /shape of a card back/); await assert.rejects(say({ small: url }), /shape/); await assert.rejects(g.share(id(9), 'q', { kind: 'mat', name: 'X', url, small }), /Choose a name/); await say({}); await assert.rejects(say({}), /already shared that/); await assert.rejects(g.share(B, 'b', { kind: 'mat', name: 'X', url, small }), /Somebody has already/);
});
test('three reports take a picture down until the owner has looked', async () => {
  const i = await mat(A, 'Doubtful'); await g.judge(i.id, 'yes'); await g.tell(i.id, B, 'rude'); assert.ok(!list(B).includes('Doubtful'), 'whoever reports it doesn’t see it again'); assert.ok(list(id(3)).includes('Doubtful')); assert.deepEqual(g.desk().told[0].told, [['rude', 1]]); await g.tell(i.id, id(3), 'mine'); await g.tell(i.id, id(4), 'nonsense'); assert.ok(!list(id(5)).includes('Doubtful'));
  await g.judge(i.id, 'yes'); assert.ok(list(B).includes('Doubtful')); for (const k of [3, 4, 5]) await g.tell(i.id, id(k), 'rude'); assert.ok(list(B).includes('Doubtful'), 'once kept, a crowd can’t take it down'); await assert.rejects(g.tell(i.id, A, 'rude'), /yours/);
});
test('turned down, taken back and forgotten pictures leave the disk', async () => {
  const files = () => readdir(join(dir, 'uploads')), gone = async i => { const l = await files(); return !l.includes(basename(i.url)) && !l.includes(basename(i.small)); }; const i = await mat(B, 'No', 'b2'); await g.judge(i.id, 'no'); assert.ok(await gone(i)); await assert.rejects(g.share(B, 'b2', { kind: 'mat', name: 'Again', url: i.url, small: i.small }), /turned down/);
  const j = await mat(B, 'Back', 'b2'); await assert.rejects(g.takeBack(j.id, A), /isn’t yours/); await g.takeBack(j.id, B); assert.ok(await gone(j)); const k = await mat(B, 'Mine', 'b2'); await g.forget(B); assert.ok(await gone(k)); assert.deepEqual(list(B, { sort: 'mine' }), []);
});
test('shared pictures outlive the monthly tidy-up', async () => { const i = await mat(id(3), 'Old'), loose = await up(1600, 933), old = new Date(Date.now() - 90 * 864e5); for (const u of [i.url, i.small, loose]) await utimes(join(dir, 'uploads', basename(u)), old, old); await sweep(); const l = await readdir(join(dir, 'uploads')); assert.ok(l.includes(basename(i.url)) && l.includes(basename(i.small))); assert.ok(!l.includes(basename(loose))); });
test('nobody can flood the gallery, and the owner can stop someone', async () => { for (let k = 0; k < 6; k++) await mat(id(4), 'F' + k, 'f'); await assert.rejects(mat(id(4), 'F7', 'f'), /still waiting/); await g.judge(g.desk().waiting.find(x => x.who === id(4)).id, 'ban'); assert.deepEqual(list(id(4), { sort: 'mine' }), []); await assert.rejects(mat(id(4), 'F8', 'f2'), /can’t share/); open = true; const i = await mat(id(5), 'Fast', 'z'); assert.equal(i.ok, 1); assert.ok(list(A).includes('Fast')); open = false; });
test('it’s all still there after a restart', async () => { const was = g.browse({ me: A }).total; assert.ok(was > 0); await g.initGallery(dir); assert.equal(g.browse({ me: A }).total, was); await assert.rejects(mat(id(4), 'F9', 'f3'), /Choose a name|can’t share/); });
test('the owner’s desk opens only to the right code', async () => {
  assert.equal(owner.isOwner(A), false); await assert.rejects(owner.claim(A, 'AAAA-BBBB-CCCC-DDDD-EEEF'), /isn’t the owner/); assert.equal(await owner.claim(A, 'aaaa bbbb cccc dddd eeee'), true); assert.ok(owner.isOwner(A)); assert.ok(!owner.isOwner(B)); assert.ok(!owner.isOwner(null));
  for (let k = 0; k < 8; k++) await assert.rejects(owner.claim(B, 'x' + k), /isn’t the owner/); await assert.rejects(owner.claim(B, CODE), /Wait ten minutes/); for (let k = 10; k < 14; k++) await owner.claim(id(k), CODE); await assert.rejects(owner.claim(id(20), CODE), /5 devices/);
  await assert.rejects(owner.change({ aff: 'https://example.com/' }), /TCGplayer affiliate/); await owner.change({ aff: 'https://partner.tcgplayer.com/c/1/2/3?x=1' }); await owner.initOwner(dir); assert.equal(owner.shopLink(), 'https://partner.tcgplayer.com/c/1/2/3'); assert.ok(owner.isOwner(A)); await owner.leave(A); assert.ok(!owner.isOwner(A)); await owner.change({ aff: '' }); assert.equal(owner.shopLink(), '');
});
