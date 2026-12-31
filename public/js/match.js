// Finding opponents: pick a deck, wait in line for others of the same strength, and sit down together.
// Looking goes on in the background, so you can browse or play the computer meanwhile.
import { h, icon, btn, ibtn, sheet, toast } from './ui.js';
import { prefs as P, savePrefs } from './store.js';
import { OFFLINE } from './api.js';
import { portrait } from './art.js';
import { tile, plusTile, art, tog } from './menu.js';
import { problems, identity, addDeck } from './decks.js';
import { priceOrder, priced } from './cost.js';
import { grade, ready as canGrade } from './power.js';
import { bandOf } from '../shared/power.js';
import { leagueOf } from '../shared/seasons.js';
import { rankOf, newKey } from '../shared/ranks.js';
import { badge, shown, crest } from './ladder.js';
import * as lg from './league.js';
import * as audio from './audio.js';
const { L } = lg, WANT = [['any', 'Any number'], ['duel', '2 players'], ['pod', '3 or 4']], many = (n, w) => `${n} ${n === 1 ? w : w + 's'}`, clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fit = d => problems(d).filter(x => !/may not be able/.test(x))[0], slim = d => ({ name: d.name, tokens: (d.tokens || []).slice(0, 60), cards: d.cards.map(c => ({ q: c.q, commander: !!c.commander, def: { name: c.def.name, id: c.def.id } })) });

