// How you look at the table: your photo, your playmat, your card back and your die. Each can be a picture of your own.
import { h, icon, btn, ibtn, sheet, ask, toast } from './ui.js';
import { prefs as P, savePrefs } from './store.js';
import { OFFLINE } from './api.js';
import { MATS, SLEEVES, GANG, matUrl, matCredit, sleeveName, backImg, portrait } from './art.js';
import { mine, picture, keep, drop, wire, isMine, ready } from './pics.js';
import { crop, open } from './crop.js';
import { dieSheet, dieUrl } from './roller.js';
import * as audio from './audio.js';
const phone = () => matchMedia('(pointer:coarse)').matches, latest = {};
// Puts something on: remembers it, and shows it to the table you're sitting at.
export async function wear(app, kind, v) {
  savePrefs({ [kind]: v }); const net = app.net; if (!net || net.lesson) return; const my = latest[kind] = (latest[kind] || 0) + 1, w = kind === 'die' ? v : await wire(kind, v, net.online); if (app.net !== net || latest[kind] !== my) return;
  if (w?.failed) return toast('Your picture couldn’t be sent, so the others don’t see it yet. Try again in a moment.', true); net.act({ a: 'profile', [kind]: w });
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
const own = (kind, x, tile, gone) => h('div.pmine', tile, ibtn('Remove this picture', 'trash', async () => { if (!await ask('Remove this picture?', { text: 'It’s only taken off this device.', ok: 'Remove', bad: true })) return; await drop(kind, x.id); gone(x.id); }, 'pdel'));

export async function matSheet(app, { now = P.mat, set } = {}) {
  await ready; const go = v => { s.close(); audio.sfx('page'); set(v); }, b = bring('mat', go), grid = h('div.mats'), tile = (k, n, by, u) => h('button.mat', { type: 'button', class: now === k ? 'on' : '', 'aria-pressed': String(now === k), onclick: () => go(k) }, h('img', { src: u, alt: '', loading: 'lazy' }), h('span', h('b', n), by));
  const draw = () => grid.replaceChildren(...mine('mat').map(m => own('mat', m, tile(m.id, 'Your picture', '', m.data), id => { if (now === id) { now = USUAL.mat; set(now); } draw(); })), ...MATS.map(m => tile(m.id, m.name, m.by, matUrl(m, true)))); draw();
  const s = b.over(sheet('Your playmat', [h('div.row.wrap.pbar', b.el, OFFLINE ? '' : btn('Any Magic card’s art', 'cards', async () => { s.close(); const a = await app.pickArt('Choose a card’s art for your mat'); if (a) set(a); })), now?.url ? h('p.dim', matCredit(now)) : '', grid], { wide: true })); return s;
}
// Choosing a card back: the original, a sleeve, any card's art, or your own. For one deck, or for whatever you're about to play.
export async function backSheet(app, now, set) {
  await ready; const go = c => { s.close(); set(c); }, b = bring('sleeve', go), grid = h('div.sleeves'), tile = c => h('button', { type: 'button', class: now === c ? 'on' : '', 'aria-label': c === 'classic' ? 'No sleeves, original card back' : `Sleeve: ${sleeveName(c)}`, title: sleeveName(c), 'aria-pressed': String(now === c), onclick: () => go(c) }, backImg(c, ''));
  const draw = () => grid.replaceChildren(...mine('sleeve').map(x => own('sleeve', x, tile(x.id), id => { if (now === id) { now = USUAL.sleeve; set(now); } draw(); })), ...[...SLEEVES, ...(now?.startsWith('art:') ? [now] : [])].map(tile)); draw();
  const s = b.over(sheet('Your card back', [h('div.row.wrap.pbar', b.el, OFFLINE ? '' : btn('Any Magic card’s art', 'cards', async () => { s.close(); const a = await app.pickArt('Choose a card’s art for your sleeves'); if (a && a.url.length < 220) set('art:' + a.url); })), h('p.dim', 'The original Magic card back, or sleeves over it.'), grid], { wide: true })); return s;
}
// Your portrait: your commander, one of the wizards, or your own photo.
export async function faceSheet(app, { now = P.face || '', set } = {}) {
  await ready; const go = v => { s.close(); audio.sfx('tap2', { v: .7 }); set(v); }, b = bring('face', go), grid = h('div.faces'), tile = (v, label, inside) => h('button.facet', { type: 'button', class: now === v ? 'on' : '', 'aria-label': label, 'aria-pressed': String(now === v), onclick: () => go(v) }, h('span.medal', h('i.pface', inside), h('i.mring')), h('b', label));
  const draw = () => grid.replaceChildren(...mine('face').map(x => own('face', x, tile(x.id, 'Your photo', portrait({ face: x.id })), id => { if (now === id) { now = USUAL.face; set(now); } draw(); })), tile('', 'Commander', h('i.fcmd', icon('crown'))), ...Object.entries(GANG).map(([k, n]) => tile('wiz:' + k, n, portrait({ face: 'wiz:' + k })))); draw();
  const s = b.over(sheet('Your photo', [h('div.row.wrap.pbar', b.el, OFFLINE ? '' : btn('Any Magic card’s art', 'cards', async () => { s.close(); const a = await app.pickArt('Choose a card’s art for your portrait'); if (a) set(a.url); })), grid, h('p.dim.fine', 'Only friends and the people at your table see your photo.')], { wide: true })); return s;
}
// All of it on one page: from the first screen, from a table, and in the middle of a game.
export function lookSheet(app, { game, done } = {}) {
  const name = h('input', { id: 'look-name', type: 'text', maxLength: 24, value: P.name || '', placeholder: 'Your name', autocomplete: 'off', enterKeyHint: 'done', 'aria-label': 'Your name', onchange: () => call(), onkeydown: e => { if (e.key === 'Enter') name.blur(); } }), face = h('button.lkface', { type: 'button', 'aria-label': 'Change your photo', onclick: () => faces() }), mat = h('button.lkmat', { type: 'button', 'aria-label': 'Change your playmat', onclick: () => mats() }), back = h('button.lkback', { type: 'button', 'aria-label': 'Change your card back', onclick: () => backs() }), die = h('button.lkdie', { type: 'button', 'aria-label': 'Change your die', onclick: () => dice() });
  const call = () => { const n = name.value.trim(); if (!n) return void (name.value = P.name || ''); if (n === P.name) return; savePrefs({ name: n }); if (app.net && !app.net.lesson) app.net.act({ a: 'profile', name: n }); draw(); };
  const put = k => async v => { const sent = wear(app, k, v); draw(); await sent; draw(); }, faces = () => faceSheet(app, { set: put('face') }), mats = () => matSheet(app, { set: put('mat') }), backs = () => backSheet(app, P.sleeve, put('sleeve')), dice = () => dieSheet({ now: P.die, live: true, pick: put('die') });
  const draw = () => { const p = app.net && !app.net.lesson && app.net.view?.players[app.net.view.me]; face.replaceChildren(h('span.medal', { style: { '--pc': p?.color || '#8f63cf' } }, h('i.pface', portrait({ face: P.face, color: p?.color || '#8f63cf' })), h('i.mring')), h('i.lkpen', icon('edit'))); mat.style.backgroundImage = `url("${P.mat?.url || picture(P.mat) || matUrl({ id: P.mat })}")`; back.replaceChildren(backImg(P.sleeve, '')); die.replaceChildren(h('img', { src: dieUrl(P.die), alt: '', draggable: false })); }; draw(); ready.then(draw);
  const s = sheet('Your look', h('div.look', h('div.lkme', face, h('label.lkn', h('small', 'Playing as'), name)), h('div.lktable', mat, back, die), h('div.lkbtns', btn('Photo', 'user', faces), btn('Playmat', 'image', mats), btn('Card back', 'cards', backs), btn('Die', 'die', dice)), h('p.dim.fine', game ? 'Changes show at the table right away.' : 'Use the game’s art or upload your own pictures. Everyone at your table sees them.')), { wide: true, cls: 'looks', onclose: () => { call(); done?.(); } }); if (!P.name && !phone()) setTimeout(() => name.focus(), 80); return s;
}
export { isMine };
