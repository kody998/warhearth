import { BOLT_GUNS, WEAPONS, type WeaponId } from '../sim/weapons';
import { ARSENAL } from './gfx/arsenal';
import type { WallKind } from '../sim/walls';
import type { Surface } from '../sim/types';
import type { V3 } from '../sim/math';
import type { Settings } from './settings';
import type { Collision } from '../sim/collision';
export type Track = 'menu' | 'tension' | 'start' | 'win' | 'lose';
const R = (a: number, b: number) => a + Math.random() * (b - a),
  pick = (n: number) => (Math.random() * n) | 0,
  clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** How loud each gun is against a carbine: in your own hands, and heard from outside. */
const LOUD: Record<WeaponId, [number, number]> = {
  rifle: [0.66, 1],
  ak: [0.74, 1.08],
  burst: [0.42, 0.34],
  smg: [0.58, 0.82],
  pdw: [0.54, 0.8],
  pump: [0.98, 1.25],
  auto12: [0.88, 1.2],
  lmg: [0.78, 1.15],
  dmr: [0.9, 1.25],
  sniper: [1.14, 1.4],
  scout: [0.98, 1.28],
  iron: [1.08, 1.36],
  match: [1.16, 1.42],
  heavy: [1.36, 1.7],
  pistol: [0.56, 0.75],
  magnum: [0.86, 1.05],
  revolver: [0.84, 1.05],
  mpistol: [0.54, 0.78],
  sawn: [1.06, 1.3],
  glauncher: [0.72, 0.7],
  drum: [0.68, 0.7],
  rocket: [1.1, 1.3],
  tube: [1.12, 1.3],
};
interface Play {
  gain?: number;
  rate?: number;
  at?: V3 | null;
  delay?: number;
  wet?: number;
  lp?: number;
  hrtf?: boolean;
  bus?: 'sfx' | 'own' | 'ui';
}
/** Layered 3D mixer. Positions are resolved against the listener when a sound starts, so the same code renders live or into an offline buffer. */
export class Mixer {
  ctx: BaseAudioContext;
  private buf = new Map<string, AudioBuffer>();
  private master: GainNode;
  private sfx: GainNode;
  private ui: GainNode;
  /** Your own gun. While it fires, everything else on `world` dips and recovers, as it does to an ear or a microphone. */
  private own: GainNode;
  private world: GainNode;
  private music: GainNode;
  private duck: GainNode;
  private muffle: BiquadFilterNode;
  private rev: Record<'yard' | 'hall' | 'room', { in: ConvolverNode; g: GainNode }> | null = null;
  private send!: GainNode;
  private L = { p: { x: 0, y: 0, z: 0 }, cy: 1, sy: 0, cp: 1, sp: 0 };
  private live = 0;
  private beds: { g: GainNode; k: string }[] = [];
  private song: { src: AudioBufferSourceNode; g: GainNode; name: Track } | null = null;
  private want: { name: Track | null; loop: boolean } = { name: null, loop: true };
  private envT = 0;
  indoor = 0;
  private small = 0;
  private nextStep = 0;
  private heartT = 0;
  private breathT = 0;
  private boomT = 20;
  private last = new Map<string, number>();
  ready = false;
  clock: (() => number) | null = null;
  /** Where in the current frame the event being handled happened, in seconds. Keeps automatic fire evenly spaced at any frame rate. */
  lag = 0;
  constructor(
    private s: Settings,
    ctx?: BaseAudioContext,
  ) {
    const c = (this.ctx = ctx || new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 })),
      g = (v: number) => {
        const n = c.createGain();
        n.gain.value = v;
        return n;
      };
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -5;
    lim.knee.value = 4;
    lim.ratio.value = 14;
    lim.attack.value = 0.0012;
    lim.release.value = 0.11;
    this.master = g(s.master);
    // Nothing below this is audible, but it would eat headroom the guns need.
    const sub = c.createBiquadFilter();
    sub.type = 'highpass';
    sub.frequency.value = 34;
    this.master.connect(sub).connect(lim).connect(g(0.93)).connect(c.destination);
    const glue = c.createDynamicsCompressor();
    glue.threshold.value = -11;
    glue.ratio.value = 2.2;
    glue.attack.value = 0.012;
    glue.release.value = 0.14;
    glue.knee.value = 10;
    this.muffle = c.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = 20000;
    this.sfx = g(s.sfx);
    this.world = g(1);
    this.own = g(1);
    this.muffle.connect(glue).connect(this.world).connect(this.sfx).connect(this.master);
    this.own.connect(this.sfx);
    this.ui = g(s.sfx);
    this.ui.connect(this.master);
    this.music = g(s.music);
    this.duck = g(1);
    this.duck.connect(this.music).connect(this.master);
    this.send = g(1);
  }
  t() {
    return this.clock ? this.clock() : this.ctx.currentTime;
  }
  resume() {
    const c = this.ctx as AudioContext;
    if (c.state === 'suspended') c.resume?.().catch(() => {});
  }
  volumes() {
    const t = this.t();
    this.master.gain.setTargetAtTime(this.s.master, t, 0.03);
    this.sfx.gain.setTargetAtTime(this.s.sfx, t, 0.03);
    this.ui.gain.setTargetAtTime(this.s.sfx, t, 0.03);
    this.music.gain.setTargetAtTime(this.s.music, t, 0.03);
  }
  async load(base: string, tick: (n: string) => void = () => {}) {
    const get = async (u: string) => {
      const r = await fetch(base + 'assets/audio/' + u);
      if (!r.ok) throw new Error('Could not load ' + u);
      return r;
    };
    const [ix, bin] = await Promise.all([
      get('sfx.json').then((r) => r.json()) as Promise<Record<string, [number, number, number]>>,
      get('sfx.bin').then((r) => r.arrayBuffer()),
    ]);
    await Promise.all(
      Object.entries(ix).map(async ([k, [o, n]]) => {
        this.buf.set(k, await this.ctx.decodeAudioData(bin.slice(o, o + n)));
      }),
    );
    tick('sound effects');
    await Promise.all(
      (['menu', 'tension', 'start', 'win', 'lose'] as Track[]).map(async (k) => {
        this.buf.set('music_' + k, await this.ctx.decodeAudioData(await (await get(`music_${k}.ogg`)).arrayBuffer()));
      }),
    );
    tick('music');
    const c = this.ctx,
      mk = (k: string, v: number) => {
        const n = c.createConvolver();
        n.buffer = this.buf.get('ir_' + k)!;
        const g = c.createGain();
        g.gain.value = v;
        this.send.connect(n).connect(g).connect(this.own);
        return { in: n, g };
      };
    this.rev = { yard: mk('yard', 0.7), hall: mk('hall', 0), room: mk('room', 0) };
    this.ready = true;
    if (this.want.name) this.track(this.want.name, this.want.loop);
  }
  listen(p: V3, yaw: number, pitch: number) {
    this.L = {
      p: { x: p.x, y: p.y, z: p.z },
      cy: Math.cos(yaw),
      sy: Math.sin(yaw),
      cp: Math.cos(pitch),
      sp: Math.sin(pitch),
    };
  }
  private rel(q: V3): V3 {
    const { p, cy, sy, cp, sp } = this.L,
      dx = q.x - p.x,
      dy = q.y - p.y,
      dz = q.z - p.z,
      x = dx * cy - dz * sy,
      z = dx * sy + dz * cy;
    return { x, y: dy * cp + z * sp, z: z * cp - dy * sp };
  }
  dist(q: V3) {
    const p = this.L.p;
    return Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
  }
  play(k: string, o: Play = {}) {
    const b = this.buf.get(k);
    if (!b || !this.ready) return null;
    const g0 = o.gain ?? 1;
    if (g0 < 0.004 || (!this.clock && this.live > 72 && g0 < 0.25)) return null;
    const c = this.ctx,
      t = this.t() + this.lag + (o.delay || 0),
      src = c.createBufferSource(),
      g = c.createGain();
    src.buffer = b;
    src.playbackRate.value = o.rate ?? 1;
    g.gain.value = g0;
    let n: AudioNode = src;
    if (o.lp && o.lp < 16000) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = Math.max(180, o.lp);
      f.Q.value = 0.4;
      n.connect(f);
      n = f;
    }
    n.connect(g);
    n = g;
    if (o.at) {
      const r = this.rel(o.at),
        d = Math.hypot(r.x, r.y, r.z) || 1,
        p = c.createPanner();
      p.panningModel = o.hrtf === false ? 'equalpower' : 'HRTF';
      p.distanceModel = 'linear';
      p.rolloffFactor = 0;
      const nr = Math.min(1, d / 1.2);
      p.positionX.value = (r.x / d) * nr;
      p.positionY.value = (r.y / d) * nr;
      p.positionZ.value = (r.z / d) * nr - (1 - nr) * 0.4;
      n.connect(p);
      n = p;
    }
    n.connect(o.bus === 'ui' ? this.ui : o.bus === 'own' ? this.own : this.muffle);
    if (o.wet && this.rev) {
      const w = c.createGain();
      w.gain.value = o.wet;
      n.connect(w).connect(this.send);
    }
    this.live++;
    src.onended = () => {
      this.live--;
    };
    src.start(t);
    return src;
  }
  /** Skips repeats of the same sound that land closer together than gap seconds. */ private limit(
    k: string,
    gap: number,
  ) {
    const t = this.t(),
      l = this.last.get(k) ?? -9;
    if (t - l < gap) return false;
    this.last.set(k, t);
    return true;
  }
  // -------------------------------------------------------------- weapons
  /** A different take from last time, so no two shots in a row are the same recording. */
  private take(k: string, n: number) {
    const l = this.takes.get(k) ?? 0,
      i = (l + 1 + pick(n - 1)) % n;
    this.takes.set(k, i);
    return i;
  }
  private takes = new Map<string, number>();
  /** Your own gun: the shot, then its own recorded echo off open ground. Indoors the building answers instead. */
  /** A gun with a can on it borrows the report of the one built that way, pitched to its own weight. */
  private hush(w: WeaponId, quiet: boolean): [WeaponId, number, number] {
    if (!quiet || WEAPONS[w].quiet) return [w, 1, 1];
    const heavy = clamp((LOUD[w][0] - 0.6) / 0.6);
    return ['burst', 1.14 - 0.36 * heavy, 0.82 + 0.4 * heavy];
  }
  shot(own: WeaponId, last: boolean, quiet = false) {
    const [w, pitch, gain] = this.hush(own, quiet),
      k = LOUD[w][0] * gain,
      big = clamp((k - 0.66) / 0.48),
      rate = R(0.99, 1.012) * pitch;
    this.play(`${w}_close${this.take(w, 4)}`, {
      gain: k,
      rate,
      wet: 0.02 + this.indoor * 0.3,
      bus: 'own',
    });
    this.play(`${w}_tail${this.take(w + 't', 2)}`, {
      gain: k * (1 - this.indoor * 0.8),
      rate,
      delay: 0.05,
      lp: this.indoor > 0.3 ? 5000 : 0,
      bus: 'own',
    });
    const t = this.t() + this.lag,
      dip = this.world.gain;
    dip.cancelScheduledValues(t);
    dip.setTargetAtTime(k < 0.5 ? 0.85 : 0.64 - 0.34 * big, t, 0.004);
    dip.setTargetAtTime(1, t + 0.05 + 0.11 * big, 0.1 + 0.12 * big);
    if (last) this.play('dry', { gain: 0.25, delay: 0.05 });
    this.duckMusic(0.75 - 0.2 * big);
  }
  shotAt(own: WeaponId, p: V3, blocked: boolean, quiet = false) {
    const [w, pitch] = this.hush(own, quiet),
      d = this.dist(p),
      delay = Math.min(0.34, d / 343),
      abs = 17000 * Math.exp(-d / 62) * (blocked ? 0.22 : 1) + 350,
      k = LOUD[w][1],
      near = 1 / (1 + (d / 11) ** 1.35),
      rate = R(0.985, 1.015) * pitch;
    if (d < 85)
      this.play(`${w}_mid${this.take(w + 'm', 2)}`, {
        at: p,
        gain: 0.95 * k * near * (blocked ? 0.55 : 1),
        lp: abs,
        delay,
        rate,
        wet: this.indoor * 0.3 + (blocked ? 0.12 : 0.03),
      });
    if (d < 16 && !blocked)
      this.play(`${w}_close${this.take(w + 'c', 4)}`, {
        at: p,
        gain: 0.55 * k * (1 - d / 16),
        delay,
        rate,
        hrtf: false,
      });
    this.play(`${w}_far${this.take(w + 'f', 2)}`, {
      at: p,
      gain: (k * clamp((d - 5) / 35) * 0.44) / (1 + d / 60),
      lp: 1100 + 3200 * Math.exp(-d / 60),
      delay,
      rate,
      hrtf: false,
    });
  }
  /** Rifle rounds outrun their own noise and arrive as a crack. Slow and suppressed ones only stir the air. */
  bullet(p: V3, w: WeaponId, d: number) {
    if (!this.limit('crack', 0.035)) return;
    const k = clamp(1 - d / 4.5);
    if (WEAPONS[w].velocity < 440 || WEAPONS[w].quiet)
      this.play('whizz' + pick(3), { at: p, gain: 0.1 + 0.3 * k, rate: R(0.95, 1.08) });
    else this.play('crack' + this.take('crack', 6), { at: p, gain: 0.35 + 0.6 * k, rate: R(0.96, 1.05), wet: 0.35 });
  }
  private foley(k: string, u: number, g = 0.6) {
    // Hands on metal are quiet next to a gunshot, and only sound right if they stay that way.
    return this.play(k, { gain: g * 0.42, delay: Math.max(0, u), rate: R(0.99, 1.01), wet: 0.02 + 0.08 * this.indoor });
  }
  private hand: (AudioBufferSourceNode | null)[] = [];
  stopFoley() {
    for (const h of this.hand)
      try {
        h?.stop(this.t());
      } catch {
        /* already finished */
      }
    this.hand = [];
  }
  /** Cuts off any motor still in the air. */
  quiet() {
    for (const id of [...this.air.keys()]) this.land(id);
  }
  /** Same timeline as the hands in viewmodel.ts. */ reload(w: WeaponId, empty: boolean, time: number) {
    this.stopFoley();
    const f = (k: string, u: number, g?: number) => this.hand.push(this.foley(k, u, g));
    if (w === 'rifle') {
      f('swap1', 0.02, 0.22);
      f('rifle_out', 0.36);
      f('rifle_in', 0.95, 0.75);
      if (empty) f('rifle_bolt', 1.47, 0.75);
      else f('rifle_tap', 1.15, 0.5);
    } else if (w === 'pistol') {
      f('pistol_out', 0.12);
      f('pistol_in', 0.82, 0.75);
      if (empty) f('pistol_slide', 1.04, 0.7);
    } else if (w !== 'sniper') {
      const A = ARSENAL[w].play!,
        at = (u: number) => u * time,
        short = WEAPONS[w].hold === 'short',
        [out, into] = short ? ['pistol_out', 'pistol_in'] : ['rifle_out', 'rifle_in'];
      if (A.kind === 'mag') {
        f('swap1', 0.02, 0.2);
        f(out, at(0.15));
        f(into, at(0.445), 0.75);
        if (empty && A.turn) {
          f('sniper_lift', at(0.645), 0.6);
          f('sniper_back', at(0.7), 0.75);
          f('sniper_fwd', at(0.8), 0.8);
          f('sniper_down', at(0.86), 0.65);
        } else if (empty && A.rack)
          f(short ? 'pistol_slide' : w === 'smg' || w === 'pdw' ? 'pistol_slide' : 'rifle_bolt', at(0.63), 0.72);
        else if (empty) f('pistol_slide', at(0.58), 0.7);
        else f('rifle_tap', at(0.56), 0.42);
      } else if (A.kind === 'clip') {
        f('sniper_lift', at(0.085), 0.6);
        f('sniper_back', at(0.14), 0.72);
        f('round_in0', at(0.41), 0.6);
        f('round_in1', at(0.54), 0.8);
        f('round_in2', at(0.59), 0.8);
        f('sniper_fwd', at(0.715), 0.8);
        f('sniper_down', at(0.785), 0.65);
      } else if (A.kind === 'shells') f('swap2', 0.03, 0.25);
      else if (A.kind === 'break') {
        const gl = w === 'glauncher';
        f('break_open', at(0.13), 0.75);
        f(gl ? 'slug_out' : 'case0', at(0.34), 0.4);
        f(gl ? 'slug_in' : 'shell_in1', at(0.6), 0.7);
        if (!gl) f('shell_in2', at(0.635), 0.6);
        f('break_shut', at(0.8), 0.85);
      } else if (A.kind === 'belt') {
        f('lid_open', at(0.1), 0.7);
        f('rifle_out', at(0.23), 0.6);
        f('box_in', at(0.5), 0.85);
        f('belt', at(0.56), 0.55);
        f('lid_shut', at(0.665), 0.85);
        f('rifle_bolt', at(0.79), 0.75);
      } else if (A.kind === 'wheel') {
        const big = w === 'drum';
        f('break_open', at(0.12), 0.5);
        f(big ? 'slug_out' : 'cases', at(0.24), 0.5);
        for (let i = 0; i < (big ? 3 : 1); i++) f(big ? 'slug_in' : 'shell_in0', at(0.5 + i * 0.1), 0.6);
        f('wheel_shut', at(0.82), 0.8);
      } else {
        f('swap0', 0.05, 0.3);
        f(w === 'rocket' ? 'rocket_in' : 'tube_in', at(w === 'rocket' ? 0.52 : 0.56), 0.9);
        f('wheel_shut', at(0.8), 0.6);
      }
    } else {
      const s = time / 2.7;
      f('sniper_lift', 0.24 * s);
      f('sniper_back', 0.38 * s, 0.7);
      f('round_in0', 1.05 * s, 0.7);
      f('round_in1', 1.29 * s, 0.7);
      f('round_in2', 1.53 * s, 0.7);
      f('sniper_fwd', 2.02 * s, 0.75);
      f('sniper_down', 2.2 * s);
    }
  }
  bolt(pump = false, time = 1.08) {
    this.stopFoley();
    const s = time / 1.08,
      f = (k: string, u: number, g?: number) => this.hand.push(this.foley(k, pump ? u : u * s, g));
    if (pump) return void f('rack', 0.06, 1);
    f('sniper_lift', 0.18, 0.6);
    f('sniper_back', 0.33, 0.78);
    f('sniper_fwd', 0.54, 0.8);
    f('sniper_down', 0.7, 0.62);
  }
  /** One shell going into the magazine, or the last movement of the hands afterwards. */
  feed(time: number, last: boolean) {
    this.stopFoley();
    if (last) this.hand.push(this.foley('swap1', 0.02, 0.2));
    else this.hand.push(this.foley('shell_in' + this.take('shellin', 3), time * 0.6, 0.8));
  }
  reloadAt(w: WeaponId, p: V3) {
    const d = this.dist(p);
    if (d > 16) return;
    const g = 0.5 / (1 + d / 4),
      k = WEAPONS[w].hold === 'short' ? 'pistol' : w === 'sniper' || w === 'iron' ? 'sniper' : 'rifle';
    this.play(k === 'sniper' ? 'sniper_back' : k + '_out', { at: p, gain: g, delay: 0.3 });
    this.play(k === 'sniper' ? 'sniper_fwd' : k + '_in', { at: p, gain: g, delay: k === 'sniper' ? 0.6 : 0.95 });
  }
  boltAt(p: V3, pump = false, time = 1.08) {
    const d = this.dist(p);
    if (d > 20) return;
    const g = 0.5 / (1 + d / 5);
    if (pump) return void this.play('rack', { at: p, gain: g, delay: 0.06 });
    this.play('sniper_back', { at: p, gain: g, delay: 0.31 * time });
    this.play('sniper_fwd', { at: p, gain: g, delay: 0.51 * time });
  }
  dry() {
    this.play('dry', { gain: 0.32 });
  }
  swap() {
    this.stopFoley();
    this.play('swap' + pick(3), { gain: 0.28 });
  }
  ads(on: boolean) {
    this.play('ads', { gain: on ? 0.16 : 0.11, rate: on ? 1 : 0.97 });
  }
  shell(p: V3, n: number) {
    const d = this.dist(p);
    if (d < 9) this.play('case' + pick(4), { at: p, gain: 0.24 / (1 + d / 2.5), rate: (n ? 0.82 : 1) * R(0.96, 1.05) });
  }
  // -------------------------------------------------------------- world
  impact(p: V3, s: Surface) {
    if (s === 'flesh') return; // heard through body2, from the hit itself
    const d = this.dist(p);
    if (d > 34 || !this.limit('imp' + s, 0.02)) return;
    const k = s === 'brick' ? 'concrete' : s === 'cloth' ? 'dirt' : s,
      n = k === 'concrete' || k === 'metal' ? 4 : 3;
    this.play(`hit_${k}${pick(n)}`, {
      at: p,
      gain: 0.62 / (1 + (d / 6) ** 1.3),
      rate: R(0.95, 1.06),
      lp: 15000 * Math.exp(-d / 40),
      wet: 0.2,
      delay: d / 343,
    });
  }
  /** A round striking a person. When it is your round it is mixed so the weight of it reaches you at any range. */
  body2(p: V3, mine: boolean, killed: boolean, w: WeaponId | 'melee' | 'blast') {
    const d = this.dist(p),
      k =
        w !== 'melee' && w !== 'blast' && BOLT_GUNS.includes(w)
          ? w === 'heavy'
            ? 1.6
            : 1.35
          : w === 'melee'
            ? 1.1
            : w === 'pistol'
              ? 0.85
              : 1;
    if (!mine && d > 38) return;
    this.play('hit_body' + this.take('body', 4), {
      at: p,
      gain:
        (mine ? 0.78 / (1 + d / 55) + 0.4 / (1 + (d / 9) ** 1.3) : 0.75 / (1 + (d / 6) ** 1.3)) *
        k *
        (killed ? 1.15 : 1),
      rate: R(0.86, 0.96) * (killed ? 0.92 : 1),
      lp: mine ? 0 : 14000 * Math.exp(-d / 30),
      wet: 0.05 + 0.1 * this.indoor,
      delay: Math.min(0.06, d / 343),
      bus: mine ? 'own' : undefined,
      hrtf: !mine,
    });
  }
  /** A round skipping off something hard: the tear of it going away, never two the same in a row. */
  whine(p: V3, s: Surface) {
    const d = this.dist(p);
    if (d > 45 || !this.limit('whine', 0.05)) return;
    this.play('whine' + this.take('whine', 5), {
      at: p,
      gain: (s === 'metal' ? 0.62 : 0.52) / (1 + (d / 9) ** 1.2),
      rate: R(0.88, 1.14),
      lp: 15000 * Math.exp(-d / 45),
      wet: 0.3,
      delay: d / 343,
    });
  }
  private air = new Map<number, { src: AudioBufferSourceNode; g: GainNode; pan: PannerNode; from: number }>();
  /** A rocket motor, followed through the air until it hits something. */
  fly(id: number, motor: boolean, p: V3) {
    const b = this.buf.get('motor');
    if (!motor || !b || !this.ready || this.air.size > 5) return;
    const c = this.ctx,
      src = c.createBufferSource(),
      g = c.createGain(),
      pan = c.createPanner();
    src.buffer = b;
    src.loop = true;
    src.playbackRate.value = R(0.95, 1.05);
    g.gain.value = 0;
    pan.panningModel = 'equalpower';
    pan.rolloffFactor = 0;
    src.connect(g).connect(pan).connect(this.muffle);
    src.start(this.t(), R(0, 1));
    this.air.set(id, { src, g, pan, from: this.dist(p) });
    this.flying(id, p);
  }
  flying(id: number, p: V3) {
    const a = this.air.get(id);
    if (!a) return;
    const r = this.rel(p),
      d = Math.hypot(r.x, r.y, r.z) || 1,
      t = this.t(),
      closing = a.from - d;
    a.from = d;
    a.pan.positionX.setTargetAtTime(r.x / d, t, 0.02);
    a.pan.positionY.setTargetAtTime(r.y / d, t, 0.02);
    a.pan.positionZ.setTargetAtTime(r.z / d, t, 0.02);
    a.g.gain.setTargetAtTime(0.9 / (1 + (d / 8) ** 1.25), t, 0.03);
    // Higher coming at you, lower going away.
    a.src.playbackRate.setTargetAtTime(clamp(1 + closing * 0.12, 0.8, 1.25), t, 0.06);
  }
  land(id: number) {
    const a = this.air.get(id);
    if (!a) return;
    a.g.gain.setTargetAtTime(0, this.t(), 0.015);
    a.src.stop(this.t() + 0.12);
    this.air.delete(id);
  }
  /** A grenade knocking off a wall or a floor. */
  clink(p: V3, speed: number, s: Surface) {
    const d = this.dist(p);
    if (d > 30 || !this.limit('clink', 0.03)) return;
    this.play('clink' + this.take('clink', 3), {
      at: p,
      gain: (clamp(speed / 14, 0.12, 1) * (s === 'dirt' ? 0.4 : 0.8)) / (1 + (d / 6) ** 1.3),
      rate: R(0.94, 1.06),
      wet: 0.15,
    });
  }
  /** Part of a wall giving way. */
  crumble(p: V3, k: WallKind, n: number) {
    const d = this.dist(p),
      m = k === 'brick' ? 'brick' : k === 'plaster' ? 'plaster' : 'wood',
      big = clamp(n / 8);
    if (d > 55 || !this.limit('crumble' + m, 0.06)) return;
    this.play(`fall_${m}${this.take('fall' + m, 3)}`, {
      at: p,
      gain: (0.42 + 0.6 * big) / (1 + (d / 9) ** 1.2),
      rate: R(0.94, 1.06) * (1.08 - 0.16 * big),
      lp: 15000 * Math.exp(-d / 45),
      wet: 0.2,
      delay: d / 343,
    });
  }
  /** One lump landing. */
  chunk(p: V3, k: 'brick' | 'plaster' | 'wood', v: number) {
    const d = this.dist(p);
    if (d > 18 || !this.limit('chunk', 0.045)) return;
    const s = k === 'wood' ? 'wood' : 'concrete';
    this.play(`hit_${s}${pick(3)}`, {
      at: p,
      gain: (0.16 * clamp(v / 6, 0.2, 1)) / (1 + d / 5),
      rate: R(0.8, 1.2),
      lp: 6500,
      hrtf: false,
    });
  }
  // -------------------------------------------------------------- objectives
  /** `size` is 1 for a demolition charge, about a half for a hand-held round. */
  blast(p: V3, size = 1) {
    const d = this.dist(p),
      t = this.t(),
      dip = this.world.gain;
    this.play(size < 1 ? 'burst' + this.take('burst', 3) : 'blast', {
      at: d < 6 ? null : p,
      gain: size < 1 ? (0.75 + 0.5 * size) / (1 + (d / (30 * size + 6)) ** 1.15) : 1.25 / (1 + d / 34),
      rate: size < 1 ? R(0.96, 1.05) * (1.16 - 0.26 * size) : 1,
      lp: size < 1 ? 17000 * Math.exp(-d / 60) : 0,
      delay: d / 343,
      bus: 'own',
      wet: 0.25,
      hrtf: false,
    });
    dip.cancelScheduledValues(t);
    const near = size < 1 ? clamp(1 - d / 26) * size : 1;
    dip.setTargetAtTime(1 - 0.88 * near, t + d / 343, 0.01);
    dip.setTargetAtTime(1, t + d / 343 + 0.5 * near, 0.7 * near + 0.05);
    this.duckMusic(1 - 0.8 * near);
  }
  /** One click of the timer, heard from where it stands. */
  tick(p: V3, hurry: number) {
    const d = this.dist(p);
    if (d < 42)
      this.play('tick', { at: p, gain: (0.5 + 0.2 * hurry) / (1 + (d / 7) ** 1.4), rate: 1 + 0.08 * hurry, wet: 0.12 });
  }
  /** Hands on the charge. u is how far along the work is. */
  work(kind: 'plant' | 'defuse', n: number, p: V3 | null) {
    const k = kind === 'plant' ? ['arm0', 'arm1', 'arm2', 'arm1', 'arm2'] : ['arm1', 'snip', 'arm2', 'snip', 'arm1'];
    this.play(k[n % k.length], { at: p, gain: p ? 0.5 / (1 + this.dist(p) / 4) : 0.34, rate: R(0.96, 1.04) });
  }
  lift(p: V3 | null) {
    this.play('lift', { at: p, gain: p ? 0.6 / (1 + this.dist(p) / 5) : 0.42, rate: R(0.97, 1.03) });
  }
  /** News about the objective: a heavy latch going over, higher for good news. */
  news(good: boolean) {
    this.play('arm0', { gain: 0.4, rate: good ? 1.12 : 0.8, bus: 'ui' });
    this.play('killmark', { gain: 0.2, rate: good ? 1 : 0.75, bus: 'ui', delay: 0.05 });
  }
  step(p: V3 | null, s: Surface, loud: number, foe = false) {
    const k = s === 'metal' ? 'metal' : s === 'dirt' ? 'dirt' : s === 'wood' ? 'wood' : 'concrete',
      v = this.nextStep++ % 6;
    if (!p) {
      this.play(`step_${k}${v}`, { gain: 0.1 + 0.17 * loud, rate: R(0.97, 1.03), wet: 0.03 + 0.12 * this.indoor });
      return;
    }
    const d = this.dist(p);
    if (d > 24) return;
    this.play(`step_${k}${v}`, {
      at: p,
      gain: ((foe ? 0.85 : 0.4) * loud) / (1 + (d / 5) ** 1.4),
      rate: R(0.96, 1.04),
      lp: 14000 * Math.exp(-d / 18),
      wet: 0.12,
    });
  }
  body(k: 'jump' | 'land' | 'slide' | 'mantle', p: V3 | null, g = 1) {
    const n = k === 'land' ? 'land' + pick(2) : k;
    if (!p) {
      this.play(n, { gain: 0.42 * g, rate: R(0.98, 1.02), wet: 0.04 + 0.08 * this.indoor });
      return;
    }
    const d = this.dist(p);
    if (d < 20) this.play(n, { at: p, gain: (0.6 * g) / (1 + d / 5) });
  }
  swing(p: V3 | null) {
    this.play('swing' + pick(3), { at: p, gain: p ? 0.5 / (1 + this.dist(p) / 4) : 0.55 });
  }
  voice(k: 'hurt' | 'death', p: V3 | null) {
    if (!this.limit(k + (p ? 'o' : 's'), k === 'hurt' ? 0.35 : 0.12)) return;
    const n = k === 'hurt' ? 'hurt' + pick(6) : 'death' + pick(5),
      d = p ? this.dist(p) : 0;
    if (d < 40)
      this.play(n, {
        at: p,
        gain: (p ? 0.75 : k === 'hurt' ? 0.42 : 0.6) / (1 + (d / 8) ** 1.3),
        rate: R(0.97, 1.03),
        wet: 0.2,
        lp: 13000 * Math.exp(-d / 40),
      });
  }
  hitmark(head: boolean) {
    this.play('hitmark', { gain: 0.42, rate: R(0.94, 1.04), bus: 'ui' });
    if (head) this.play('hithead', { gain: 0.34, rate: R(0.98, 1.02), bus: 'ui' });
  }
  /** Points: a body and its kit going down, not a chime. */
  killmark(head: boolean) {
    this.play('hitmark', { gain: 0.46, rate: R(0.82, 0.88), bus: 'ui' });
    this.play('killmark', { gain: 0.46, rate: R(0.98, 1.02), bus: 'ui', delay: 0.03 });
    if (head) this.play('hithead', { gain: 0.4, bus: 'ui' });
  }
  uiSound(k: 'move' | 'ok' | 'back' | 'low') {
    this.play(k === 'low' ? 'lowbeep' : 'ui_' + k, { gain: k === 'move' ? 0.28 : 0.42, bus: 'ui' });
  }
  // -------------------------------------------------------------- beds and music
  private duckMusic(v: number) {
    const t = this.t(),
      g = this.duck.gain;
    g.setTargetAtTime(v, t, 0.01);
    g.setTargetAtTime(1, t + 0.09, 0.35);
  }
  ambience(on: boolean) {
    const t = this.t();
    if (!on) {
      for (const b of this.beds) b.g.gain.setTargetAtTime(0, t, 0.3);
      return;
    }
    if (!this.ready) return;
    if (!this.beds.length)
      for (const k of ['amb_wind', 'amb_hall']) {
        const s = this.ctx.createBufferSource(),
          g = this.ctx.createGain();
        s.buffer = this.buf.get(k)!;
        s.loop = true;
        g.gain.value = 0;
        s.connect(g).connect(this.muffle);
        s.start(t);
        this.beds.push({ g, k });
      }
    this.envT = 0;
  }
  track(name: Track | null, loop = true, fade = 0.8) {
    this.want = { name, loop };
    const t = this.t();
    if (this.song) {
      if (this.song.name === name && loop) return;
      const o = this.song;
      o.g.gain.setTargetAtTime(0, t, fade / 3);
      try {
        o.src.stop(t + fade * 2);
      } catch {
        /* not started */
      }
      this.song = null;
    }
    if (!name || !this.ready) return;
    const b = this.buf.get('music_' + name);
    if (!b) return;
    const src = this.ctx.createBufferSource(),
      g = this.ctx.createGain();
    src.buffer = b;
    src.loop = loop;
    g.gain.value = name === 'menu' ? 0.7 : name === 'tension' ? 0.2 : 0.6;
    src.connect(g).connect(this.duck);
    src.start(t + 0.02);
    this.song = { src, g, name };
  }
  /** Once a frame: room acoustics from a few rays, ambience balance, low-health muffling and breath (the heartbeat is only felt, through a controller). */
  frame(dt: number, col: Collision | null, health: number, playing: boolean, onBeat: () => void) {
    const t = this.t();
    this.envT -= dt;
    if (this.envT <= 0 && playing && col) {
      this.envT = 0.22;
      const p = this.L.p;
      let up = 0,
        d = 0;
      for (const [x, z] of [
        [0, 0],
        [2.5, 0],
        [-2.5, 0],
        [0, 2.5],
        [0, -2.5],
      ]) {
        const h = col.cast({ x: p.x + x * 0.4, y: p.y, z: p.z + z * 0.4 }, { x: x * 0.15, y: 1, z: z * 0.15 }, 22);
        if (h) up++;
      }
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3,
          h = col.cast(p, { x: Math.sin(a), y: 0.05, z: Math.cos(a) }, 26);
        d += h ? h.t : 26;
      }
      this.indoor = up / 5;
      this.small = clamp((9 - d / 6) / 5) * this.indoor;
      const hall = this.indoor * (1 - this.small);
      if (this.rev) {
        this.rev.yard.g.gain.setTargetAtTime(0.42 * (1 - this.indoor), t, 0.18);
        this.rev.hall.g.gain.setTargetAtTime(0.6 * hall, t, 0.18);
        this.rev.room.g.gain.setTargetAtTime(0.75 * this.small, t, 0.18);
      }
      for (const b of this.beds)
        b.g.gain.setTargetAtTime(
          b.k === 'amb_wind' ? 0.5 * (1 - this.indoor * 0.7) : 0.04 + 0.16 * this.indoor,
          t,
          0.5,
        );
    }
    const low = playing ? clamp((42 - health) / 42) : 0;
    this.muffle.frequency.setTargetAtTime(20000 * Math.pow(0.09, low * 0.5), t, 0.12);
    if (low > 0.15 && health > 0) {
      this.heartT -= dt;
      if (this.heartT <= 0) {
        this.heartT = 0.92 - low * 0.25;
        onBeat();
      }
      this.breathT -= dt;
      if (this.breathT <= 0) {
        this.breathT = 1.35 - low * 0.4;
        this.play('breath' + this.take('breath', 3), { gain: 0.1 + 0.22 * low, rate: R(0.97, 1.03), bus: 'ui' });
      }
    } else this.heartT = this.breathT = 0;
    if (playing) {
      this.boomT -= dt;
      if (this.boomT <= 0) {
        this.boomT = R(16, 42);
        const a = R(0, 6.28);
        this.play('boom', {
          at: { x: this.L.p.x + Math.sin(a) * 90, y: 5, z: this.L.p.z + Math.cos(a) * 90 },
          gain: R(0.1, 0.22),
          rate: R(0.8, 1.05),
          lp: 800,
          hrtf: false,
        });
      }
    }
  }
}
