import type { Action, Settings } from './settings';
import { BTN } from '../sim/types';
import type { World } from '../sim/world';
import type { Soldier } from '../sim/soldier';
import type { Haptics } from './haptics';
export type Device = 'mouse' | 'pad';
const wrap = (a: number) => {
  a = (a + Math.PI) % (2 * Math.PI);
  return a < 0 ? a + Math.PI : a - Math.PI;
};
/** Radial dead zone with a curve: fine aim near the centre, full speed at the rim. */
export function stick(x: number, y: number, dead: number, pow: number): [number, number] {
  const l = Math.hypot(x, y);
  if (l <= dead) return [0, 0];
  const k = Math.min(1, (l - dead) / (0.97 - dead));
  const m = Math.pow(k, pow) / l;
  return [x * m, y * m];
}
/** Collects keyboard, mouse and gamepad state and turns it into one command per simulation tick. */
export class Input {
  down = new Set<string>();
  private tap = new Set<string>();
  device: Device = 'mouse';
  locked = false;
  enabled = false;
  yaw = 0;
  pitch = 0;
  lookX = 0;
  lookY = 0;
  private adsT = false;
  private crouchT = false;
  private sprintT = false;
  private padSprint = false;
  private padDown: boolean[] = [];
  private padTap = new Set<number>();
  private wheel = 0;
  private turn = 0;
  sony = true;
  padId = '';
  onCapture: ((code: string | number) => void) | null = null;
  onDevice: (d: Device) => void = () => {};
  onLock: (l: boolean) => void = () => {};
  private pads: Partial<Record<Action, boolean>> = {};
  private stickL: [number, number] = [0, 0];
  private stickR: [number, number] = [0, 0];
  assistTarget: Soldier | null = null;
  private rate: [number, number] = [0, 0];
  private lastT: { id: number; y: number; p: number } | null = null;
  private held = new Map<Action, boolean>();
  wheelT = 0;
  constructor(
    private el: HTMLElement,
    public s: Settings,
    private haptics: Haptics,
  ) {
    addEventListener('keydown', (e) => {
      if (this.onCapture) {
        e.preventDefault();
        if (!e.repeat) this.capture(e.code);
        return;
      }
      if (this.enabled && (e.code === 'Tab' || e.code === 'Space' || (e.ctrlKey && e.code !== 'KeyR') || e.altKey))
        e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      this.tap.add(e.code);
      this.use('mouse');
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener(
      'mousedown',
      (e) => {
        const c = 'Mouse' + e.button;
        if (this.onCapture) {
          e.preventDefault();
          e.stopPropagation();
          this.capture(c);
          return;
        }
        if (this.enabled) e.preventDefault();
        this.down.add(c);
        this.tap.add(c);
        this.use('mouse');
      },
      true,
    );
    addEventListener('mouseup', (e) => this.down.delete('Mouse' + e.button));
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => {
      this.down.clear();
    });
    addEventListener('mousemove', (e) => {
      if (!this.locked || !this.enabled) return;
      const mx = e.movementX,
        my = e.movementY;
      if (Math.abs(mx) > 700 || Math.abs(my) > 700) return;
      this.lookX += mx;
      this.lookY += my;
      if (mx || my) this.use('mouse');
    });
    addEventListener(
      'wheel',
      (e) => {
        if (this.onCapture) {
          this.capture('Wheel');
          return;
        }
        if (this.enabled && Math.abs(e.deltaY) > 2 && performance.now() - this.wheelT > 160) {
          this.wheelT = performance.now();
          this.tap.add('Wheel');
        }
      },
      { passive: true },
    );
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.el;
      if (!this.locked) this.down.clear();
      this.onLock(this.locked);
    });
  }
  private capture(c: string | number) {
    const f = this.onCapture;
    this.onCapture = null;
    f?.(c);
  }
  private use(d: Device) {
    if (d !== this.device) {
      this.device = d;
      this.onDevice(d);
    }
  }
  /** Raw mouse input where the browser offers it, so OS acceleration never touches the aim. */
  async lock() {
    if (this.locked) return true;
    try {
      await (this.el.requestPointerLock({ unadjustedMovement: true }) as unknown as Promise<void>);
      return true;
    } catch {
      try {
        await (this.el.requestPointerLock() as unknown as Promise<void>);
        return true;
      } catch {
        return false;
      }
    }
  }
  release() {
    if (document.pointerLockElement) document.exitPointerLock();
  }
  /** Call once per frame. Tracks pad edges and which device is in use. */
  poll() {
    let g: Gamepad | null = null;
    for (const p of navigator.getGamepads?.() || [])
      if (p?.connected && p.mapping === 'standard') {
        g = p;
        break;
      }
    if (g && g.id !== this.padId) {
      this.padId = g.id;
      this.sony = /054c|dualsense|dualshock|wireless controller|playstation/i.test(g.id);
    }
    if (!g) this.padId = '';
    this.haptics.pad = g;
    this.padTap.clear();
    const now = g
      ? g.buttons.map((b, i) => (i === 6 || i === 7 ? b.value > (this.padDown[i] ? 0.12 : 0.22) : b.pressed))
      : [];
    now.forEach((d, i) => {
      if (d && !this.padDown[i]) {
        this.padTap.add(i);
        if (this.onCapture) this.capture(i);
        else this.use('pad');
      }
    });
    this.padDown = now;
    const D = this.s.deadzone;
    this.stickL = g ? stick(g.axes[0], g.axes[1], Math.max(D, 0.1), 1) : [0, 0];
    this.stickR = g ? stick(g.axes[2], g.axes[3], D, 1.85) : [0, 0];
    if (g && (Math.hypot(...this.stickL) > 0.35 || Math.hypot(...this.stickR) > 0.1)) this.use('pad');
    for (const b of this.mute) if (!now[b]) this.mute.delete(b);
    this.pads = {};
    for (const a in this.s.pad)
      this.pads[a as Action] = this.s.pad[a as Action].some((b) => now[b] && !this.mute.has(b));
  }
  pressed(a: Action) {
    return this.s.keys[a].some((c) => this.tap.has(c)) || this.s.pad[a].some((b) => this.padTap.has(b));
  }
  padPressed(b: number) {
    return this.padTap.has(b);
  }
  get stickLeft() {
    return this.stickL;
  }
  get stickRight() {
    return this.stickR;
  }
  /** How far a trigger is down, 0 to 1. */
  trigger(b: 6 | 7) {
    return this.haptics.pad?.buttons[b]?.value ?? 0;
  }
  key(c: string) {
    return this.tap.has(c);
  }
  held2(a: Action) {
    return this.is(a);
  }
  private is(a: Action) {
    return this.s.keys[a].some((c) => this.down.has(c) || this.tap.has(c)) || !!this.pads[a];
  }
  endFrame() {
    this.tap.clear();
  }
  /** Forgets what is held, so the press that closed a menu does not also fire or jump. */
  clear() {
    this.tap.clear();
    this.down.clear();
    this.padTap.clear();
    this.pads = {};
    this.mute = new Set(this.padDown.flatMap((d, i) => (d ? [i] : [])));
    this.held.clear();
  }
  private mute = new Set<number>();
  /** Applies look input for this frame. zoom > 1 slows the hand down to match the narrower view. */
  look(dt: number, me: Soldier, world: World, zoom: number) {
    const s = this.s,
      k = me.ads > 0.05 ? (1 / (1 + (zoom - 1) * me.ads)) * (1 + (s.adsSens - 1) * me.ads) : 1,
      m = 0.0011 * s.sens * k;
    this.yaw -= this.lookX * m;
    this.pitch -= this.lookY * m * (s.invert ? -1 : 1);
    const fx = this.lookX,
      fy = this.lookY;
    this.lookX = this.lookY = 0;
    const [x, y] = this.stickR,
      mag = Math.hypot(x, y);
    let py = 0,
      pp = 0;
    if (this.device === 'pad') {
      this.turn = mag > 0.94 ? Math.min(1, this.turn + dt * 3.2) : Math.max(0, this.turn - dt * 8);
      const base = 2.75,
        a = me.ads;
      let yr = -x * base * (1 + this.turn * 0.75 * (1 - a)) * s.padX,
        pr = -y * base * 0.62 * s.padY * (s.padInvert ? -1 : 1);
      const slow = 1 - a * 0.36;
      yr *= k * slow;
      pr *= k * slow;
      const ease = 1 - Math.exp(-dt * 26);
      this.rate[0] += (yr - this.rate[0]) * (mag < 0.01 ? 1 : ease);
      this.rate[1] += (pr - this.rate[1]) * (mag < 0.01 ? 1 : ease);
      [yr, pr] = this.rate;
      if (s.assist) {
        const A = this.assist(dt, me, world, mag);
        yr *= A.slow;
        pr *= A.slow;
        py += A.y;
        pp += A.p;
      }
      py += yr * dt;
      pp += pr * dt;
    } else {
      this.assistTarget = null;
      this.lastT = null;
    }
    this.yaw = wrap(this.yaw + py);
    this.pitch = Math.max(-1.48, Math.min(1.48, this.pitch + pp));
    return { x: fx - py / 0.0011, y: fy - pp / 0.0011 };
  }
  /** Pad only: slows the stick near an enemy in plain sight and follows part of their movement. It never pulls through walls and never fires. */
  private assist(dt: number, me: Soldier, w: World, mag: number) {
    let best: Soldier | null = null,
      bd = 1,
      by = 0,
      bp = 0;
    const e = me.eye();
    for (const o of w.soldiers) {
      if (!o.alive || !w.foe(o, me)) continue;
      const t = { x: o.pos.x, y: o.pos.y + o.height * 0.68, z: o.pos.z },
        dx = t.x - e.x,
        dy = t.y - e.y,
        dz = t.z - e.z,
        d = Math.hypot(dx, dy, dz);
      if (d > (me.def.scoped ? 90 : 55) || d < 0.8) continue;
      const ty = Math.atan2(-dx, -dz),
        tp = Math.asin(dy / d),
        a = Math.hypot(wrap(ty - this.yaw) * Math.cos(tp), tp - this.pitch),
        cone = Math.min(0.16, Math.atan(1.15 / d) + 0.018);
      if (a / cone < bd && !w.col.blocked(e, t)) {
        bd = a / cone;
        best = o;
        by = ty;
        bp = tp;
      }
    }
    this.assistTarget = best;
    let y = 0,
      p = 0,
      slow = 1;
    if (best) {
      const near = 1 - bd;
      slow = 1 - (0.32 + 0.16 * me.ads) * Math.min(1, near * 2.2);
      if (this.lastT?.id === best.id && (mag > 0.02 || Math.hypot(...this.stickL) > 0.2)) {
        const f = (0.3 + 0.16 * me.ads) * Math.min(1, near * 2);
        y = wrap(by - this.lastT.y) * f;
        p = (bp - this.lastT.p) * f;
        if (Math.abs(y) > 0.05) y = 0;
      }
      this.lastT = { id: best.id, y: by, p: bp };
    } else this.lastT = null;
    return { y, p, slow };
  }
  private edge(a: Action, on: boolean) {
    const was = this.held.get(a) || false;
    this.held.set(a, on);
    return on && !was;
  }
  /** Buttons for this frame; one-frame taps are kept until the simulation has seen them. */
  command(me: Soldier, canUse = false) {
    const s = this.s,
      B = BTN;
    let b = 0;
    const ads = this.is('ads'),
      cr = this.is('crouch'),
      sp = this.is('sprint'),
      pad = this.device === 'pad';
    let mx = (this.is('right') ? 1 : 0) - (this.is('left') ? 1 : 0),
      mz = (this.is('forward') ? 1 : 0) - (this.is('back') ? 1 : 0);
    if (pad && this.stickL[0] ** 2 + this.stickL[1] ** 2 > 0) {
      mx = this.stickL[0];
      mz = -this.stickL[1];
    }
    if (s.toggleAds && !pad) {
      if (this.edge('ads', ads)) this.adsT = !this.adsT;
    } else this.adsT = ads;
    const crE = this.edge('crouch', cr);
    if (s.toggleCrouch || pad) {
      if (crE) this.crouchT = !this.crouchT;
      if (this.is('jump') || (me.sprinting && me.sliding <= 0 && !crE && me.crouch < 0.1)) {
        if (!crE) this.crouchT = false;
      }
    } else this.crouchT = cr;
    const spE = this.edge('sprint', sp);
    if (pad) {
      if (spE && mz > 0.3) this.padSprint = true;
      if (mz < 0.45 || ads || this.is('fire')) this.padSprint = false;
    } else if (s.toggleSprint) {
      if (spE) this.sprintT = !this.sprintT;
      if (mz <= 0) this.sprintT = false;
    } else this.sprintT = sp;
    if (this.is('fire')) b |= B.FIRE;
    if (this.adsT) b |= B.ADS;
    if (this.is('jump')) b |= B.JUMP;
    if (this.crouchT) b |= B.CROUCH;
    if (pad ? this.padSprint : this.sprintT) {
      b |= B.SPRINT;
      if (pad && this.crouchT && me.sliding <= 0 && !crE && me.crouch > 0.5) this.crouchT = false;
    }
    const use = canUse && this.is('use');
    if (use) b |= B.USE;
    // Both sit on one pad button: next to an objective it works on the objective.
    if (this.is('reload') && !use) b |= B.RELOAD;
    if (this.is('melee')) b |= B.MELEE;
    if (this.is('steady')) b |= B.STEADY;
    if (this.is('swap')) b |= B.SWAP;
    if (this.is('primary')) b |= B.PRIMARY;
    if (this.is('secondary')) b |= B.SECONDARY;
    return { mx, mz, yaw: this.yaw, pitch: this.pitch, buttons: b };
  }
  reset(yaw: number) {
    this.yaw = yaw;
    this.pitch = 0;
    this.adsT = this.crouchT = this.sprintT = this.padSprint = false;
    this.lookX = this.lookY = 0;
    this.rate = [0, 0];
  }
}
