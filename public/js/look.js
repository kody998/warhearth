// How you look at the table: your photo, your playmat, your card back and your die. Each can be a picture of your own.
import { h, icon, btn, ibtn, sheet, ask, toast } from './ui.js';
import { prefs as P, savePrefs } from './store.js';
import { OFFLINE } from './api.js';
import { MATS, COLORS, GANG, matUrl, matCredit, sleeveName, shadeCanvas, backImg, portrait } from './art.js';
import { SHADES, CARDART, shade, shadesOf } from '../shared/shades.js';
import { mine, picture, keep, drop, wire, isMine, ready, dressed, dress, lookOf } from './pics.js';
import { crop, open } from './crop.js';
import { dieSheet, dieUrl } from './roller.js';
import { wall, share, offer, galleryPage } from './gallery.js';
import * as audio from './audio.js';
import { goBy } from './league.js';
import { accountRow, signedIn } from './account.js';
import { prizeGrid } from './prizes.js';
import { skinOf } from './living.js';
import { closeup, frameChoice, small } from './closeup.js';
// New sleeves: the deck is sleeved in front of you, on the mat it's played on.
export const sleeved = (d, was, v) => (JSON.stringify(was) === JSON.stringify(v) ? null : import('./sleeve.js').then(m => m.sleeving({ v, was, mat: lookOf(d, 'mat'), def: d?.cards?.find(c => c.commander)?.def, deck: d?.name, shell: lookOf(d, 'shell') })).catch(() => { /* it's only a show */ }));
const phone = () => matchMedia('(pointer:coarse)').matches, latest = {};
// Puts something on: remembers it, and shows it to the table you're sitting at.
export async function wear(app, kind, v) {
  savePrefs({ [kind]: v }); if (kind === 'die') dispatchEvent(new Event('mydie')); await show(app, kind, v);
}
async function show(app, kind, v) {
  const net = app.net; if (!net || net.lesson) return; (app.shown ||= {})[kind] = v; const my = latest[kind] = (latest[kind] || 0) + 1, w = await wire(kind, v, net.online); if (app.net !== net || latest[kind] !== my) return;
  if (w?.plain) net.act({ a: 'profile', [kind]: w.plain }); if (w?.failed) return toast('Your picture couldn’t be sent, so the others don’t see it yet. Try again in a moment.', true); net.act({ a: 'profile', [kind]: w });
}
// Puts on what goes with a deck: its own playmat, card back and die, or your usual ones.
export function wearDeck(app, d) { app.wearing = d; for (const k of ['mat', 'sleeve', 'shell', 'die']) { const v = lookOf(d, k); if (JSON.stringify(v) !== JSON.stringify(app.shown?.[k])) show(app, k, v); } }
// The deck in front of you, while you're at a table.
const now = app => (app.net && !app.net.lesson && app.wearing) || null;
export const worn = (app, kind) => lookOf(now(app), kind);
// Puts something on in passing: it stays with this deck if the deck has one of its own, and becomes your usual one if not.
export async function wearHere(app, kind, v) { const d = now(app); if (!dressed(d, kind)) return wear(app, kind, v); const sent = show(app, kind, v); await dress(d, kind, v); await sent; }
const WHAT = { mat: 'playmat', sleeve: 'card back', shell: 'frame', die: 'die' }, USE = { mat: 'It goes on the table', sleeve: 'It goes on the table', die: 'You roll it' };
const picker = async (app, kind, cur, set, top, o) => (kind === 'mat' ? matSheet(app, { now: cur, set, top }) : kind === 'sleeve' ? backSheet(app, cur, set, top, sheet, o?.shell) : dieSheet({ app, now: cur, pick: set, top, live: true, ...o }));
export const whose = (kind, own, usual, ...say) => [...say, own && btn(kind === 'die' ? 'My usual die' : `Back to my usual ${WHAT[kind]}`, 'undo', usual, 'quiet small')].filter(Boolean);
const lead = d => d?.cards?.find?.(c => c.commander)?.def;
// Choosing one for the deck in front of you, or for all of them. `after` redraws whatever shows it.
export function pickLook(app, kind, after, o) {
  const d = now(app), again = () => pickLook(app, kind, after, o); if (!d) return picker(app, kind, P[kind], async (v, gone) => { if (kind === 'sleeve' && !gone) sleeved(null, P.sleeve, v); const sent = wear(app, kind, v); after?.(); await sent; after?.(); }, '', { again, ...o, ...(kind === 'sleeve' && { shell: { now: P.shell, set: v => wear(app, 'shell', v) } }) });
  let only = !!dressed(d, kind) || !!P.perDeck; const top = h('div.whose'), draw = () => top.replaceChildren(...whose(kind, dressed(d, kind), async () => { s.then(x => x.close()); if (kind === 'sleeve') sleeved(d, lookOf(d, kind), P.sleeve); const kept = dress(d, kind, null), sent = show(app, kind, P[kind]); after?.(); await kept; await sent; after?.(); }, h('div.seg', [[true, 'Just this deck'], [false, 'All my decks']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(only === k), onclick: () => { only = k; savePrefs({ perDeck: k }); draw(); } }, h('span', l)))), h('p.dim', only ? (kind === 'die' ? 'You roll it whenever you play this deck.' : `This ${WHAT[kind]} goes on the table whenever you play ${d.name || 'this deck'}.`) : `Decks with a ${WHAT[kind]} of their own keep it.`))); draw();
  // A picture that was thrown out makes way for the usual one.
  const set = async (v, gone) => { if (kind === 'sleeve' && !gone) sleeved(d, lookOf(d, kind), v); const own = dressed(d, kind) || d[kind] || P.looks?.[d.id]?.[kind], kept = only && !gone ? dress(d, kind, v) : own ? dress(d, kind, null) : null, sent = gone ? show(app, kind, P[kind]) : only ? show(app, kind, v) : wear(app, kind, v); draw(); after?.(); await kept; await sent; after?.(); };
  const s = picker(app, kind, lookOf(d, kind), set, top, { again, ...o, ...(kind === 'sleeve' && { shell: { now: lookOf(d, 'shell'), def: lead(d), set: v => { const own = dressed(d, 'shell'); if (only) { show(app, 'shell', v); return dress(d, 'shell', v); } if (own) dress(d, 'shell', null); return wear(app, 'shell', v); } } }) }); return s;
}
// The same from the deck builder, where it's always about that one deck.
export function deckLook(app, d, kind, save, after) {
  const top = h('div.whose'), put = async (v, gone) => { if (kind === 'sleeve' && !gone) sleeved(d, lookOf(d, kind), v || P.sleeve); const kept = d.starter ? dress(d, kind, v) : (v ? d[kind] = v : delete d[kind], save()); draw(); after?.(v); await kept; }, draw = () => top.replaceChildren(...whose(kind, dressed(d, kind), () => { s.then(x => x.close()); put(null); }, h('p.dim', `For ${d.name}. ${USE[kind]} whenever you play this deck.`))); draw();
  const s = picker(app, kind, lookOf(d, kind), (v, gone) => put(gone ? null : v, gone), top, { again: () => deckLook(app, d, kind, save, after), ...(kind === 'sleeve' && { shell: { now: lookOf(d, 'shell'), def: lead(d), set: v => { if (d.starter) return dress(d, 'shell', v); d.shell = v; save(); } } }) }); return s;
}
const USUAL = { mat: 'gang', sleeve: 'classic', face: '' }, SAY = { mat: ['Your own picture', 'Your playmat'], sleeve: ['Your own picture', 'Your card back'], face: ['Your own photo', 'Your photo'] };
// The part every picker shares: bring a picture in, fit it, keep it. `set` gets its name.
function bring(kind, set) {
  let busy = false; const take = async f => { if (!f || busy) return; busy = true; let id; try { const src = await open(f); for (const t of document.querySelectorAll('.toast.bad')) t.remove(); const data = await crop(src, kind); if (data) id = await keep(kind, data); } catch (e) { toast(e.message, true); } finally { busy = false; } if (id) set(id); };
  const input = (id, o = {}) => h('input', { type: 'file', accept: 'image/*', id, hidden: true, ...o, onchange: e => { const f = e.target.files[0]; e.target.value = ''; take(f); } }), file = input(`own-${kind}`), cam = kind === 'face' && phone() ? input('own-selfie', { capture: 'user' }) : null;
  const el = h('div.pown', btn(SAY[kind][0], 'image', () => file.click(), 'go'), cam && btn('Take a photo', 'camera', () => cam.click()), file, cam, phone() ? null : h('span.pdrop', 'or drop one here'));
  return { el, over: s => { const on = v => s.el.classList.toggle('dropping', v); s.el.addEventListener('dragover', e => { if ([...e.dataTransfer?.types || []].includes('Files')) { e.preventDefault(); on(true); } }); s.el.addEventListener('dragleave', e => { if (!s.el.contains(e.relatedTarget)) on(false); }); s.el.addEventListener('drop', e => { e.preventDefault(); on(false); take(e.dataTransfer.files[0]); }); return s; } };
}
// One of your own pictures, with a way to throw it out again.
const own = (kind, x, tile, gone, app) => h('div.pmine', tile, app && !OFFLINE && kind !== 'face' && ibtn('Share with everyone', 'up', () => share(app, kind, x.id), 'pdel pshr'), ibtn('Remove this picture', 'trash', async () => { if (!await ask('Remove this picture?', { text: 'It’s only taken off this device.', ok: 'Remove', bad: true })) return; await drop(kind, x.id); gone(x.id); }, 'pdel'));

