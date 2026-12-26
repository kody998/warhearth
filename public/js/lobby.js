// Before a game: who's at the table, which deck you bring, and one big button.
import { dieSheet, dieUrl } from './roller.js';
import { h, $, icon, btn, ibtn, toast, sheet } from './ui.js';
import * as store from './store.js';
import { OFFLINE } from './api.js';
import { MATS, SLEEVES, matUrl, matCredit, wizUrl, freshMat, sleeveName, backImg, cardImg, shrink } from './art.js';
import { identity, problems, size, finder, addDeck } from './decks.js';
import { paceSet } from './crier.js';
import { art, tile, plusTile, bossName, tog, backdrop } from './menu.js';
import * as audio from './audio.js';
const P = store.prefs, land = c => /\bLand\b/.test(c.def.type || c.def.faces?.[0]?.type || ''), slim = d => ({ name: d.name, cards: d.cards, tokens: d.tokens }), PACE = { step: 'step by step', slow: 'slow', normal: 'normal speed', fast: 'fast' };
export class Lobby {
  constructor(app, v) {
    backdrop(); Object.assign(this, { app, net: app.net, solo: app.solo || !app.net.online, v, tab: null });
    this.head = h('header.lhead'); this.seats = h('section.lseats', { 'aria-label': 'At the table' }); this.hero = h('section.lhero', { 'aria-label': 'Your deck' }); this.shelf = h('section.lshelf', { 'aria-label': 'Choose a deck' }, h('div.busy', h('div.ember'), h('p', 'Loading the official decks…'))); this.go = h('footer.lgo'); this.alert = h('div.lalert', { role: 'alert' });
    this.el = h('main.lob', { class: this.solo ? 'solo' : '' }, this.head, this.alert, this.seats, this.hero, this.shelf, this.go); this.load(); this.update(v);
  }
  get host() { return this.v.host === this.v.me; }
  get me() { return this.v.players[this.v.me]; }
  async load() {
    [this.ds, this.pics] = [await this.app.decks(), await store.get('mats', [])]; this.mine = this.ds.filter(d => !d.starter); this.official = this.ds.filter(d => d.starter); const d = this.ds.find(x => x.id === P.deck); this.tab = this.mine.length && (!d || !d.starter) ? 'mine' : 'official'; this.loaded = true; this.drawShelf(); this.drawHero(); if (this.net.online && !this.me.deck && d) this.pick(d, true);
  }
  // The deck in front of me: the one I picked here, or whatever the table says I have.
  get deck() { const now = this.me.deck?.name; return this.ds?.find(d => d.id === P.deck && d.name === now) || this.ds?.find(d => d.name === now); }
  pick(d, quiet) { store.savePrefs({ deck: d.id }); this.net.act({ a: 'setDeck', deck: slim(d) }); if (!this.net.online || this.host) this.net.act({ a: 'ready', v: true }); if (!quiet) audio.sfx('play'); }
  update(v) {
    const was = this.v?.players[this.v.me]?.deck?.name; this.v = v; const online = this.net.online; if (this.solo && v.order.filter(i => !v.players[i].bot).length > 1) this.solo = false; this.el?.classList.toggle('solo', this.solo);
    this.head.replaceChildren(ibtn('Leave', 'back', () => this.app.leave(), 'round'), this.solo ? h('h1', 'Choose your deck') : h('button.lcode', { type: 'button', title: 'Invite players', onclick: () => this.app.invite(v.code) }, h('small', 'Table code'), h('b', v.code)), h('div.lr2', online && btn('Invite', 'link', () => this.app.invite(v.code), this.solo ? 'quiet' : 'go'), ibtn('Table options', 'gear', () => this.options(), 'round')));
    this.alert.replaceChildren(...(v.problems?.length ? [h('b', 'The game can’t start yet'), ...v.problems.map(p => h('p', p))] : [])); this.drawSeats(); this.drawGo(); if (this.loaded && was !== this.me.deck?.name) { this.drawHero(); this.mark(); } else if (!this.loaded || !this.hero.childNodes.length) this.drawHero();
  }
  drawSeats() {
    const v = this.v, face = p => { const c = p.deck?.commanders[0], u = c?.img || (p.id === v.me || p.bot ? null : null); return h('i.pface', { class: u ? 'art' : '' }, u ? art(u) : h('img.wz', { src: wizUrl(p.color), alt: '' })); };
    const seat = id => { const p = v.players[id], c = p.deck?.commanders[0]; return h('div.plc', { class: [id === v.me && 'you', p.ready && 'rdy', !p.connected && !p.bot && 'gone'].filter(Boolean).join(' '), style: { '--pc': p.color } }, h('div.medal', face(p), h('i.mring'), p.ready && h('i.tick', { title: 'Ready' }, icon('check'))), h('div.plcn', h('b', id === v.me ? 'You' : p.name), h('span', p.deck ? c?.name || p.deck.name : p.connected || p.bot ? 'Choosing a deck' : 'Disconnected')), this.host && id !== v.me && ibtn(`Remove ${p.name}`, 'close', () => this.net.act({ a: 'kick', pid: id }), 'kick')); };
    const free = i => this.host ? h('button.plc.free', { type: 'button', 'aria-label': 'Add a computer player', onclick: async e => { e.currentTarget.disabled = true; const mat = freshMat(v.order.map(x => v.players[x].mat.id)); this.net.act({ a: 'addBot', deck: slim(await this.app.nextDeck(this.v)), mat }); } }, h('div.medal', h('i.pface', icon('plus'))), h('div.plcn', h('b', i ? 'Empty' : 'Add'), h('span', i ? '' : 'A computer player'))) : h('div.plc.free', h('div.medal', h('i.pface')), h('div.plcn', h('b', 'Empty')));
    this.seats.replaceChildren(h('h2', 'At the table'), h('div.plcs', v.order.map(seat), Array.from({ length: 6 - v.order.length }, (_, i) => free(i))));
  }
  drawHero() {
    const d = this.deck, m = this.me, c = m.deck?.commanders[0], bad = d ? problems(d) : [], mat = P.mat?.url || this.pics?.find(x => x.id === P.mat)?.data || matUrl({ id: P.mat }, true);
    this.hero.replaceChildren(m.deck ? h('div.hbig', tile(d || { name: m.deck.name, cards: [] }, () => d && this.look(d), { url: c?.img, ci: c?.ci })) : h('div.hbig', h('div.tile.empty', h('i.tart', icon('cards')), h('i.tfr'), h('b.tn', this.loaded ? 'Pick a deck' : '…'))), h('div.htx', h('b', m.deck ? c?.name || 'No commander' : 'Which deck will you bring?'), m.deck && h('span', `${m.deck.name} · ${m.deck.size} cards`), bad.length ? h('p.lwarn', bad[0]) : null, d && btn('Look inside', 'eye', () => this.look(d), 'quiet small')), h('div.hopts', h('button.hopt', { type: 'button', onclick: () => this.mats() }, h('i.ho1', { style: { backgroundImage: `url("${mat}")` } }), h('span', 'Playmat')), h('button.hopt', { type: 'button', onclick: () => this.backs() }, h('i.ho2', backImg(P.sleeve, '')), h('span', 'Card back')), h('button.hopt', { type: 'button', onclick: () => this.dice() }, h('i.ho3', h('img', { src: dieUrl(P.die), alt: '' })), h('span', 'Die'))));
  }
  drawShelf() {
    const list = this.tab === 'mine' ? this.mine : this.official, here = { decks: () => this.app.decks(), go: async (_, id) => { const d = (await store.decks()).find(x => x.id === id); if (d && this.app.net === this.net) { this.mine.unshift(d); this.ds.unshift(d); this.tab = 'mine'; this.pick(d); this.drawShelf(); } } };
    const seg = h('div.ltabs2', [['mine', this.mine.length ? `Your decks (${this.mine.length})` : 'Your decks'], ['official', 'Official decks']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(this.tab === k), onclick: () => { this.tab = k; this.drawShelf(); } }, l)));
    this.shelf.replaceChildren(seg, this.ds.note ? h('p.dim', this.ds.note) : '', h('div.tiles', this.tab === 'mine' ? plusTile('Add a deck', () => addDeck(here)) : null, list.map(d => { const t = tile(d, () => this.pick(d), { on: false, ci: identity(d), warn: problems(d)[0] }); t.deck = d; return t; }), this.tab === 'official' && !OFFLINE ? plusTile('Every official deck', () => finder(here, '', 'official')) : null)); this.mark();
  }
  mark() { const now = this.deck; for (const t of this.shelf.querySelectorAll('.tile')) if (t.deck) { const on = t.deck === now; t.classList.toggle('on', on); t.setAttribute('aria-pressed', String(on)); } }
  drawGo() {
    const v = this.v, me = this.me, need = v.order.filter(i => !v.players[i].deck), wait = v.order.filter(i => !v.players[i].ready && i !== v.me), ruled = v.canRule && v.settings.rules !== false, bots = v.order.some(i => v.players[i].bot), names = l => l.map(i => (i === v.me ? 'you' : v.players[i].name)).join(', ');
    const sum = [ruled ? 'Full Magic rules' : `Open table, ${v.settings.life} life`, bots && PACE[P.pace || 'normal']].filter(Boolean).join(' · ');
    this.go.replaceChildren(h('button.lsum', { type: 'button', onclick: () => this.options() }, icon('gear'), h('span', sum)), v.starting ? h('span.starting', h('div.ember'), 'Shuffling up…') : this.host ? h('div.startb', h('button.btn.go', { type: 'button', disabled: !!need.length || v.order.length < 2, onclick: () => this.net.act({ a: 'start' }) }, h('span', 'Play'))) : h('div.startb', h('button.btn', { type: 'button', class: me.ready ? 'on' : 'go', disabled: !me.deck, onclick: () => this.net.act({ a: 'ready', v: !me.ready }) }, h('span', me.ready ? 'Ready!' : 'I’m ready'))), h('p.lnote', { role: 'status' }, v.starting ? '' : v.order.length < 2 ? 'Add a player or invite a friend.' : need.length ? `Waiting for ${names(need)} to pick a deck` : this.host ? (wait.length ? `${names(wait)} ${wait.length > 1 ? 'aren’t' : 'isn’t'} ready yet` : '') : `${v.players[v.host]?.name || 'The host'} starts the game`));
  }
  options() {
    const v = this.v, host = this.host, life = h('label.tog', h('span', 'Starting life'), h('input', { id: 'life', type: 'number', inputMode: 'numeric', value: v.settings.life, min: 1, max: 999, disabled: !host, onchange: e => this.net.act({ a: 'settings', life: e.target.value }) })), box = h('div.list'), draw = on => box.replaceChildren(...[v.canRule ? tog('Full Magic rules', 'set-rules', on, x => { this.net.act({ a: 'settings', rules: x }); draw(x); }, { disabled: !host || v.starting }) : '', v.canRule ? h('p.dim', on ? 'Every card and every turn follows the official Commander rules. The game does the work for you.' : 'You move the cards yourselves, like at a real table. Anything goes.') : '', on ? '' : life, paceSet({ net: this.net }), host ? '' : h('p.dim', `${v.players[v.host]?.name || 'The host'} chooses the table’s rules.`)].filter(Boolean)); draw(!!v.canRule && v.settings.rules !== false); sheet('Table options', box, { onclose: () => this.drawGo() });
  }
  look(d) { sheet(d.name, [h('p.dim', `${size(d)} cards${bossName(d) ? `, led by ${bossName(d)}` : ''}`), h('div.cgrid', [...d.cards].sort((a, b) => !!b.commander - !!a.commander || land(a) - land(b) || a.def.cmc - b.def.cmc).map(c => h('div.gc', cardImg(c.def, 0, { small: true }), c.q > 1 && h('em', '×' + c.q))))], { wide: true }); }
  mats() {
    const set = async id => { s.close(); store.savePrefs({ mat: id }); audio.sfx('page'); this.drawHero(); this.net.act({ a: 'profile', mat: await this.app.matFor(this.net.online) }); }, file = h('input', { type: 'file', accept: 'image/*', id: 'mat-file', hidden: true, onchange: async () => { try { const m = { id: 'my-' + store.newId(), data: (await shrink(file.files[0], 1200, 700, .82)).toDataURL('image/jpeg', .82) }; this.pics.unshift(m); await store.set('mats', this.pics.slice(0, 12)); set(m.id); } catch (e) { toast(e.message, true); } } });
    const s = sheet('Your playmat', [h('div.row.wrap', OFFLINE ? '' : btn('Any Magic card’s art', 'cards', async () => { s.close(); const a = await this.app.pickArt('Choose a card’s art for your mat'); if (a) set(a); }), btn('Your own picture', 'camera', () => file.click()), file), P.mat?.url ? h('p.dim', matCredit(P.mat)) : '', h('div.mats', [...(this.pics || []).map(m => [m.id, 'Your picture', '', m.data]), ...MATS.map(m => [m.id, m.name, m.by, matUrl(m, true)])].map(([k, n, by, u]) => h('button.mat', { type: 'button', class: P.mat === k ? 'on' : '', 'aria-pressed': String(P.mat === k), onclick: () => set(k) }, h('img', { src: u, alt: '', loading: 'lazy' }), h('span', h('b', n), by))))], { wide: true });
  }
  dice() { dieSheet({ now: P.die, live: true, pick: id => { store.savePrefs({ die: id }); this.net.act({ a: 'profile', die: id }); this.drawHero(); } }); }
  backs() {
    const set = c => { s.close(); store.savePrefs({ sleeve: c }); this.net.act({ a: 'profile', sleeve: c }); audio.sfx('play'); this.drawHero(); };
    const s = sheet('Your card back', [h('p.dim', 'The original Magic card back, or sleeves over it.'), h('div.sleeves', [...SLEEVES, ...(P.sleeve.startsWith('art:') ? [P.sleeve] : [])].map((c, i) => h('button', { type: 'button', class: P.sleeve === c ? 'on' : '', 'aria-label': i ? `Sleeve: ${sleeveName(c)}` : 'No sleeves, original card back', title: sleeveName(c), 'aria-pressed': String(P.sleeve === c), onclick: () => set(c) }, backImg(c, '')))), OFFLINE ? '' : btn('Sleeves with any card’s art', 'cards', async () => { s.close(); const a = await this.app.pickArt('Choose a card’s art for your sleeves'); if (a && a.url.length < 220) set('art:' + a.url); })], { wide: true });
  }
}
