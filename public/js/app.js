import { h, icon, btn, toast, sheet, ask } from './ui.js';
import * as store from './store.js';
import { api, OFFLINE } from './api.js';
import { Online, Local } from './net.js';
import { Game } from './hud.js';
import { RuledGame } from './ruled.js';
import { MATS } from './art.js';
import { decksView, builderView, collectionView } from './decks.js';
import { home, bar, backdrop } from './menu.js';
import { Lobby } from './lobby.js';
import { starters } from './official.js';
import { feel, warm } from './show.js';
import * as audio from './audio.js';
const root = document.getElementById('app'), P = store.prefs;
if (!P.name) store.savePrefs({ name: '' }); if (P.look !== 3) store.savePrefs({ look: 3, sleeve: P.look === 2 && P.sleeve ? P.sleeve : 'classic', mat: P.mat === 'vesuvius' ? 'gang' : P.mat }); if (!P.mat || (typeof P.mat === 'string' && !P.mat.startsWith('my-') && !MATS.some(m => m.id === P.mat))) store.savePrefs({ mat: 'gang' }); if (!P.sleeve) store.savePrefs({ sleeve: 'classic' });
// The mat I play on: a painting, a card's art with its artist, or my own picture.
async function matFor(online) { const id = P.mat; if (id?.url) return id; if (!String(id).startsWith('my-')) return { id }; const m = (await store.get('mats', [])).find(x => x.id === id); if (!m) return { id: 'vesuvius' }; if (!online) return { url: m.data }; try { return { url: await api.upload(await (await fetch(m.data)).blob()) }; } catch { return { id: 'vesuvius' }; } }
const allDecks = async () => { const s = await starters(); return Object.assign([...await store.decks(), ...s.decks], { starters: s.decks, note: s.note }); };
// A starter deck nobody at the table has yet, for the next practice opponent.
const nextDeck = async v => { const { decks } = await starters(), used = v.order.map(i => v.players[i].deck?.name); return decks.find(d => !used.includes(d.name)) || decks[v.order.length % decks.length]; };
const rivals = () => ['stormdragon', 'dragonslayer', 'shipwreck', 'avenger'].filter(m => m !== P.mat).slice(0, 3);
const slim = d => ({ name: d.name, cards: d.cards, tokens: d.tokens });
const app = {
  net: null, game: null, tick: 0, decks: allDecks, nextDeck, matFor, pickArt: t => pickArt(t),
  async go(name, arg) {
    if (this.net) return; const my = ++this.tick, hash = '#' + (name === 'home' ? '' : name === 'deck' ? 'deck-' + arg : name); if (location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + (hash === '#' ? '' : hash)); backdrop();
    const v = await ({ home: () => home(this), decks: () => decksView(this), deck: () => builderView(this, arg), cards: () => collectionView(this) }[name] || (() => home(this)))(); if (my !== this.tick) return; document.body.className = 'v-' + name; if (name !== 'home') v.classList.add('enter'); root.replaceChildren(name === 'home' ? '' : bar(this, name === 'deck' ? 'decks' : name, name === 'deck' ? () => this.go('decks') : null), v); scrollTo(0, 0);
  },
  async needName() { if (P.name?.trim()) return true; const n = await ask('What should we call you?', { input: { placeholder: 'Your name', max: 24 }, ok: 'Sit down' }); if (!n?.trim()) return false; store.savePrefs({ name: n.trim() }); return true; },
  async host() { audio.unlock(); this.solo = false; if (!await this.needName()) return; try { const { code } = await api.createRoom(); this.join(code); } catch (e) { toast(e.message, true); } },
  async join(code, solo) { audio.unlock(); this.solo = !!solo; if (this.net || !await this.needName()) return; const net = new Online(code, { name: P.name.trim(), mat: await matFor(true), sleeve: P.sleeve, die: P.die }); this.connect(net); history.replaceState(null, '', location.pathname + '#' + code); },
  async practice() { audio.unlock(); if (this.net) return; this.solo = true; if (!OFFLINE) { try { if ((await api.info()).rules) return this.practiceRules(); } catch { /* play in this browser instead */ } } const net = new Local({ name: P.name?.trim() || 'You', mat: await matFor(false), sleeve: P.sleeve, die: P.die }); this.connect(net); const ds = await allDecks(), d = ds.find(x => x.id === P.deck) || ds.starters[0]; if (this.net !== net) return; net.act({ a: 'setDeck', deck: slim(d) }); net.act({ a: 'ready', v: true }); const rest = [...ds.starters.filter(x => x.name !== d.name), ...ds.starters]; rivals().forEach((mat, i) => net.act({ a: 'addBot', deck: slim(rest[i]), mat })); },
  // Practice under the full rules runs on the server, against opponents the rules engine plays.
  async practiceRules() {
    if (!await this.needName()) return; try { const { code } = await api.createRoom(); await this.join(code, true); } catch (e) { return toast(e.message, true); } const net = this.net; if (!net) return; const s = await starters(); for (let i = 0; i < 60 && !net.view; i++) await new Promise(r => setTimeout(r, 100)); if (this.net !== net || !net.view) return;
    const d = (await allDecks()).find(x => x.id === P.deck) || s.decks[0], rest = s.decks.filter(x => x.id !== d?.id); if (d) { net.act({ a: 'setDeck', deck: slim(d) }); net.act({ a: 'ready', v: true }); } rivals().forEach((mat, i) => rest[i] && net.act({ a: 'addBot', deck: slim(rest[i]), mat }));
  },
  resume(s) { const net = new Local({}, s); this.connect(net); },
  connect(net) {
    backdrop(); this.net = net; this.tick++; document.body.className = 'v-lobby'; root.replaceChildren(h('div.busy.full', h('div.ember'), h('p', 'Finding your seat…'))); let gone = null;
    net.on('error', (m, fatal, soft) => { if (this.game && soft && !fatal) return this.game.refused(m, soft); if (this.game && !fatal) audio.sfx('deny'); toast(m, true); if (fatal) this.leave(); }).on('note', (m, kind) => { if (m) toast(m, kind === 'bad'); else if (kind === 'no' && performance.now() - (this.noAt || 0) > 900) { this.noAt = performance.now(); this.game ? this.game.refused(this.game.ask?.text ? `The game is waiting for something else: ${this.game.ask.text}` : 'That can’t be done right now.') : toast('You can’t do that.'); } }).on('link', ok => { gone?.remove(); gone = null; if (!ok) { gone = h('div.offline', { role: 'status' }, 'Connection lost. Reconnecting…'); document.body.append(gone); } }).on('queue', () => this.game?.queue()).on('state', (v, ev, lines) => { if (v.status === 'lobby') { audio.mood('menu'); if (this.lob && ev?.length === 0 && this.seated && v.order.length > this.seated) audio.sfx('join'); this.seated = v.order.length; if (this.game) { this.game.destroy(); this.game = null; this.lob = null; } this.lobby(v); } else { if (!this.game) { document.querySelectorAll('.sheetwrap').forEach(s => s.remove()); document.body.className = 'v-game'; this.lob = null; this.game = new (v.rules ? RuledGame : Game)(root, net, { onleave: () => this.leave() }); } this.game.update(v, ev, lines); } }); if (net.view) net.emit('state', net.view, []); else net.push?.();
  },
  mat: () => matFor(false),
  leave() { this.net?.leave(); this.net = null; this.game?.destroy(); this.game = null; this.lob = null; document.querySelector('.offline')?.remove(); history.replaceState(null, '', location.pathname); audio.mood('menu'); this.go('home'); },
  lobby(v) { document.body.className = 'v-lobby'; if (!this.lob) { this.lob = new Lobby(this, v); this.lob.el.classList.add('enter'); root.replaceChildren(this.lob.el); } else this.lob.update(v); },
  async invite(code) { let base = location.origin; if (/localhost|127\.0\.0\.1/.test(base)) try { const i = await api.info(); base = i.url || i.lan; } catch { /* use what we have */ } const u = `${base}/#${code}`; sheet('Invite players', h('div.invite', h('img', { src: '/api/qr?text=' + encodeURIComponent(u), alt: 'QR code for this table' }), h('p', 'Scan with a phone camera, or open this link:'), h('p.url', u), h('div.row.mid', btn('Copy link', 'copy', () => navigator.clipboard?.writeText(u).then(() => toast('Link copied.'), () => toast('Select the link and copy it.')) ?? toast('Select the link and copy it.'), 'go'), navigator.share && btn('Share', 'up', () => navigator.share({ title: 'Shadow Wizard Money Gang', text: `Join my table: ${code}`, url: u }).catch(() => {}))), /192\.168|\/\/10\.|172\./.test(u) ? h('p.dim', 'This link works for people on your Wi-Fi. To play with friends elsewhere, start the game with “Play Online”.') : null)); },
};
// Every Magic card's art, with its artist.
function pickArt(title) {
  return new Promise(done => { let got = null, seq = 0; const q = h('input', { id: 'art-q', type: 'search', placeholder: 'Card, creature or artist', 'aria-label': 'Search card art', autocomplete: 'off' }), res = h('div'); const run = async () => { const my = ++seq, t = q.value.trim(); res.replaceChildren(h('div.busy', h('div.ember'), h('p', 'Finding art…'))); try { const l = await api.art(t ? `(name:"${t.replace(/"/g, '')}" or type:"${t.replace(/"/g, '')}" or artist:"${t.replace(/"/g, '')}")` : 't:dragon t:legendary'); if (my !== seq) return; res.replaceChildren(l.length ? h('div.mats', l.map(a => h('button.mat', { type: 'button', onclick: () => { got = a; s.close(); } }, h('img', { src: a.url, alt: '', loading: 'lazy' }), h('span', h('b', a.name), a.by)))) : h('p.empty', 'No art matches that. Try a card name.')); } catch (e) { if (my === seq) res.replaceChildren(h('p.empty', e.message)); } };
    const s = sheet(title, [h('form.srch', { onsubmit: e => { e.preventDefault(); q.blur(); run(); } }, q, h('button.btn.go', { type: 'submit' }, icon('search'), 'Search')), res], { wide: true, onclose: () => done(got) }); run(); });
}
addEventListener('pointerdown', () => audio.unlock()); addEventListener('keydown', () => audio.unlock(), { once: true }); audio.mood('menu');
const route = () => { if (app.net) return; const x = decodeURIComponent(location.hash.slice(1)); if (/^[A-Z2-9]{5}$/.test(x) && !OFFLINE) return app.join(x).then(() => { if (!app.net) app.go('home'); }); if (x.startsWith('deck-')) return app.go('deck', x.slice(5)); app.go(['decks', 'cards'].includes(x) ? x : 'home'); };
feel(); setTimeout(warm, 1500); addEventListener('hashchange', route); globalThis.warhearth = app;
// When this runs as a published page, an update to the page carries a practice game across the reload.
const hot = globalThis.claude?.hot; hot?.snapshot?.(() => (app.net && !app.net.online && app.net.s.status === 'playing' ? { game: app.net.s, v: 2 } : {}));
if (hot?.ready) hot.ready(d => (d?.game && d.v === 2 ? app.resume(d.game) : route())); else if (hot?.data?.game && hot.data.v === 2) app.resume(hot.data.game); else route();
