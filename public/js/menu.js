// Everything outside a game: the strongbox on the table, playing with friends, your name, settings, and the menu you open during a game.
import { h, $, icon, btn, ibtn, sheet, ask, pips } from './ui.js';
import { prefs, savePrefs } from './store.js';
import { OFFLINE } from './api.js';
import { MATS, matUrl, faceUrl, portrait } from './art.js';
import { lookSheet, pickLook, worn } from './look.js';
import { soundPanel } from './sound.js';
import { paceSet, callSet } from './crier.js';
import { arenaSet } from './places.js';
import { tidy, stowed } from './tidy.js';
import { learnSheet } from './learn.js';
import { dieUrl, byHand } from './roller.js';
import { setTable } from './toys.js';
import { L, on, hello } from './league.js';
import { accountPage } from './account.js';
import { gem } from './power.js';
import { desk } from './gallery.js';
import { report, canReport } from './report.js';
import { myRank, hereList, isLeague, leagueTabs, crest } from './ladder.js';
import { LEAGUES } from '../shared/seasons.js';
import { struck, seal, boss } from './seal.js';
import { lookOf, picture } from './pics.js';
import { lately, unseen } from './prizes.js';
import * as audio from './audio.js';
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches, coarse = () => matchMedia('(pointer:coarse)').matches, wait = ms => new Promise(r => setTimeout(r, ms));
const M = 'assets/menu/', LEGAL = 'Unofficial fan-made software. Not approved or endorsed by Wizards of the Coast, who own Magic: The Gathering and its cards. Dragon Shield belongs to Arcane Tinmen, who aren’t part of this game either.';

