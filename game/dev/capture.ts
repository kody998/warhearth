// Dev-only: renders a bot-driven first-person match offline, one exact frame at a time, with its sound mixed separately.
// Load the game with ?dev&manual, import this module, then call begin() and step(). See tools/clip.cjs.
import { Game } from '../src/client/game';
import { Mixer } from '../src/client/audio';
import type { MapId } from '../src/sim/mapkit';
import type { ModeId } from '../src/sim/modes';
import type { Kit } from '../src/sim/weapons';
import { hero, heroOptions } from './hero';
export interface Shot {
  seed: number;
  /** Corrow Close when left out. */
  map?: MapId;
  id: number;
  /** Team Deathmatch when left out. */
  mode?: ModeId;
  /** Guns to carry, instead of what the soldier would have. */
  kit?: Kit;
  /** Match time the footage starts and how long it runs, in seconds. */
  from: number;
  len: number;
}
/* eslint-disable @typescript-eslint/no-explicit-any */
const slag = (window as any).slag;
/** Every frame starts from its own seed, so separate processes that render different parts of one shot agree exactly. */
function reseed(n: number) {
  let a = Math.imul(n + 1, 0x9e3779b1) >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let game: Game | null = null,
  shot: Shot,
  n = 0,
  FPS = 60;
/** Builds the map a shot is set on. The game opens on Corrow Close. */
export async function stage(map: MapId = 'corrow') {
  if (slag.stage.map.id === map) return;
  slag.settings.map = map;
  await slag.start();
}
export function begin(s: Shot, fps: number, mixer: Mixer | null = null) {
  FPS = fps;
  shot = s;
  n = 0;
  reseed(s.seed);
  slag.menu.close();
  (game || slag.game).dispose();
  slag.hud.clear();
  slag.hud.show(true);
  game = new Game(slag.stage, heroOptions(s.seed, s.map, s.mode), slag.settings, null, null, mixer, slag.hud, s.id);
  hero(game.match, s.id, s.kit);
  game.me.name = 'You';
}
/** Advances to frame `to` counted from the start of the footage. Negative numbers are the lead-in. */
export function seek(to: number) {
  const first = Math.round(shot.from * FPS);
  while (n < first + to) {
    reseed(shot.seed * 7919 + n++);
    game!.frame(1 / FPS);
  }
  return { t: game!.match.world.time, alive: game!.me.alive, kills: game!.me.kills };
}
export function draw() {
  slag.stage.r._nodes.nodeFrame.update();
  slag.draw();
}
/** Mixes the sound for a list of shots cut back to back. Returns interleaved 16-bit stereo as base64. */
export async function sound(shots: Shot[], tail = 0.6) {
  const RATE = 48000,
    total = shots.reduce((a, s) => a + s.len, 0) + tail,
    ctx = new OfflineAudioContext(2, Math.ceil(total * RATE), RATE),
    m = new Mixer({ ...slag.settings, master: 0.9 }, ctx);
  let now = 0,
    at = 0;
  m.clock = () => now;
  await m.load('./');
  m.ambience(true);
  for (const s of shots) {
    m.ready = false;
    await stage(s.map);
    begin(s, 60, m);
    now = at;
    seek(-1);
    m.ready = true;
    for (let i = 0; i < s.len * 60; i++) {
      now = at + i / 60;
      seek(i + 1);
    }
    at += s.len;
    now = at;
    m.stopFoley();
  }
  const out = await ctx.startRendering(),
    L = out.getChannelData(0),
    R = out.getChannelData(1),
    pcm = new Int16Array(L.length * 2);
  let peak = 0;
  for (let i = 0; i < L.length; i++) {
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    pcm[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767;
    pcm[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767;
  }
  const b = new Uint8Array(pcm.buffer);
  let str = '';
  for (let i = 0; i < b.length; i += 32768) str += String.fromCharCode(...b.subarray(i, i + 32768));
  return { b64: btoa(str), peak, seconds: L.length / RATE };
}
/** Points the camera from one of the map's own viewpoints, with nobody in the way and no gun in hand. */
export function view(n: number) {
  const { stage: st } = slag,
    v = st.map.views[n],
    yaw = (v[3] * Math.PI) / 180,
    c = st.cam;
  slag.menu.close();
  slag.hud.show(false);
  reseed(n);
  for (let i = 0; i < 12; i++) {
    slag.game.frame(1 / 30);
    st.vm.root.visible = false;
    for (const s of slag.game.views) s.root.visible = false;
    c.position.set(v[0], v[1], v[2]);
    c.rotation.set((v[4] * Math.PI) / 180, yaw, 0);
    c.fov = 52;
    c.updateProjectionMatrix();
    c.updateMatrixWorld(true);
    draw();
  }
}
