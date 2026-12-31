// Your setup, on one page: the table as it looks with your things on it, and everything you can put there right beside it.
// The commander on the mat is the deck you play. Tapping it changes the deck, and the rest of the table changes to that deck's own things.
import { h, icon, btn } from './ui.js';
import { prefs as P, savePrefs } from './store.js';
import { MATS, matUrl, sleeveName, backImg, portrait, faceUrl, cardImg } from './art.js';
import { picture, ready, isMine, myDie, lookOf, dressed, dress } from './pics.js';
import { matSheet, backSheet, faceSheet, nameField, sleeved, wear, whose } from './look.js';
import { addDeck } from './decks.js';
import { dieSheet, dieUrl } from './roller.js';
import { dieOf } from '../shared/dice.js';
import { accountRow } from './account.js';
import { art } from './menu.js';
import { boss, mine } from './seal.js';
import { moving, setOf } from './living.js';
import { arenas, favorite, favTable, place, picOf } from './places.js';
import * as audio from './audio.js';
import { still as lessMotion } from './comfort.js';
const TABS = [['cmd', 'Commander', 'crown'], ['mat', 'Playmat', 'image'], ['sleeve', 'Sleeves', 'cards'], ['die', 'Dice', 'die'], ['face', 'Photo', 'user'], ['arena', 'Arena', 'mountain']]; let last = 'mat';
const OWN = { mat: 'playmat', sleeve: 'card back', die: 'die' }; // what a deck can have of its own
const WORN = { cmd: (v, d) => (boss(d)?.commander ? boss(d).def.name.split(/,| \/\/ /)[0] : d?.name || ''), mat: v => (setOf(v) ? setOf(v).name : isMine(v) ? 'Your picture' : v?.url ? v.name || 'A card\u2019s art' : MATS.find(m => m.id === v)?.name || ''), sleeve: v => (v === 'classic' ? 'Original back' : isMine(v) ? 'Your picture' : /^(?:art|mat|pic):/.test(v) ? 'A picture' : sleeveName(v)), die: v => (isMine(v) ? myDie(v)?.name : dieOf(v).name) || '', face: v => (!v ? 'Commander' : isMine(v) ? 'Your photo' : 'A picture'), arena: () => place(favorite()).name };
export async function setupPage(app) {
  await ready; let ds = await app.decks().catch(() => []), d = mine(ds); const look = k => (OWN[k] ? lookOf(d, k) : P[k]), place = h('div.supick'), it = (k, cls, label) => h('button', { type: 'button', class: cls, dataset: { k }, 'aria-label': label, onclick: () => show(k, true) });
  let table; const mat = it('mat', 'sumat', 'Your playmat'), back = it('sleeve', 'suback', 'Your sleeves'), die = it('die', 'sudie', 'Your die'), face = it('face', 'suface', 'Your photo'), cmd = it('cmd', 'sucmd', 'Your commander'), { name, say, call } = nameField(app, () => draw());
  // The commander's picture, on the mat and in your photo's frame.
  const pic = h('i.sucrop'), crown = async () => { const at = d, b = boss(d); cmd.hidden = !d; if (!b) return; cmd.setAttribute('aria-label', `Your commander: ${b.def.name}. Tap to choose another`); const u = await faceUrl(b.def, 0).catch(() => ''); if (at !== d) return; cmd.replaceChildren(u ? h('img', { src: u, alt: '', draggable: false }) : cardImg(b.def, 0, { eager: true }), h('i.suswap', icon('shuffle'))); pic.replaceChildren(...(u ? [art(u)] : [])); };
  const draw = () => { table?.style.setProperty('--place', favorite() === 'any' ? 'none' : `url("${picOf(favorite())}")`);
    const m = look('mat'), sl = look('sleeve'); mat.style.backgroundImage = `url("${m?.url || picture(m) || matUrl({ id: m })}")`; const lm = setOf(m), lb = setOf(sl); if (mat.dataset.m !== String(lm?.id)) { mat.dataset.m = String(lm?.id); mat.replaceChildren(lm ? moving(lm, false, Math.min(460, innerWidth - 40)) : ''); } if (back.dataset.m !== sl) { back.dataset.m = sl; back.replaceChildren(lb ? moving(lb, true, 120) : backImg(sl, '')); } die.replaceChildren(h('img', { src: dieUrl(look('die')), alt: '', draggable: false }));
    face.replaceChildren(h('span.medal', { style: { '--pc': '#b08a4a' } }, h('i.pface', P.face ? portrait({ face: P.face, color: '#b08a4a' }) : boss(d) ? pic : h('i.fcmd', icon('crown'))), h('i.mring')));
    for (const b of tabs.children) b.querySelector('small').textContent = WORN[b.dataset.k](look(b.dataset.k), d);
  };
  // A picker that would open as a panel is laid out in the page instead.
  let off = null, my = 0; const on = (title, content, o = {}) => { const body = h('div.body', content), el = h('div.suin', { class: o.cls || '', role: 'group', 'aria-label': title }, body); off = o.onclose; place.replaceChildren(el); return { el, body, stays: true, close() {} }; };
  // For this deck alone, or for every deck without one of its own.
  let only = false; const put = k => async (v, gone) => { if (k === 'sleeve' && !gone) sleeved(d, look(k), v); const own = OWN[k] && d && (d[k] || P.looks?.[d.id]?.[k]), w = own && (gone || !only) ? dress(d, k, null) : null, x = OWN[k] && only && d && !gone ? dress(d, k, v) : wear(app, k, v); draw(); flash(k); top?.(); await w; await x; draw(); top?.(); }; let top = null;
  const scope = k => { if (!d) return ''; const box = h('div.whose'); only = !!dressed(d, k) || !!P.perDeck; top = () => box.replaceChildren(...whose(k, dressed(d, k), async () => { const kept = dress(d, k, null); draw(); flash(k); await kept; show(k); }, h('div.seg', [[true, `Just ${WORN.cmd(null, d) || 'this deck'}`], [false, 'All my decks']].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(only === v), onclick: () => { only = v; savePrefs({ perDeck: v }); top(); } }, h('span', l)))), h('p.dim', only ? `The ${OWN[k]} you pick goes with this commander.` : `Decks with a ${OWN[k]} of their own keep it.`))); top(); return box; };
  // Another commander: the deck you play from now on, here and everywhere else.
  const lead = x => { if (x.id !== d?.id) { d = x; savePrefs({ deck: x.id, ...(P.perDeck === undefined && { perDeck: true }) }); audio.sfx('play'); crown(); draw(); for (const k of ['cmd', 'mat', 'sleeve', 'die']) flash(k); } for (const b of place.querySelectorAll('.sulead')) { const on = b.dataset.id === String(d.id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } };
  const leads = () => { const one = x => h('button.sulead', { type: 'button', class: x.id === d?.id ? 'on' : '', 'aria-pressed': String(x.id === d?.id), dataset: { id: x.id }, onclick: () => lead(x) }, h('i', boss(x) ? cardImg(boss(x).def, 0, {}) : icon('crown')), h('b', x.name)), own = ds.filter(x => !x.starter), made = ds.filter(x => x.starter), more = () => addDeck({ decks: () => app.decks(), go: async (_, id) => { ds = await app.decks(); const x = ds.find(y => y.id === id); if (!place.isConnected) return; if (x) lead(x); show('cmd'); } });
    return on('Your commander', [h('p.dim', 'Pick who leads. The playmat, sleeves and die change with them.'), own.length ? h('div.suleads', own.map(one)) : '', made.length ? h('h3', 'Ready-made decks') : '', h('div.suleads', made.map(one)), h('div.row.wrap', d ? btn('Open this deck', 'edit', () => app.go('deck', d.id), 'quiet') : '', btn('Add a deck', 'plus', more, 'quiet'))], { cls: 'sucmds' }); };
  const flash = k => { const e = { cmd, mat, sleeve: back, die, face }[k]; e.classList.remove('new'); e.offsetWidth; e.classList.add('new'); };
  // On a phone the choices move up until they're right under the table.
  const near = () => { const stuck = getComputedStyle(table).position === 'sticky', gap = stuck ? tabs.getBoundingClientRect().top - (parseFloat(getComputedStyle(table).top) + table.offsetHeight + 14) : -scrollY; if (stuck ? Math.abs(gap) > 4 : scrollY > 0) scrollBy({ top: gap, behavior: lessMotion() ? 'instant' : 'smooth' }); };
  const show = (k, tap) => { const n = ++my; top = null; if (tap) audio.sfx('tap2', { v: .6 }); off?.(); off = null; last = k; for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.k === k)); for (const e of [cmd, mat, back, die, face]) e.classList.toggle('sel', e.dataset.k === k); if (tap) near(); return n === my && { cmd: leads, mat: () => matSheet(app, { now: look('mat'), set: put('mat'), top: scope('mat'), on }), sleeve: () => backSheet(app, look('sleeve'), put('sleeve'), scope('sleeve'), on), die: () => dieSheet({ app, now: look('die'), pick: put('die'), top: scope('die'), live: true, on, again: () => { if (place.isConnected) show('die'); } }), face: () => faceSheet(app, { set: put('face'), on }), arena: () => on('Arena', [h('p', 'Where your tables stand when you’re the host. You can still change it for any game.'), arenas({ arena: favorite(), table: favTable() }, (n, what) => { savePrefs({ [what]: n[what] }); draw(); })], { cls: 'arsheet' }) }[k](); };
  const tabs = h('div.sutabs', { role: 'tablist' }, TABS.map(([k, l, i]) => h('button', { type: 'button', role: 'tab', dataset: { k }, onclick: () => show(k, true) }, icon(i), h('span', h('b', l), h('small')))));
  const el = h('main.page.setup', h('div.sul', h('h1', 'Your Setup'), table = h('div.sutab', h('div.sutilt', mat, h('i.sudeck', h('i'), back), cmd, die)), h('div.sume', face, h('label.lkn', h('small', 'Playing as'), name)), say, h('div.suacc', accountRow(app, () => {}))), h('div.sur', tabs, place, h('p.dim.fine', 'Everyone at your table sees your things. Tap your commander to set up another deck.'))); crown(); draw();
  app.leaving = () => { my++; off?.(); off = null; call(); }; show(last); return el;
}
