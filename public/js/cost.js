// What a deck costs, and a way to buy it. Prices come from TCGplayer by way of Scryfall, once a day. The buying happens on TCGplayer's own site.
import { h, icon, btn, sheet, toast } from './ui.js';
import { cardImg } from './art.js';
import { api, OFFLINE } from './api.js';
import { cartLink, cardLink, sealedLink } from '../shared/shop.js';
import { isBasic } from '../shared/roles.js';
import { BY_PRICE, byPrice } from '../shared/money.js';
export { BUDGETS, BY_PRICE, byPrice, slotFor, fits } from '../shared/money.js';
import * as audio from './audio.js';
import { prefs, savePrefs } from './store.js';
const had = new Map(), KEEP = 6 * 36e5, key = d => d.id + '|' + (d.oid || ''); let from = 0, at = 0, aff = '', asking = Promise.resolve();
// Prices are an option. They're on until you switch them off, here, in the settings or wherever they're shown.
export const showing = () => !OFFLINE && prefs.prices !== false;
export const priceSwitch = done => h('button.wish.pswitch', { type: 'button', hidden: OFFLINE, 'aria-pressed': String(showing()), title: 'Show what decks and cards cost', 'aria-label': 'Prices', onclick: e => { savePrefs({ prices: showing() ? false : undefined }); e.currentTarget.setAttribute('aria-pressed', String(showing())); audio.sfx('tap2', { v: .5 }); done?.(); } }, icon('cart'), h('span', 'Prices'));
export const usd = c => (c < 1000 ? '$' + (c / 100).toFixed(2) : '$' + Math.round(c / 100).toLocaleString('en-US'));
// Finds out what these cards cost, if it isn't known yet. false when there are no prices to show.
export function learn(defs) {
  if (OFFLINE) return Promise.resolve(false);
  return (asking = asking.catch(() => {}).then(async () => { if (Date.now() - from > KEEP) { had.clear(); from = Date.now(); } const l = [...new Map(defs.filter(d => d && !d.custom && !had.has(key(d))).map(d => [key(d), d])).values()]; for (let i = 0; i < l.length; i += 1200) { const part = l.slice(i, i + 1200), r = await api.prices(part.map(d => [d.id, d.oid || ''])); aff = r.aff; at = r.at; if (!r.at) { from = 0; return false; } part.forEach((d, k) => had.set(key(d), r.p[k])); } return at > 0; }));
}
// One card: [cents, product] for the cheapest printing, or for exactly this one. null when nobody sells it.
export const priceOf = (def, exact) => { const p = had.get(key(def)); return !p ? null : exact ? (p[3] ? [p[2], p[3]] : null) : [p[0], p[1]]; };
const mine = (c, coll) => Math.min(c.q, coll?.[c.def.oid || c.def.id]?.q || 0), count = l => l.reduce((n, c) => n + c.q, 0), many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const DAY = t => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }), out = (label, href, cls = '', ic = 'cart') => h('a.btn', { class: cls, href, target: '_blank', rel: 'noopener' }, icon(ic), h('span', label));
// Whoever clicks a paid link has to be told, right where they click it.
const paid = () => aff && h('p.caff', 'Affiliate link: this game may earn a share of what you buy. You pay the same.');

// What a deck costs with the cheapest version of everything, in cents, once `learn` knows its cards. Basic lands are free. 0 when too much of it has no price.
export const deckCents = d => { let c = 0, n = 0, miss = 0; for (const x of d.cards) { if (isBasic(x.def) || x.def.custom) continue; const p = priceOf(x.def); if (p) { c += p[0] * x.q; n += x.q; } else miss += x.q; } return n && miss <= n * .1 ? c : 0; };
export const about = c => '$' + Math.max(1, Math.round(c / 100)).toLocaleString('en-US');
// A deck's price on a tag.
export const tag = c => h('b.wtag', { title: 'About what its cards cost today', 'aria-label': `About ${about(c)}` }, about(c));
// Puts any shelf of decks in order of price. The choice is remembered, and it goes for every shelf. `usual`: what the shelf's own order is called.
export function priceOrder(done, usual = 'Usual order') {
  const el = h('select.dorder', { 'aria-label': 'Order of the decks', hidden: !showing(), onchange: () => { savePrefs({ order: el.value || undefined }); done(); } }, [['', usual], ...BY_PRICE].map(([k, t]) => h('option', { value: k }, t))), now = () => { el.hidden = !showing(); el.value = (!el.hidden && prefs.order) || ''; el.classList.toggle('on', !!el.value); return el.value; }; now();
  // The decks in order, and what each one costs. `known`: decks that come with their price already, in dollars.
  return { el, now, async sort(decks, known = d => d.usd && d.usd * 100) { const by = now(); if (!by) return { list: decks, cents: () => 0 }; const ask = decks.filter(d => d.cards && !known(d)), ok = !ask.length || await learn(ask.flatMap(d => d.cards.map(c => c.def))).catch(() => false), cents = d => known(d) || (ok && d.cards ? deckCents(d) : 0); return { list: byPrice(decks, by, cents), cents }; } };
}
// The same tile with its price on it.
export const priced = (el, c) => { if (c) el.append(h('i.wslot', tag(c))); return el; };
export const buyLink = (product, a = aff) => h('span.wbuy', h('a', { href: cardLink(product, a), target: '_blank', rel: 'noopener' }, 'Buy on TCGplayer'), a ? h('small', ' Affiliate link') : '');

