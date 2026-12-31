// Hundreds of identical tokens are one pile with a number on it: one card to draw, one card to send, one card to tap.
// The game itself still knows every one of them. fold() hides that from the table, foldEvents() does the same for what happened,
// and members() finds the real cards again when somebody picks some of a pile.
export const SINGLES = 6, LANDS = 12, WAITING = 3; // up to this many of a kind lie side by side, lands and waiting effects each by their own count
const same = (a, b) => a.text === b.text && a.kws === b.kws && a.note === b.note && (a.kw || []).join() === (b.kw || []).join(), bag = o => { let r = ''; for (const k in o || {}) r += k + ':' + o[k] + ','; return r; };
const kind = c => `${c.ctrl}|${c.owner}|${c.def}|${c.face || 0}|${c.type || ''}|${c.pt || ''}|${c.dmg || 0}|${c.loy ?? ''}|${(c.tapped ? 1 : 0) + (c.sick ? 2 : 0) + (c.phased ? 4 : 0) + (c.down ? 8 : 0) + (c.copy ? 16 : 0) + (c.token ? 32 : 0) + (c.hidden ? 64 : 0)}|${bag(c.counters)}|${c.down ? c.iid : ''}`; // face-down cards are never piled up: everybody must be able to tell them apart
// A question with a hundred of the same answer offers it once, with a number. `at` says which of the engine's own answers it stands for.
const pack = q => { if (!(q?.options?.length > 8) || ['manipulate', 'option'].includes(q.kind)) return q; const m = new Map(); q.options.forEach((o, i) => { const k = JSON.stringify(o), g = m.get(k); g ? g.at.push(i) : m.set(k, { ...o, at: [i] }); }); return m.size === q.options.length ? q : { ...q, options: [...m.values()], all: q.options.length }; };
// Creatures that look and do exactly the same, gathered however few there are. Commanders, and cards with something on them, stand alone.
export function alike(v, ids) { const hosts = new Set(Object.values(v.cards).map(c => c.att).filter(Boolean)), out = [], by = new Map(); for (const i of ids) { const c = v.cards[i]; if (!c) continue; if (c.att || c.on || c.commander || hosts.has(i)) { out.push([i]); continue; } const k = kind(c), l = by.get(k) || []; by.set(k, l); const g = l.find(g => same(v.cards[g[0]], c)); if (g) g.push(i); else { const g = [i]; l.push(g); out.push(g); } } return out; }
const none = v => ({ view: v.ask?.request ? { ...v, ask: { ...v.ask, request: pack(v.ask.request) } } : v, of: new Map(), has: new Map() });

