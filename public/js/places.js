// Choosing the room and the table in it. The host picks for a table, and everyone can keep a favorite for the tables they host.
import { h, icon, btn, sheet, sym } from './ui.js';
import { ARENAS, PLACES, placeOf, topOf, choice, board } from '../shared/arenas.js';
import { prefs as P, savePrefs } from './store.js';
import * as audio from './audio.js';
export const picOf = id => `assets/arena/${id}/pic.webp`, topPic = id => `assets/arena/${id}/top.webp`;
const WILD = { name: 'Somewhere new', ci: '', say: 'A different arena every game.' }, OWN = ['Its own table', 'The one that was made for the arena.'], ANY = ['A new one', 'A different table every game.'];
export const place = id => (id === 'any' ? WILD : ARENAS[choice(id)]), favorite = () => choice(P.arena || 'any'), favTable = () => board(P.table || 'own'), table = id => (id === 'own' ? OWN : id === 'any' ? ANY : ARENAS[id].top);
const view = id => h('i.arpic', { class: id === 'any' ? 'wild' : '' }, (id === 'any' ? PLACES.slice(1) : [id]).map(k => h('i', { style: { backgroundImage: `url("${picOf(k)}")` } })));
// A table seen from above. One that changes every game is a pie of all of them, and an arena's own table is that arena's.
const round = (id, room) => { if (id === 'own') id = room; return h('i.tbpic', { class: id === 'any' ? 'wild' : '' }, (id === 'any' ? PLACES : [id]).map((k, i) => h('i', { style: { backgroundImage: `url("${topPic(k)}")`, ...(id === 'any' && { clipPath: `polygon(50% 50%, ${[0, 1, 2].map(j => { const a = (i + j / 2) * Math.PI / 3; return `${50 + 60 * Math.sin(a)}% ${50 - 60 * Math.cos(a)}%`; }).join(', ')})` }) } }))); };
const toys = k => (k === 'any' ? 'Every table has its own things to play with.' : `Things to play with on it: ${ARENAS[k].play[0].toLowerCase()}${ARENAS[k].play.slice(1)}`);
// Two pages: the arenas, and the tables that can stand in them. `now` is { arena, table }. `pick` is left out for somebody who may only look.
let page = 'arena';
export function arenas(now, pick) {
  now = { arena: choice(now.arena), table: board(now.table) }; const say = h('p.dim.arsay', { 'aria-live': 'polite' }), rooms = h('div.arenas', { role: 'radiogroup', 'aria-label': 'Arenas' }), tops = h('div.tables', { role: 'radiogroup', 'aria-label': 'Tables' }), seen = h('div.arseen');
  const mark = () => {
    for (const b of rooms.children) b.setAttribute('aria-checked', String(b.dataset.k === now.arena)); for (const b of tops.children) b.setAttribute('aria-checked', String(b.dataset.k === now.table)); for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.k === page)); rooms.hidden = page !== 'arena'; tops.hidden = page !== 'table';
    const own = now.table === 'own', on = own ? now.arena : now.table; seen.replaceChildren(view(now.arena), h('div.arseent', round(now.table, now.arena)), h('span.artx', h('b', place(now.arena).name), h('small', own ? 'with its own table' : now.table === 'any' ? 'with a different table every game' : `with the ${table(now.table)[0]} table`))); say.textContent = toys(on); tops.querySelector('[data-k=own]')?.querySelector('.tbpic')?.replaceWith(round('own', now.arena));
  };
  const tile = (what, k, ...in_) => h(what === 'arena' ? 'button.arena' : 'button.tbl', { type: 'button', role: 'radio', dataset: { k }, disabled: !pick, onclick: () => { if (now[what] === k) return; now[what] = k; mark(); audio.sfx('tap2', { v: .6 }); pick({ ...now }, what); } }, in_);
  const tabs = h('div.seg.arseg', [['arena', 'Arena'], ['table', 'Table']].map(([k, l]) => h('button', { type: 'button', dataset: { k }, onclick: () => { page = k; mark(); audio.sfx('tap2', { v: .5 }); } }, l)));
  rooms.append(...[...PLACES, 'any'].map(k => { const a = place(k); return tile('arena', k, view(k), h('span.artx', h('b', a.ci && sym(a.ci), a.name), h('small', a.say))); }));
  tops.append(...['own', ...PLACES, 'any'].map(k => { const [name, about] = table(k); return tile('table', k, round(k, now.arena), h('span', h('b', name), h('small', about))); }));
  mark(); return h('div.arbox', h('div.artop', seen, tabs), rooms, tops, say);
}
const set = s => ({ arena: choice(s.arena), table: board(s.table) }), names = (s, live) => { const own = board(s.table) === 'own', t = live ? topOf(s) : s.table; return [place(live ? placeOf(s) : s.arena).name, own ? '' : table(t)[0]]; };
// What the host has just chosen goes to the table, and it's kept for the next one.
const send = (net, now, what) => { savePrefs({ [what]: now[what] }); net.act({ a: 'settings', [what]: now[what] }); };
// For a table: where it stands now, and for the host, a way to change it.
export const arenaButton = (s, open) => { const [a, t] = names(s); return h('button.lplace', { type: 'button', 'aria-label': `Arena: ${a}. Table: ${t || 'its own'}`, onclick: open }, view(choice(s.arena)), round(board(s.table), choice(s.arena)), h('span', h('b', a), h('small', t || 'Arena and table'))); };
export function arenaSheet(net, after) {
  const v = net.view, host = v.host === v.me && !v.match, live = v.status !== 'lobby', now = live ? { arena: placeOf(v.settings), table: board(v.settings.table) === 'own' ? 'own' : topOf(v.settings) } : set(v.settings);
  return sheet('Arena and table', [arenas(now, host && ((n, what) => { send(net, n, what); after?.(n); })), !host && h('p.dim', v.match ? 'The game picks the arena when you play strangers.' : `${v.players[v.host]?.name || 'The host'} chooses the arena and the table.`)], { wide: true, cls: 'arsheet' });
}
// The same from a game that's under way.
export function arenaSet(g) {
  const v = g?.view; if (!v || g.net.lesson) return null; const at = placeOf(v.settings), on = topOf(v.settings), host = v.host === v.me && !v.match, others = g.net.online && v.order.some(i => i !== v.me && !v.players[i].bot);
  return h('div.callset', h('h3', 'Arena and table'), h('div.arnow', h('div.arpair', view(at), round(on, at)), h('div', h('b', place(at).name, on !== at && h('small', ` with the ${table(on)[0]} table`)), h('p.dim', toys(on))), host && btn('Change', null, () => arenaSheet(g.net), 'sm')), others && h('label.tog', h('span', 'Show when others play with them'), h('input', { type: 'checkbox', id: 'set-pokes', checked: P.pokes !== false, onchange: e => savePrefs({ pokes: e.target.checked ? undefined : false }) })));
}
