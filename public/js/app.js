import { h, icon, btn, toast, sheet, ask } from './ui.js';
import * as store from './store.js';
import { api, OFFLINE } from './api.js';
import { Online, Local } from './net.js';
import { Game } from './hud.js';
import { RuledGame } from './ruled.js';
import { MATS, freshMat } from './art.js';
import { prizesPage } from './prizes.js';
import { outfit, chosen, isMine, picture, ready, myDie } from './pics.js';
import { decksView, collectionView } from './decks.js';
import { builderView } from './builder.js';
import { home, bar, backdrop } from './menu.js';
import { online, lookAt } from './online.js';
import * as lg from './league.js';
import { leaguePage, isLeague, news, addLink, inviteLink, callList } from './ladder.js';
import { Lobby } from './lobby.js';
import { Meet, finder, stop as stopLooking, again as lookAgain } from './match.js';
import { communityPage } from './look.js';
import { setupPage } from './setup.js';
import { nameSheet, signedIn, watchAccount } from './account.js';
import { settled } from './cloud.js';
import { clearTable } from './toys.js';
import { Voice } from './voice.js';
import { starters } from './official.js';
import { RIVALS, newName } from '../shared/bot.js';
import { newKey } from '../shared/ranks.js';
import { feel, warm } from './show.js';
import { dressUp } from './comfort.js';
import * as audio from './audio.js';
const root = document.getElementById('app'), P = store.prefs; dressUp();
if (!P.name) store.savePrefs({ name: '' }); if (P.look !== 3) store.savePrefs({ look: 3, sleeve: P.look === 2 && P.sleeve ? P.sleeve : 'classic', mat: P.mat === 'vesuvius' ? 'gang' : P.mat }); if (!P.mat || (typeof P.mat === 'string' && !/^(?:my-|live:|deep:)/.test(P.mat) && !MATS.some(m => m.id === P.mat))) store.savePrefs({ mat: 'gang' }); if (!P.sleeve) store.savePrefs({ sleeve: 'classic' });
// Any deck by its id: one of yours, a starter, or an official one from the server.
const deckBy = async id => { if (!id) return null; const d = (await allDecks()).find(x => x.id === id); return d || (id.startsWith('of-') && !OFFLINE ? api.precon(id.slice(3)).then(d => d && { ...d, id }).catch(() => null) : null); };
const allDecks = async () => { const s = await starters(); return Object.assign([...await store.decks(), ...s.decks], { starters: s.decks, note: s.note }); };
// A starter deck nobody at the table has yet, for the next practice opponent.
const rivals = () => ['stormdragon', 'dragonslayer', 'shipwreck', 'avenger'].filter(m => m !== P.mat).slice(0, 3);
const slim = d => ({ name: d.name, cards: d.cards, tokens: d.tokens });
// The computer players: five seats, each with the name and deck you gave it last time. Without a deck of its own, a seat brings a different official one every game.
const any = l => l[Math.floor(Math.random() * l.length)];
const cast = {
  // Two seats never share a name: one that lost its usual name to another seat takes that seat's old one.
  get seats() { const own = RIVALS.map((_, i) => P.rivals?.[i]?.name), low = own.map(n => n?.toLowerCase()), used = new Set(), has = n => used.has(n.toLowerCase()) || low.includes(n.toLowerCase()); return RIVALS.map((n, i) => { const name = own[i] && !used.has(low[i]) ? own[i] : !has(n) ? n : RIVALS.find((x, k) => own[k] && !has(x)) || n; used.add(name.toLowerCase()); return { ...P.rivals?.[i], name }; }); },
  seat(name) { return this.seats.findIndex(s => s.name === name); },
  keep(i, o) { if (i < 0) return; const l = RIVALS.map((_, k) => P.rivals?.[k] || null); l[i] = o ? { ...l[i], ...o } : null; store.savePrefs({ rivals: l }); },
  names: v => v.order.map(i => v.players[i].name),
  name(v) { return newName([...this.names(v), ...this.seats.map(s => s.name)]); },
  deck: id => deckBy(id),
  // An official deck nobody at the table has. `used` fills up as decks are drawn, so several can be drawn at once.
  async draw(used) {
    const free = d => !used.includes(d.name), late = new Promise(r => setTimeout(r, 6000)); if (!OFFLINE) { const l = (await Promise.race([api.precons().catch(() => null), late]))?.filter(free); if (l?.length) { const x = any(l); used.push(x.name); const d = await Promise.race([api.precon(x.id).catch(() => null), late]); if (d) return d; } }
    const { decks } = await starters(), d = any(decks.filter(free)) || any(decks); used.push(d.name); return d;
  },
  // Seats `n` more of them.
  async add(net, n, mats = []) {
    const v = net.view, here = this.names(v), used = v.order.map(i => v.players[i].deck?.name).filter(Boolean), mine = v.order.map(i => v.players[i].mat.id), seats = this.seats.filter(s => !here.includes(s.name)).slice(0, n); while (seats.length < n) seats.push({ name: newName([...here, ...seats.map(s => s.name)]) });
    const got = await Promise.all(seats.map(async s => await this.deck(s.deck) || this.draw(used))); if (app.net !== net || net.view.status !== 'lobby') return; seats.forEach((s, i) => { const mat = mats[i] || freshMat(mine); mine.push(mat); net.act({ a: 'addBot', name: s.name, deck: slim(got[i]), mat }); });
  },
  // A new game: whoever has no deck of their own brings another one.
  async again(net) { const v = net.view, used = v.order.map(i => v.players[i].deck?.name).filter(Boolean); for (const id of v.order.filter(i => v.players[i].bot)) { const i = this.seat(v.players[id].name); if (this.seats[i]?.deck) continue; const d = await this.draw(used); if (app.net !== net || net.view.status !== 'lobby' || net.view.starting) return; if (net.view.players[id] && !this.seats[i]?.deck) net.act({ a: 'editBot', pid: id, deck: slim(d) }); } },
};
const app = {
  net: null, game: null, tick: 0, at: '', decks: allDecks, cast, pickArt: t => pickArt(t), friends() { online(this); }, find(casual) { finder(this, casual); },
  async go(name, arg) {
    if (this.net) return; clearTable(); this.leaving?.(); this.leaving = null; const my = ++this.tick, hash = '#' + (name === 'home' ? '' : name === 'deck' ? 'deck-' + arg : name); if (location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + (hash === '#' ? '' : hash)); backdrop();
    const v = await ({ home: () => home(this), decks: () => decksView(this), deck: () => builderView(this, arg), cards: () => collectionView(this), setup: () => setupPage(this), prizes: () => prizesPage(this), gallery: () => communityPage(this), ...(isLeague(name) && { [name]: () => leaguePage(this, name) }) }[name] || (() => home(this)))(); if (my !== this.tick) return; this.at = name; document.body.className = 'v-' + name + (isLeague(name) ? ' v-league' : ''); if (name !== 'home') v.classList.add('enter'); root.replaceChildren(name === 'home' ? '' : bar(this, name === 'deck' ? 'decks' : name, name === 'deck' ? () => this.go('decks') : null), v); scrollTo(0, 0);
  },
  async needName(o) { if (P.name?.trim()) return true; return nameSheet(this, o); },
  // Starts a table friends can see and join. `call`: a friend to ask over right away.
  async host(call) { audio.unlock(); this.solo = false; if (!await this.needName()) return; try { const { code } = await api.createRoom(true); await this.join(code, true); if (!call) return; for (let i = 0; i < 80 && this.net && !this.net.view; i++) await new Promise(r => setTimeout(r, 100)); if (!this.net?.view) return; const f = lg.L.friends.find(x => x.id === call), { on } = await lg.call(call); toast(on ? `${f?.name || 'Your friend'} has been invited.` : `${f?.name || 'Your friend'} isn’t here right now. Send them the link instead.`); } catch (e) { toast(e.message, true); } },
  // By code, link or invitation you see the table first. One you just made, or were matched to, opens at once: `sure`.
  // `alone`: against the computer, which takes no name.
  async join(code, sure, alone) { if (this.net || this.sitting) return; audio.unlock(); if (!sure && P.solo !== code && !await lookAt(this, code)) return; this.solo = false; stopLooking(true); const mine = P.solo === code; if (this.net || this.sitting || !mine && !alone && !await this.needName()) return; if (mine) this.solo = true; this.sitting = true; const slow = ([P.mat, P.sleeve, P.face].some(isMine) || myDie(P.die)?.sheet) && setTimeout(() => toast('Bringing your pictures to the table…'), 700); let me; try { me = await outfit(true, () => toast('One of your pictures couldn’t be sent. Try it again from “Your look”.', true)); } finally { clearTimeout(slow); this.sitting = false; } if (!P.key) { await lg.soon(2500); if (!P.key) store.savePrefs({ key: newKey() }); } if (this.net) return; const net = new Online(code, me); net.solo = mine; net.stranger = p => !lg.L.friends.some(f => f.id === p.uid); this.connect(net); history.replaceState(null, '', location.pathname + '#' + code); },
  async practice() { audio.unlock(); if (this.net) return; this.solo = true; if (!OFFLINE) { try { if ((await api.info()).rules) return this.practiceRules(); } catch { /* play in this browser instead */ } } const net = new Local(await outfit(false)); this.connect(net); const ds = await allDecks(), d = ds.find(x => x.id === P.deck) || ds.starters[0]; if (this.net !== net) return; net.act({ a: 'setDeck', deck: slim(d) }); net.act({ a: 'ready', v: true }); cast.add(net, 3, rivals()); },
  // One deck, tried out alone: no lobby and no opponents, straight to the opening hand.
  // With the full rules when the server has a place for it, or else at a free table in this browser. `how` is what they chose last.
  async test(d, how = P.alone) {
    audio.unlock(); if (this.net || this.sitting) return; if (how !== 'free' && !OFFLINE) { this.sitting = true; let r = null; try { r = await api.soloRoom(); } catch { /* no server, so the free table */ } finally { this.sitting = false; } if (this.net) return; if (r?.code) return this.testRuled(d, r.code); return this.testFree(d, r?.busy ? 'Every place with the full rules is taken right now.' : 'The full rules can’t be reached right now.'); }
    return this.testFree(d);
  },
  // `why`: what kept it from the full rules, said for as long as it lasts, under the opening hand and in the practice window.
  async testFree(d, why) { if (this.net) return; this.solo = true; const net = new Local(await outfit(false, null, false, d)); net.why = why; net.alone(slim(d), d.id); this.connect(net); this.wearing = d; },
  async testRuled(d, code) {
    this.solo = true; if (!P.key) store.savePrefs({ key: newKey() }); const me = await outfit(true, null, false, d); if (this.net) return; const net = new Online(code, me); let said = false; net.solo = true; this.trial = d; store.savePrefs({ solo: code }); this.connect(net); this.wearing = d;
    const link = net.fn.link; net.on('link', ok => { link(ok); if (ok && !said) { said = true; net.act({ a: 'solo', id: d.id, deck: slim(d), arena: P.arena || 'any', table: P.table || 'own' }); } }); history.replaceState(null, '', location.pathname + '#' + code); this.tuning();
  },
  // The other way of testing the same deck, from inside a test.
  async retest(how) { const id = this.net?.view?.solo?.deck, d = this.trial?.id === id && this.trial || this.wearing?.id === id && this.wearing || await deckBy(id); if (!d) return toast('That deck isn’t on this device any more.', true); store.savePrefs({ alone: how }); this.drop(); this.test(d, how); },
  // While the full rules wake up, or when they had to stop.
  tuning(v) {
    const no = v?.problems?.[0]?.replace(/^[^:]{1,40}: (?=the rules engine|the deck|only|[\w’', ]+ (?:don’t|doesn’t) match)/, '').replace(/,? (?:Swap it, )?or turn off “Enforce the rules”\.?.*$/, '.').replace(/\.\.$/, '.'), go = async f => { const id = v?.solo?.deck, d = this.trial?.id === id && this.trial || await deckBy(id); this.drop(); d ? f(d) : this.go('home'); };
    if (no && !v.solo?.n && !v.starting) return void go(d => this.testFree(d, `This deck can’t use the full rules yet: ${no}`));
    if (this.tuned === !!no) return; this.tuned = !!no; root.replaceChildren(h('main.busy.full', h('div.ember'), h('p', no || 'Waking up the full rules…'), !no && h('span', 'A few seconds the first time. After that, every new hand is instant.'), h('div.row.mid', no && btn('Deal again', 'shuffle', () => go(d => this.test(d, 'rules')), 'go'), btn(no ? 'Use the free table' : 'Start at the free table instead', 'hand', () => go(d => this.testFree(d)), 'quiet'), no && btn('Back to the deck', 'back', () => this.leave(), 'quiet'))));
  },
  // Lets go of a game without going anywhere else.
  drop() { this.net?.voice?.close(); this.net?.leave(); this.net = null; this.game?.destroy(); this.game = null; this.lob = null; this.tuned = null; document.querySelector('.offline')?.remove(); document.querySelectorAll('.sheetwrap').forEach(s => s.remove()); history.replaceState(null, '', location.pathname); },
  // Practice under the full rules runs on the server, against opponents the rules engine plays.
  async practiceRules() {
    if (!await this.needName({ ok: 'Play', skip: 'Play without a name' })) return; try { const { code } = await api.createRoom(); await this.join(code, true, true); } catch (e) { return toast(e.message, true); } const net = this.net; if (!net) return; const s = await starters(); for (let i = 0; i < 60 && !net.view; i++) await new Promise(r => setTimeout(r, 100)); if (this.net !== net || !net.view) return;
    const d = (await allDecks()).find(x => x.id === P.deck) || s.decks[0]; if (d) { net.act({ a: 'setDeck', deck: slim(d) }); net.act({ a: 'ready', v: true }); } for (let i = 0; i < 40 && this.net === net && !net.view.players[net.view.me].deck; i++) await new Promise(r => setTimeout(r, 50)); if (this.net === net) cast.add(net, 3, rivals());
  },
  resume(s) { const net = new Local({}, s); this.connect(net); },
  connect(net) {
    clearTable(); this.leaving?.(); this.leaving = null; backdrop(); this.net = net; this.wearing = this.shown = null; if (!net.lesson) chosen().then(d => { if (this.net === net) this.wearing ||= d; }); this.tick++; if (net.online) net.voice = new Voice(net); document.body.className = 'v-lobby'; root.replaceChildren(h('div.busy.full', h('div.ember'), h('p', 'Finding your seat…'))); let gone = null;
    net.on('error', (m, fatal, soft) => { this.game?.adrift(); if (this.game && soft && !fatal) return this.game.refused(m, soft); if (this.game && !fatal) audio.sfx('deny'); toast(m, true); if (fatal) this.leave(); }).on('note', (m, kind) => { if (m) toast(m, kind === 'bad'); else if (kind === 'no' && performance.now() - (this.noAt || 0) > 900) { this.noAt = performance.now(); this.game ? this.game.refused(this.game.ask?.text ? `The game is waiting for something else: ${this.game.ask.text}` : 'That can’t be done right now.') : toast('You can’t do that.'); } }).on('again', () => { this.leave(); toast('The others didn’t sit down in time, so you’re looking again.'); lookAgain(this); }).on('link', ok => { gone?.remove(); gone = null; this.game?.adrift(); if (ok) net.voice?.hello(); if (!ok) { gone = h('div.offline', { role: 'status' }, 'Connection lost. Reconnecting…'); document.body.append(gone); } }).on('queue', () => this.game?.queue()).on('state', (v, ev, lines) => { if (v.status === 'lobby') { audio.mood('menu'); if (this.lob && ev?.length === 0 && this.seated && v.order.length > this.seated) audio.sfx('join'); this.seated = v.order.length; if (this.game) { this.game.destroy(); this.game = null; this.lob = null; if (v.host === v.me) cast.again(net); } this.lobby(v); } else { if (!this.game) { document.querySelectorAll('.sheetwrap').forEach(s => s.remove()); document.body.className = 'v-game'; this.lob = null; this.game = new (v.rules ? RuledGame : Game)(root, net, { onleave: () => this.leave(), onmode: OFFLINE ? null : how => this.retest(how) }); this.tuned = null; } this.game.update(v, ev, lines); } }); if (net.view) net.emit('state', net.view, []); else net.push?.();
  },
  leave() { const back = this.net?.view?.solo?.deck; this.tuned = null; this.net?.voice?.close(); this.net?.leave(); this.net = null; this.game?.destroy(); this.game = null; this.lob = null; document.querySelector('.offline')?.remove(); history.replaceState(null, '', location.pathname); audio.mood('menu'); back ? this.go('deck', back) : this.go('home'); setTimeout(() => lg.hello(), 600); },
  lobby(v) { if (v.solo) return this.tuning(v); if (v.again) { document.body.className = 'v-lobby'; this.lob = null; return void root.replaceChildren(h('main.busy.full', h('div.ember'), h('p', 'Shuffling up again…'), h('span', 'Same table, same people.'))); } document.body.className = v.match ? 'v-lobby v-meet' : 'v-lobby'; if (this.lob && !!v.match !== this.lob instanceof Meet) this.lob = null; if (v.match) { if (this.lob) this.lob.update(v); else { this.lob = new Meet(this, v); root.replaceChildren(this.lob.el); } return; } if (!this.lob) { this.lob = new Lobby(this, v); this.lob.el.classList.add('enter'); root.replaceChildren(this.lob.el); } else this.lob.update(v); },
  async invite(code) { let base = location.origin; if (/localhost|127\.0\.0\.1/.test(base)) try { const i = await api.info(); base = i.url || i.lan; } catch { /* use what we have */ } const u = `${base}/#${code}`; sheet('Invite players', h('div.invite', h('img', { src: '/api/qr?text=' + encodeURIComponent(u), alt: 'QR code for this table' }), h('p', 'Scan with a phone camera, or open this link:'), h('p.url', u), h('div.row.mid', btn('Copy link', 'copy', () => navigator.clipboard?.writeText(u).then(() => toast('Link copied.'), () => toast('Select the link and copy it.')) ?? toast('Select the link and copy it.'), 'go'), navigator.share && btn('Share', 'up', () => navigator.share({ title: 'Mana Mob', text: `Join my table: ${code}`, url: u }).catch(() => {}))), /192\.168|\/\/10\.|172\./.test(u) ? h('p.dim', 'This link works for people on your Wi-Fi. To play with friends elsewhere, start the game with “Play Online”.') : null, callList(this))); },
};
// Every Magic card's art, with its artist.
function pickArt(title) {
  return new Promise(done => { let got = null, seq = 0; const q = h('input', { id: 'art-q', type: 'search', placeholder: 'Card, creature or artist', 'aria-label': 'Search card art', autocomplete: 'off' }), res = h('div'); const run = async () => { const my = ++seq, t = q.value.trim(); res.replaceChildren(h('div.busy', h('div.ember'), h('p', 'Finding art…'))); try { const l = await api.art(t ? `(name:"${t.replace(/"/g, '')}" or type:"${t.replace(/"/g, '')}" or artist:"${t.replace(/"/g, '')}")` : 't:dragon t:legendary'); if (my !== seq) return; res.replaceChildren(l.length ? h('div.mats', l.map(a => h('button.mat', { type: 'button', onclick: () => { got = a; s.close(); } }, h('img', { src: a.url, alt: '', loading: 'lazy' }), h('span', h('b', a.name), a.by)))) : h('p.empty', 'No art matches that. Try a card name.')); } catch (e) { if (my === seq) res.replaceChildren(h('p.empty', e.message)); } };
    const s = sheet(title, [h('form.srch', { onsubmit: e => { e.preventDefault(); q.blur(); run(); } }, q, h('button.btn.go', { type: 'submit' }, icon('search'), 'Search')), res], { wide: true, onclose: () => done(got) }); run(); });
}
addEventListener('pointerdown', () => audio.unlock()); addEventListener('keydown', () => audio.unlock(), { once: true }); audio.mood('menu');
const route = async () => { if (app.net) return; const x = decodeURIComponent(location.hash.slice(1)); /* a page's name can look like a table's code, so the pages come first */ if (['decks', 'cards', 'setup', 'gallery'].includes(x) || isLeague(x)) return app.go(x); if (/^[A-Z2-9]{5}$/i.test(x) && !OFFLINE) { const c = x.toUpperCase(), own = P['seat:' + c] || P.solo === c; if (!own) await app.go('home'); await app.join(c); if (own && !app.net) app.go('home'); return; } if (/^add-[A-Z2-9]{6}$/i.test(x)) return addLink(app, x.slice(4).toUpperCase()); const hi = /^hi-([A-Z2-9]{6})-([A-Z2-9]{11})$/i.exec(x); if (hi) return inviteLink(app, hi[1].toUpperCase(), hi[2].toUpperCase()); if (x.startsWith('deck-')) return app.go('deck', x.slice(5)); app.go('home'); };
feel(); setTimeout(warm, 1500); news(app); lg.watch(app); watchAccount(app); lg.hello(); addEventListener('hashchange', route); globalThis.warhearth = app;
// When this runs as a published page, an update to the page carries a practice game across the reload.
const hot = globalThis.claude?.hot; hot?.snapshot?.(() => (app.net && !app.net.online && app.net.s.status === 'playing' ? { game: app.net.s, v: 2 } : {}));
// A picture that isn't on this device any more makes way for the usual one. Someone signed in may still be getting theirs.
const usual = () => { for (const [k, v] of [['mat', 'gang'], ['sleeve', 'classic'], ['face', '']]) if (isMine(P[k]) && !picture(P[k])) store.savePrefs({ [k]: v }); if (isMine(P.die) && !myDie(P.die)) store.savePrefs({ die: 'shadow' }); }; await ready; signedIn() ? settled.then(usual) : usual();
if (hot?.ready) hot.ready(d => (d?.game && d.v === 2 ? app.resume(d.game) : route())); else if (hot?.data?.game && hot.data.v === 2) app.resume(hot.data.game); else route();