// ---- standing in line
const S = { state: null, app: null, deck: null, band: 0, since: 0, here: {}, offer: null }; let ws, timer, tries = 0, lock, title, found, pill, ticking; const subs = new Set();
export const looking = () => S.state === 'look' || S.state === 'offer';
const tell = () => { for (const f of [...subs]) f(); drawPill(); drawFound(); };
const sheeted = () => document.querySelector('.sheetwrap:not(.off) .sheet.match');
const say = m => ws?.readyState === 1 && ws.send(JSON.stringify(m)), ask = () => say({ t: 'look', key: P.key, name: P.name, deck: slim(S.deck), want: P.want || 'any', near: !!P.near });
function open() {
  clearTimeout(timer); const my = ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws?look'); my.onopen = () => { tries = 0; ask(); }; my.onmessage = e => { if (my === ws) hear(JSON.parse(e.data)); };
  my.onclose = () => { if (my !== ws || !looking()) return; S.lost = true; tell(); timer = setTimeout(open, Math.min(5000, 500 * 2 ** tries++)); };
}
async function begin(app, deck) {
  audio.unlock(); if (!await app.needName()) return false; if (!P.key) { await lg.soon(2500); if (!P.key) savePrefs({ key: newKey() }); }
  Object.assign(S, { state: 'look', app, deck, band: bandOf(grade(deck.cards).power), since: Date.now(), here: L.looking || {}, offer: null, lost: false }); audio.sfx('play'); open(); awake(true); clearInterval(ticking); ticking = setInterval(() => { for (const e of document.querySelectorAll('.mtime')) e.textContent = clock(Date.now() - S.since); }, 500); tell(); return true;
}
// Leaves the line. `quiet` when it's because something else has begun.
export function stop(quiet) { if (!looking()) return; say({ t: 'stop' }); over(); if (!quiet) audio.sfx('tap2', { v: .6 }); }
function over() { S.state = null; S.offer = null; const w = ws; ws = null; clearTimeout(timer); clearInterval(ticking); setTimeout(() => w?.close(), 200); awake(false); ring(false); tell(); }
// A phone that falls asleep would lose its place.
async function awake(on) { try { if (!on) { await lock?.release(); lock = null; } else if (document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch { /* the device decides */ } }
document.addEventListener('visibilitychange', () => { if (looking() && document.visibilityState === 'visible') { awake(true); if (ws?.readyState > 1) open(); } });
function ring(on) { if (on) { title ??= document.title; document.title = 'Match found!'; audio.sfx('banner', { v: .9 }); navigator.vibrate?.([120, 80, 120]); } else if (title != null) { document.title = title; title = null; } }
function hear(m) {
  S.lost = false; if (m.t === 'go') return sit(m.code);
  if (m.t === 'offer') { const fresh = !S.offer; S.state = 'offer'; S.offer = { ...m, until: performance.now() + m.ms }; if (fresh) ring(true); return tell(); }
  if (m.t !== 'look') return; const had = S.offer; S.offer = null; if (had) ring(false);
  if (m.state === 'stopped') { if (S.state) over(); if (m.why === 'bad') toast(m.message, true); else if (m.why === 'missed') toast('You didn’t answer in time, so you’re not looking any more.', true); return; }
  S.state = 'look'; Object.assign(S, { since: Date.now() - m.waited, band: m.band, here: m.here }); if (had && m.note === 'again') toast('Someone didn’t make it. You’re back at the front of the line.'); if (m.note === 'full') toast('Every table is taken right now. You keep your place.'); tell();
}
// Everyone said yes. Whatever game against the computer is still going ends here, without counting.
async function sit(code) { const app = S.app; over(); for (const s of document.querySelectorAll('.sheetwrap')) s.remove(); if (app.net) app.leave(); audio.sfx('gate', { v: .8 }); S.last = code; await app.join(code); }
// The others never sat down, so the search goes on with the same deck.
export async function again(app) { const d = S.deck || (await app.decks()).find(x => x.id === P.deck); if (!d) return finder(app); await begin(app, d); finder(app); }

// ---- what shows while you do something else
function drawPill() {
  pill ||= document.body.appendChild(h('div.mpill', { role: 'status' })); const on = S.state === 'look' && !sheeted(); pill.hidden = !on; if (!on) return;
  pill.replaceChildren(h('button.mpb', { type: 'button', 'aria-label': 'Looking for a match. Open.', onclick: () => finder(S.app) }, crest(S.band), h('span', h('b', S.lost ? 'Reconnecting…' : 'Looking for a match'), h('small.mtime', clock(Date.now() - S.since)))), ibtn('Stop looking', 'close', () => stop(), 'round'));
}
function drawFound() {
  const o = S.offer; if (!o) { found?.remove(); found = null; return; } if (!found) { found = h('div.mfound', { role: 'alertdialog', 'aria-label': 'Match found' }); document.body.append(found); }
  const l = o.bands.map(leagueOf), left = Math.max(0, o.until - performance.now()); if (found.dataset.k === `${o.n}${o.yes}${o.mine}`) return; const first = !found.dataset.k; found.dataset.k = `${o.n}${o.yes}${o.mine}`;
  const box = h('div.mfb', { class: first ? 'in' : '' }, h('div.mfc', o.bands.map(b => crest(b))), h('h2', 'Match found'), h('p', `${many(o.n, 'player')} · ${l.map(x => x.name).join(' and ')} league`), h('div.mseats', Array.from({ length: o.n }, (_, i) => h('i', { class: i < o.yes ? 'on' : '' }, icon(i < o.yes ? 'check' : 'user')))), h('div.mbarn', h('i', { style: { animationDuration: '20s', animationDelay: `-${20 - left / 1000}s` } })), o.mine ? h('p.mwait', 'Waiting for the others…') : h('div.mfa', btn('Play', null, () => { audio.unlock(); audio.sfx('coins', { v: .7 }); say({ t: 'answer', yes: true }); }, 'go big'), btn('Not now', null, () => { say({ t: 'answer', yes: false }); over(); }, 'quiet')), S.app.net ? h('p.dim', 'Your game against the computer ends without counting.') : '');
  found.replaceChildren(box); if (!o.mine) box.querySelector('.go')?.focus({ preventScroll: true });
}

// ---- choosing what to play
export async function finder(app) {
  if (OFFLINE) return sheet('Find a match', h('p', 'Playing other people is in the full game. This preview plays against the computer.'), { cls: 'match' }); if (sheeted()) return;
  const box = h('div.mbox', h('div.busy', h('div.ember'))), s = sheet('Find a match', box, { wide: true, cls: 'match', onclose: () => { subs.delete(draw); setTimeout(drawPill); } }); let ds, d, shown, cents = () => 0; const by = priceOrder(() => order()), order = async () => { const r = await by.sort(ds); shown = r.list; cents = r.cents; delete box.dataset.seen; draw(); }; function draw() { if (!ds) return; box.dataset.on = looking() ? 'look' : 'pick'; box.replaceChildren(...(looking() ? line() : form()).flat(9).filter(Boolean)); }
  subs.add(draw); drawPill(); lg.hello().then(draw); await canGrade(); ds = await app.decks(); d = looking() ? S.deck : ds.find(x => x.id === P.deck) || ds[0]; shown = ds; draw(); if (by.now()) order();
  function form() {
    const g = grade(d.cards), b = bandOf(g.power), l = leagueOf(b), me = L.me?.lg?.[b], bad = fit(d), n = Object.values(L.looking || {}).reduce((a, x) => a + x, 0), same = L.looking?.[b] || 0;
    const strip = h('div.mdecks', plusTile('Add a deck', () => { s.close(); addDeck({ decks: () => app.decks(), go: async (_, id) => { savePrefs({ deck: id }); finder(app); } }); }), shown.map(x => priced(tile(x, () => { d = x; savePrefs({ deck: x.id }); audio.sfx('tap2', { v: .5 }); const at = box.querySelector('.mdecks').scrollLeft; draw(); box.querySelector('.mdecks').scrollLeft = at; }, { on: x === d, ci: identity(x), warn: fit(x) }), cents(x))));
    if (!box.dataset.seen) { box.dataset.seen = 1; requestAnimationFrame(() => { const t = strip.querySelector('.tile.on'); if (t) strip.scrollLeft = t.offsetLeft - strip.clientWidth / 2 + t.offsetWidth / 2; }); }
    return [h('div.dsel.top', h('h3', 'Your deck'), by.el), strip, h('div.mlg', { dataset: { b }, style: { '--lc': l.color } }, crest(b), h('div', h('small', `Power ${g.power}`), h('b', `${l.name} league`), h('span', `You’ll meet decks of power ${l.power.replace('–', ' to ')}.`)), h('div.mrk', badge(me?.p || 0), h('small', me?.n ? rankOf(me.p).title : 'Not ranked yet'))), bad ? h('p.lwarn', bad) : null,
      h('div.mopts', h('div', h('h3', 'Players'), h('div.seg', WANT.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String((P.want || 'any') === k), onclick: () => { savePrefs({ want: k }); draw(); } }, t)))), h('div', tog('Also look one league up or down', 'mt-near', !!P.near, x => { savePrefs({ near: x }); }), h('p.dim', 'Finds a game sooner. A game between two leagues counts for your all-time rank only.'))),
      h('div.mgo', h('div.startb', btn('Find a match', null, async e => { e.currentTarget.disabled = true; if (!await begin(app, d)) draw(); }, 'go', { disabled: !!bad })), h('p.dim', { role: 'status' }, same ? `${many(same, 'player')} looking in this league right now.` : n ? `Nobody is looking in this league right now. ${many(n, 'player')} in the others.` : 'Nobody else is looking right now. You can play the computer while you wait.'))];
  }
  function line() { const l = leagueOf(S.band), o = Math.max(0, (S.here[S.band] || 1) - 1), rest = Object.entries(S.here).filter(([b]) => +b !== S.band).reduce((a, [, x]) => a + x, 0); return [h('div.mlook', { style: { '--lc': l.color } }, h('div.mseek', h('i'), h('i'), crest(S.band)), h('b.mtime', clock(Date.now() - S.since)), h('h3', S.lost ? 'Reconnecting…' : 'Looking for a match'), h('p', `${S.deck.name}, ${l.name} league`), h('p.dim', o ? `${many(o, 'other player')} in line with you.` : rest ? `You’re the only one in this league right now. ${many(rest, 'player')} in the others.` : 'You’re the first in line. It can take a while when few people are here.')), h('div.mwhile', !app.net && btn('Play the computer meanwhile', 'cpu', () => { s.close(); app.practice(); }, 'go'), btn('Keep looking in the background', 'back', () => s.close()), btn('Stop looking', 'close', () => { stop(); }, 'quiet')), h('p.dim.mhint', 'Keep the game open. You’ll hear a horn when a match is found.')]; }
}

