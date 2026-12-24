// The sound settings, shared by the home screen and the table.
import { h, btn, ibtn, slider, toast } from './ui.js';
import { prefs } from './store.js';
import * as audio from './audio.js';
export function soundPanel() {
  const list = h('div.own'), file = h('input', { type: 'file', accept: 'audio/*', multiple: true, id: 'own-music', hidden: true, onchange: async () => { const n = audio.ownList().length; try { await audio.addOwn([...file.files]); } catch { toast('There isn’t room to keep that on this device.', true); } file.value = ''; if (audio.ownList().length === n) toast('Those files aren’t music this browser can play.', true); draw(); } });
  const draw = () => { const l = audio.ownList(); list.replaceChildren(l.length ? h('label.tog', h('span', 'Play my music at the table'), h('input', { type: 'checkbox', id: 'own-on', checked: !!prefs.own, onchange: e => audio.useOwn(e.target.checked) })) : '', ...l.map(m => h('div.ctr', h('span', m.name), ibtn('Remove ' + m.name, 'trash', async () => { await audio.dropOwn(m.id); draw(); })))); }; audio.own().then(draw);
  return h('div.sound', h('label.tog', h('span', 'Sound'), h('input', { type: 'checkbox', id: 'set-sound', checked: !audio.muted, onchange: e => audio.setMuted(!e.target.checked) })), slider('Music', audio.volume.music, v => audio.setVolume('music', v)), slider('Effects', audio.volume.sfx, v => { audio.setVolume('sfx', v); audio.sfx('play'); }), list, btn('Add my own music', 'music', () => file.click(), 'wide'), h('p.dim', 'Your music stays on this device. Only you hear it.'), file);
}
