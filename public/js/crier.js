// The table's voice. Says what happens as it happens, in words and out loud, and remembers it for anyone who missed it.
import { h, btn, ibtn, icon, sheet, rich } from './ui.js';
import { cardImg } from './art.js';
import { prefs, savePrefs } from './store.js';
import { means, word, wordsIn, WORDS, GROUPS } from '../shared/words.js';
import { PACES, paceOf } from '../shared/pace.js';
import * as audio from './audio.js';
import { hides, show } from './tidy.js';
import { still as lessMotion } from './comfort.js';
export const ICONS = { proliferate: 'up', counter: 'plus', pcounter: 'skull', token: 'portal', cast: 'bolt', trigger: 'star', land: 'mountain', attack: 'sword', hit: 'sword', block: 'shield', damage: 'bolt', life: 'heart', draw: 'cards', mill: 'trash', scry: 'eye', surveil: 'eye', wipe: 'wave', destroy: 'shatter', sacrifice: 'skull', exile: 'mote', bounce: 'hand', monarch: 'crown', initiative: 'flag', steal: 'user', out: 'skull', roll: 'die', countered: 'close', daynight: 'moon', extraturn: 'redo', again: 'redo', ramp: 'mountain', transform: 'shuffle', attach: 'shield', goad: 'sword', fight: 'sword', tutor: 'search', shuffle: 'shuffle', discard: 'trash', home: 'crown', reanimate: 'undo', recover: 'hand', mend: 'check' };
const small = () => innerWidth <= 600 || innerHeight <= 480, KEEP = 160;
export const loud = () => !hides('calls'), spoken = () => prefs.voice !== false;
export class Crier {
  constructor(game) { this.g = game; this.story = []; this.rows = []; this.el = h('div.crier', { role: 'log', 'aria-live': 'polite', 'aria-label': 'What’s happening' }); }
  hear(lines, events) {
    const g = this.g, v = g.view; if (events.some(e => e.e === 'start')) { this.story = []; this.rows.forEach(r => r.el.remove()); this.rows = []; } if (events.some(e => e.e === 'turn' && e.pid === v.me)) this.missed(); const life = v.players[v.me]?.life, low = life > 0 && life <= Math.max(5, (v.settings?.life || 40) / 4); if (low && this.life > life && !this.low && spoken()) setTimeout(() => audio.voice('lowlife', true), 1300); this.low = low; this.life = life;
    if (!lines.length) return this.place(); for (const l of lines) { const c = v.cards[(l.iids || [])[0]] || g.was?.cards[(l.iids || [])[0]] || v.cards[l.src]; Object.assign(l, { turn: v.turn.n, on: v.turn.active, def: g.def(c), face: c?.face || 0 }); this.story.push(l); } if (this.story.length > KEEP) this.story.splice(0, this.story.length - KEEP);
    const big = lines.filter(l => l.big && !l.quiet && !['out', 'win', 'hit'].includes(l.k)), say = [...lines.filter(l => l.big && !l.quiet), ...lines].find(l => l.say && l.k !== 'out'); if (say && spoken()) audio.voice(say.say, !!say.big); if (!loud()) return;
    // The biggest thing is written across the table. The rest goes in the running list.
    const top = big[0]; if (top && !events.some(e => ['turn', 'out'].includes(e.e))) g.notice(top.t, top.s || '', v.players[top.who]?.color || '#edbb5c', 'say');
    const rest = lines.filter(l => !l.quiet && !l.shown && l !== top && l.k !== 'out' && !(l.k === 'cast' && l.who === v.me) && !(l.small && l.who === v.me) && !(small() && ['cast', 'trigger'].includes(l.k) && v.stack.length)), room = small() ? 2 : 4; for (const l of rest.slice(0, room)) this.row(l, v); if (rest.length > room) this.rows.at(-1)?.el.querySelector('p')?.append(h('small', ` and ${rest.length - room} more`)); this.place();
  }
  row(l, v) {
    const g = this.g, d = l.def, calm = g.net.pace === 'slow' || g.net.pace === 'step', el = h('button.cry', { type: 'button', class: l.k === 'life' ? 'lifes' : l.k, style: { '--pc': v.players[l.who]?.color || '#edbb5c' }, onclick: () => this.recap() }, h('i.cryp', d ? cardImg(d, l.face, { eager: true }) : icon(ICONS[l.k] || 'star')), h('p', h('b', rich(l.t)), l.s && !small() ? h('span', rich(l.s)) : null)), row = { el, at: performance.now() };
    this.el.prepend(el); this.rows.push(row); const room = small() ? 2 : 4; while (this.rows.length > room) this.rows.shift().el.remove(); setTimeout(() => { el.classList.add('off'); setTimeout(() => { el.remove(); this.rows = this.rows.filter(r => r !== row); }, 320); }, (calm ? 7000 : 4600) + Math.min(2500, (l.s || '').length * 14));
  }
  // The list hangs under the turn bar, or under the stack while a spell is waiting there.
  place(again) { const s = this.g.stackBox, on = s.classList.contains('on'), r = on && s.getBoundingClientRect(), box = this.el.getBoundingClientRect(); this.el.style.top = ''; if (r && box.width && r.right > this.el.offsetLeft && r.left < this.el.offsetLeft + this.el.offsetWidth) this.el.style.top = r.bottom + 16 + 'px'; if (!again) { clearTimeout(this.later); this.later = setTimeout(() => this.place(true), 320); } }
  // Your turn has come round: offer the short version of what everyone else did.
  missed() { const v = this.g.view, i = this.story.findLastIndex(l => l.on === v.me), n = this.story.slice(i + 1).filter(l => !l.small).length; this.back?.remove(); if (n < 4 || !loud()) return; const e = this.back = h('button.cry.missed', { type: 'button', onclick: () => { e.remove(); this.recap(); } }, h('i.cryp', icon('eye')), h('p', h('b', 'What did I miss?'), h('span', `${n} things happened since your last turn`))); this.el.append(e); setTimeout(() => e.remove(), 14000); }
  recap() {
    const g = this.g, v = g.view, me = v.me, turns = []; for (const l of this.story) { if (turns.at(-1)?.n !== l.turn) turns.push({ n: l.turn, on: l.on, l: [] }); turns.at(-1).l.push(l); } const body = h('div.recap');
    for (const t of turns.reverse().slice(0, 12)) { const p = v.players[t.on]; body.append(h('h3', { style: { '--pc': p?.color } }, t.on === me ? 'Your turn' : `${p?.name || 'Someone'}’s turn`, h('small', ` Turn ${t.n}`)), ...t.l.map(l => h('button.rec', { type: 'button', class: l.big ? 'big' : '', style: { '--pc': v.players[l.who]?.color }, onclick: () => { if (l.def) sheet(l.def.faces[l.face]?.name || l.t, h('div.one', cardImg(l.def, l.face, { eager: true }), h('div.grp', h('p.ctext', rich(l.def.faces[l.face]?.text || '')), wordList(l.def.faces[l.face]?.text)))); } }, h('i.cryp', l.def ? cardImg(l.def, l.face, { eager: true }) : icon(ICONS[l.k] || 'star')), h('p', h('b', rich(l.t)), l.s ? h('span', rich(l.s)) : null)))); }
    sheet('What happened', [paceSet(g), turns.length ? body : h('p.empty', 'Nothing yet. Everything that happens at the table will be listed here, newest first.')]);
  }
}
// How fast the computer players go. In an enforced game it's yours alone. Otherwise the host sets it for the table.
export function paceSet(g) {
  const net = g?.net, v = net?.view, bound = net?.online && v && !v.rules && v.status !== 'lobby' && v.host !== v.me, note = h('p.dim'), now = () => (bound ? paceOf(v.settings?.pace) : paceOf(prefs.pace)), draw = () => { [...seg.children].forEach((b, i) => b.setAttribute('aria-pressed', String(PACES[i][0] === now()))); note.textContent = bound ? `${v.players[v.host]?.name || 'The host'} sets this for the table.` : PACES.find(p => p[0] === now())[2]; };
  const seg = h('div.seg.pace', { role: 'group', 'aria-label': 'Speed of the computer players' }, PACES.map(([k, l]) => h('button', { type: 'button', disabled: bound, onclick: () => { const was = prefs.pace; savePrefs({ pace: k }); if (net?.online && v?.host === v?.me) net.act({ a: 'settings', pace: k }); if (was === 'step' && k !== 'step') net?.next?.(); draw(); } }, l))); draw();
  return h('div.paceset', h('h3', 'Speed of the computer players'), seg, note);
}
export const callSet = () => h('div.callset', h('h3', 'Announcements'), h('label.tog', h('span', 'Show what happens on the table'), h('input', { type: 'checkbox', id: 'set-calls', checked: loud(), onchange: e => show('calls', e.target.checked) })), h('label.tog', h('span', 'Say it out loud'), h('input', { type: 'checkbox', id: 'set-voice', checked: spoken(), onchange: e => { savePrefs({ voice: e.target.checked }); if (e.target.checked) audio.voice('proliferate', true); } })));
// The words on one card that a newcomer might not know. Tap one and it's explained.
export function wordList(text) { const l = wordsIn(text).slice(0, 6); return l.length ? h('div.words', l.map(k => h('details', { ontoggle: e => e.target.open && e.target.scrollIntoView({ block: 'nearest', behavior: lessMotion() ? 'auto' : 'smooth' }) }, h('summary', word(k)[1]), h('p', means(k))))) : null; }
// Every word, with a search box.
export function wordBook(find = '') {
  const box = h('div.book'), draw = q => { const t = q.trim().toLowerCase(), hit = WORDS.filter(w => !t || (w[1] + ' ' + w[4]).toLowerCase().includes(t)).sort((a, b) => t && b[1].toLowerCase().startsWith(t) - a[1].toLowerCase().startsWith(t)); box.replaceChildren(...(hit.length ? GROUPS.map(g => [g, hit.filter(w => w[2] === g)]).filter(x => x[1].length).flatMap(([g, l]) => [h('h3', g), h('dl', l.flatMap(w => [h('dt', w[1]), h('dd', w[4])]))]) : [h('p.empty', 'That word isn’t in the list. Try part of it.')])); }, inp = h('input', { id: 'word-q', type: 'search', value: find, placeholder: 'Flying, proliferate, the stack…', 'aria-label': 'Find a word', autocomplete: 'off', oninput: () => draw(inp.value) }); draw(find); return h('div', inp, box);
}