// Returns { view, of: every folded card → the one that stands for it, has: that one → all of its cards }.
// `defs` tells what kind of card each is, for tables where the engine hasn't already written it on them.
export function fold(v, defs) {
  const all = []; for (const id of v.order) for (const i of v.players[id].zones.battlefield) if (v.cards[i]) all.push(v.cards[i]); if (all.length <= SINGLES && v.stack.length <= WAITING) return none(v);
  const hosts = new Set(), solo = c => c.att || c.on || c.commander || hosts.has(c.iid); for (const c of all) if (c.att) hosts.add(c.att);
  // Cards that differ in what they're doing, or in what may be done with them right now, belong to different piles.
  const type = c => c.type || defs?.[c.def]?.faces[c.face || 0]?.type || '', a = v.ask, bits = [a?.playable, a?.cards, a?.chosen].map(l => new Set(l || [])), role = new Map(), base = i => (v.cards[i] ? kind(v.cards[i]) : i);
  for (const x of v.combat) { const by = x.blocks.length ? x.blocks.map(base).sort().join('&') : ''; role.set(x.iid, `A${x.target}/${by}`); for (const b of x.blocks) role.set(b, `${role.get(b) || 'B'}/${base(x.iid)}/${x.blocks.length}`); }
  // (The attacker you're choosing blockers for stays in its pile, so one blocker can be put on each of them at once.)
  const groups = new Map(), of = new Map(), has = new Map();
  for (const c of all) { if (solo(c)) continue; const k = `${kind(c)}|${bits[0].has(c.iid) ? 1 : 0}${bits[1].has(c.iid) ? 1 : 0}${bits[2].has(c.iid) && !(a?.kind === 'block' && /^A/.test(role.get(c.iid) || '')) ? 1 : 0}|${role.get(c.iid) || ''}`; let l = groups.get(k); if (!l) groups.set(k, l = []); const g = l.find(g => same(g[0], c)); g ? g.push(c) : l.push([c]); }
  const pile = l => { const ids = l.map(c => c.iid); has.set(ids[0], ids); for (const i of ids) of.set(i, ids[0]); };
  for (const l of groups.values()) for (const g of l) if (g.length > (/Land/.test(type(g[0])) && !/Creature/.test(type(g[0])) ? LANDS : SINGLES)) pile(g);
  // Waiting effects: a run of the same trigger, one after another. The lowest stands for them, since it's the last to go.
  const src = c => (of.get(c.src) ?? c.src), aim = c => (c.targets || []).map(i => of.get(i) ?? i).join(), twin = (x, y) => x.ability && y.ability && x.ctrl === y.ctrl && x.def === y.def && x.face === y.face && x.text === y.text && (src(x) === src(y) || x.def) && aim(x) === aim(y);
  for (let i = 0; i < v.stack.length;) { let j = i + 1; const c = v.cards[v.stack[i]]; while (j < v.stack.length && c && twin(c, v.cards[v.stack[j]])) j++; if (j - i > WAITING) pile(v.stack.slice(i, j).map(k => v.cards[k])); i = j; }
  if (!has.size) return none(v);
  const to = i => of.get(i) ?? i, uniq = l => [...new Set(l.map(to))], cards = {}; for (const [i, c] of Object.entries(v.cards)) if (to(i) === i) { const l = has.get(i), n = l?.length; cards[i] = n || c.src || c.targets ? { ...c, ...(n && { n }), ...(n && c.cast && { cast: v.cards[l.at(-1)].cast }), ...(c.src && { src: to(c.src) }), ...(c.targets && { targets: uniq(c.targets) }) } : c; }
  const combat = new Map(); for (const x of v.combat) { const i = to(x.iid), k = combat.get(i); if (k) { k.n++; for (const b of uniq(x.blocks)) if (!k.blocks.includes(b)) k.blocks.push(b); } else combat.set(i, { ...x, iid: i, target: x.target && to(x.target), blocks: uniq(x.blocks), n: 1 }); }
  const players = Object.fromEntries(Object.entries(v.players).map(([id, p]) => [id, { ...p, ...(p.todo?.length && { todo: p.todo.map(t => (t.src ? { ...t, src: to(t.src) } : t)) }), zones: { ...p.zones, battlefield: p.zones.battlefield.filter(i => to(i) === i) } }]));
  const view = { ...v, cards, players, stack: v.stack.filter(i => to(i) === i), combat: [...combat.values()] };
  if (a) { const r = a.request, one = o => (o?.iid ? { ...o, iid: to(o.iid) } : o?.src ? { ...o, src: to(o.src) } : o); view.ask = { ...a }; for (const k of ['playable', 'cards', 'chosen', 'stack', 'tap']) if (a[k]) view.ask[k] = uniq(a[k]); for (const k of ['card', 'attacker']) if (a[k]) view.ask[k] = to(a[k]); if (r) { const q = view.ask.request = { ...r }; for (const k of ['options', 'targets']) if (r[k]) q[k] = r[k].map(one); for (const k of ['card', 'attacker', 'source']) if (typeof r[k] === 'string') q[k] = to(r[k]); view.ask.request = pack(q); } if (a.army) view.ask.army = { ...a.army, groups: a.army.groups.map(g => ({ ...g, ids: uniq(g.ids), at: Object.fromEntries(Object.entries(g.at).map(([t, n]) => [to(t), n])) })), no: a.army.no.map(([g, t, w]) => [g, to(t), w]) }; }
  if (defs) apart(view, has); return { view, of, has };
}
// On a free table, a pile that was split keeps its place and the part that came off it lies beside it, where both can be seen.
function apart(v, has) {
  for (const id of v.order) { const on = v.players[id].zones.battlefield.map(i => v.cards[i]).filter(c => c && !c.att && c.x != null), done = []; for (const c of on) { let q = c; if (has.has(c.iid)) { const free = (x, w) => !done.some(o => Math.abs(o.x - x) < w && Math.abs(o.y - c.y) < .12); if (!free(c.x, .07)) seek: for (const w of [.17, .1]) for (let k = 1; k < 16; k++) { const x = c.x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * w; if (x > .05 && x < .8 && free(x, w * .9)) { q = v.cards[c.iid] = { ...c, x }; break seek; } } done.push(q); } } }
}
// The cards behind what a player touched. Some of a pile come off its far end, so the card on top stays where it is.
export const members = (f, iid, n = 1) => { const l = f?.has.get(iid); return !l ? [iid] : n >= l.length ? [...l] : l.slice(-Math.max(1, n)); };

