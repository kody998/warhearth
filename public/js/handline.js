// One true line about seven cards, only for whoever holds them. It can be hidden, and Settings brings it back.
import { h, icon, ibtn, toast } from './ui.js';
import { prefs, savePrefs } from './store.js';
import { handNote } from '../shared/hand.js';
export function handLine(defs, o) {
  const t = prefs.handNote !== false && handNote(defs, o); if (!t) return ''; const e = h('div.hnote', { class: t.level, role: 'status' }, icon('cards'), h('span', t.say), ibtn('Hide this note', 'close', () => { savePrefs({ handNote: false }); e.remove(); toast('Hidden. You can bring it back in Settings, under Game.'); })); return e;
}
