// The big moments that play over the table: the vault doors, who's facing whom, whose turn it is, and how it ends.
import { another, howItEnded } from './rematch.js';
import { h, btn, icon } from './ui.js';
import * as audio from './audio.js';
import * as cmdr from './cmdr.js';
import { spoken } from './crier.js';
import { pip, shown, verdict } from './ladder.js';
import { rankOf, nth } from '../shared/ranks.js';
import { still as lessMotion } from './comfort.js';
export const still = () => lessMotion();
const speak = (n, s = 0) => { if (spoken()) setTimeout(() => audio.voice(n, true), s * 1000); };
const wait = s => new Promise(r => setTimeout(r, s * 1000)), ART = 'assets/ui/';
// The doors come in three cuts (see .gates in app.css): only the one this screen shows is fetched.
const doors = () => 'gates' + (matchMedia('(min-aspect-ratio:3/2)').matches ? '' : matchMedia('(max-aspect-ratio:14/25)').matches ? '-p' : '-m');
const kept = []; // held on to, so that the page has them at once instead of asking the server again
export const warm = () => { for (const f of ['gates-s', doors(), 'banner', 'laurel', 'ring', 'frame', 'great']) { const i = new Image(); i.src = `${ART}${f}.webp`; kept.push(i); } };

// ---- the vault doors
export class Gates {
  constructor(word = 'Opening the vault') { this.el = h('div.gates', { role: 'status' }, h('div.gd.l', h('i')), h('div.gd.r', h('i')), h('div.gseam'), h('div.gp', this.word = h('p', word), h('div.gbar', this.bar = h('i')))); document.body.append(this.el); this.at = performance.now(); if (!still()) { audio.sfx('shut'); this.el.classList.add('shut'); } }
  progress(p) { this.bar.style.width = p * 100 + '%'; }
  fail(...x) { this.el.querySelector('.gp').replaceChildren(...x); }
  async open() { await wait(Math.max(0, 1.15 - (performance.now() - this.at) / 1000)); if (!this.el.isConnected) return; if (still()) { this.el.classList.add('fade'); await wait(.5); return this.el.remove(); } this.el.classList.add('lit'); audio.sfx('unlock'); await wait(.55); audio.sfx('gate'); this.el.classList.add('open'); setTimeout(() => this.el.remove(), 1900); await wait(.75); }
  remove() { this.el.remove(); }
}
// A commander's portrait set in the gold ring.
const medal = (g, id, key, cls = '') => { const e = h('div.medal', { class: cls, style: { '--pc': g.view.players[id].color } }, g.hero(id, key), h('i.mring')); return e; };
export const bossName = (g, id) => { const c = Object.values(g.view.cards).find(c => c.commander && c.owner === id && !c.hidden); return c ? cmdr.short(g.name(c)) : ''; };