// ---- pictures of commanders
// The illustration alone where Scryfall has one, otherwise that part of the whole card.
export function art(url) {
  if (!url) return h('i.noart', icon('cards')); const crop = /cards\.scryfall\.io/.test(url) && url.replace(/\/(small|normal|large|png|border_crop)\//, '/art_crop/').replace(/\.png/, '.jpg'), i = h('img', { class: crop ? 'crop' : 'whole', src: crop || url, alt: '', draggable: false, decoding: 'async' }); if (crop) i.onerror = () => { i.onerror = null; i.className = 'whole'; i.src = url; }; return i;
}
export const bossName = d => (boss(d)?.commander ? boss(d).def.name : d.cmd || '');
// A deck, shown as its commander in a gold frame.
export function tile(d, onclick, { on, warn, ci, url, power } = {}) {
  const c = boss(d), a = h('i.tart'); if (url) a.append(art(url)); else if (c) faceUrl(c.def, 0).then(u => a.replaceChildren(art(u))); else a.append(art());
  return h('button.tile', { type: 'button', class: on ? 'on' : '', 'aria-label': [d.name, bossName(d)].filter(Boolean).join(', '), 'aria-pressed': on == null ? null : String(!!on), onclick }, a, h('i.tfr'), h('b.tn', { class: d.name.length > 19 ? 'long' : '' }, d.name), ci && h('span.tc', pips(ci)), gem(power || (d.power?.n ? d.power : d)), warn && h('i.tw', { title: warn }, '!'));
}
export const plusTile = (label, onclick) => h('button.tile.plus', { type: 'button', onclick }, h('i.tart', icon('plus')), h('i.tfr'), h('b.tn', label));

// ---- the table everything lies on
let hall; const LIGHTS = { l: [[10.8, 18.7, 17, 0], [97.5, 48, 13, 1], [83.5, 80, 9, 2]], p: [[16, 17.1, 36, 0], [45, 83.6, 17, 2], [6, 105, 20, 1]] }; // the last number: which candles (toys.js)
export function backdrop() {
  if (hall) return hall; const glows = k => LIGHTS[k].map(([x, y, r, c], i) => h('i.glow', { class: k, dataset: { c }, style: { left: x + '%', top: y + '%', width: r + '%', animationDelay: -i * 1.7 + 's' } })), dust = h('canvas.motes'); hall = h('div.hall', { 'aria-hidden': 'true' }, h('div.desk', glows('l')), h('div.desk.up', glows('p')), h('div.shade'), dust); document.body.prepend(hall); if (calm()) return hall;
  if (!coarse()) addEventListener('pointermove', e => { const s = document.documentElement.style; s.setProperty('--mx', (e.clientX / innerWidth - .5).toFixed(3)); s.setProperty('--my', (e.clientY / innerHeight - .5).toFixed(3)); }, { passive: true });
  // dust in the candlelight
  const g = dust.getContext('2d'), P = Array.from({ length: 34 }, () => ({ x: Math.random(), y: Math.random(), r: .5 + Math.random() * 1.3, a: Math.random() * 7, v: .3 + Math.random() * .7 })); let last = 0;
  const draw = t => { requestAnimationFrame(draw); if (t - last < 40 || document.hidden || document.body.classList.contains('v-game')) return; const dt = Math.min(.1, (t - last) / 1000); last = t; const w = innerWidth, k = innerHeight; if (dust.width !== w || dust.height !== k) { dust.width = w; dust.height = k; } g.clearRect(0, 0, w, k); for (const p of P) { p.a += dt * p.v; p.y -= dt * .012 * p.v; p.x += Math.sin(p.a) * dt * .006; if (p.y < -.02) { p.y = 1.02; p.x = Math.random(); } g.globalAlpha = .16 + .3 * (.5 + .5 * Math.sin(p.a * 1.7)); g.fillStyle = '#ffd79a'; g.beginPath(); g.arc(p.x * w, p.y * k, p.r, 0, 7); g.fill(); } }; requestAnimationFrame(draw); return hall;
}
const loaded = () => Promise.race([wait(2500), Promise.all([...['box', 'seal0', 'seal1', 'plate1', 'plate2', 'plate3'].map(n => M + n + '.webp'), 'assets/gang/name.webp', M + (matchMedia('(max-aspect-ratio:4/5)').matches ? 'deskp' : 'desk') + '.webp'].map(u => { const i = new Image(); i.src = u; return i.decode().catch(() => {}); }))]);

// ---- the first screen
let been = false;
export async function home(app) {
  backdrop(); const [first] = await Promise.all([struck(app), loaded()]); const plate = (n, label, small, go) => h('button.plate', { type: 'button', class: 'p' + n, onclick: async e => { audio.unlock(); await leave(e.currentTarget); go(); } }, h('span', h('b', label), h('small', small)));
  // The box comes toward you as a plate is pressed, unless what opens is only a panel over it.
  const leave = async b => { if (calm() || b?.dataset.stay) return; el.classList.add('going'); await wait(230); setTimeout(() => el.classList.remove('going'), 1200); };
  const drawer = (cls, label, bg, go) => h('button.drw', { type: 'button', class: cls, onclick: async e => { audio.unlock(); await leave(e.currentTarget); go(); } }, h('i.dpic', bg), h('i.dfr'), h('b', label)), top = h('i.fill'), own = h('i.fill'), mat = id => h('img', { src: matUrl({ id }, true), alt: '', draggable: false }); top.append(mat('tiger')); own.append(lookOf(null, 'mat') === 'gang' ? mat('dragonslayer') : ((m, i) => (i ? h('img', { src: i, alt: '', draggable: false }) : mat(m)))(prefs.mat, prefs.mat?.url || picture(prefs.mat)));
  app.decks().then(ds => { const d = ds.find(x => x.id === prefs.deck) || ds[0], c = d && boss(d); if (c) faceUrl(c.def, 0).then(u => top.replaceChildren(art(u))); for (const x of ds.slice(0, 12)) if (boss(x)) faceUrl(boss(x).def, 0).then(art); }).catch(() => {}); // have the next screen's pictures ready
  const learned = prefs.learn?.done, P = [plate(1, 'Play', 'Against the computer', () => app.practice()), plate(2, 'Play Online', 'Find a match, or call your friends', () => friends(app)), plate(3, learned ? 'How to Play' : 'Learn to Play', learned ? 'Lesson, rules and every word' : 'New to Magic? Start here', () => learnSheet(app))]; P[1].dataset.stay = P[2].dataset.stay = 1;
  const el = h('main.home', { class: been ? '' : 'anew' }, h('div.box', h('i.bbody'), seal(app, first), h('h1', h('img', { src: 'assets/gang/name.webp', alt: 'Mana Mob', draggable: false })), P, drawer('d1', 'Decks', top, () => app.go('decks')), drawer('d2', 'My Cards', mat('islandofthedead'), () => app.go('cards')), drawer('d3', 'Your Setup', own, () => app.go('setup'))), h('footer.hbar', who(app), h('p.legal', h('span', LEGAL), h('button', { type: 'button', onclick: () => settings(null, 'about') }, 'Unofficial fan-made software')), h('div.hr', withNew(ibtn('Prizes', 'gift', () => app.go('prizes'), 'round')), ibtn('Community gallery', 'image', () => app.go('gallery'), 'round'), withCount(ibtn('Friends', 'users', () => app.go('friends'), 'round')), ibtn('Rankings', 'trophy', () => app.go('ranks'), 'round'), ibtn('Settings', 'gear', () => settings(null), 'round')))); been = true; const off = on(() => { if (!el.isConnected) return el.dataset.in && off(); el.querySelector('.mename')?.replaceWith(who(app)); withCount(el.querySelector('.hr>.ibtn:nth-child(3)')); withNew(el.querySelector('.hr>.ibtn')); soon(); }); const soon = () => setTimeout(() => el.isConnected && L.me && lately(app), 900); requestAnimationFrame(() => { el.dataset.in = 1; soon(); }); setTable(el, app); return el;
}
// How many prizes you haven't looked at yet.
const withNew = b => { const n = unseen().length; b.querySelector('.cnt')?.remove(); if (n) b.append(h('i.cnt', String(n))); b.setAttribute('aria-label', n ? `Prizes, ${n} new` : 'Prizes'); return b; };
// How many friends are waiting for an answer.
const withCount = b => { const n = L.asks.length + L.calls.length; b.querySelector('.cnt')?.remove(); if (n) b.append(h('i.cnt', String(n))); b.setAttribute('aria-label', n ? `Friends, ${n} waiting` : 'Friends'); return b; };
// Your name on a brass plate, with your rank.
function who(app) { const r = myRank(), b = h('button.mename', { type: 'button', 'aria-label': 'Your name, photo and look', onclick: () => app.go('setup') }, !prefs.face || prefs.face.startsWith?.('wiz:') ? h('i.mepic.noface', r?.badge || icon('crown')) : h('i.mepic', portrait({ face: prefs.face || 'wiz:purple', color: '#b08a4a' }), r?.badge), h('span', h('small', r?.title || 'Playing as'), h('b', prefs.name || 'Choose a name'))); return b; }

export function friends(app) {
  if (OFFLINE) return sheet('Play Online', h('p', 'Online tables are in the full game. This preview plays against the computer.'));
  const code = h('input.codein', { id: 'code', maxLength: 5, placeholder: '•••••', autocapitalize: 'characters', autocomplete: 'off', spellcheck: false, 'aria-label': 'Table code, five characters', oninput: () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); go.disabled = code.value.length !== 5; if (!go.disabled) go.focus({ preventScroll: true }); } }), go = h('button.btn.go', { type: 'submit', disabled: true }, 'Join'), join = c => { s.close(); app.join(c); };
  const wait = Object.values(L.looking || {}).reduce((a, n) => a + n, 0), s = sheet('Play Online', [h('button.mban', { type: 'button', onclick: () => { s.close(); app.find(); } }, h('span.mbc', LEAGUES.map(l => crest(l.b))), h('span', h('b', 'Find a match'), h('small', wait ? `${wait} ${wait === 1 ? 'player is' : 'players are'} looking right now` : 'Ranked, against decks as strong as yours')), icon('play')), h('h3.mor', 'Or play with friends'), h('div', hereList(app, () => s.close())), h('div.two', h('section', h('img', { src: M + 'flag.webp', alt: '' }), h('h3', 'Start a table'), h('p.dim', 'You get a link, a code and a picture to scan. Send any of them to up to five friends.'), btn('Start a table', 'plus', () => { s.close(); app.host(); }, 'go')), h('section', h('img', { src: M + 'key.webp', alt: '' }), h('h3', 'Join a table'), h('p.dim', 'Type the five-character code a friend sent you.'), h('form', { onsubmit: e => { e.preventDefault(); if (code.value.length === 5) join(code.value); } }, code, go), prefs.last && btn(`Go back to table ${prefs.last}`, 'undo', () => join(prefs.last), 'quiet')))], { wide: true, cls: 'friends' });
}

