// The end of a game: how it ended, and another one with the same people. Everybody says so for themselves, keeps their deck or takes another, and the next game starts once nobody's left to wait for.
import { h, icon, btn, sheet, rich } from './ui.js';
import * as store from './store.js';
import { OFFLINE } from './api.js';
import * as audio from './audio.js';
import { tile } from './menu.js';
import { identity, problems, finder } from './decks.js';
import { wearDeck } from './look.js';
import { priceOrder, priced } from './cost.js';
import { again as lookAgain } from './match.js';
import { ending } from '../shared/ending.js';
const slim = d => ({ name: d.name, cards: d.cards, tokens: d.tokens }), and = l => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);

// Which deck for the next game: your own, or one of the official ones. Tapping one is saying yes to another game with it.
export async function otherDeck(app, now, done) {
  const box = h('div.tiles', h('div.busy', h('div.ember'), h('p', 'Loading the decks…'))), seg = h('div.ltabs2'), s = sheet('Which deck this time?', [h('p.dim', 'Tap a deck to play the next game with it.'), seg, box], { wide: true }); let ds = await app.decks(), tab;
  const take = d => { store.savePrefs({ deck: d.id }); wearDeck(app, d); audio.sfx('play'); s.close(); done(d); }, by = priceOrder(() => draw()), here = { decks: () => app.decks(), go: async (_, id) => { const d = (await store.decks()).find(x => x.id === id); if (d) take(d); } };
  const own = () => ds.filter(d => !d.starter); tab = own().length ? 'mine' : 'official'; const draw = async () => {
    const my = tab, { list, cents } = await by.sort(my === 'mine' ? own() : ds.filter(d => d.starter)); if (my !== tab) return; seg.replaceChildren(...[['mine', `Your decks (${own().length})`], ['official', 'Official decks']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(tab === k), onclick: () => { tab = k; draw(); } }, l)));
    box.replaceChildren(...list.map(d => { const bad = problems(d)[0], t = priced(tile(d, () => take(d), { on: d.name === now, ci: identity(d), warn: bad }), cents(d)); return t; }), ...(my === 'mine' && !list.length ? [h('p.empty', 'You haven’t made a deck of your own yet.')] : []), ...(my === 'official' && !OFFLINE ? [btn('Every official deck', 'search', () => { s.close(); finder(here, '', 'official'); }, 'quiet')] : []));
  }; draw();
}
// What happened in the last turn, in a few lines that everyone at the table saw.
export function howItEnded(g) {
  const e = ending(g.crier?.story, g.view); if (!e) return null; const who = g.view.players[e.on];
  return h('button.endrecap', { type: 'button', 'aria-label': 'How it ended. Opens the whole game', onclick: () => g.crier.recap() }, h('b', `How it ended${who ? ` on ${e.on === g.view.me ? 'your turn' : `${who.name}’s turn`}${e.n ? ` (turn ${e.n})` : ''}` : ''}`), ...e.lines.map(l => h('span', { style: { '--pc': g.view.players[l.who]?.color || '#edbb5c' } }, rich(l.t))));
}
// Everything below the result: who's in for another game, and the buttons.
export function another(g, shut) {
  const app = globalThis.warhearth, v0 = g.view, met = !!v0.match, seats = v0.order.map(id => ({ id, name: v0.players[id].name, bot: v0.players[id].bot, color: v0.players[id].color })), people = seats.filter(p => !p.bot && p.id !== v0.me), el = h('div.rmatch'); let deck = null, sig;
  const say = (on, d) => g.act({ a: 'rematch', on, ...(d && { deck: slim(d) }) });
  el.draw = () => {
    const v = g.view, next = v.next || {}, mine = next[v.me], state = p => (next[p.id]?.left ? 'left' : next[p.id]?.in ? 'in' : v.players[p.id]?.connected === false ? 'away' : 'wait'), l = people.map(p => ({ ...p, st: state(p) })), key = JSON.stringify([mine, l.map(p => p.st), v.host, deck]); if (key === sig) return; sig = key;
    const wait = l.filter(p => p.st === 'wait').map(p => p.name), stay = l.filter(p => p.st !== 'left'), empty = people.length && !stay.length && !seats.some(p => p.bot), name = deck || v.players[v.me]?.deck?.name || app.wearing?.name, host = v.host === v.me;
    el.replaceChildren(...[people.length && h('div.rmwho', { role: 'status' }, l.map(p => h('span', { class: p.st, style: { '--pc': p.color } }, p.st === 'wait' ? h('em') : icon({ in: 'check', left: 'close', away: 'ban' }[p.st]), h('b', p.name), h('i', { in: 'wants a rematch', left: 'has left', away: 'lost the connection', wait: 'is deciding' }[p.st])))),
      h('div.row.mid', met && btn('Find another match', 'users', () => { g.onleave(); lookAgain(app); }, 'go big'), !empty && btn(mine?.in ? (wait.length ? 'You’re in' : 'Shuffling up…') : 'Rematch', mine?.in ? 'check' : 'shuffle', () => { audio.sfx(mine?.in ? 'tap2' : 'play'); say(!mine?.in); }, met ? 'big' : mine?.in ? 'big on' : 'go big', { 'aria-pressed': String(!!mine?.in) }), empty && host && btn('Set up a new table', 'users', () => g.act({ a: 'toLobby' }), met ? 'big' : 'go big')),
      h('p.rmsay', empty ? 'Everyone else has left.' : mine?.in && wait.length ? `Waiting for ${and(wait)}. Tap “You’re in” to take it back.` : name ? h('span', 'Your deck: ', h('b', name)) : '', !empty && people.length ? h('span.rmrank', met && !v0.match.casual ? 'A rematch is just for fun, so your rank stays the same.' : !met && v.settings.ranked ? 'The next game is ranked too.' : '') : '', !empty && h('button.link', { type: 'button', onclick: () => otherDeck(app, name, d => { deck = d.name; say(true, d); }) }, 'Change deck')),
      h('div.row.mid.rmmore', host && !met && !empty && btn('Change the table', 'gear', () => g.act({ a: 'toLobby' }), 'sm'), btn('Look at the board', 'eye', shut, 'sm'), btn('Leave', 'home', () => g.onleave(), 'sm'))].filter(Boolean));
  }; el.draw(); return el;
}
