// The community's playmats and card backs. Anyone can offer a picture of their own. Everyone else sees it once the owner has said yes.
import { readFile, writeFile, rename, open } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join, basename } from 'node:path';
import { sniff, hold, discard } from './uploads.js';
const SHAPE = { mat: 1600 / 933, sleeve: 549 / 765 }, WHY = ['rude', 'mine', 'other'], PAGE = 24, DAY = 864e5, EACH = 40, WAITING = 6, PERDAY = 12, LINE = 200, TOLD = 3, FULL = Number(process.env.GALLERY_MB || 1500) * 1e6;
const oops = (m, code = 400) => Object.assign(new Error(m), { code }), str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n), isUrl = u => /^\/uploads\/[a-z0-9]{8,64}\.(jpg|png|webp)$/.test(u || '');
let file, dir, G = { items: [], no: [], ban: [] }, nameOf = () => null, showNow = () => false; const days = new Map();
// `ok`: 1 everyone sees it, 0 it's waiting for the owner. Pictures that were turned down leave nothing but their file's name, so they can't come straight back.
const save = async () => { const s = JSON.stringify(G); saving = saving.then(async () => { await writeFile(file + '.new', s); await rename(file + '.new', file); }).catch(e => console.error('gallery:', e.message)); await saving; }; let saving = Promise.resolve();
export async function initGallery(data, o = {}) {
  file = join(data, 'gallery.json'); dir = join(data, 'uploads'); nameOf = o.nameOf || nameOf; showNow = o.showNow || showNow; days.clear(); G = { items: [], no: [], ban: [] }; try { const j = JSON.parse(await readFile(file, 'utf8')); if (Array.isArray(j.items)) G = { ...G, ...j }; } catch { /* first run */ }
  hold(n => G.items.some(i => i.url.endsWith(n) || i.small.endsWith(n)));
}
const find = id => G.items.find(i => i.id === id), need = id => { const i = find(String(id || '')); if (!i) throw oops('That picture isn’t here any more.', 404); return i; };
const show = (i, me) => ({ id: i.id, kind: i.kind, name: i.name, url: i.url, small: i.small, by: nameOf(i.by) || i.who, at: i.at, uses: i.uses, ...(i.by === me && { mine: true, ok: i.ok }), ...(i.told[me] && { told: true }) });
// What the picture's file really holds. It has to be the shape of the thing it goes on.
async function look(url, kind, most) { if (!isUrl(url)) throw oops('Send the picture first.'); const f = join(dir, basename(url)); let b, size; const h = await open(f).catch(() => null); if (!h) throw oops('Send the picture first.'); try { size = (await h.stat()).size; b = Buffer.alloc(Math.min(size, 262144)); await h.read(b, 0, b.length, 0); } finally { await h.close(); } const k = sniff(b); if (!k || Math.abs(k.w / k.h / SHAPE[kind] - 1) > .03 || k.w > most) throw oops(`That picture isn’t the shape of a ${kind === 'mat' ? 'playmat' : 'card back'}.`); return size; }
export async function share(me, ip, { kind, name, url, small }, now = Date.now()) {
  if (!SHAPE[kind]) throw oops('Share a playmat or a card back.'); name = str(name, 32); if (!name) throw oops('Give it a name first.'); if (!nameOf(me)) throw oops('Choose a name first.', 401); if (G.ban.includes(me)) throw oops('You can’t share pictures here any more.', 403);
  if (G.no.includes(url)) throw oops('That picture was turned down, so it can’t be shared.', 403); const same = G.items.find(i => i.url === url); if (same) throw oops(same.by === me ? 'You’ve already shared that one.' : 'Somebody has already shared that one.', 409);
  const own = G.items.filter(i => i.by === me); if (own.length >= EACH) throw oops(`You’ve shared ${EACH} pictures already. Take one back first.`); if (own.filter(i => !i.ok).length >= WAITING) throw oops('Yours are still waiting to be looked at. Share more once those are through.', 429); if (G.items.filter(i => !i.ok).length >= LINE) throw oops('A lot of pictures are waiting to be looked at. Try again tomorrow.', 429);
  for (const k of [me, 'ip:' + ip]) { const l = (days.get(k) || []).filter(t => now - t < DAY); if (l.length >= PERDAY) throw oops('That’s enough for today. Share more tomorrow.', 429); days.set(k, l); } const size = await look(url, kind, 4096) + await look(small, kind, 640); if (G.items.reduce((n, i) => n + i.size, size) > FULL) throw oops('The gallery is full right now.', 507);
  for (const k of [me, 'ip:' + ip]) days.get(k).push(now); if (days.size > 5000) days.clear(); const i = { id: randomBytes(8).toString('hex'), kind, name, url, small, size, by: me, who: nameOf(me), at: now, ok: showNow() ? 1 : 0, seen: 0, uses: 0, used: [], told: {} }; G.items.unshift(i); await save(); return show(i, me);
}
export function browse({ kind, sort, page = 1, me }) {
  const l = G.items.filter(i => (!SHAPE[kind] || i.kind === kind) && (sort === 'mine' ? i.by === me : i.ok && !i.told[me])); if (sort === 'top') l.sort((a, b) => b.uses - a.uses || b.at - a.at); const from = (Math.max(1, Math.min(500, page | 0)) - 1) * PAGE; return { items: l.slice(from, from + PAGE).map(i => show(i, me)), total: l.length, more: l.length > from + PAGE };
}
// Somebody put it on. Each player counts once.
export async function use(id, me) { const i = need(id); if (!i.ok || !me || i.by === me || i.used.includes(me)) return { uses: i.uses }; i.uses++; i.used.push(me); if (i.used.length > 2000) i.used.shift(); await save(); return { uses: i.uses }; }
// Three players telling on a picture takes it down until the owner has looked at it again.
export async function tell(id, me, why) { const i = need(id); if (i.by === me) throw oops('That one is yours. You can take it back instead.'); i.told[me] = WHY.includes(why) ? why : 'other'; if (!i.seen && Object.keys(i.told).length >= TOLD) i.ok = 0; await save(); return { ok: true }; }
async function drop(i, no) { G.items = G.items.filter(x => x !== i); if (no) G.no = [i.url, ...G.no.filter(u => u !== i.url)].slice(0, 5000); await save(); for (const u of [i.url, i.small]) if (!G.items.some(x => x.url === u || x.small === u)) await discard(basename(u)); }
export async function takeBack(id, me) { const i = need(id); if (i.by !== me) throw oops('That one isn’t yours.', 403); await drop(i); return { ok: true }; }
export async function forget(me) { for (const i of G.items.filter(i => i.by === me)) await drop(i); for (const i of G.items) { delete i.told[me]; i.used = i.used.filter(x => x !== me); } await save(); }

// ---- for the owner
export const waiting = () => G.items.filter(i => !i.ok || !i.seen && Object.keys(i.told).length).length;
const full = i => { const t = Object.values(i.told); return { ...show(i), who: i.by, ok: i.ok, told: WHY.filter(w => t.includes(w)).map(w => [w, t.filter(x => x === w).length]) }; };
export const desk = () => { const l = G.items; return { waiting: l.filter(i => !i.ok).reverse().slice(0, 60).map(full), told: l.filter(i => i.ok && !i.seen && Object.keys(i.told).length).map(full), shared: l.filter(i => i.ok).length, banned: G.ban.length }; };
export async function judge(id, what) {
  const i = need(id); if (what === 'yes') { i.ok = 1; if (Object.keys(i.told).length) { i.seen = 1; i.told = {}; } await save(); } else if (what === 'no') await drop(i, true); else if (what === 'ban') { G.ban = [...new Set([...G.ban, i.by])].slice(-2000); for (const x of G.items.filter(x => x.by === i.by)) await drop(x, true); } else throw oops('Bad request.'); return { ok: true };
}
