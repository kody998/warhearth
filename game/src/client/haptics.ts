import { WEAPONS, type WeaponId } from '../sim/weapons';
import { ARSENAL } from './gfx/arsenal';
import type { Play } from './gfx/plays';
import type { Settings } from './settings';
interface Pulse {
  at: number;
  dur: number;
  strong: number;
  weak: number;
  fall: number;
}
/** Clicks felt while reloading, by how the gun loads: share of the reload, heavy motor, light motor. A minus sign marks those that only happen from empty. */
const RELOAD_FEEL: Record<Play['kind'], [number, number, number][]> = {
  mag: [
    [0.2, 0.1, 0.4],
    [0.5, 0.36, 0.5],
    [-0.72, 0.45, 0.65],
  ],
  clip: [
    [0.09, 0.12, 0.4],
    [0.17, 0.3, 0.35],
    [0.44, 0.2, 0.4],
    [0.58, 0.35, 0.45],
    [0.74, 0.34, 0.45],
    [0.8, 0.2, 0.5],
  ],
  shells: [[0.55, 0.2, 0.4]],
  break: [
    [0.18, 0.2, 0.45],
    [0.6, 0.2, 0.35],
    [0.86, 0.5, 0.6],
  ],
  belt: [
    [0.14, 0.2, 0.45],
    [0.45, 0.4, 0.45],
    [0.6, 0.12, 0.35],
    [0.74, 0.5, 0.6],
    [-0.9, 0.45, 0.6],
  ],
  wheel: [
    [0.14, 0.15, 0.45],
    [0.28, 0.2, 0.3],
    [0.58, 0.25, 0.4],
    [0.84, 0.45, 0.6],
  ],
  tube: [
    [0.45, 0.15, 0.3],
    [0.66, 0.55, 0.5],
    [0.86, 0.3, 0.5],
  ],
};
/** Mixes overlapping rumble pulses into one signal and streams it to the pad's motors. Low-frequency motor = strong, high = weak. */
export class Haptics {
  private list: Pulse[] = [];
  private sent = 0;
  private on = false;
  private busy = false;
  readonly hid = new DualSenseHid();
  pad: Gamepad | null = null;
  now = () => performance.now();
  log: { t: number; strong: number; weak: number }[] | null = null;
  lastError = '';
  constructor(private s: Settings) {}
  pulse(strong: number, weak: number, ms: number, delay = 0, fall = 1) {
    if (this.s.vibration <= 0) return;
    this.list.push({ at: this.now() + delay, dur: ms, strong, weak, fall });
    if (this.list.length > 40) this.list.shift();
  }
  shot(w: WeaponId) {
    const d = WEAPONS[w];
    if (w === 'heavy') {
      this.pulse(1, 1, 150, 0, 0.5);
      this.pulse(0.85, 0.35, 380, 110);
    } else if ((d.bolt && d.cls === 'marksman') || d.cls === 'shotgun' || w === 'sawn') {
      this.pulse(1, 1, 90, 0, 0.4);
      this.pulse(w === 'auto12' ? 0.45 : 0.65, 0.2, w === 'auto12' ? 170 : 260, 70);
    } else if (d.hold === 'shoulder') {
      // The tube lights, shoves, and the motor pulls away.
      this.pulse(1, 0.8, 130, 0, 0.5);
      this.pulse(0.55, 0.65, 420, 90);
    } else if (d.round) {
      this.pulse(0.95, 0.35, 110, 0, 0.5);
      this.pulse(0.3, 0, 160, 80);
    } else if (w === 'magnum' || w === 'revolver' || w === 'dmr') {
      this.pulse(0.95, 0.9, 90, 0, 0.6);
      this.pulse(0.35, 0.1, 130, 60);
    } else if (w === 'pistol') this.pulse(0.7, 0.75, 70);
    else if (d.cls === 'smg' || w === 'mpistol') this.pulse(0.48, 0.66, 52, 0, 0.8);
    else if (w === 'lmg' || w === 'ak') this.pulse(0.8, 0.7, 72, 0, 0.7);
    else this.pulse(0.62, 0.7, 64, 0, 0.7);
  }
  /** Mechanical clicks that line up with the hands on screen. */
  reload(w: WeaponId, empty: boolean, time: number) {
    const c = (u: number, a: number, b: number, ms = 34) => this.pulse(a, b, ms, u * time * 1000);
    if (w === 'rifle') {
      c(empty ? 0.2 : 0.25, 0.1, 0.4);
      c(empty ? 0.4 : 0.5, 0.38, 0.5, 45);
      if (empty) c(0.61, 0.5, 0.7, 50);
      else c(0.6, 0.2, 0.3);
    } else if (w === 'pistol') {
      c(0.12, 0.1, 0.35);
      c(empty ? 0.49 : 0.59, 0.32, 0.5, 42);
      if (empty) c(0.62, 0.4, 0.6, 45);
    } else if (w !== 'sniper') {
      for (const [u, a, b] of RELOAD_FEEL[ARSENAL[w as keyof typeof ARSENAL].play!.kind])
        if (u > 0 || empty) c(Math.abs(u), a, b, 40);
    } else {
      c(0.12, 0.12, 0.4);
      c(0.18, 0.2, 0.3);
      for (const u of [0.4, 0.488, 0.578]) c(u, 0.16, 0.36, 28);
      c(0.77, 0.3, 0.45);
      c(0.85, 0.22, 0.5);
    }
  }
  bolt(time: number) {
    const c = (u: number, a: number, b: number) => this.pulse(a, b, 36, u * time * 1000);
    c(0.2, 0.12, 0.4);
    c(0.4, 0.32, 0.35);
    c(0.62, 0.36, 0.45);
    c(0.74, 0.18, 0.5);
  }
  hurt(dmg: number) {
    const k = Math.min(1, dmg / 42);
    this.pulse(0.45 + 0.55 * k, 0.3 + 0.4 * k, 120 + 120 * k);
  }
  death() {
    this.pulse(1, 0.6, 420);
    this.pulse(0.5, 0, 500, 380);
  }
  /** A round landing: a dull knock in the heavy motor, harder for harder hits. */
  hit(dmg = 30, head = false) {
    const k = Math.min(1, dmg / 45);
    this.pulse(0.45 + 0.4 * k, 0.35 + (head ? 0.5 : 0.2), 44 + 34 * k, 12, 0.7);
  }
  kill(head = false) {
    this.pulse(0.85, head ? 1 : 0.6, 90, 12, 0.6);
    this.pulse(0.5, 0.15, 130, 110);
  }
  blast(k: number) {
    this.pulse(k, k, 260, 0, 0.5);
    this.pulse(0.7 * k, 0.2 * k, 900, 160);
  }
  /** Walls coming apart near by. */
  crumble(k: number) {
    this.pulse(0.5 * k, 0.45 * k, 140, 20);
  }
  /** Working the forend. */
  rack() {
    this.pulse(0.3, 0.45, 40, 120);
    this.pulse(0.38, 0.5, 44, 330);
  }
  work() {
    this.pulse(0.12, 0.4, 32);
  }
  tick() {
    this.pulse(0, 0.18, 18);
  }
  land(v: number) {
    this.pulse(Math.min(1, v / 11), 0.15, 80 + v * 6);
  }
  melee(hit: boolean) {
    this.pulse(hit ? 0.9 : 0.25, hit ? 0.6 : 0.3, hit ? 130 : 80, 90);
  }
  step(sprint: boolean) {
    this.pulse(sprint ? 0.12 : 0.05, 0, 40);
  }
  slide() {
    this.pulse(0.3, 0.45, 480, 0, 1);
  }
  heart() {
    this.pulse(0.34, 0, 70);
    this.pulse(0.22, 0, 80, 190);
  }
  whizz() {
    this.pulse(0, 0.16, 30);
  }
  dry() {
    this.pulse(0, 0.3, 18);
  }
  ui() {
    this.pulse(0, 0.16, 14);
  }
  /** Current motor levels, 0..1. */
  level(t: number) {
    let a = 0,
      b = 0;
    for (const p of this.list) {
      const u = (t - p.at) / p.dur;
      if (u < 0 || u >= 1) continue;
      const e = p.fall > 0 ? Math.pow(1 - u, p.fall) : 1;
      a = 1 - (1 - a) * (1 - p.strong * e);
      b = 1 - (1 - b) * (1 - p.weak * e);
    }
    return { strong: a, weak: b };
  }
  update() {
    const t = this.now();
    this.list = this.list.filter((p) => t < p.at + p.dur);
    if (t - this.sent < 24) return;
    const l = this.level(t + 2),
      k = this.s.vibration,
      A = l.strong * k,
      B = l.weak * k;
    if (A + B < 0.01) {
      if (this.on) {
        this.on = false;
        (this.pad?.vibrationActuator as { reset?: () => Promise<unknown> } | null)?.reset?.().catch(() => {});
      }
      return;
    }
    this.sent = t;
    this.on = true;
    this.log?.push({ t, strong: A, weak: B });
    const act = this.pad?.vibrationActuator as GamepadHapticActuator | null | undefined;
    if (!act) return;
    if (act.playEffect) {
      if (this.busy) return;
      this.busy = true;
      act
        .playEffect('dual-rumble', {
          startDelay: 0,
          duration: 70,
          strongMagnitude: Math.min(1, A),
          weakMagnitude: Math.min(1, B),
        })
        .catch((e) => {
          this.lastError = String(e);
        });
      setTimeout(() => (this.busy = false), 12);
    } else (act as unknown as { pulse?: (v: number, d: number) => void }).pulse?.(Math.max(A, B), 70);
  }
  stop() {
    this.list.length = 0;
    this.on = false;
    (this.pad?.vibrationActuator as { reset?: () => Promise<unknown> } | null)?.reset?.().catch(() => {});
    this.hid.triggers('off', 'off');
  }
}
export type TriggerFeel = 'off' | 'rifle' | 'rifleFire' | 'pistol' | 'sniper' | 'aim' | 'aimHeavy' | 'empty';
/** Resistance of the right trigger for a gun: light and rattling, a crisp break, or a long heavy pull. */
export function pull(w: WeaponId, firing: boolean): TriggerFeel {
  const d = WEAPONS[w];
  if (d.auto && !d.round) return firing ? 'rifleFire' : 'rifle';
  if (d.scoped || d.bolt || d.round || w === 'sawn' || w === 'pump' || w === 'revolver') return 'sniper';
  return 'pistol';
}
const zones = (from: number, force: number) => {
  let on = 0,
    f = 0;
  for (let i = from; i < 10; i++) {
    on |= 1 << i;
    f += (force - 1) * 2 ** (3 * i);
  }
  return { on, f };
};
/** Eleven-byte trigger program: byte 0 is the mode, the rest its parameters. */
export function triggerBytes(t: TriggerFeel): Uint8Array {
  const b = new Uint8Array(11),
    wall = (a: number, e: number, k: number) => {
      const z = (1 << a) | (1 << e);
      b.set([0x25, z & 255, z >> 8, k - 1]);
    },
    hold = (from: number, k: number) => {
      const z = zones(from, k);
      b.set([0x21, z.on & 255, z.on >> 8, z.f & 255, (z.f / 256) & 255, (z.f / 65536) & 255, (z.f / 16777216) & 255]);
    };
  if (t === 'rifle') wall(2, 4, 5);
  else if (t === 'pistol') wall(2, 4, 7);
  else if (t === 'sniper') wall(3, 6, 8);
  else if (t === 'aim') hold(1, 2);
  else if (t === 'aimHeavy') hold(1, 4);
  else if (t === 'rifleFire') {
    const z = zones(1, 6);
    b.set([
      0x26,
      z.on & 255,
      z.on >> 8,
      z.f & 255,
      (z.f / 256) & 255,
      (z.f / 65536) & 255,
      (z.f / 16777216) & 255,
      0,
      0,
      13,
    ]);
  } else b[0] = 0x05;
  return b;
}
export function crc32(d: Uint8Array) {
  let c = ~0;
  for (const x of d) {
    c ^= x;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return ~c >>> 0;
}
/** Full output report body. Only the trigger and light-bar bits are flagged, so rumble keeps going through the Gamepad API. */
export function dualSenseReport(
  bt: boolean,
  seq: number,
  r2: TriggerFeel,
  l2: TriggerFeel,
  rgb: [number, number, number],
): { id: number; data: Uint8Array<ArrayBuffer> } {
  const c = new Uint8Array(47);
  c[0] = 0x04 | 0x08;
  c[1] = 0x04;
  c.set(triggerBytes(r2), 10);
  c.set(triggerBytes(l2), 21);
  c.set(rgb, 44);
  if (!bt) return { id: 0x02, data: c };
  const d = new Uint8Array(77);
  d[0] = (seq & 15) << 4;
  d[1] = 0x10;
  d.set(c, 2);
  const crc = crc32(Uint8Array.from([0xa2, 0x31, ...d.subarray(0, 73)]));
  d.set([crc & 255, (crc >>> 8) & 255, (crc >>> 16) & 255, crc >>> 24], 73);
  return { id: 0x31, data: d };
}
interface Hid {
  opened: boolean;
  open(): Promise<void>;
  sendReport(id: number, d: Uint8Array<ArrayBuffer>): Promise<void>;
  collections: { outputReports?: { reportId: number }[] }[];
  vendorId: number;
  productId: number;
}
interface HidApi {
  requestDevice(o: unknown): Promise<Hid[]>;
  getDevices(): Promise<Hid[]>;
}
/** Optional extra over WebHID (Chrome and Edge): adaptive triggers and the light bar. */
export class DualSenseHid {
  private dev: Hid | null = null;
  private bt = false;
  private seq = 0;
  private key = '';
  private rgb: [number, number, number] = [255, 110, 20];
  private api = (navigator as unknown as { hid?: HidApi }).hid;
  get supported() {
    return !!this.api;
  }
  get connected() {
    return !!this.dev;
  }
  private async use(d: Hid | undefined) {
    if (!d) return false;
    if (!d.opened) await d.open();
    this.dev = d;
    this.bt = d.collections.some((c) => c.outputReports?.some((r) => r.reportId === 0x31));
    this.key = '';
    return true;
  }
  private is = (d: Hid) => d.vendorId === 0x054c && (d.productId === 0x0ce6 || d.productId === 0x0df2);
  async resume() {
    try {
      return await this.use((await this.api?.getDevices())?.find(this.is));
    } catch {
      return false;
    }
  }
  /** Must be called from a click; the browser shows its own device picker. */
  async connect() {
    return this.use(
      (
        await this.api!.requestDevice({
          filters: [
            { vendorId: 0x054c, productId: 0x0ce6 },
            { vendorId: 0x054c, productId: 0x0df2 },
          ],
        })
      ).find(this.is),
    );
  }
  light(r: number, g: number, b: number) {
    this.rgb = [r | 0, g | 0, b | 0];
  }
  triggers(r2: TriggerFeel, l2: TriggerFeel) {
    if (!this.dev) return;
    const k = r2 + l2 + this.rgb.join();
    if (k === this.key) return;
    this.key = k;
    const { id, data } = dualSenseReport(this.bt, this.seq++, r2, l2, this.rgb);
    this.dev.sendReport(id, data).catch(() => {
      this.dev = null;
    });
  }
}