// ---- settings, the same from the first screen and from a game
const pick = (o, now, f) => { const q = h('div.seg', o.map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(k === now), onclick: e => { f(k); [...q.children].forEach(x => x.setAttribute('aria-pressed', String(x === e.currentTarget))); } }, l))); return q; };
export const tog = (label, id, on, f, p = {}) => h('label.tog', h('span', label), h('input', { type: 'checkbox', id, checked: on, onchange: e => f(e.target.checked), ...p }));
export function settings(g, at = 'sound') {
  const full = document.fullscreenEnabled && btn('Full screen', 'full', () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); s.close(); }, 'wide');
  const page = {
    sound: () => [soundPanel()],
    game: () => [paceSet(g), callSet(), h('div.callset', h('h3', 'Dice'), h('div.mydie', h('img', { src: dieUrl(worn(g?.app || globalThis.warhearth || {}, 'die')), alt: '' }), btn('Choose your die', null, e => { const pic = e.currentTarget.parentNode.querySelector('img'), app = g?.app || globalThis.warhearth; pickLook(app, 'die', () => { pic.src = dieUrl(worn(app, 'die')); }, { live: !g }); }, 'sm')), tog('Throw my own dice', 'set-dice', byHand(), x => savePrefs({ handDice: x }))), !g && !OFFLINE && h('div.callset', h('h3', 'Prices'), tog('Show what cards and decks cost', 'set-prices', prefs.prices !== false, x => savePrefs({ prices: x ? undefined : false }))), arenaSet(g), g?.tableSet?.()],
    look: () => [g && !g.net.lesson && btn('Tidy your screen', 'eyeoff', () => { s.close(); tidy(g); }, 'wide'), g && h('h3', 'Where you sit'), g?.viewSet(), h('h3', 'Graphics'), pick([['', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], prefs.quality || '', k => { savePrefs({ quality: k || undefined, noGlow: false }); if (k) g?.stage.setQuality(k); }), h('p.dim', 'Auto suits your device. Choose Low if the table stutters or your phone gets warm.'), h('h3', 'When someone else is playing'), tog('Follow their turn', 'set-watch', prefs.watch !== false, x => { savePrefs({ watch: x }); g?.watcher.look(); g?.redrawTurn(); g?.drawView(); }), tog('Hold up each card they play', 'set-shows', prefs.shows !== false, x => savePrefs({ shows: x })), tog('Look where things happen', 'set-follow', prefs.follow !== false, x => savePrefs({ follow: x })), full, g && !coarse() && btn('Keyboard shortcuts', 'star', () => { s.close(); g.help(); }, 'wide')],
    about: credits,
    account: () => accountPage(g?.app || globalThis.warhearth, () => s.close()),
  }, tabs = [...!g && !OFFLINE ? [['account', 'Account', 'user']] : [], ['sound', 'Sound', 'sound'], ['game', 'Game', 'cards'], ['look', 'Display', 'eye'], ['about', 'About', 'star']], body = h('div.spage'), nav = h('div.stabs', { role: 'tablist' }, tabs.map(([k, l, i]) => h('button', { type: 'button', role: 'tab', dataset: { k }, onclick: () => show(k) }, icon(i), l)));
  const show = k => { [...nav.children].forEach(b => b.setAttribute('aria-selected', String(b.dataset.k === k))); body.replaceChildren(...[page[k]()].flat(9).filter(Boolean)); body.scrollTop = 0; }, s = sheet('Settings', h('div.sets', nav, body), { wide: true, cls: 'settings' }); show(at); return s;
}
const credits = () => h('div.credits', h('p', LEGAL), canReport() && h('div.row', btn('Report a problem', 'flag', () => report(globalThis.warhearth?.game), 'quiet')), h('p', 'Card data, card pictures, mana symbols and the original card back come from Scryfall, and official deck lists from MTGJSON. Prices are TCGplayer’s, by way of Scryfall, and the past ones by way of MTGJSON (© 2018 – Present, Zach Halpern, MIT license). Public decks come from Archidekt, and the combos behind the power grades from Commander Spellbook.'), h('h3', 'Mana Mob'), h('p', 'The emblem, the wizards and their playmats were made for this game. The arenas, the strongbox and everything on the table were modelled for it in Blender.'), h('h3', 'Playmats'), h('ul', MATS.map(m => h('li', h('b', m.name), m.year ? `, ${m.by}, ${m.year}. ${m.home}` : `, ${m.by}`))), h('p.dim', 'The paintings are in the public domain or open access, except The Wild Hunt of Odin, photographed by Nasjonalmuseet and shared under CC BY 4.0. Each is cropped to the shape of a playmat.'), h('h3', 'Music and sound'), h('p', 'The music was written for this game and is played by recorded instruments from the VSCO 2 Community Edition orchestra (CC0). The dungeon master who announces the game and teaches the lesson is a computer voice, designed for this game with ElevenLabs. No real person was imitated. Sound effects are mixed from CC0 recordings, including Kenney’s casino and RPG sets.'), h('h3', 'Rules'), h('p', 'Enforced games run on Forge, the open-source rules engine (GPL-3).'), OFFLINE ? '' : [h('h3', 'Prices'), h('p', 'Card prices are TCGplayer’s, read once a day by way of Scryfall. TCGplayer hasn’t approved or endorsed this game.'), h('h3', 'Community pictures'), h('p', 'Shared by players, who say they made them or may share them. If one of them is yours and you didn’t share it, open it and press Report.'), btn('Owner’s desk', 'shield', () => desk(globalThis.warhearth), 'quiet small')]);

