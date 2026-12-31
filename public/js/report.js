// "Something went wrong": a few taps, and whoever runs the game gets what the whole table could see at that moment.
import { h, btn, icon, sheet, toast } from './ui.js';
import { api, OFFLINE } from './api.js';
import { prefs } from './store.js';
import * as audio from './audio.js';
export const canReport = () => !OFFLINE;
const WHAT = [['card', 'A card did the wrong thing', 'cards'], ['number', 'A number was wrong', 'edit'], ['stuck', 'I couldn’t go on', 'flag'], ['refused', 'It wouldn’t let me do something', 'ban'], ['look', 'It looked wrong', 'eye'], ['other', 'Something else', 'chat']];
export function report(g, def) {
  const live = !!g?.net?.online, mode = !g ? 'menu' : g.net.lesson ? 'lesson' : g.view?.solo ? 'alone' : live ? 'table' : 'own'; let kind = def ? 'card' : null, busy = false;
  const text = h('textarea', { id: 'rep-text', rows: 3, maxLength: 600, placeholder: 'What happened, and what did you expect?', 'aria-label': 'What happened, and what did you expect?' }), kinds = h('div.repk', { role: 'group', 'aria-label': 'What went wrong?' }), go = btn('Send it', 'up', () => send(), 'go');
  const draw = () => { kinds.replaceChildren(...WHAT.map(([k, l, i]) => h('button.repb', { type: 'button', 'aria-pressed': String(k === kind), onclick: () => { kind = k; audio.sfx('tap2', { v: .5 }); draw(); } }, icon(i), h('span', l)))); go.disabled = !kind || busy; };
  const send = async () => {
    busy = true; draw(); try {
      const r = await api.report({ kind, text: text.value, mode, card: def && { name: def.name, id: def.id }, on: { w: innerWidth, h: innerHeight, touch: matchMedia('(pointer:coarse)').matches, quality: g?.stage?.q || prefs.quality || '' }, ...(live && { code: g.net.code, seat: prefs['seat:' + g.net.code] }) });
      s.close(); const d = sheet('Thank you', h('div.repok', h('p', 'It’s been sent. If you talk to somebody about it, this is its number:'), h('b.repid', r.ref), h('div.row', btn('Copy the number', 'copy', () => navigator.clipboard.writeText(r.ref).then(() => toast('Copied.'), () => {}), 'quiet'), btn('Done', 'check', () => d.close(), 'go'))));
    } catch (e) { busy = false; draw(); toast(e.message, true); }
  };
  draw(); const s = sheet('Report a problem', h('div.rep', def && h('p.repc', icon('cards'), h('span', 'About ', h('b', def.name))), h('h3', 'What went wrong?'), kinds, text, h('details.repd', h('summary', 'What gets sent'), h('p', live ? 'What you write here, the cards everybody can see, life totals, the last things that happened, and your kind of screen. Your hand, the chat, and everybody’s names stay out of it.' : 'What you write here, the card if you chose one, and your kind of screen. Nothing else.')), h('div.row', go))); return s;
}