// What happened, in terms of the cards on the table. n counts how many of a pile an event stands for.
// `of` says a card came out of a pile, so the table can lift it off there. A 'pile' event tells which piles split or came together.
export function foldEvents(events, was, now) {
  const old = i => was.of.get(i) ?? i, cur = i => now.of.get(i) ?? i, out = []; if (!was.of.size && !now.of.size) return events;
  const here = i => { const c = now.view.cards[cur(i)]; return !!c && ['battlefield', 'stack'].includes(c.zone); }, any = i => (i && here(i) ? cur(i) : i && was.view.cards[old(i)] ? old(i) : i), tally = l => { const m = new Map(); for (const i of l) m.set(i, (m.get(i) || 0) + 1); return m; };
  const bunch = (e, l) => { const m = tally(l.map(any)), ns = {}; for (const [i, n] of m) if (n > 1) ns[i] = n; return { ...e, ...(e.src && { src: any(e.src) }), iids: [...m.keys()], ...(Object.keys(ns).length && { ns }) }; };
  // Cards leaving a pile: the first few go one by one, the last of them stands for the rest.
  const lift = (l, id, SHOW = 3) => { const by = new Map(), r = []; for (const x of l) { const b = was.has.has(old(id(x))) ? old(id(x)) : null; if (!b) { r.push(x); continue; } const g = by.get(b); g ? g.push(x) : by.set(b, [x]); } for (const [b, g] of by) { g.sort((x, y) => (id(y) === b) - (id(x) === b)); g.slice(0, SHOW).forEach((x, i, s) => { const n = i === s.length - 1 ? g.length - i : 1; r.push({ ...x, ...(id(x) !== b && { of: b }), ...(n > 1 && { n }), ...(id(x) === b && { was: was.has.get(b).length }) }); }); } return r; };
  const runs = new Map(), gather = (key, e, made) => { const g = runs.get(key); if (g) { g.n = (g.n || 1) + 1; return null; } const x = made(e); runs.set(key, x); return x; }, leaving = new Map();
  for (const e of events) switch (e.e) {
    case 'move': { if (e.from?.zone !== 'battlefield' || !was.of.has(e.iid)) { if (e.to === 'battlefield' && now.of.has(e.iid)) { const x = gather(`in|${cur(e.iid)}|${e.how}`, e, e => ({ ...e, iid: cur(e.iid) })); if (x) out.push(x); } else out.push(e); break; } const k = `${old(e.iid)}|${e.how}|${e.to}|${e.gone}`, l = leaving.get(k); if (l) l.push(e); else { const l = [e]; leaving.set(k, l); out.push(l); } break; }
    case 'wipe': out.push({ ...e, all: e.hit.length, hit: lift(e.hit, x => x.iid) }); break;
    case 'token': case 'counter': case 'tap': case 'untap': out.push(bunch(e, e.iids)); break;
    case 'attack': { const m = new Map(); for (const x of e.list) { const i = any(x.iid), t = any(x.target), g = m.get(i + t); g ? g.n = (g.n || 1) + 1 : m.set(i + t, { ...x, iid: i, target: t }); } out.push({ ...e, list: [...m.values()] }); break; }
    case 'combat': { const m = new Map(), sum = o => { const r = {}; for (const [i, n] of Object.entries(o || {})) r[old(i)] = (r[old(i)] || 0) + n; return r; }; for (const h of e.hits) { const i = old(h.iid), bl = [...new Set(h.blocks.map(old))], t = h.target && old(h.target), k = `${i}|${t}|${bl}`, g = m.get(k); if (g) { g.d += h.d; g.n = (g.n || 1) + 1; } else m.set(k, { ...h, iid: i, blocks: bl, target: t, on: sum(h.on), by: sum(h.by) }); } out.push({ ...e, hits: [...m.values()] }); break; }
    case 'fx': { const t = [...tally((e.targets || []).map(i => (was.of.has(i) ? old(i) : any(i)))).keys()], x = gather(`f|${e.kind}|${any(e.src)}|${t}`, e, e => ({ ...e, ...(e.src && { src: any(e.src) }), targets: t })); if (x) out.push(x); break; }
    case 'block': case 'flip': case 'control': { const x = gather(`${e.e}|${any(e.iid)}|${e.pid || ''}`, e, e => ({ ...e, iid: any(e.iid) })); if (x) out.push(x); break; }
    case 'trigger': { const x = gather(`t|${cur(e.iid)}`, e, e => ({ ...e, iid: cur(e.iid), src: any(e.src) })); if (x) out.push(x); break; }
    case 'done': { const x = gather(`d|${old(e.iid)}|${e.ok}`, e, e => ({ ...e, ...(was.has.has(old(e.iid)) && old(e.iid) !== e.iid && { of: old(e.iid) }), src: any(e.src) })); if (x) out.push(x); break; }
    case 'slide': { const x = gather(`s|${any(e.iid)}`, e, e => ({ ...e, iid: any(e.iid) })); if (x) out.push(x); break; }
    // The same life lost to the same thing, over and over, is one number.
    case 'life': { const x = gather(`l|${e.pid}|${e.d > 0}|${e.src || ''}`, e, e => ({ ...e, ...(e.src && e.src !== 'bolt' && { src: any(e.src) }), d: 0 })), g = runs.get(`l|${e.pid}|${e.d > 0}|${e.src || ''}`); g.d += e.d; if (x) out.push(x); break; }
    case 'attach': out.push({ ...e, to: any(e.to) }); break; default: out.push(e.src && was.of.size + now.of.size ? { ...e, src: any(e.src) } : e);
  }
  // Which piles came apart, and which came together, for cards that stayed on the table.
  const from = {}, into = {}; for (const id of now.view.order) for (const i of now.view.players[id].zones.battlefield) if (!was.view.cards[i] && was.of.has(i)) from[i] = old(i);
  for (const id of was.view.order) for (const i of was.view.players[id]?.zones.battlefield || []) if (!now.view.cards[i] && now.of.has(i)) into[i] = cur(i);
  const r = out.flatMap(x => (Array.isArray(x) ? lift(x, e => e.iid) : [x])); return Object.keys(from).length || Object.keys(into).length ? [{ e: 'pile', from, into }, ...r] : r;
}
// The other way round, for a move made on a pile: which of the game's own cards it means. `many` says how many of them.
export function unfold(a, f) {
  if (!f?.has.size || !a || typeof a !== 'object') return a; const n = Math.max(1, Math.floor(a.many) || 1), one = i => (f.has.has(i) ? members(f, i, 1)[0] : i), some = i => members(f, i, n), r = { ...a };
  // Moving a pile about on the table takes all of it.
  if (Array.isArray(a.iids)) r.iids = [...new Set(a.iids)].flatMap(i => (a.a === 'move' && a.to === 'battlefield' && !a.ctrl && f.view.cards[i]?.zone === 'battlefield' ? members(f, i, Infinity) : some(i)));
  // A pile that attacks several players at once is shared out: nobody in it is sent twice.
  const rest = new Map(), hand = (i, k) => { if (!f.has.has(i)) return [i]; const l = rest.get(i) || [...f.has.get(i)]; rest.set(i, l); return l.length ? l.splice(-Math.min(k, l.length)) : []; };
  if (Array.isArray(a.list)) r.list = a.list.slice(0, 600).flatMap(x => (x && typeof x === 'object' ? hand(x.iid, Math.max(1, Math.floor(x.many) || 1)).map(iid => ({ ...x, iid, ...(x.target && { target: one(x.target) }) })) : []));
  if (Array.isArray(a.targets)) r.targets = a.targets.map(i => (typeof i === 'string' ? one(i) : i)); for (const k of ['iid', 'attacker', 'to']) if (typeof a[k] === 'string') r[k] = one(a[k]);
  // Blocking: some of a pile on one attacker, or one of them on each.
  if (a.a === 'block' && n > 1) { r.iids = some(a.iid); if (a.each) r.attackers = members(f, a.attacker, Infinity); } return r;
}
// Cards that came out of a pile were never on this screen one by one. Before they can be shown leaving, they need to have been there.
export function lifted(events) { const r = []; for (const e of events) { if (e.of) r.push(e); if (e.hit) for (const x of e.hit) if (x.of) r.push(x); } return r; }
export function thaw(old, events) { for (const x of lifted(events)) if (old?.cards[x.of]) old.cards[x.iid] ||= { ...old.cards[x.of], iid: x.iid, n: x.n || 1 }; }