// ---- the menu during a game: a few big buttons, nothing to scroll
export function gameMenu(g, { leave = '' } = {}) {
  const v = g.view, row = (label, ic, f, cls = '') => btn(label, ic, () => { s.close(); f(); }, 'slab ' + cls);
  const s = sheet('Menu', h('div.gmenu', row('Back to the game', 'play', () => {}, 'go'), !g.net.lesson && stowed(g, () => s.close()), !g.net.lesson && row('Tidy your screen', 'eyeoff', () => tidy(g)), row('Settings', 'gear', () => settings(g)), !g.net.lesson && row('Your look', 'user', () => lookSheet(g.app || globalThis.warhearth, { game: true })), row('How to play', 'eye', () => g.how()), v.status === 'playing' && v.turn.n > 0 && !g.net.lesson && row('Throw your d20', 'die', () => g.roller.mineNow()), row('What happened', 'chat', () => g.crier.recap()), g.repeat && v.ask?.again && row('Repeat what you just did', 'redo', () => g.repeat.ask()), canReport() && row('Report a problem', 'flag', () => report(g)), g.friends?.() && row('Voice chat', 'mic', () => g.net.voice.panel()), v.solo && row('Start over', 'shuffle', () => g.prac.again()), v.host === v.me && !v.match && !v.solo && row('End game for everyone', 'shuffle', async () => { if (await ask('End this game for everyone?', { text: v.order.filter(i => !v.players[i].bot).length > 1 ? 'Everyone goes back to choosing decks. Nobody wins or loses rank points.' : 'You go back to choosing decks. If the game has got going, it counts as a loss.', ok: 'End game', bad: true })) g.act({ a: 'toLobby' }); }), row(v.solo ? 'Back to the deck' : 'Leave the table', v.solo ? 'back' : 'home', async () => { if (v.solo || await ask('Leave the table?', { text: leave, ok: 'Leave', bad: true })) g.onleave(); }, 'bad')), { cls: 'pause' }); return s;
}

// The bar over the decks and cards pages, and over the rankings.
export const bar = (app, cur, back) => h('nav.mbar', ibtn('Back', 'back', back || (() => app.go('home')), 'round'), h('div.mtabs', { class: isLeague(cur) ? 'three' : 'three four' }, (isLeague(cur) ? leagueTabs() : [['decks', 'Decks'], ['cards', [h('span.wd', 'My '), 'Cards']], ['setup', 'Setup'], ['gallery', 'Gallery', L.boss]]).map(([k, l, n]) => h('button', { type: 'button', class: k === cur ? 'on' : '', 'aria-current': k === cur ? 'page' : null, onclick: () => app.go(k) }, l, n ? h('i.cnt', String(n)) : ''))), ibtn('Settings', 'gear', () => settings(null), 'round'));
