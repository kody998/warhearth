// Voice chat at an online table: your phone's microphone and speaker, or headphones with a mic. One tap to join, one tap to mute.
import { h, icon, btn, sheet, toast } from './ui.js';
import { prefs, savePrefs } from './store.js';
import { encode, decode, LAST } from '../shared/adpcm.js';
import * as audio from './audio.js';
export const talking = new Set(); // seats whose voice is coming through right now
const iphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1, names = l => (l.length < 3 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`), loud = x => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / x.length); };
const session = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch { /* older iPhones sort this out themselves */ } };

export class Voice {
  constructor(net) {
    Object.assign(this, { net, state: 'off', mute: false, who: [], quiet: new Set(), gains: {}, els: new Set(), floor: .002, hang: 0, early: [], seq: 0, code: {}, ends: new Map() }); net.on('voice', m => this.roster(m.who || [])).on('sound', b => this.hear(b));
    this.back = () => { if (document.visibilityState === 'visible') this.recover(); }; this.nudge = () => { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }; document.addEventListener('visibilitychange', this.back); addEventListener('pointerup', this.nudge, true);
  }
  get on() { return this.state === 'on' || this.state === 'listen'; }
  get me() { return this.net.view?.me; }
  name(pid) { return pid === this.me ? 'You' : this.net.view?.players[pid]?.name || 'Someone'; }
  get others() { return this.who.filter(w => w.pid !== this.me); }
  set(s) { this.state = s; this.paint(); }
  hello() { if (this.on) this.net.say({ t: 'voice', on: true, mute: this.mute, listen: this.state === 'listen' }); } // also after the connection came back

  // ---- joining and leaving
  async join(listen = false) {
    if (this.state === 'asking') return; const was = this.on; this.stop(); const my = this.run = {}; this.set('asking'); try {
      if (!navigator.mediaDevices?.getUserMedia && !listen) throw Object.assign(new Error(), { name: 'NoMic' }); session(listen ? 'playback' : 'play-and-record'); let stream = null;
      if (!listen) stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1, ...(prefs.mic ? { deviceId: { ideal: prefs.mic } } : {}) } }); if (this.run !== my) return stream?.getTracks().forEach(t => t.stop()); this.stream = stream;
      const ctx = this.ctx = new (globalThis.AudioContext || globalThis.webkitAudioContext)({ latencyHint: 'interactive' }); ctx.resume().catch(() => {}); await ctx.audioWorklet.addModule('js/voicework.js'); if (this.run !== my) return; this.out = new AudioWorkletNode(ctx, 'table', { numberOfInputs: 0, outputChannelCount: [2] }); this.vol = ctx.createGain(); this.vol.gain.value = prefs.voiceVol ?? 1; const c = ctx.createDynamicsCompressor(); c.threshold.value = -16; c.ratio.value = 5; this.out.connect(this.vol).connect(c).connect(ctx.destination);
      if (stream) { const src = ctx.createMediaStreamSource(stream), mic = this.mic = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 1 }), nil = ctx.createGain(); nil.gain.value = 0; src.connect(mic).connect(nil).connect(ctx.destination); mic.port.onmessage = e => this.say(e.data); const t = stream.getAudioTracks()[0]; t.onended = () => { if (this.run === my) this.lost(); }; }
      for (const w of this.who) this.level(w); this.set(listen ? 'listen' : 'on'); if (!was) { savePrefs({ voiced: true }); audio.sfx('join'); } this.hello(); audio.unlock(); setTimeout(() => { if (this.run === my && ctx.state !== 'running') toast('Tap the screen once to start the sound.'); }, 1500);
    } catch (e) { if (this.run !== my) return; this.stop(); this.set('off'); this.trouble(e); }
  }
  leave(quiet) { const was = this.on; this.stop(); this.mute = false; this.set('off'); if (was) this.net.say({ t: 'voice', on: false }); if (was && !quiet) toast('You left voice chat. Your microphone is off.'); }
  // Lets go of the microphone and everything that was playing.
  stop() { this.run = null; this.mic?.port.postMessage('stop'); this.out?.port.postMessage('stop'); if (this.stream) for (const t of this.stream.getTracks()) { t.onended = null; t.stop(); } this.ctx?.close().catch(() => {}); if (this.ctx) session('auto'); this.stream = this.ctx = this.mic = this.out = this.vol = null; this.early = []; this.hang = 0; this.mine = false; for (const t of this.ends.values()) clearTimeout(t); this.ends.clear(); if (talking.size) { talking.clear(); this.glow(); } audio.duck(false); }
  close() { this.leave(true); self = null; document.removeEventListener('visibilitychange', this.back); removeEventListener('pointerup', this.nudge, true); this.els.clear(); this.box?.close(); }
  // Phones take the microphone away for a call or when the page is put away. Take it back when the player returns.
  recover() { if (!this.on) return; this.nudge(); const t = this.stream?.getAudioTracks()[0]; if (this.state === 'on' && (!t || t.readyState === 'ended') || this.ctx?.state === 'closed') this.join(this.state === 'listen'); }
  lost() { if (document.visibilityState === 'visible') this.join(); }
  trouble(e) {
    const no = e.name === 'NotAllowedError' || e.name === 'SecurityError', none = ['NotFoundError', 'NoMic', 'OverconstrainedError'].includes(e.name), s = sheet(no ? 'Your microphone is blocked' : none ? 'No microphone found' : 'Voice chat couldn’t start', [h('p', no ? (iphone() ? 'Your phone didn’t let the game use the microphone. In Safari, tap the button at the left of the address bar, choose Website Settings (it may be under the three dots), and set Microphone to Allow. Then try again.' : `Your browser didn’t let the game use the microphone. ${matchMedia('(pointer:coarse)').matches ? 'Tap' : 'Click'} the icon at the left of the address bar, allow the microphone, then try again.`) : none ? (location.protocol === 'http:' && !globalThis.isSecureContext ? 'Browsers only allow voice chat on a secure address, one that starts with https.' : 'Plug in a headset or a microphone, then try again. You can listen without one.') : 'Another app may be using the microphone. Close it, then try again.'), h('div.row.end', btn('Just listen', 'sound', () => { s.close(); this.join(true); }, 'quiet'), btn('Try again', 'mic', () => { s.close(); this.join(); }, 'go'))], { cls: 'ask' });
  }

  // ---- your voice going out. Silence isn't sent.
  say(pcm) {
    if (this.state !== 'on') return; const v = loud(pcm); if (this.mute) { this.chat = v > .03 ? (this.chat || 0) + 1 : Math.max(0, (this.chat || 0) - .5); if (this.chat > 30 && performance.now() - (this.told || -1e6) > 6e4) { this.told = performance.now(); this.chat = 0; toast('You’re muted. Tap the microphone to talk.'); } if (this.mine) { this.mine = false; this.hang = 0; this.glow(); } this.lift(0); return; } this.lift(v); this.floor = Math.min(.02, v < this.floor ? this.floor * .7 + v * .3 : this.floor * 1.004 + 1e-6); const up = v > Math.max(.006, this.floor * 3), stay = v > Math.max(.004, this.floor * 1.8);
    if (up || this.hang && stay) this.hang = 13; else if (this.hang) this.hang--; const on = this.hang > 0; if (on && !this.mine) for (const x of this.early) this.send(x); this.early = on ? [] : [...this.early.slice(-1), pcm]; if (on || this.mine) this.send(pcm, on ? 0 : LAST); if (on !== this.mine) { this.mine = on; this.glow(); }
  }
  send(pcm, flags = 0) { this.net.raw(encode(pcm, this.code, this.seq++, flags)); }
  // ---- everyone else's coming in
  roster(who) {
    const had = new Set(this.others.map(w => w.pid)), old = this.who; this.who = who; for (const w of old) if (!who.some(x => x.n === w.n)) { this.out?.port.postMessage({ gone: w.n }); this.hush(w.pid); } for (const w of who) if (!old.some(x => x.n === w.n)) this.level(w);
    const fresh = this.others.filter(w => !had.has(w.pid)); if (fresh.length) { if (this.on) { toast(`${names(fresh.map(w => this.name(w.pid)))} joined voice chat.`); audio.sfx('join', { v: .6 }); } else if (!this.asked) { this.asked = true; toast(`${names(this.others.map(w => this.name(w.pid)))} ${this.others.length > 1 ? 'are' : 'is'} in voice chat. Tap the microphone to join.`); } } this.paint(); this.draw?.();
  }
  hear(b) { if (!this.on || !this.out) return; const w = this.who.find(x => x.n === b[0]); if (!w || w.pid === this.me || this.quiet.has(w.pid)) return; const f = decode(b); if (!f) return; if (loud(f.pcm) > .004 || !talking.has(w.pid)) this.heard(w.pid, f.last ? 160 : 520); this.out.port.postMessage({ n: w.n, pcm: f.pcm, last: f.last }, [f.pcm.buffer]); }
  heard(pid, ms) { clearTimeout(this.ends.get(pid)); this.ends.set(pid, setTimeout(() => this.hush(pid), ms)); if (!talking.has(pid)) { talking.add(pid); audio.duck(true); this.glow(); } }
  hush(pid) { clearTimeout(this.ends.get(pid)); this.ends.delete(pid); if (talking.delete(pid)) { if (!talking.size) audio.duck(false); this.glow(); } }
  level(w) { this.out?.port.postMessage({ n: w.n, gain: this.gains[w.pid] ?? 1 }); }

  // ---- what you see: a microphone button wherever you are, and a glow on whoever is talking
  toggle() { if (this.state === 'asking') return; if (this.state === 'off') return prefs.voiced ? this.join() : this.offer(); if (this.state === 'listen') return this.panel(); this.mute = !this.mute; audio.sfx('tap2', { v: .7 }); this.hello(); this.paint(); }
  offer() { const o = this.others.map(w => this.name(w.pid)), s = sheet('Talk to the table', [h('div.vofr', h('i', icon('mic')), h('div', h('p', o.length ? `${names(o)} ${o.length > 1 ? 'are' : 'is'} already talking.` : 'Everyone at this table can turn it on and talk while you play.'), h('p.dim', 'Use your phone’s own microphone and speaker, or headphones with a mic. Headphones sound best.'))), h('div.row.end', btn('Just listen', 'sound', () => { s.close(); this.join(true); }, 'quiet'), btn('Turn on my microphone', 'mic', () => { s.close(); this.join(); }, 'go')), h('p.dim.fine', 'Only people at this table can hear you. Nothing is recorded.')], { cls: 'ask voff' }); }
  // Hold the button for volumes, muting one person, choosing a microphone and leaving.
  panel() {
    const body = h('div.vpan'), draw = this.draw = () => { if (!body.isConnected && body.childNodes.length) return void (this.draw = null); const v = this.net.view, on = this.on; body.replaceChildren(...[!on ? h('p', 'You’re not in voice chat.') : null, h('div.vlist', (v?.order || []).filter(id => !v.players[id].bot).map(id => { const w = this.who.find(x => x.pid === id), me = id === this.me, q = this.quiet.has(id); return h('div.vrow', { dataset: { who: id }, class: w ? '' : 'out' }, h('i.vdot', icon(!w ? 'micoff' : w.listen ? 'sound' : w.mute ? 'micoff' : 'mic')), h('b', this.name(id)), !w ? h('span', 'Not in voice chat') : me ? h('span', this.state === 'listen' ? 'Listening' : this.mute ? 'Muted' : 'Microphone on') : on ? [h('input', { type: 'range', min: 0, max: 200, value: q ? 0 : Math.round((this.gains[id] ?? 1) * 100), 'aria-label': `Volume of ${this.name(id)}`, oninput: e => { const g = e.target.value / 100; this.gains[id] = g; g ? this.quiet.delete(id) : this.quiet.add(id); if (!g) this.hush(id); this.level(w); } }), w.mute && h('small', 'Muted')] : h('span', w.mute ? 'Muted' : 'Talking')); })),
      this.state === 'on' && this.mics?.length > 1 ? h('label.vmic', 'Microphone', h('select', { id: 'voice-mic', onchange: e => { savePrefs({ mic: e.target.value }); this.join(); } }, this.mics.map(m => h('option', { value: m.deviceId, selected: m.deviceId === (this.stream?.getAudioTracks()[0]?.getSettings?.().deviceId || prefs.mic) }, m.label || 'Microphone')))) : null,
      h('div.row.wrap', on ? [this.state === 'on' ? btn(this.mute ? 'Unmute me' : 'Mute me', this.mute ? 'mic' : 'micoff', () => { this.toggle(); draw(); }, 'go') : btn('Turn on my microphone', 'mic', () => { s.close(); this.join(); }, 'go'), btn('Leave voice chat', 'close', () => { s.close(); this.leave(); }, 'bad')] : btn('Join voice chat', 'mic', () => { s.close(); this.join(); }, 'go')), on ? h('p.dim.fine', 'If you hear an echo, someone’s speaker is loud. Headphones fix it. Nothing is recorded.') : null].filter(Boolean)); this.glow(); };
    draw(); const s = this.box = sheet('Voice chat', body, { cls: 'ask', onclose: () => { this.draw = null; this.box = null; } }); if (this.state === 'on') navigator.mediaDevices.enumerateDevices?.().then(l => { this.mics = l.filter(d => d.kind === 'audioinput' && d.deviceId); this.draw?.(); }).catch(() => {});
  }
  // The button. `words` adds a label where there's room for one.
  button(words) {
    let hold, held = false; const e = h('button.mic', { type: 'button', class: words ? 'words' : 'ibtn', onpointerdown: ev => { held = false; if (ev.button) return; hold = setTimeout(() => { held = true; this.panel(); }, 480); }, onpointerup: () => clearTimeout(hold), onpointerleave: () => clearTimeout(hold), onpointercancel: () => clearTimeout(hold), oncontextmenu: ev => { ev.preventDefault(); clearTimeout(hold); if (!held) { held = true; this.panel(); } }, onclick: () => { if (held) { held = false; return; } this.toggle(); } }, h('i.mring2'), h('i.mico'), words && h('span')); this.els.add(e); this.paint(); return e;
  }
  paint() {
    const s = this.state, n = this.others.length, off = s === 'off', key = off ? (n ? 'call' : 'off') : s === 'asking' ? 'ask' : s === 'listen' ? 'listen' : this.mute ? 'muted' : 'live', say = { off: 'Turn on voice chat', call: 'Join voice chat', ask: 'Waiting for the microphone', listen: 'Voice chat: listening', muted: 'Unmute yourself', live: 'Mute yourself' }[key], word = { off: 'Voice chat', call: `Join voice (${n})`, ask: 'One moment…', listen: 'Listening', muted: 'Muted', live: 'Mic on' }[key];
    for (const e of this.els) { if (e.dataset.s !== key) { e.dataset.s = key; e.querySelector('.mico').replaceChildren(icon(key === 'muted' ? 'micoff' : key === 'listen' ? 'sound' : 'mic')); } e.setAttribute('aria-label', say); e.setAttribute('aria-pressed', String(key === 'live')); e.title = `${say}${off ? '' : '. Hold for volumes.'}`; const w = e.querySelector('span'); if (w) w.textContent = word; if (!e.isConnected && this.shown?.has(e)) this.els.delete(e); else if (e.isConnected) (this.shown ||= new Set()).add(e); }
  }
  lift(v) { const l = Math.min(1, Math.sqrt(v) * 2.6).toFixed(2); for (const e of this.els) e.style.setProperty('--l', l); }
  glow() { glow(this.mine ? this.me : null); }
}
let self = null; export const speaks = id => talking.has(id) || id === self;
// Lights up whoever is talking, on every plate that carries their seat's name.
export function glow(me) { if (me !== undefined) self = me; for (const e of document.querySelectorAll('[data-who]')) e.classList.toggle('talk', speaks(e.dataset.who)); }
