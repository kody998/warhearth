// "Something went wrong." What a player sends, with what the whole table could see at that moment, so the problem can be played again and fixed.
// Nobody's name, hand, chat or key is ever part of it, and only the owner can read them.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
export const KINDS = { card: 'A card did the wrong thing', stuck: 'I couldn’t go on', number: 'A number was wrong', refused: 'It wouldn’t let me do something', look: 'It looked wrong', other: 'Something else' };
const KEEP = 300, EACH = 8, HOUSE = 20, DAY = 864e5, ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', oops = (m, code = 400) => Object.assign(new Error(m), { code }), str = (v, n) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f<>]/g, ' ').trim().slice(0, n);
let file, L = [], saving = Promise.resolve(); const days = new Map();
export async function initReports(dir) { file = join(dir, 'reports.json'); L = []; days.clear(); try { const j = JSON.parse(await readFile(file, 'utf8')); if (Array.isArray(j)) L = j; } catch { /* none yet */ } }
const save = () => (saving = saving.then(async () => { await writeFile(file + '.new', JSON.stringify(L)); await rename(file + '.new', file); }).catch(e => console.error('reports:', e.message)));
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// What everybody at the table can see, from the view one seat already has. `others` are the other people's logs: a line only counts as public when it is in all of them.
export function scene(view, defs, others = []) {
  const v = view, name = i => { const n = v.order.indexOf(i); return n < 0 ? '' : `Player ${n + 1}`; }, known = v.order.filter(i => v.players[i]?.name).sort((a, b) => v.players[b].name.length - v.players[a].name.length), who = known.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${known.map(i => esc(v.players[i].name)).join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null, anon = t => (who ? String(t || '').replace(who, x => name(known.find(i => v.players[i].name === x))) : String(t || ''));
  const card = i => { const c = v.cards[i]; if (!c) return null; const d = !c.hidden && !c.down && defs[c.def]; return [d ? d.name : 'a face-down card', c.n > 1 && `x${c.n}`, c.pt && c.pt.join('/'), c.tapped && 'tapped', c.token && 'token', ...Object.entries(c.counters || {}).map(([k, n]) => `${n} ${k}`), c.dmg && `${c.dmg} damage`, c.att && v.cards[c.att] && `on ${defs[v.cards[c.att].def]?.name || 'a card'}`].filter(Boolean).join(', '); }, pile = l => l.map(card).filter(Boolean).slice(0, 80);
  const same = l => others.every(o => o.some(x => x.text === l.text && x.pid === l.pid)), at = v.turn || {};
  return { turn: at.n, step: at.step || at.phase, active: name(at.active), rules: !!v.rules, seats: v.order.length, people: v.order.filter(i => !v.players[i].bot).length, pace: v.settings?.pace, stack: (v.stack || []).map(i => { const c = v.cards[i]; return c && [card(i), anon(c.text).slice(0, 200)].filter(Boolean).join(': '); }).filter(Boolean).slice(0, 20),
    players: v.order.map(i => { const p = v.players[i], z = p.zones; return { who: name(i), ...(i === v.me && { me: true }), ...(p.bot && { computer: true }), life: p.life, ...(p.poison && { poison: p.poison }), ...(p.out && { out: true }), commander: p.deck?.commanders?.map(c => c.name).join(' + '), hand: z.hand.length, library: Array.isArray(z.library) ? z.library.length : z.library, battlefield: pile(z.battlefield), graveyard: pile(z.graveyard).slice(-25), exile: pile(z.exile).slice(-25), command: pile(z.command) }; }),
    log: (v.log || []).filter(l => l.kind !== 'chat' && same(l)).slice(-45).map(l => `${l.pid ? name(l.pid) + ' ' : ''}${anon(l.text)}`.slice(0, 240)) };
}
export async function add(who, ip, j, sc, build, now = Date.now()) {
  for (const [k, most] of [[who, EACH], ['ip:' + ip, HOUSE]]) { if (!k) continue; const l = (days.get(k) || []).filter(t => now - t < DAY); if (l.length >= most) throw oops('Thank you, that’s plenty for today. Send more tomorrow.', 429); l.push(now); days.set(k, l); } if (days.size > 5000) days.clear();
  if (!KINDS[j.kind]) throw oops('Choose what went wrong first.'); let id; do id = 'MM-' + [...randomBytes(5)].map(b => ABC[b % ABC.length]).join(''); while (L.some(r => r.id === id));
  const o = j.on || {}, r = { id, at: now, build, kind: j.kind, text: str(j.text, 600), mode: str(j.mode, 12), ...(j.card && { card: { name: str(j.card.name, 120), id: str(j.card.id, 60) } }), on: { w: Math.trunc(o.w) || 0, h: Math.trunc(o.h) || 0, touch: !!o.touch, quality: str(o.quality, 10) }, ...(sc && { table: sc }) };
  if (JSON.stringify(r).length > 40000 && r.table) for (const p of r.table.players) { p.graveyard = p.graveyard.slice(-6); p.exile = p.exile.slice(-6); p.battlefield = p.battlefield.slice(0, 40); } L.unshift(r); L.length = Math.min(L.length, KEEP); await save(); return { ref: id };
}
// A page that died in the middle of a game says so when it comes back: what was being asked and on what kind of screen. One tidy line for the log, and not many of them.
let words = { day: 0, n: 0 };
export function lastWords(d, now = Date.now()) {
  if (!d || typeof d !== 'object') return null; const day = Math.floor(now / DAY); if (words.day !== day) words = { day, n: 0 }; if (++words.n > 200) return null; const n = (v, hi) => Math.max(0, Math.min(hi, Math.trunc(v) || 0));
  return { ask: str(d.ask, 16), many: n(d.many, 1e6), card: str(d.card, 80), turn: n(d.turn, 9999), seats: n(d.seats, 6), ago: n(d.ago, 3600), hidden: !!d.hid, w: n(d.w, 9999), h: n(d.h, 9999), touch: !!d.touch, app: !!d.app, graphics: n(d.lost, 99), err: str(d.err, 140) };
}
export const count = () => L.length;
export const list = () => L.slice(0, 60).map(r => ({ ...r, what: KINDS[r.kind] }));
export async function done(id) { const n = L.length; L = L.filter(r => r.id !== id); if (L.length === n) throw oops('That one isn’t here any more.', 404); await save(); return { ok: true }; }
