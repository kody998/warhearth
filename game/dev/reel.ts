// Dev-only: plays every important sound once through the real mixer, one after another. See tools/clip.cjs.
import { Mixer } from '../src/client/audio';
import type { Surface } from '../src/sim/types';
import type { WeaponId } from '../src/sim/weapons';
/* eslint-disable @typescript-eslint/no-explicit-any */
const slag = (window as any).slag;
export async function reel() {
  const RATE = 48000,
    list: [number, string, () => void][] = [],
    O = { x: 0, y: 1.6, z: 0 };
  let t = 0.4;
  const names: [number, string][] = [],
    at = (d: number, f: () => void, n = '') => list.push([t + d, n, f]),
    part = (n: string, len: number, f: () => void) => {
      names.push([t, n]);
      f();
      t += len;
    };
  const P = (x: number, z: number) => ({ x, y: 1.5, z });
  let m: Mixer;
  const inside = (v: number) => {
    const g = (m as any).rev;
    m.indoor = v;
    for (const [k, a] of [
      ['yard', 0.42 * (1 - v)],
      ['hall', 0.6 * v],
      ['room', 0],
    ] as [string, number][])
      g[k].g.gain.setValueAtTime(a, m.t());
  };
  const burst = (w: WeaponId, d: number, n: number, gap: number, p?: { x: number; y: number; z: number }) => {
    for (let i = 0; i < n; i++) at(d + i * gap, () => (p ? m.shotAt(w, p, false) : m.shot(w, false, O)));
  };
  part('Harrow KR-6: single shots, automatic, reload', 9.6, () => {
    at(0, () => inside(0));
    burst('rifle', 0, 1, 0);
    burst('rifle', 1.3, 1, 0);
    burst('rifle', 2.6, 12, 1 / 12);
    at(5.6, () => m.reload('rifle', true, 2.2));
  });
  part('Longcoat 762: shot, bolt, shot', 7, () => {
    burst('sniper', 0, 1, 0);
    at(0.25, () => m.bolt());
    burst('sniper', 3, 1, 0);
    at(3.25, () => m.bolt());
  });
  part('Stave P-9', 3.6, () => burst('pistol', 0, 5, 0.24));
  part('Indoors: rifle, then sniper', 6.4, () => {
    at(0, () => inside(1));
    burst('rifle', 0.1, 6, 1 / 12);
    burst('sniper', 2.8, 1, 0);
  });
  part('Someone else firing at 12, 35 and 70 metres', 7.6, () => {
    at(0, () => inside(0));
    burst('rifle', 0.1, 4, 1 / 12, P(6, -10));
    burst('rifle', 2.4, 4, 1 / 12, P(-20, -29));
    burst('sniper', 4.8, 1, 0, P(20, -67));
  });
  part('Being shot at: cracks, and rounds hitting concrete, metal, wood, dirt', 5, () => {
    for (let i = 0; i < 6; i++) {
      at(i * 0.14, () => m.bullet(P(i % 2 ? 1.2 : -1.4, -0.6), 'rifle', 1.3));
      at(i * 0.14 + 0.1, () => m.shotAt('rifle', P(4, -36), false));
    }
    (['concrete', 'concrete', 'metal', 'metal', 'wood', 'dirt'] as Surface[]).forEach((s, i) =>
      at(2 + i * 0.4, () => m.impact(P(1.5, -3), s)),
    );
  });
  part('Hit, hit, head shot, then points for the kill', 3.6, () => {
    at(0, () => m.hitmark(false));
    at(0.4, () => m.hitmark(false));
    at(0.8, () => m.hitmark(true));
    at(1.6, () => m.killmark(false));
    at(2.5, () => m.killmark(true));
  });
  part('Running on concrete, metal and dirt, then a slide', 5.4, () => {
    (['concrete', 'metal', 'dirt'] as Surface[]).forEach((s, k) => {
      for (let i = 0; i < 4; i++) at(k * 1.35 + i * 0.32, () => m.step(null, s, 1));
    });
    at(4.2, () => m.body('slide', null));
  });
  const total = t + 0.4,
    ctx = new OfflineAudioContext(2, Math.ceil(total * RATE), RATE);
  m = new Mixer({ ...slag.settings, master: 0.9 }, ctx);
  let now = 0;
  m.clock = () => now;
  await m.load('./');
  m.listen(O, 0, 0);
  m.ambience(true);
  for (const [d, , f] of list.sort((a, b) => a[0] - b[0])) {
    now = d;
    f();
  }
  const o = await ctx.startRendering(),
    L = o.getChannelData(0),
    R = o.getChannelData(1),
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
  return { b64: btoa(str), peak, seconds: L.length / RATE, names };
}
