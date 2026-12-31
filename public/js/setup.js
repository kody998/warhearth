// Your setup, on one page: the table as it looks with your things on it, and everything you can put there right beside it.
import { h, icon, btn } from './ui.js';
import { prefs as P, savePrefs } from './store.js';
import { MATS, matUrl, sleeveName, backImg, portrait, faceUrl } from './art.js';
import { picture, ready, isMine, myDie } from './pics.js';
import { matSheet, backSheet, faceSheet, nameField, sleeved, wear } from './look.js';
import { dieSheet, dieUrl } from './roller.js';
import { dieOf } from '../shared/dice.js';
import { accountRow } from './account.js';
import { art } from './menu.js';
import { boss, mine } from './seal.js';
import { moving, setOf } from './living.js';
import { arenas, favorite, favTable, place, picOf } from './places.js';
import * as audio from './audio.js';
const TABS = [['mat', 'Playmat', 'image'], ['sleeve', 'Sleeves', 'cards'], ['die', 'Dice', 'die'], ['face', 'Photo', 'user'], ['arena', 'Arena', 'mountain']]; let last = 'mat';
const WORN = { mat: v => (setOf(v) ? setOf(v).name : isMine(v) ? 'Your picture' : v?.url ? v.name || 'A card\u2019s art' : MATS.find(m => m.id === v)?.name || ''), sleeve: v => (v === 'classic' ? 'Original back' : isMine(v) ? 'Your picture' : /^(?:art|mat|pic):/.test(v) ? 'A picture' : sleeveName(v)), die: v => (isMine(v) ? myDie(v)?.name : dieOf(v).name) || '', face: v => (!v ? 'Commander' : isMine(v) ? 'Your photo' : 'A picture'), arena: () => place(favorite()).name };
export async function setupPage(app) {
  await ready; const d = mine(await app.decks().catch(() => [])), place = h('div.supick'), it = (k, cls, label) => h('button', { type: 'button', class: cls, dataset: { k }, 'aria-label': label, onclick: () => show(k, true) });
  let table; const mat = it('mat', 'sumat', 'Your playmat'), back = it('sleeve', 'suback', 'Your sleeves'), die = it('die', 'sudie', 'Your die'), face = it('face', 'suface', 'Your photo'), cmd = h('i.sucmd'), { name, say, call } = nameField(app, () => draw());
  if (boss(d)) faceUrl(boss(d).def, 0).then(u => { if (u) cmd.replaceChildren(h('img', { src: u, alt: '', draggable: false })); }).catch(() => {});
  const draw = () => { table?.style.setProperty('--place', favorite() === 'any' ? 'none' : `url("${picOf(favorite())}")`);
    const m = P.mat; mat.style.backgroundImage = `url("${m?.url || picture(m) || matUrl({ id: m })}")`; const lm = setOf(m), lb = setOf(P.sleeve); if (mat.dataset.m !== String(lm?.id)) { mat.dataset.m = String(lm?.id); mat.replaceChildren(lm ? moving(lm, false, Math.min(460, innerWidth - 40)) : ''); } if (back.dataset.m !== P.sleeve) { back.dataset.m = P.sleeve; back.replaceChildren(lb ? moving(lb, true, 120) : backImg(P.sleeve, '')); } die.replaceChildren(h('img', { src: dieUrl(P.die), alt: '', draggable: false }));
    face.replaceChildren(h('span.medal', { style: { '--pc': '#b08a4a' } }, h('i.pface', P.face ? portrait({ face: P.face, color: '#b08a4a' }) : boss(d) ? pic : h('i.fcmd', icon('crown'))), h('i.mring')));
    for (const b of tabs.children) b.querySelector('small').textContent = WORN[b.dataset.k](P[b.dataset.k]);
  }, pic = h('i.sucrop'); if (boss(d)) faceUrl(boss(d).def, 0).then(u => pic.append(art(u))).catch(() => {});
  // A picker that would open as a panel is laid out in the page instead.
  let off = null, my = 0; const on = (title, content, o = {}) => { const body = h('div.body', content), el = h('div.suin', { class: o.cls || '', role: 'group', 'aria-label': title }, body); off = o.onclose; place.replaceChildren(el); return { el, body, stays: true, close() {} }; };
  const put = k => async (v, gone) => { if (k === 'sleeve' && !gone) sleeved(null, P.sleeve, v); const w = wear(app, k, v); draw(); flash(k); await w; draw(); }, flash = k => { const e = { mat, sleeve: back, die, face }[k]; e.classList.remove('new'); e.offsetWidth; e.classList.add('new'); };
  const show = (k, tap) => { const n = ++my; if (tap) audio.sfx('tap2', { v: .6 }); off?.(); off = null; last = k; for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.k === k)); for (const e of [mat, back, die, face]) e.classList.toggle('sel', e.dataset.k === k); if (tap && scrollY > 0) scrollTo({ top: 0 }); return n === my && { mat: () => matSheet(app, { set: put('mat'), on }), sleeve: () => backSheet(app, P.sleeve, put('sleeve'), '', on), die: () => dieSheet({ app, now: P.die, pick: put('die'), live: true, on, again: () => { if (place.isConnected) show('die'); } }), face: () => faceSheet(app, { set: put('face'), on }), arena: () => on('Arena', [h('p', 'Where your tables stand when you’re the host. You can still change it for any game.'), arenas({ arena: favorite(), table: favTable() }, (n, what) => { savePrefs({ [what]: n[what] }); draw(); })], { cls: 'arsheet' }) }[k](); };
  const tabs = h('div.sutabs', { role: 'tablist' }, TABS.map(([k, l, i]) => h('button', { type: 'button', role: 'tab', dataset: { k }, onclick: () => show(k, true) }, icon(i), h('span', h('b', l), h('small')))));
  const el = h('main.page.setup', h('div.sul', h('h1', 'Your Setup'), table = h('div.sutab', h('div.sutilt', mat, h('i.sudeck', h('i'), back), cmd, die)), h('div.sume', face, h('label.lkn', h('small', 'Playing as'), name)), say, h('div.suacc', accountRow(app, () => {}))), h('div.sur', tabs, place, h('p.dim.fine', 'Everyone at your table sees your things. A deck can have its own playmat, sleeves and die too: open it under Decks.'))); draw();
  app.leaving = () => { my++; off?.(); off = null; call(); }; show(last); return el;
}