// The way in from a deck, with its price on it unless prices are switched off. `deck` and `coll` are asked for each time, because both can change.
export function costLine(deck, coll = () => ({})) {
  const el = h('button.pcost', { type: 'button', hidden: true, onclick: async () => { if (el.ariaBusy) return; el.ariaBusy = 'true'; try { if (!await learn(deck().cards.map(c => c.def))) throw 0; costSheet(deck(), coll()); } catch { toast('Prices aren’t available right now. Try again in a few minutes.', true); } el.ariaBusy = null; } }, icon('cart'), h('span', h('b', 'Buy this deck'), h('small', 'See the price for the real cards')), icon('down')), big = el.querySelector('b'), small = el.querySelector('small'); let my = 0;
  return { el, draw() { el.hidden = OFFLINE || !deck().cards.some(c => !isBasic(c.def) && !c.def.custom); const n = ++my, say = c => { big.textContent = c ? `About ${about(c)}` : 'Buy this deck'; small.textContent = c ? 'For the real cards. See each one, or buy the deck' : 'See the price for the real cards'; }; if (el.hidden || !showing()) return say(0); learn(deck().cards.map(c => c.def)).then(ok => { if (n === my) say(ok && deckCents(deck())); }).catch(() => say(0)); } };
}

// Every card with its price, dearest first. Tap one to leave it out.
export function costSheet(d, coll = {}) {
  const has = d.cards.some(c => !isBasic(c.def) && mine(c, coll)), lands = count(d.cards.filter(c => isBasic(c.def))), off = new Set(); let need = false, exact = false, basics = false;
  const big = h('div.cbig'), opts = h('div.copts'), list = h('div.clist'), foot = h('div.bgo.cgo'), seg = (l, now, f) => h('div.seg', l.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === now), onclick: () => { audio.sfx('tap2', { v: .5 }); f(k); draw(); } }, t)));
  const rows = () => d.cards.filter(c => basics || !isBasic(c.def)).map(c => ({ c, def: c.def, q: need && !isBasic(c.def) ? c.q - mine(c, coll) : c.q, p: priceOf(c.def, exact) })).filter(r => r.q > 0).sort((a, b) => (b.p?.[0] || 0) * b.q - (a.p?.[0] || 0) * a.q || a.def.name.localeCompare(b.def.name));
  const tally = () => {
    const l = rows(), buy = l.filter(r => r.p && !off.has(key(r.def))), cents = buy.reduce((n, r) => n + r.p[0] * r.q, 0), n = count(buy), none = l.filter(r => !r.p), link = cartLink(buy.map(r => [r.q, r.p[1]]), aff);
    big.replaceChildren(h('b', n ? 'About ' + usd(cents) : 'Nothing to buy'), h('span', n ? `${many(n, 'card')}${need ? ' you don’t own yet' : ''}${basics || !lands ? '' : `, without the ${many(lands, 'basic land')}`}` : l.length ? 'Tap a card below to put it back.' : 'You own every card in this deck.'), h('small', `TCGplayer prices from ${DAY(at)}, before shipping and tax.`));
    foot.hidden = !l.length; foot.replaceChildren(h('p.ctip', h('b', 'Before you pay, press Optimize in the TCGplayer cart.'), h('span', ' It finds the fewest sellers, because each one charges shipping.')), h('div.row', btn('Copy the list', 'copy', () => copy(buy), 'quiet ccopy', { 'aria-label': 'Copy the list' }), link ? out(`Review ${many(n, 'card')} on TCGplayer`, link, 'go') : ''), paid() || ''); return none;
  };
  const copy = l => { const t = l.map(r => `${r.q} ${r.def.name}`).join('\n'); navigator.clipboard.writeText(t).then(() => toast(`Copied ${many(count(l), 'card')}. Any card shop’s deck search will take it.`), () => sheet('Card list', h('textarea', { rows: 14, readOnly: true, value: t, 'aria-label': 'Card list' }))); };
  const row = r => { const k = key(r.def), b = h('button.crow', { type: 'button', 'aria-pressed': String(!!r.p && !off.has(k)), disabled: !r.p, onclick: () => { off.has(k) ? off.delete(k) : off.add(k); b.setAttribute('aria-pressed', String(!off.has(k))); audio.sfx('tap2', { v: .4 }); tally(); } }, h('i.ctick', icon('check')), cardImg(r.def, 0, { small: true, cls: 'cth' }), h('span', r.q > 1 ? `${r.q} ` : '', r.def.name.split(' // ')[0]), h('b', r.p ? usd(r.p[0] * r.q) : 'No price')); return b; };
  const draw = () => {
    const none = tally(); opts.replaceChildren(...[has && seg([[false, 'Whole deck'], [true, 'Cards I need']], need, k => { need = k; }), seg([[false, 'Cheapest versions'], [true, 'The versions shown']], exact, k => { exact = k; }), lands && h('label.cbas', h('input', { type: 'checkbox', checked: basics, onchange: e => { basics = e.target.checked; draw(); } }), `Include the ${many(lands, 'basic land')}`)].filter(Boolean));
    list.replaceChildren(...rows().map(row)); if (none.length) list.append(h('p.dim', `${none.length === 1 ? `${none[0].def.name} has` : `${none.length} cards have`} no price today, so ${none.length === 1 ? 'it isn’t' : 'they aren’t'} in the total.`));
  };
  const s = sheet('Buy this deck', h('div.cost', big, d.starter || d.year ? h('p.cseal', 'You can also get this one as a finished deck, in one box. ', h('a', { href: sealedLink(d.name, aff), target: '_blank', rel: 'noopener' }, 'Look for it sealed')) : '', opts, list, h('p.dim.fine', 'Prices are what cards have been selling for. Each seller sets their own. TCGplayer has nothing to do with this game.'), foot), { wide: true, cls: 'costs' }); draw(); return s;
}
