// Settings, Display: four ready-made ways to see the game, everything you can change one by one, and one button to put it all back.
import { h, icon, btn, toast } from './ui.js';
import { prefs, savePrefs } from './store.js';
import { PRESETS, KEYS, patch, current, fresh, swatches } from '../shared/comfort.js';
import { change, wide, big } from './comfort.js';
import { tidy, layout, LAYOUTS, SIZES, sizeHand, kindOf } from './tidy.js';
import * as audio from './audio.js';
const usual = () => LAYOUTS[kindOf() === 'phone' ? 'clean' : 'full'][1], coarse = () => matchMedia('(pointer:coarse)').matches;
// `parts` are the switches the other pages use too, so everything looks and works alike.
export function displayPage(g, { pick, tog, close, extra = [], look }) {
  const box = h('div.dsp'), game = g && !g.net.lesson, was = () => Object.fromEntries(KEYS.map(k => [k, prefs[k] === undefined ? undefined : structuredClone(prefs[k])]));
  const set = (o, all) => { change(o, g); audio.sfx('click'); if (!all) return mark(); const at = document.activeElement; draw(); if (at?.isConnected) at.focus({ preventScroll: true }); }, seg = (label, l, now, f) => h('div.trow', { role: 'group', 'aria-label': label }, h('span', label), pick(l, now, k => { f(k); mark(); }));
  const ways = h('div.dways', { role: 'group', 'aria-label': 'Ready-made ways to see the game' }, Object.entries(PRESETS).map(([k, x]) => h('button.dway', { type: 'button', dataset: { k }, onclick: () => set(patch(k, kindOf(), prefs), true) }, icon(x.icon), h('b', x.name), h('span', x.say)))), mix = h('p.dim', { 'aria-live': 'polite' });
  let cam; const slim = () => innerWidth / innerHeight < .8; /* upright, your own mat is as close as it can be already */
  const mark = () => { if (cam) cam.hidden = prefs.view === 'full'; const now = current(prefs, kindOf(), usual()); for (const b of ways.children) b.setAttribute('aria-pressed', String(b.dataset.k === now)); mix.textContent = now ? 'Pick one, then change anything you like below.' : 'You’re using a mix of your own.'; };
  const back = () => { const old = was(); change(fresh(prefs, kindOf()), g); draw(); audio.sfx('page'); toast('Everything here is back to how it came.', false, ['Undo', () => { change(old, g); if (box.isConnected) draw(); }]); };
  const draw = () => {
    box.replaceChildren(...[ways, mix,
      h('h3', 'The table'), h('div.trow.up', { role: 'group', 'aria-label': 'Where you sit' }, h('span', 'Where you sit'), pick([['low', 'Seated'], ['mid', 'Normal'], ['top', 'Overhead'], ['full', 'Full table']], prefs.view || 'mid', k => set({ view: k }))),
      cam = seg('Camera', [...(slim() ? [] : [['close', 'Closer']]), ['', 'Normal'], ['wide', 'Farther']], slim() && prefs.cam === 'close' ? '' : prefs.cam || '', k => set({ cam: k || undefined })),
      h('h3', 'Reading'), seg('Words', [['', 'Normal'], ['l', 'Large'], ['xl', 'Largest']], prefs.text || '', k => set({ text: k || undefined })), h('p.dsample', 'When this creature enters, draw a card.'),
      seg('Cards in hand', SIZES, layout().hand, k => { sizeHand(k); set({}); }),
      tog('Stronger outlines and brighter words', 'set-bold', !!prefs.bold, x => set({ bold: x || undefined })),
      tog('Player colors that are easy to tell apart', 'set-hues', prefs.hues === 'safe', x => { set({ hues: x ? 'safe' : undefined }); dots(); }), h('div.dots', { 'aria-hidden': 'true' }),
      h('h3', 'Your screen'), game && btn('Tidy your screen', 'eyeoff', () => { close(); tidy(g); }, 'wide'), wide() && seg('Buttons', [['s', 'Small'], ['', 'Normal'], ...(big() ? [['l', 'Large']] : [])], big() || prefs.ui !== 'l' ? prefs.ui || '' : '', k => set({ ui: k || undefined })), seg('Your turn buttons', [['left', 'Left'], ['', 'Right']], prefs.side || '', k => set({ side: k || undefined })),
      h('h3', 'Movement and graphics'), seg('Movement', [['', 'Auto'], ['full', 'Full'], ['calm', 'Calm']], prefs.motion || '', k => set({ motion: k || undefined })), h('p.dim', 'Auto follows your device. Calm leaves out camera moves, shakes and flying cards.'),
      seg('Graphics', [['', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], prefs.quality || '', k => set({ quality: k || undefined, noGlow: undefined })), h('p.dim', 'Choose Low if the table stutters or your phone gets warm.'), seg('3D playmats', [['', 'All'], ['mine', 'Mine'], ['off', 'Off']], prefs.worlds || '', k => set({ worlds: k || undefined })), h('p.dim', 'Some playmats have a world under the glass. Choose whose come alive on your screen. The others stay pictures.'), seg('3D sleeves', [['', 'All'], ['mine', 'Mine'], ['deck', 'Decks'], ['off', 'Off']], prefs.frames || '', k => set({ frames: k || undefined })), h('p.dim', 'Whose sleeves have a thick frame on your screen. Decks leaves it off the cards in play, so those lie flat.'),
      h('h3', 'When someone else is playing'), tog('Follow their turn', 'set-watch', prefs.watch !== false, x => set({ watch: x ? undefined : false })), tog('Hold up each card they play', 'set-shows', prefs.shows !== false, x => set({ shows: x ? undefined : false })), tog('Look where things happen', 'set-follow', prefs.follow !== false, x => set({ follow: x ? undefined : false })),
      h('h3', 'Your things'), look && btn('Playmat, sleeves and dice', 'cards', () => { close(); look(); }, 'wide'), ...extra, h('div.row.dback', btn('Put everything here back', 'undo', back, 'quiet'))].flat().filter(Boolean)); dots(); mark();
  }, dots = () => box.querySelector('.dots')?.replaceChildren(...swatches(prefs.hues === 'safe').map(c => h('i', { style: { background: c } })));
  draw(); return box;
}
