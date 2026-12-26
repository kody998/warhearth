// Sound. Effects are recordings mixed for this game, kept in one file. The score is streamed and follows what's happening.
import { prefs, savePrefs, get, set } from './store.js';
const DIR = 'assets/', LISTS = { menu: ['warhearth-theme'], table: ['embers', 'deepwood'], combat: ['blades'] };
let ctx, out, fx, tune, buf, map, scene = null, now = null, held = null, mine = [];
export let muted = !!prefs.muted;
export const volume = { music: prefs.vol?.music ?? .55, sfx: prefs.vol?.sfx ?? .9 };
const ramp = (g, v, s = .05) => { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(v, t + s); };
export function setMuted(v) { muted = v; savePrefs({ muted: v }); if (!ctx) return; ramp(out, v ? 0 : 1); if (v) now?.el.pause(); else if (now) now.el.play().catch(() => {}); else play(); }
export function setVolume(kind, v) { volume[kind] = Math.min(1, Math.max(0, v)); savePrefs({ vol: { ...volume } }); if (!ctx) return; ramp(kind === 'music' ? tune : fx, kind === 'music' ? volume.music * .7 : volume.sfx); if (kind === 'music') { if (!v) now?.el.pause(); else if (now?.el.paused && !muted) now.el.play().catch(() => {}); else if (!now) play(); } }
// Friends come first: while someone talks in voice chat, the music and the effects step back.
let low = false; export function duck(v) { if (low === v) return; low = v; if (!ctx) return; ramp(tune, volume.music * .7 * (v ? .32 : 1), v ? .12 : .9); ramp(fx, volume.sfx * (v ? .55 : 1), v ? .12 : .6); }
// Browsers only allow sound after a touch or a click, so this runs on the first one.
export function unlock() {
  if (ctx) { if (ctx.state !== 'running') ctx.resume().catch(() => {}); if (!now) play(); return; } const A = globalThis.AudioContext || globalThis.webkitAudioContext; if (!A) return; try { ctx = new A(); } catch { return; }
  const c = ctx.createDynamicsCompressor(); c.threshold.value = -12; c.ratio.value = 4; out = ctx.createGain(); out.gain.value = muted ? 0 : 1; c.connect(out).connect(ctx.destination); fx = ctx.createGain(); fx.gain.value = volume.sfx; fx.connect(c); tune = ctx.createGain(); tune.gain.value = volume.music * .7; tune.connect(out); ctx.resume().catch(() => {});
  Promise.all([fetch(DIR + 'sfx/sfx.json').then(r => r.json()), fetch(DIR + 'sfx/sfx.mp3').then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no)))]).then(([m, b]) => { map = m; buf = b; }).catch(() => { /* the game plays without effects */ });
  own().then(play); if (scene) hall(scene !== 'menu');
}
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) { now?.el.pause(); ctx.suspend?.().catch(() => {}); } else { ctx.resume().catch(() => {}); if (!muted && volume.music) now?.el.play().catch(() => {}); } });