// ---- before the first hand: everybody at the table, face to face
export async function versus(g) {
  const v = g.view, i0 = v.order.indexOf(v.me), ids = [...v.order.slice(i0), ...v.order.slice(0, i0)]; if (ids.length < 2 || v.solo || still()) return; let done; const over = new Promise(r => { done = r; }), two = ids.length === 2;
  const el = h('div.versus', { class: `n${ids.length}`, onclick: () => done() }, h('div.vsglow'), h('div.vsrow', ids.flatMap((id, k) => [two && k ? h('b.vsx', 'VS') : null, h('div.vsp', { style: { '--pc': v.players[id].color, '--k': k, '--from': two ? (k ? '60vw' : '-60vw') : k % 2 ? '40vh' : '-40vh' } }, medal(g, id, 'vs'), h('div.vsn', h('b', id === v.me ? 'You' : v.players[id].name), h('span', bossName(g, id)), shown(v.players[id].rank) == null ? '' : h('small.vsrk', pip(v.players[id].rank), rankOf(shown(v.players[id].rank)).title)))])), two ? '' : h('p.vst', `${['', '', '', 'Three', 'Four', 'Five', 'Six'][ids.length]} planeswalkers. One table.`));
  g.root.append(el); audio.sfx('versus'); speak('begin', .95); setTimeout(() => { el.classList.add('hit'); g.stage?.slam?.(.8); }, 820); setTimeout(done, 3600); await over; el.classList.add('off'); audio.sfx('sweep'); setTimeout(() => el.remove(), 520);
}
// ---- a new turn
export function turn(g, e) {
  const p = g.view.players[e.pid], me = e.pid === g.view.me, b = g.banner; b.replaceChildren(me ? h('div.bn', h('i.bimg'), h('div.bt', h('b', 'Your turn'), h('span', `Turn ${e.n}`)), h('i.bshine')) : h('div.bs', { style: { '--pc': p.color } }, medal(g, e.pid, 'turn'), h('div', h('b', `${p.name}’s turn`), h('span', `Turn ${e.n}`)))); b.style.setProperty('--pc', p.color); b.className = 'banner'; b.offsetWidth; b.className = `banner on ${me ? 'mine' : 'theirs'}`; if (me) { audio.sfx('banner'); if (!g.view.solo) speak('yourturn', .5); }
}
// ---- somebody is out
export function fallen(g, e, { mine, left, last }) {
  g.root.classList.add('cine'); clearTimeout(g.cine); g.cine = setTimeout(() => g.root.classList.remove('cine'), 1000 * Math.max(2, (g.board?.fallEnd || 0) - g.stage.t));
  const p = g.view.players[e.pid]; g.fell ||= []; if (!g.fell.some(f => f.pid === e.pid)) g.fell.push({ pid: e.pid, n: g.view.turn.n }); if (last) return; const lead = Math.max(0, (g.board?.fallEnd || 0) - g.stage.t);
  if (!mine) return void setTimeout(() => { if (g.view.status !== 'playing') return; g.banner.replaceChildren(h('div.bs.dead', { style: { '--pc': p.color } }, medal(g, e.pid, 'dead', 'broke'), h('div', h('b', `${p.name} has fallen`), h('span', left === 1 ? 'One player left standing' : `${left} players left`)))); g.banner.className = 'banner'; g.banner.offsetWidth; g.banner.className = 'banner on theirs long'; speak('out', .2); if (left === 2) speak('two', 4); }, Math.max(0, lead - 1.7) * 1000);
  g.vig.className = 'vig dead'; audio.sting(false); const place = left + 1, el = g.fellEl = h('div.fallen', { style: { '--pc': p.color } }, medal(g, e.pid, 'fell', 'broke big'), h('h2', 'You have fallen'), h('p', `${why(g.view, p)}You finished ${place}${['th', 'st', 'nd', 'rd'][place] || 'th'} of ${g.view.order.length}, on turn ${g.view.turn.n}.`), h('div.row.mid', btn('Keep watching', 'eye', () => { el.classList.add('off'); setTimeout(() => el.remove(), 400); }, 'go big'), btn('Leave the table', 'home', () => g.onleave(), 'big')));
  setTimeout(() => { if (g.view.status === 'playing' && g.root.isConnected) { g.root.append(el); speak('youout', .5); } }, still() ? 200 : Math.max(0, lead - .7) * 1000);
}
const why = (v, p) => p.life <= 0 ? 'Your life ran out. ' : p.poison >= 10 ? 'The poison took you. ' : cmdr.worst(p) >= cmdr.lethal(v) ? 'A commander struck you down. ' : '';
// ---- the last one standing
export async function finale(g, pid) {
  g.root.classList.add('finis');
  audio.calm(100); const v = g.view, p = v.players[pid], me = pid === v.me, fell = g.fell || [], mins = Math.max(1, Math.round((Date.now() - v.startedAt) / 60000)), rest = [...fell].reverse().map(f => f.pid).filter(i => i !== pid && v.players[i]), at = v.result?.place, order = at ? v.order.filter(i => i !== pid && at[i]).sort((a, b) => at[a] - at[b]) : [...rest, ...v.order.filter(i => i !== pid && !rest.includes(i))]; g.overEl?.remove(); g.fellEl?.remove(); const back = h('div.backres', btn('Back to the results', 'trophy', () => { back.remove(); g.root.classList.add('finis'); g.root.append(my); }, 'go')), shut = () => { my.remove(); g.vig.className = 'vig'; g.root.classList.remove('finis'); g.root.append(back); }, more = another(g, shut);
  const my = g.overEl = h('div.over', { class: !p ? 'draw' : me ? 'won' : 'lost', style: { '--pc': p?.color || '#f2c070' } });
  my.append(h('div.rays'), h('div.crown', h('i.laurel'), p ? medal(g, pid, 'over', 'big') : h('img.dcrest', { src: 'assets/gang/mark.webp', alt: '' })), h('h1', !p ? 'It’s a draw' : me ? 'Victory' : v.players[v.me] && !g.watch ? 'Defeat' : `${p.name} wins`), h('p.osub', !p ? (v.why === 'loop' ? 'The same triggers came back again and again, and nobody could stop them. By the rules, that’s a draw.' : 'Nobody leaves with the gold.') : me ? 'The vault is yours.' : `${p.name}${bossName(g, pid) ? ` and ${bossName(g, pid)}` : ''} take the vault.`.replace(/^(\S+) take/, '$1 takes')), order.length && p ? h('div.stand', ...order.map((id, k) => h('div.st1', { style: { '--pc': v.players[id].color } }, medal(g, id, 'end', 'broke'), h('span', h('b', id === v.me ? 'You' : v.players[id].name), at ? nth(at[id]) : rest.includes(id) || order.length === 1 ? `${k + 2}${['', '', 'nd', 'rd'][k + 2] || 'th'}` : 'Out')))) : '', verdict(v), h('div.ostats', stat(v.turn.n, v.turn.n === 1 ? 'turn' : 'turns'), stat(mins, mins === 1 ? 'minute' : 'minutes'), p ? stat(p.life, 'life left') : null), howItEnded(g), v.players[v.me] ? more : h('div.row.mid', btn('Look at the board', 'eye', shut, 'big'), btn('Leave', 'home', () => g.onleave(), 'big')));
  my.regroup = () => more.draw(); my.gone = () => back.remove();
  await (g.board?.finale || wait(1.2)); if (g.overEl === my && g.root.isConnected && g.view.status === 'ended') { g.root.append(my); setTimeout(() => { if (my.isConnected) my.querySelector('.pzrow.got')?.show(); }, still() ? 300 : 2600); audio.sfx(me ? 'coins' : 'toll', { v: .7 }); speak(!p ? 'stalemate' : me ? 'victory' : v.players[v.me] && !g.watch ? 'defeat' : 'out', .7); }
}
const stat = (n, l) => h('div', h('b', String(n)), h('span', l));
// ---- a commander arrives
export function herald(g, d, p, img, tint) { const e = h('div.cmdshow', { style: { '--pc': p.color, '--gc': tint } }, h('div.hrays'), h('div.hcard', img), h('div.htxt', h('span', p.id === g.view.me ? 'You call your commander' : `${p.name} calls their commander`), h('b', d.faces[0].name))); g.root.append(e); setTimeout(() => e.remove(), 2700); }

// ---- the feel of every button: a tick as you pass over it, a latch as you press it
let over = null;
export function feel() {
  addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const b = e.target.closest?.('button,a.btn,summary'); if (b === over) return; over = b; if (!b || b.disabled) return; audio.sfx(b.matches('.hc,.gc,.tile,.plate,.drw,.mat,.cth') ? 'hover' : 'tick'); }, { passive: true });
  addEventListener('pointerdown', e => { const b = e.target.closest?.('button'); if (!b || b.disabled || b.matches('.hc')) return; audio.sfx(b.matches('.go') && b.closest('.turnbox,.over,.fallen,.lgo,.mull') || b.matches('.plate') ? 'great' : 'press'); }, { passive: true, capture: true });
}