// ---- everyone sitting down
export class Meet {
  constructor(app, v) { this.app = app; this.el = h('main.meet', { 'aria-label': 'Your match' }); this.update(v); }
  update(v) {
    const m = v.match, l = leagueOf(m.band), here = v.order.map(i => v.players[i]), all = here.length >= m.n; if (this.n && here.length > this.n) audio.sfx('join'); this.n = here.length; const seen = this.seen ||= new Set();
    const who = p => { const c = p.deck?.commanders?.[0], mine = p.id === v.me, isNew = !seen.has(p.id); seen.add(p.id); return h('figure.mv', { class: [mine && 'you', isNew && 'in'].filter(Boolean).join(' '), style: { '--pc': p.color } }, h('i.mva', c?.img ? art(c.img) : portrait(p)), h('i.mvf'), h('figcaption', h('b', mine ? 'You' : p.name), h('span', c?.name || p.deck?.name || ''), shown(p.rank) != null || p.rank?.lg != null ? h('small', badge(p.rank.lg ?? shown(p.rank)), rankOf(p.rank.lg ?? shown(p.rank)).title) : '')); };
    this.el.style.setProperty('--lc', l?.color || '#f2c070'); this.el.replaceChildren(ibtn('Leave', 'back', () => this.app.leave(), 'round mvx'), h('header', l ? crest(l.b) : '', h('div', h('small', l ? 'League match' : 'Match'), h('h1', l ? `${l.name} league` : 'Two leagues meet'))), h('div.mvs', { dataset: { n: m.n } }, here.map(who), m.n === 2 ? h('i.mvv', { 'aria-hidden': 'true' }, 'vs') : '', Array.from({ length: Math.max(0, m.n - here.length) }, () => h('figure.mv.free', h('i.mva', h('div.ember')), h('i.mvf'), h('figcaption', h('b', 'On their way'))))), h('p.mvn', { role: 'status' }, v.starting ? [h('div.ember'), 'Shuffling up…'] : all ? 'Everyone is here' : `Waiting for ${many(m.n - here.length, 'more player')}`));
  }
}