// ---- the score
const urls = { ref: new Map() }, src = id => { const m = mine.find(x => x.id === id); if (!m) return `${DIR}music/${id}.mp3`; if (!urls.ref.has(id)) urls.ref.set(id, URL.createObjectURL(m.blob)); return urls.ref.get(id); };
const tracks = new Map(); let turnOf = {};
function track(id) { let t = tracks.get(id); if (t) return t; const el = new Audio(); el.preload = 'auto'; if (globalThis.WARHEARTH_PREVIEW && !mine.some(x => x.id === id)) fetch(src(id)).then(r => r.blob()).then(b => { el.src = URL.createObjectURL(b); if (now?.el === el && !muted) el.play().catch(() => {}); }).catch(() => {}); else el.src = src(id); const g = ctx.createGain(); g.gain.value = 0; ctx.createMediaElementSource(el).connect(g).connect(tune); t = { id, el, g }; el.addEventListener('timeupdate', () => { if (now === t && el.duration - el.currentTime < 3.2) next(); }); el.addEventListener('ended', () => { if (now === t) next(); }); tracks.set(id, t); return t; }
const list = () => (scene === 'table' && prefs.own && mine.length ? mine.map(m => m.id) : LISTS[scene] || []);
function next() { const l = list(); turnOf[scene] = ((turnOf[scene] || 0) + 1) % Math.max(1, l.length); const t = l.length && track(l[turnOf[scene]]); if (t) t.el.currentTime = 0; if (t === now) return void now.el.play().catch(() => {}); play(2.6); }
function play(fade = 1.6) { if (!ctx || !scene || muted || !volume.music || document.hidden) return; const l = list(); if (!l.length) return; const t = track(l[(turnOf[scene] || 0) % l.length]); if (t === now && !t.el.paused) return; const old = now; now = t; if (old && old !== t) { ramp(old.g, 0, fade); setTimeout(() => { if (now !== old) old.el.pause(); }, fade * 1000 + 80); } ramp(t.g, 1, fade); t.el.play().catch(() => { if (now === t) now = null; }); }
// What's going on: 'menu', 'table' or 'combat'. Combat fades back to the table once the fighting is over.
export function mood(k) { clearTimeout(held); if (k === 'combat') { held = setTimeout(() => mood('table'), 15000); } if (scene === k) return; scene = k; hall(k !== 'menu'); play(k === 'combat' ? .8 : 2.2); }
export function calm(ms = 3500) { if (scene !== 'combat') return; clearTimeout(held); held = setTimeout(() => mood('table'), ms); }
export function sting(won) { if (!ctx || muted || !volume.music) return; const t = track(won ? 'victory' : 'fallen'); t.g.gain.value = 1; t.el.currentTime = 0; const was = now; if (was) { ramp(was.g, .12, .4); setTimeout(() => { if (now === was) ramp(was.g, 1, 3); }, 9000); } t.el.play().catch(() => {}); }
// Music from your own device plays at the table instead of ours. It never leaves this device.
export const own = async () => (mine = await get('music', [])); export const ownList = () => mine;
export async function addOwn(files) { for (const f of files) if (/^audio\//.test(f.type) || /\.(mp3|m4a|aac|ogg|wav|flac)$/i.test(f.name)) mine = [...mine, { id: 'own-' + Math.random().toString(36).slice(2), name: f.name.replace(/\.\w+$/, '').slice(0, 60), blob: f }].slice(-30); await set('music', mine); useOwn(mine.length > 0); return mine; }
export async function dropOwn(id) { mine = mine.filter(m => m.id !== id); const t = tracks.get(id); if (t) { t.el.pause(); tracks.delete(id); if (now === t) now = null; } await set('music', mine); play(); return mine; }
export function useOwn(v) { savePrefs({ own: v }); turnOf = {}; play(); }

// ---- effects
const last = {}, was = {};
export function sfx(n, { v = 1, at = 0, rate = 1 } = {}) {
  if (muted || !buf || !volume.sfx || ctx.state !== 'running') return; const l = map[n]; if (!l) return; const t = ctx.currentTime; if (n === 'click' && t - Math.max(last.press || -1, last.great || -1) < .45) return; if (t - (last[n] || -1) < .05) return; last[n] = t;
  let i = Math.floor(Math.random() * l.length); if (l.length > 1 && i === was[n]) i = (i + 1) % l.length; was[n] = i; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.playbackRate.value = rate * (.96 + Math.random() * .08); g.gain.value = v * (.88 + Math.random() * .12); s.connect(g).connect(fx); s.start(t + at, l[i][0], l[i][1]);
}

// ---- the wizard who runs the table: short calls, recorded for this game. Some have several takes. The music steps back while he speaks.
let vbuf, vmap, vload, vend = 0, vback; const vlast = {};
const vget = () => (vload ||= Promise.all([fetch(DIR + 'sfx/voice.json').then(r => r.json()), fetch(DIR + 'sfx/voice.mp3').then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no)))]).then(([m, b]) => { vmap = m; vbuf = b; }).catch(() => { /* without the recordings, the words on the table are enough */ }));
export async function voice(n, first) {
  if (!ctx || muted || !volume.sfx || ctx.state !== 'running' || guide) return; if (!vbuf) await vget(); const all = vmap?.[n]; if (!all?.length) return; const t = ctx.currentTime; if (t < vend && !(first && t > vend - .35)) return;
  let i = Math.floor(Math.random() * all.length); if (all.length > 1 && i === vlast[n]) i = (i + 1) % all.length; vlast[n] = i; const l = all[i], s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = vbuf; g.gain.value = 1.15; s.connect(g).connect(fx); s.start(t + .12, l[0], l[1]); vend = t + l[1] + .5;
  if (now && volume.music) { ramp(now.g, .5, .25); clearTimeout(vback); const w = now; vback = setTimeout(() => { if (now === w && !guide) ramp(w.g, 1, .9); }, l[1] * 1000 + 250); }
}

// ---- the vault itself: a quiet room tone under everything at the table
let room, rload;
async function hall(on) { if (!ctx) return; if (on && !room) { rload ||= fetch(DIR + 'sfx/hall.mp3').then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no))).catch(() => null); const b = await rload; if (!b || room) return; const s = ctx.createBufferSource(); room = ctx.createGain(); room.gain.value = 0; s.buffer = b; s.loop = true; s.loopStart = 1; s.loopEnd = 29; s.connect(room).connect(fx); s.start(0, 1); on = scene !== 'menu'; } if (room) ramp(room, on ? .5 : 0, 2.5); }

// The guide in the lesson reads each line aloud. One line at a time, over quieter music.
let guide = null;
export function read(url) { hush(); if (!url || muted || !ctx) return; const el = guide = new Audio(url); el.volume = Math.min(1, volume.sfx * 1.05); if (now && volume.music) ramp(now.g, .35, .4); const done = () => { if (guide === el) { guide = null; if (now) ramp(now.g, 1, 1.4); } }; el.onended = el.onerror = done; el.play().catch(done); return el; }
export function hush() { if (!guide) return; const g = guide; guide = null; g.pause(); if (now) ramp(now.g, 1, 1); }
