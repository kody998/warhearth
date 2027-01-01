// The whole deck laid out in overlapping piles, the way you'd spread it on a table to look it over. Sorted by type, cost, colour or what
// the cards do. Point at a card and it comes up big; on a phone, tap one and it slides out of its pile with what you can do to it.
import { h, icon, ibtn, sym } from './ui.js';
import { cardImg } from './art.js';
import { prefs, savePrefs } from './store.js';
import { isLand, isBasic, kind, rolesOf, roleName, NEEDS } from '../shared/roles.js';
const TYPES = ['Creature', 'Planeswalker', 'Battle', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Land', 'Other'], NAME = { Sorcery: 'Sorceries', Other: 'Other' }, HUES = [['W', 'White'], ['U', 'Blue'], ['B', 'Black'], ['R', 'Red'], ['G', 'Green']], LANDS = 'Lands';
const nums = l => l.reduce((n, c) => n + c.q, 0), cmc = c => Math.floor(c.def.cmc || 0);
// What a deck runs these for, the job named first being the one it's put under.
const JOBS = ['wipe', 'counter', 'removal', 'ramp', 'draw', 'tutor', 'back', 'guard', 'team', 'tokens', 'life', 'sac'];
export const WAYS = {
  type: ['Type', c => (NAME[kind(c.def)] || kind(c.def) + 's'), TYPES.map(t => NAME[t] || t + 's')],
  cost: ['Mana', c => (isLand(c.def) ? LANDS : cmc(c) < 2 ? '0 to 1 mana' : cmc(c) > 6 ? '7 mana or more' : `${cmc(c)} mana`), ['0 to 1 mana', '2 mana', '3 mana', '4 mana', '5 mana', '6 mana', '7 mana or more', LANDS]],
  color: ['Color', c => { const k = colors(c.def); return isLand(c.def) ? LANDS : k.length > 1 ? 'Many colors' : k.length ? HUES.find(x => x[0] === k[0])[1] : 'Colorless'; }, [...HUES.map(x => x[1]), 'Many colors', 'Colorless', LANDS]],
  job: ['Job', c => { if (isLand(c.def)) return LANDS; const r = rolesOf(c.def), k = JOBS.find(j => r.includes(j)); return k ? roleName(k) : 'The rest of the plan'; }, [...JOBS.map(roleName), 'The rest of the plan', LANDS]],
};
// A card's own colours are the ones it's cast with.
function colors(d) { const s = new Set((d.faces?.[0]?.cost || '').match(/[WUBRG]/g) || []); return s.size ? [...s] : d.faces?.[0]?.cost ? [] : d.colors || []; }
// Every pile, in order: [{name, n, cards}]. The commander always comes first.
export function piles(cards, way) {
  const [, of, order] = WAYS[way] || WAYS.type, by = new Map(), lead = cards.filter(c => c.commander); for (const c of cards) if (!c.commander) { const k = of(c); by.has(k) ? by.get(k).push(c) : by.set(k, [c]); }
  const out = [...by].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([name, l]) => ({ name, n: nums(l), cards: l.sort((a, b) => isBasic(a.def) - isBasic(b.def) || (a.def.cmc || 0) - (b.def.cmc || 0) || a.def.name.localeCompare(b.def.name)) }));
  return lead.length ? [{ name: lead.length > 1 ? 'Commanders' : 'Commander', n: nums(lead), cards: lead }, ...out] : out;
}
// Where the piles go: long ones are split, and each next pile goes in the shortest column. `strip` is how much of a covered card shows, in card heights.
export function lay(list, cols, { most = 14, strip = .118, head = .14 } = {}) {
  const H = Array(cols).fill(0), out = H.map(() => []); for (const p of list) { const parts = Math.ceil(p.cards.length / most), size = Math.ceil(p.cards.length / parts); for (let i = 0; i < parts; i++) { const cards = p.cards.slice(i * size, (i + 1) * size), k = H.indexOf(Math.min(...H)); out[k].push({ ...p, cards, more: i > 0 }); H[k] += head + 1 + strip * (cards.length - 1); } } return out;
}
const SIZES = [118, 158, 212], phone = () => matchMedia('(max-width:700px)').matches;
// `on`: { open, swap, take, add, one (a card there can be many of), mate (what stands under the commander) }
export function spread(on) {
  let deck = [], ro = false, fresh = null, up = null, was = 0; const el = h('div.sprc'), bar = h('div.sprb'), size = () => prefs.cardsize ?? 1, way = () => (WAYS[prefs.spread] ? prefs.spread : 'type');
  const cols = () => { const w = el.clientWidth || innerWidth - 40; return phone() ? [3, 2, 1][size()] : Math.max(2, Math.floor((w + 18) / (SIZES[size()] + 18))); };
  const key = d => d.oid || d.id, set = c => { if (up === c) return; el.querySelector('.spc.up')?.classList.remove('up'); up = c; };
  const card = (c, now) => {
    const f = c.def.faces[0], e = h('div.spc', { class: [key(c.def) === now && 'fresh', c.q > 1 && 'many'].filter(Boolean).join(' '), role: 'listitem' }, h('button.scb', { type: 'button', 'aria-label': c.q > 1 ? `${c.q} ${c.def.name}` : c.def.name, onclick: () => { if (!matchMedia('(hover:none)').matches || up === e) return on.open(c.def); set(e); e.classList.add('up'); const r = e.getBoundingClientRect(), over = r.bottom - innerHeight + 24; if (over > 0) setTimeout(() => scrollBy({ top: over, behavior: 'smooth' }), 120); } }, cardImg(c.def, 0, {}), h('span.spl', { 'aria-hidden': 'true' }, h('b', f.name), h('i', [...(f.cost || '').matchAll(/\{([^}]+)\}/g)].map(m => sym(m[1]))))), c.q > 1 && h('em', '×' + c.q));
    e.append(h('div.sact', ibtn('Read it', 'eye', () => on.open(c.def), 'sread'), ibtn(c.commander ? 'Choose a new commander' : `Swap ${c.def.name}`, 'shuffle', () => on.swap(c)), !ro && on.one(c) && ibtn('Add one', 'plus', () => on.add(c)), !ro && !c.commander && ibtn(on.one(c) ? 'Remove one' : `Take out ${c.def.name}`, on.one(c) ? 'minus' : 'close', () => on.take(c)))); return e;
  };
  const draw = () => {
    const n = cols(), now = fresh; was = n; up = null; el.style.setProperty('--n', n); bar.replaceChildren(h('div.seg.sprw', { role: 'group', 'aria-label': 'Sort the piles by' }, Object.entries(WAYS).map(([k, [l]]) => h('button', { type: 'button', 'aria-pressed': String(k === way()), onclick: () => { savePrefs({ spread: k }); draw(); } }, l))), h('div.sprz', ibtn('Change the size of the cards', 'grid', () => { savePrefs({ cardsize: (size() + 1) % 3 }); draw(); }, 'cyc'), ibtn('Smaller cards', 'minus', () => { savePrefs({ cardsize: Math.max(0, size() - 1) }); draw(); }, '', { disabled: !size() }), icon('cards'), ibtn('Bigger cards', 'plus', () => { savePrefs({ cardsize: Math.min(2, size() + 1) }); draw(); }, '', { disabled: size() === 2 })));
    el.replaceChildren(...lay(piles(deck, way()), n, { most: phone() ? 12 : 14 }).map(col => h('div.spcol', col.map(p => h('section.spile', { class: p.more ? 'more' : '' }, h('h3', p.name, p.more ? '' : h('small', String(p.n))), h('div', { role: 'list', 'aria-label': p.name }, p.cards.map(c => card(c, now))), !p.more && p.cards[0]?.commander && on.mate?.() || '')))));
    const f = now && el.querySelector('.fresh'); fresh = null; if (f) { const r = f.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight - 20) f.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  };
  new ResizeObserver(() => { if (el.isConnected && el.clientWidth && cols() !== was) draw(); }).observe(el);
  return { el, bar, draw(cards, o = {}) { deck = cards; ro = !!o.ro; if (o.fresh) fresh = o.fresh; draw(); } };
}