// Marks the one that's on, where the choices stay in sight.
const ticks = (s, v) => { for (const b of s.el.querySelectorAll('[data-v]')) { const on = b.dataset.v === (v?.url || v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } };
export async function matSheet(app, { now = P.mat, set, top = '', on = sheet } = {}) {
  await ready; const go = v => { s.close(); audio.sfx('page'); now = v; if (s.stays) { draw(); ticks(s, now); } set(v); }, b = bring('mat', go), grid = h('div.mats'), tile = (k, n, by, u) => h('button.mat', { type: 'button', dataset: { v: k }, class: now === k ? 'on' : '', 'aria-pressed': String(now === k), onclick: () => go(k) }, h('img', { src: u, alt: '', loading: 'lazy' }), h('span', h('b', n), by));
  const first = h('div.mats'), box = h('div.slbody'), draw = () => { first.replaceChildren(...mine('mat').map(m => own('mat', m, tile(m.id, 'Your picture', '', m.data), id => { if (now === id) { now = USUAL.mat; set(now, true); } draw(); }, app))); first.hidden = !first.childNodes.length; }; draw(); grid.append(...[...MATS].sort((a, b) => !!b.year - !!a.year).map(m => tile(m.id, m.name, m.by, matUrl(m, true))));
  const tabs = h('div.wishes.sltabs', [['art', 'Paintings'], ['won', 'Prizes'], ...(OFFLINE ? [] : [['all', 'Community']])].map(([k, n]) => h('button.wish', { type: 'button', 'data-k': k, onclick: () => pageOf(k) }, n))), pageOf = k => { for (const t of tabs.children) t.setAttribute('aria-pressed', String(t.dataset.k === k)); box.replaceChildren(k === 'all' ? wall(app, 'mat', { now, pick: go }) : k === 'won' ? prizeGrid(app, 'mat', go) : grid); }; pageOf(now?.url?.startsWith('/uploads/') ? 'all' : skinOf(now) ? 'won' : 'art');
  const s = b.over(on('Your playmat', [top, h('div.row.wrap.pbar', b.el, OFFLINE ? '' : btn('Any Magic card’s art', 'cards', async () => { s.close(); const a = await app.pickArt('Choose a card’s art for your mat'); if (a) (s.stays ? go : set)(a); })), now?.url ? h('p.dim', matCredit(now)) : '', first, tabs, box], { wide: true })); return s;
}
// Choosing a card back: the original, a sleeve, any card's art, or your own. For one deck, or for whatever you're about to play.
const PLAIN = ['wildhunt', 'dragonslayer', 'stormdragon', 'avenger', 'hell', 'tiger', 'vesuvius', 'falcons', 'hunters', 'oxbow'];
export async function backSheet(app, now, set, top = '', put = sheet, sh = null) {
  // What you have on, to turn and tap, with the frame round it. Picking a frame shows it there and then, so the page stays open.
  let cu = null, fr = null; const stand = () => { if (!sh) return ''; const w = innerWidth < 600 ? Math.round(Math.min(208, innerHeight * .25)) : 236; cu = closeup({ w, sleeve: now, shell: sh.now, def: sh.def }); fr = frameChoice({ now: sh.now, sleeve: now, set: v => { sh.now = v; cu.set({ shell: v }); sh.set(v); } }); return h('div.cus', cu.el, fr.el); };
  await ready; const go = c => { s.close(); now = c; if (s.stays) { draw(); ticks(s, now); cu?.set({ sleeve: c }); fr?.set(null, c); } set(c); }, b = bring('sleeve', go), first = h('div.sleeves'), body = h('div.slbody'), on = c => ({ type: 'button', dataset: { v: c }, class: now === c ? 'on' : '', 'aria-pressed': String(now === c), onclick: () => go(c) });
  const tile = (c, n, by, pic = backImg(c, '')) => h('button.sl', { ...on(c), 'aria-label': c === 'classic' ? 'No sleeves, original card back' : `Sleeve: ${n}` }, h('i.slp', pic), h('span', n), by && h('small', by)), grid = (...l) => h('div.slgrid', l), lazy = u => h('img.art', { src: u, alt: '', loading: 'lazy', decoding: 'async' });
  const solid = t => { const e = tile(t.id, t.name, '', /^(?:clear|smoke)$/.test(t.color) ? backImg(t.id, '') : shadeCanvas(t, 150)); if (t.inside) e.firstChild.append(h('i.slin', { style: { background: t.inside } })); return e; };
  const draw = () => first.replaceChildren(tile('classic', 'Original'), ...mine('sleeve').map(x => own('sleeve', x, tile(x.id, 'Yours'), id => { if (now === id) { now = USUAL.sleeve; set(now, true); } draw(); }, app)), now?.startsWith('art:') && !CARDART.some(([, l]) => l.some(c => 'art:' + c[2] === now)) ? tile(now, 'Card art') : ''); draw();
  const kinds = { won: ['Prizes', () => [prizeGrid(app, 'sleeve', go)]], ds: ['Dragon Shield', () => [...Object.entries(SHADES).map(([k, [n]]) => h('section', h('h3', n), grid(shadesOf(k).map(solid)))), h('p.dim', 'Have one of their art sleeves? Add a photo of it with “Your own picture”. These are drawn to match Dragon Shield’s colors. Dragon Shield belongs to Arcane Tinmen, who didn’t make or approve this game.')]], art: OFFLINE ? null : ['Magic cards', () => CARDART.map(([n, l]) => h('section', h('h3', n), grid(l.map(([n, by, u]) => tile('art:' + u, n.replace(' Guildgate', ''), by, lazy(u))))))], mat: ['Paintings', () => [grid(PLAIN.map(id => { const m = MATS.find(x => x.id === id); return tile('mat:' + id, m.name, m.by, lazy(matUrl(m, true))); }))]], all: OFFLINE ? null : ['Community', () => [wall(app, 'sleeve', { now, pick: go })]], gang: ['Mana Mob', () => [grid(COLORS.map(c => tile(c, c === 'gang' ? 'Mana Mob' : sleeveName(c).split(', ')[1].replace(/^./, x => x.toUpperCase()))))]] };
  const tabs = h('div.wishes.sltabs', Object.entries(kinds).filter(([, v]) => v).map(([k, [n]]) => h('button.wish', { type: 'button', 'data-k': k, onclick: () => open(k) }, n))), open = k => { for (const t of tabs.children) t.setAttribute('aria-pressed', String(t.dataset.k === k)); body.replaceChildren(...kinds[k][1]()); };
  open(now?.startsWith('pic:/uploads/') ? 'all' : skinOf(now) ? 'won' : shade(now) ? 'ds' : now?.startsWith('mat:') ? 'mat' : /^(?:#|gang)/.test(now || '') ? 'gang' : now?.startsWith('art:') && kinds.art && CARDART.some(([, l]) => l.some(c => 'art:' + c[2] === now)) ? 'art' : 'ds');
  const s = b.over(put('Your card back', [top, stand(), h('div.row.wrap.pbar', b.el, OFFLINE ? '' : btn('Any Magic card’s art', 'cards', async () => { s.close(); const a = await app.pickArt('Choose a card’s art for your sleeves'); if (a && a.url.length < 220) (s.stays ? go : set)('art:' + a.url); })), first, tabs, body], { wide: true, cls: 'slpick', onclose: () => cu?.dispose() })); if (!s.stays) s.el.querySelector('.slbody .on')?.scrollIntoView({ block: 'center' }); return s;
}
// Your portrait: your commander, one of the wizards, or your own photo.
export async function faceSheet(app, { now = P.face || '', set, on = sheet } = {}) {
  await ready; const go = v => { s.close(); audio.sfx('tap2', { v: .7 }); now = v; if (s.stays) { draw(); ticks(s, now); } set(v); }, b = bring('face', go), grid = h('div.faces'), tile = (v, label, inside) => h('button.facet', { type: 'button', dataset: { v }, class: now === v ? 'on' : '', 'aria-label': label, 'aria-pressed': String(now === v), onclick: () => go(v) }, h('span.medal', h('i.pface', inside), h('i.mring')), h('b', label));
  const draw = () => grid.replaceChildren(...mine('face').map(x => own('face', x, tile(x.id, 'Your photo', portrait({ face: x.id })), id => { if (now === id) { now = USUAL.face; set(now); } draw(); })), tile('', 'Commander', h('i.fcmd', icon('crown'))), ...Object.entries(GANG).map(([k, n]) => tile('wiz:' + k, n, portrait({ face: 'wiz:' + k })))); draw();
  const s = b.over(on('Your photo', [h('div.row.wrap.pbar', b.el, OFFLINE ? '' : btn('Any Magic card’s art', 'cards', async () => { s.close(); const a = await app.pickArt('Choose a card’s art for your portrait'); if (a) (s.stays ? go : set)(a.url); })), grid, h('p.dim.fine', 'Only friends and the people at your table see your photo.')], { wide: true })); return s;
}
// Your name, to change where it stands.
export function nameField(app, done) {
  const name = h('input', { id: 'look-name', type: 'text', maxLength: 24, value: P.name || '', placeholder: 'Your name', autocomplete: 'off', enterKeyHint: 'done', 'aria-label': 'Your name', onchange: () => call(), onkeydown: e => { if (e.key === 'Enter') name.blur(); } });
  // Nobody shares a name, so a new one is asked for first.
  const say = h('p.lksay', { role: 'status' }), call = async () => { const n = name.value.trim(); if (!n) return void (name.value = P.name || ''); if (n === P.name) return void say.replaceChildren(); try { await goBy(n); } catch (e) { if (!name.isConnected) return toast(e.message, true); say.className = 'lksay no'; say.textContent = e.message; return; } name.value = P.name; say.className = 'lksay'; say.textContent = signedIn() ? 'You sign in with this name from now on.' : ''; if (app.net && !app.net.lesson) app.net.act({ a: 'profile', name: P.name }); done(); };
  return { name, say, call };
}
// All of it on one page: from a table, and in the middle of a game. From the first screen it's setup.js.
export function lookSheet(app, { game, done } = {}) {
  const { name, say, call } = nameField(app, () => { draw(); done?.(); }), face = h('button.lkface', { type: 'button', 'aria-label': 'Change your photo', onclick: () => faces() }), mat = h('button.lkmat', { type: 'button', 'aria-label': 'Change your playmat', onclick: () => mats() }), back = h('button.lkback', { type: 'button', 'aria-label': 'Change your card back', onclick: () => backs() }), die = h('button.lkdie', { type: 'button', 'aria-label': 'Change your die', onclick: () => dice() });
  const put = k => async v => { const sent = wear(app, k, v); draw(); await sent; draw(); }, faces = () => faceSheet(app, { set: put('face') }), mats = () => pickLook(app, 'mat', () => draw()), backs = () => pickLook(app, 'sleeve', () => draw()), dice = () => pickLook(app, 'die', () => draw());
  const draw = () => { const p = app.net && !app.net.lesson && app.net.view?.players[app.net.view.me]; face.replaceChildren(h('span.medal', { style: { '--pc': p?.color || '#b08a4a' } }, h('i.pface', portrait({ face: P.face, color: p?.color || '#b08a4a' })), h('i.mring')), h('i.lkpen', icon('edit'))); const d = now(app), m = lookOf(d, 'mat'); mat.style.backgroundImage = `url("${m?.url || picture(m) || matUrl({ id: m })}")`; const sl = lookOf(d, 'sleeve'), sh = lookOf(d, 'shell'); if (back.key !== sl + sh) { back.key = sl + sh; back.replaceChildren(small(sl, 110, null, sh)); } die.replaceChildren(h('img', { src: dieUrl(lookOf(d, 'die')), alt: '', draggable: false })); }; draw(); ready.then(draw);
  const s = sheet('Your look', h('div.look', h('div.lkme', face, h('label.lkn', h('small', 'Playing as'), name)), say, h('div.lktable', mat, back, die), h('div.lkbtns', btn('Photo', 'user', faces), btn('Playmat', 'image', mats), btn('Card back', 'cards', backs), btn('Die', 'die', dice)), h('p.dim.fine', game ? 'Changes show at the table right away.' : 'Use the game’s art or upload your own pictures. Everyone at your table sees them.'), game || app.net ? '' : accountRow(app, () => s.close())), { wide: true, cls: 'looks', onclose: () => { call(); done?.(); } }); if (!P.name && !phone()) setTimeout(() => name.focus(), 80); return s;
}
export { isMine };
// The community's page. Putting something on there makes it your usual one.
export const communityPage = app => galleryPage(app, { prefs: P, wear: async (kind, v) => { if (kind === 'sleeve') sleeved(null, P.sleeve, v); await wear(app, kind, v); }, bring: (kind, done) => { const b = bring(kind, async id => { s.close(); await share(app, kind, id, done); done(); }), s = b.over(sheet(kind === 'mat' ? 'Add a playmat' : 'Add a card back', [h('p.dim', 'Bring a picture from this device. You can fit it first, then share it.'), h('div.row.wrap.pbar', b.el, mine(kind).length ? btn('One I already have', 'image', () => { s.close(); offer(app, kind, done); }, 'quiet') : '')])); } });
