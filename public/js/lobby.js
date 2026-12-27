// Before a game: who's at the table, which deck you bring, and one big button.
import { dieSheet, dieUrl } from './roller.js';
import { h, $, icon, btn, ibtn, toast, sheet } from './ui.js';
import * as store from './store.js';
import { api, OFFLINE } from './api.js';
import { matUrl, wizUrl, backImg, portrait } from './art.js';
import { picture, ready } from './pics.js';
import { wear, matSheet, faceSheet, backSheet, lookSheet } from './look.js';
import { builderView } from './builder.js';
import { identity, problems, size, finder, addDeck } from './decks.js';
import { paceSet } from './crier.js';
import { art, tile, plusTile, bossName, tog, backdrop } from './menu.js';
import * as audio from './audio.js';
import { speaks } from './voice.js';
const P = store.prefs, land = c => /\bLand\b/.test(c.def.type || c.def.faces?.[0]?.type || ''), slim = d => ({ name: d.name, cards: d.cards, tokens: d.tokens }), busy = t => h('div.busy', h('div.ember'), h('p', t)), PACE = { step: 'step by step', slow: 'slow', normal: 'normal speed', fast: 'fast' };
export class Lobby {
  constructor(app, v) {
    backdrop(); Object.assign(this, { app, net: app.net, solo: app.solo || !app.net.online, v, tab: null });
    this.head = h('header.lhead'); this.seats = h('section.lseats', { 'aria-label': 'At the table' }); this.hero = h('section.lhero', { 'aria-label': 'Your deck' }); this.shelf = h('section.lshelf', { 'aria-label': 'Choose a deck' }, h('div.busy', h('div.ember'), h('p', 'Loading the official decks…'))); this.go = h('footer.lgo'); this.alert = h('div.lalert', { role: 'alert' });
    this.el = h('main.lob', { class: this.solo ? 'solo' : '' }, this.head, this.alert, this.seats, this.hero, this.shelf, this.go); this.load(); this.update(v);
  }
  get host() { return this.v.host === this.v.me; }
  get me() { return this.v.players[this.v.me]; }
  async load() {
    await ready; this.ds = await this.app.decks(); this.mine = this.ds.filter(d => !d.starter); this.official = this.ds.filter(d => d.starter); const d = this.ds.find(x => x.id === P.deck); this.tab = this.mine.length && (!d || !d.starter) ? 'mine' : 'official'; this.loaded = true; this.drawShelf(); this.drawHero(); if (this.net.online && !this.me.deck && d) this.pick(d, true);
  }
  // The deck in front of me: the one I picked here, or whatever the table says I have.
  get deck() { const now = this.me.deck?.name; return this.ds?.find(d => d.id === P.deck && d.name === now) || this.ds?.find(d => d.name === now); }
  pick(d, quiet) { store.savePrefs({ deck: d.id }); if (d.sleeve && d.sleeve !== P.sleeve) wear(this.app, 'sleeve', d.sleeve); this.net.act({ a: 'setDeck', deck: slim(d) }); if (!this.net.online || this.host) this.net.act({ a: 'ready', v: true }); if (!quiet) audio.sfx('play'); }
  update(v) {
    const was = this.v?.players[this.v.me]?.deck?.name; this.v = v; const online = this.net.online; if (this.solo && v.order.filter(i => !v.players[i].bot).length > 1) this.solo = false; this.el?.classList.toggle('solo', this.solo);
    this.head.replaceChildren(ibtn('Leave', 'back', () => this.app.leave(), 'round'), this.solo ? h('h1', 'Choose your deck') : h('button.lcode', { type: 'button', title: 'Invite players', onclick: () => this.app.invite(v.code) }, h('small', 'Table code'), h('b', v.code)), h('div.lr2', online && !this.solo && this.net.voice?.button(true), online && btn('Invite', 'link', () => this.app.invite(v.code), this.solo ? 'quiet' : 'go'), ibtn('Table options', 'gear', () => this.options(), 'round')));
    this.alert.replaceChildren(...(v.problems?.length ? [h('b', 'The game can’t start yet'), ...v.problems.map(p => h('p', p))] : [])); this.drawSeats(); this.drawGo(); if (this.loaded && was !== this.me.deck?.name) { this.drawHero(); this.mark(); } else if (!this.loaded || !this.hero.childNodes.length) this.drawHero(); this.rv?.();
  }
  drawSeats() {
    const v = this.v, face = p => { const u = !p.face && p.deck?.commanders[0]?.img; return h('i.pface', { class: u ? 'art' : '' }, u ? art(u) : portrait(p)); };
    const seat = id => { const p = v.players[id], c = p.deck?.commanders[0]; return h('div.plc', { dataset: { who: id }, class: [speaks(id) && 'talk', id === v.me && 'you', p.ready && 'rdy', !p.connected && !p.bot && 'gone'].filter(Boolean).join(' '), style: { '--pc': p.color } }, h('div.medal', face(p), h('i.mring'), p.bot && this.host ? h('i.tick.pen', icon('edit')) : p.ready ? h('i.tick', { title: 'Ready' }, icon('check')) : id === v.me && h('i.tick.pen', icon('edit'))), h('div.plcn', h('b', id === v.me ? 'You' : p.name), h('span', p.deck ? c?.name || p.deck.name : p.connected || p.bot ? 'Choosing a deck' : 'Disconnected')), id === v.me && h('button.pled', { type: 'button', 'aria-label': 'Change your name, photo and look', title: 'Your look', onclick: () => lookSheet(this.app, { done: () => this.drawHero() }) }), p.bot && this.host && h('button.pled', { type: 'button', 'aria-label': `Change ${p.name}’s name or deck`, title: 'Change name or deck', onclick: () => this.rival(id) }), this.host && id !== v.me && ibtn(`Remove ${p.name}`, 'close', () => { if (p.bot) this.app.cast.keep(this.app.cast.seat(p.name), null); this.net.act({ a: 'kick', pid: id }); }, 'kick')); };
    const free = i => this.host ? h('button.plc.free', { type: 'button', 'aria-label': 'Add a computer player', onclick: e => { e.currentTarget.disabled = true; this.app.cast.add(this.net, 1); } }, h('div.medal', h('i.pface', icon('plus'))), h('div.plcn', h('b', i ? 'Empty' : 'Add'), h('span', i ? '' : 'A computer player'))) : h('div.plc.free', h('div.medal', h('i.pface')), h('div.plcn', h('b', 'Empty')));
    this.seats.replaceChildren(h('h2', 'At the table'), h('div.plcs', v.order.map(seat), Array.from({ length: 6 - v.order.length }, (_, i) => free(i))));
  }
  drawHero() {
    const d = this.deck, m = this.me, c = m.deck?.commanders[0], bad = d ? problems(d) : [], mat = P.mat?.url || picture(P.mat) || matUrl({ id: P.mat }, true);
    this.hero.replaceChildren(m.deck ? h('div.hbig', tile(d || { name: m.deck.name, cards: [] }, () => d && this.look(d), { url: c?.img, ci: c?.ci }), d && h('button.hswap', { type: 'button', onclick: () => this.look(d) }, icon('shuffle'), 'Cards')) : h('div.hbig', h('div.tile.empty', h('i.tart', icon('cards')), h('i.tfr'), h('b.tn', this.loaded ? 'Pick a deck' : '…'))), h('div.htx', h('b', m.deck ? c?.name || 'No commander' : 'Which deck will you bring?'), m.deck && h('span', `${m.deck.name} · ${m.deck.size} cards`), bad.length ? h('p.lwarn', bad[0]) : null, d && btn(d.starter ? 'Look inside' : 'Change cards', d.starter ? 'eye' : 'shuffle', () => this.look(d), 'quiet small')), h('div.hopts', h('button.hopt', { type: 'button', onclick: () => this.faces() }, h('i.ho0', portrait({ face: P.face, color: m.color })), h('span', 'Photo')), h('button.hopt', { type: 'button', onclick: () => this.mats() }, h('i.ho1', { style: { backgroundImage: `url("${mat}")` } }), h('span', 'Playmat')), h('button.hopt', { type: 'button', onclick: () => this.backs() }, h('i.ho2', backImg(P.sleeve, '')), h('span', 'Card back')), h('button.hopt', { type: 'button', onclick: () => this.dice() }, h('i.ho3', h('img', { src: dieUrl(P.die), alt: '' })), h('span', 'Die'))));
  }
  drawShelf() {
    const list = this.tab === 'mine' ? this.mine : this.official, here = { decks: () => this.app.decks(), go: async (_, id) => { const d = (await store.decks()).find(x => x.id === id); if (d && this.app.net === this.net) { this.mine.unshift(d); this.ds.unshift(d); this.tab = 'mine'; this.pick(d); this.drawShelf(); } } };
    const seg = h('div.ltabs2', [['mine', this.mine.length ? `Your decks (${this.mine.length})` : 'Your decks'], ['official', 'Official decks']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(this.tab === k), onclick: () => { this.tab = k; this.drawShelf(); } }, l)));
    this.shelf.replaceChildren(seg, this.ds.note ? h('p.dim', this.ds.note) : '', h('div.tiles', this.tab === 'mine' ? plusTile('Add a deck', () => addDeck(here)) : null, list.map(d => { const t = tile(d, () => this.pick(d), { on: false, ci: identity(d), warn: problems(d)[0] }); t.deck = d; return t; }), this.tab === 'official' && !OFFLINE ? plusTile('Every official deck', () => finder(here, '', 'official')) : null)); this.mark();
  }
  mark() { const now = this.deck; for (const t of this.shelf.querySelectorAll('.tile')) if (t.deck) { const on = t.deck === now; t.classList.toggle('on', on); t.setAttribute('aria-pressed', String(on)); } }
  drawGo() {
    const v = this.v, me = this.me, need = v.order.filter(i => !v.players[i].deck), wait = v.order.filter(i => !v.players[i].ready && i !== v.me), ruled = v.canRule && v.settings.rules !== false, bots = v.order.some(i => v.players[i].bot), names = l => { const w = [...l].sort((a, b) => (b === v.me) - (a === v.me)).map(i => (i === v.me ? 'you' : v.players[i].name)); return w.length < 3 ? w.join(' and ') : `${w.slice(0, -1).join(', ')} and ${w.at(-1)}`; };
    const sum = [ruled ? 'Full Magic rules' : `Open table, ${v.settings.life} life`, bots && PACE[P.pace || 'normal']].filter(Boolean).join(' · ');
    this.go.replaceChildren(h('button.lsum', { type: 'button', onclick: () => this.options() }, icon('gear'), h('span', sum)), v.starting ? h('span.starting', h('div.ember'), 'Shuffling up…') : this.host ? h('div.startb', h('button.btn.go', { type: 'button', disabled: !!need.length || v.order.length < 2, onclick: () => this.net.act({ a: 'start' }) }, h('span', 'Play'))) : h('div.startb', h('button.btn', { type: 'button', class: me.ready ? 'on' : 'go', disabled: !me.deck, onclick: () => this.net.act({ a: 'ready', v: !me.ready }) }, h('span', me.ready ? 'Ready!' : 'I’m ready'))), h('p.lnote', { role: 'status' }, v.starting ? '' : v.order.length < 2 ? 'Add a player or invite a friend.' : need.length ? `Waiting for ${names(need)} to pick a deck` : this.host ? (wait.length ? `${names(wait)} ${wait.length > 1 ? 'aren’t' : 'isn’t'} ready yet` : bots ? 'Tap a computer player to change their name or deck.' : '') : `${v.players[v.host]?.name || 'The host'} starts the game`));
  }
  // A computer player: what it's called and what it plays.
  rival(id) {
    const cast = this.app.cast, me = () => this.v.players[id], seat = () => cast.seat(me().name), taken = n => this.v.order.some(i => i !== id && this.v.players[i].name.toLowerCase() === n.toLowerCase()); let list = null, tab = 'official', going = null;
    const name = h('input', { id: 'rv-name', type: 'text', maxLength: 24, value: me().name, autocomplete: 'off', enterKeyHint: 'done', 'aria-label': 'Name', onchange: () => call(name.value), onkeydown: e => { if (e.key === 'Enter') name.blur(); } }), q = h('input', { id: 'rv-find', type: 'search', placeholder: 'Deck, commander or year', 'aria-label': 'Search official decks', autocomplete: 'off', oninput: () => tiles() }), face = h('div.medal'), now = h('p.rvd'), seg = h('div.ltabs2'), box = h('div.tiles');
    const call = n => { n = n.trim(); const p = me(); if (!p || !n || n === p.name) return void (name.value = p?.name || ''); if (taken(n)) { name.value = p.name; return toast(`Someone at the table is already called ${n}.`, true); } const i = seat(); cast.keep(i < 0 ? cast.seats.findIndex(s => !cast.names(this.v).includes(s.name)) : i, { name: n }); name.value = n; this.net.act({ a: 'editBot', pid: id, name: n }); };
    const give = async (d, load, own) => { if (going) return; going = true; box.classList.add('wait'); try { const full = await load(); if (!me() || this.app.net !== this.net) return; cast.keep(seat(), { deck: own }); this.net.act({ a: 'editBot', pid: id, deck: slim(full) }); audio.sfx('play'); toast(`${me().name} will play ${full.name}.`); s.close(); } catch (e) { toast(e.message, true); } finally { going = null; box.classList.remove('wait'); } };
    const wild = () => { const t = plusTile('Surprise me', () => give(null, () => cast.draw(this.v.order.map(i => this.v.players[i].deck?.name).filter(Boolean)), undefined)); t.querySelector('.tart').replaceChildren(icon('shuffle')); t.classList.toggle('on', !cast.seats[seat()]?.deck); return t; };
    const tiles = () => {
      const has = cast.seats[seat()]?.deck && me().deck?.name, mk = (d, load, own, o) => { const t = tile(d, () => give(d, load, own), o); t.classList.toggle('on', d.name === has); return t; }, here = { decks: () => this.app.decks(), go: async (_, k) => { const d = (await store.decks()).find(x => x.id === k); if (d && this.app.net === this.net) { this.mine.unshift(d); this.ds.unshift(d); this.drawShelf(); give(d, () => d, d.id); } } };
      seg.replaceChildren(...[['official', 'Official decks'], ['mine', this.mine?.length ? `Your decks (${this.mine.length})` : 'Your decks']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(tab === k), onclick: () => { tab = k; tiles(); } }, l))); q.hidden = tab !== 'official' || !list; if (!this.loaded) return box.replaceChildren(busy('Loading the decks…'));
      if (tab === 'mine') return box.replaceChildren(plusTile('Add a deck', () => { s.close(); addDeck(here); }), ...this.mine.map(d => mk(d, () => d, d.id, { ci: identity(d), warn: problems(d)[0] })));
      const t = q.value.trim().toLowerCase().split(/\s+/), l = (list || this.official.map(d => ({ d }))).filter(x => !list || t.every(w => `${x.name} ${x.cmd} ${x.year}`.toLowerCase().includes(w))); box.replaceChildren(...[!q.value.trim() && wild(), ...l.map(x => (x.d ? mk(x.d, () => x.d, x.d.id, { ci: identity(x.d) }) : mk(x, () => api.precon(x.id), 'of-' + x.id, { ci: x.colors, url: x.lead?.[0]?.faces[0].small }))), !l.length && h('p.empty', `No official deck matches “${q.value.trim()}”.`)].filter(Boolean));
    };
    if (this.mine?.some(d => d.id === cast.seats[seat()]?.deck)) tab = 'mine';
    const top = () => { const p = me(); if (!p) return s.close(); const c = p.deck?.commanders[0]; if (document.activeElement !== name) name.value = p.name; face.replaceChildren(h('i.pface', { class: c?.img ? 'art' : '' }, c?.img ? art(c.img) : h('img.wz', { src: wizUrl(p.color), alt: '' })), h('i.mring')); now.replaceChildren('Playing ', h('b', p.deck?.name || 'nothing yet'), c ? `, led by ${c.name}` : ''); };
    const s = sheet('Computer player', [h('div.rvh', { style: { '--pc': me().color } }, face, h('div.rvn', h('div.rvi', name, ibtn('Another name', 'shuffle', () => call(cast.name(this.v)), 'round')), now)), h('h3', 'What should they play?'), seg, q, box, h('p.dim', '“Surprise me” brings a different official deck every game. Names and decks are remembered on this device.')], { wide: true, cls: 'rival', onclose: () => { this.rv = null; if (me() && name.value.trim() !== me().name) call(name.value); } }); this.rv = top; top(); tiles(); if (!OFFLINE) api.precons().then(l => { list = l; if (tab === 'official' && this.rv === top) tiles(); }).catch(() => { /* the ones we have will do */ });
  }
  options() {
    const v = this.v, host = this.host, life = h('label.tog', h('span', 'Starting life'), h('input', { id: 'life', type: 'number', inputMode: 'numeric', value: v.settings.life, min: 1, max: 999, disabled: !host, onchange: e => this.net.act({ a: 'settings', life: e.target.value }) })), box = h('div.list'), draw = on => box.replaceChildren(...[v.canRule ? tog('Full Magic rules', 'set-rules', on, x => { this.net.act({ a: 'settings', rules: x }); draw(x); }, { disabled: !host || v.starting }) : '', v.canRule ? h('p.dim', on ? 'Every card and every turn follows the official Commander rules. The game does the work for you.' : 'You move the cards yourselves, like at a real table. Anything goes.') : '', on ? '' : life, paceSet({ net: this.net }), host ? '' : h('p.dim', `${v.players[v.host]?.name || 'The host'} chooses the table’s rules.`)].filter(Boolean)); draw(!!v.canRule && v.settings.rules !== false); sheet('Table options', box, { onclose: () => this.drawGo() });
  }
  // Look through a deck, and change it, without leaving the table.
  async look(d) {
    let s, view, moving = false; const show = async id => { const v = await builderView(here, id, { inside: true }); if (s) { moving = true; s.close(); moving = false; } view = v; s = sheet(v.deck().starter ? 'Look inside' : 'Change your deck', v, { wide: true, cls: 'inside', onclose: () => { if (!moving) done(); } }); };
    const done = async () => { const now = await view.flush(); if (now.starter || this.app.net !== this.net) return; const all = await this.app.decks(); this.ds = all; this.mine = all.filter(x => !x.starter); this.tab = 'mine'; this.drawShelf(); const n = this.mine.find(x => x.id === now.id); if (n && this.v.status === 'lobby') { this.pick(n); this.drawHero(); this.drawGo(); } };
    const here = { decks: () => this.app.decks(), pickArt: t => this.app.pickArt(t), go: (name, id) => (name === 'deck' ? show(id) : s?.close()) }; try { await show(d.id); } catch (e) { toast(e.message, true); }
  }
  mats() { matSheet(this.app, { set: this.put('mat') }); }
  faces() { faceSheet(this.app, { set: this.put('face') }); }
  // Puts it on, and shows it here straight away.
  put(k) { return async v => { const sent = wear(this.app, k, v); this.drawHero(); await sent; }; }
  dice() { dieSheet({ now: P.die, live: true, pick: id => { store.savePrefs({ die: id }); this.net.act({ a: 'profile', die: id }); this.drawHero(); } }); }
  backs() { backSheet(this.app, P.sleeve, c => { wear(this.app, 'sleeve', c); audio.sfx('play'); this.drawHero(); const d = this.deck; if (d?.sleeve && !d.starter) { d.sleeve = c; store.saveDeck(d); } }); }
}
