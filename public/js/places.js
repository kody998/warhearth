// Choosing where the table stands. The host picks for a table, and everyone can keep a favorite for the tables they host.
import { h, icon, btn, sheet, sym } from './ui.js';
import { ARENAS, PLACES, placeOf, choice } from '../shared/arenas.js';
import { prefs as P, savePrefs } from './store.js';
import * as audio from './audio.js';
export const picOf = id => `assets/arena/${id}/pic.webp`;
const WILD = { name: 'Somewhere new', ci: '', say: 'A different arena every game.' };
export const place = id => (id === 'any' ? WILD : ARENAS[choice(id)]), favorite = () => choice(P.arena || 'any');
const view = id => h('i.arpic', { class: id === 'any' ? 'wild' : '' }, (id === 'any' ? PLACES.slice(1) : [id]).map(k => h('i', { style: { backgroundImage: `url("${picOf(k)}")` } })));
// All of them, side by side. `pick` is left out for somebody who may only look.
export function arenas(now, pick) {
  const say = h('p.dim.arsay', { 'aria-live': 'polite' }), mark = () => { for (const b of el.children) b.setAttribute('aria-checked', String(b.dataset.k === now)); const a = place(now); say.textContent = a.play ? `On the table: ${a.play[0].toLowerCase()}${a.play.slice(1)}` : 'You never know where you’ll end up. Every arena has its own things to play with on the table.'; };
  const el = h('div.arenas', { role: 'radiogroup', 'aria-label': 'Arenas' }, [...PLACES, 'any'].map(k => { const a = place(k); return h('button.arena', { type: 'button', role: 'radio', dataset: { k }, disabled: !pick, onclick: () => { if (now === k) return; now = k; mark(); audio.sfx('tap2', { v: .6 }); pick(k); } }, view(k), h('span.artx', h('b', a.ci && sym(a.ci), a.name), h('small', a.say))); }));
  mark(); return h('div.arbox', el, say);
}
// For a table: where it stands now, and for the host, a way to change it.
export const arenaButton = (s, open) => { const a = place(s.arena); return h('button.lplace', { type: 'button', 'aria-label': `Arena: ${a.name}`, onclick: open }, view(choice(s.arena)), h('span', a.name)); };
export function arenaSheet(net, after) { const v = net.view, host = v.host === v.me && !v.match; const s = sheet('Choose an arena', [arenas(v.status === 'lobby' ? choice(v.settings.arena) : placeOf(v.settings), host && (k => { savePrefs({ arena: k }); net.act({ a: 'settings', arena: k }); after?.(k); if (v.status !== 'lobby') setTimeout(() => s.close(), 350); })), !host && h('p.dim', v.match ? 'The game picks the arena when you play strangers.' : `${v.players[v.host]?.name || 'The host'} chooses the arena.`)], { wide: true, cls: 'arsheet' }); return s; }
// The same from a game that's under way.
export function arenaSet(g) {
  const v = g?.view; if (!v || g.net.lesson) return null; const a = place(placeOf(v.settings)), host = v.host === v.me && !v.match, others = g.net.online && v.order.some(i => i !== v.me && !v.players[i].bot);
  return h('div.callset', h('h3', 'Arena'), h('div.arnow', view(placeOf(v.settings)), h('div', h('b', a.name), h('p.dim', `Touch the things on the table: ${a.play[0].toLowerCase()}${a.play.slice(1)}`)), host && btn('Change', null, () => arenaSheet(g.net), 'sm')), others && h('label.tog', h('span', 'Show when others play with them'), h('input', { type: 'checkbox', id: 'set-pokes', checked: P.pokes !== false, onchange: e => savePrefs({ pokes: e.target.checked ? undefined : false }) })));
}
