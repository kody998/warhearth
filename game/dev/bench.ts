// Dev-only: the armoury bench. ?g=ak+holo+grip~sand, &yaw=&pitch=&slot=optic, &x=&y=&fill= place it. window.bench draws others on demand.
import { createRenderer } from '../src/client/gfx/renderer';
import { Assets } from '../src/client/gfx/assets';
import { Viewmodel } from '../src/client/gfx/viewmodel';
import { Showroom } from '../src/client/gfx/showroom';
import { legal, type PartSlot } from '../src/sim/builds';
import { WEAPONS, type WeaponId } from '../src/sim/weapons';
import type { FinishId } from '../src/client/finishes';
const q = new URLSearchParams(location.search),
  fail = (e: unknown) => {
    console.error(e);
    document.title = 'error';
  };
addEventListener('error', (e) => fail(e.error));
addEventListener('unhandledrejection', (e) => fail(e.reason));
const { r } = await createRenderer(document.getElementById('c') as HTMLCanvasElement, true);
r.setSize(innerWidth, innerHeight);
const A = new Assets(r, 8),
  vm = new Viewmodel();
await vm.load(A);
const room = new Showroom(r, vm);
room.sway = false;
/** Draws one gun, settled. */
async function draw(what: string, yaw = 0, pitch = 0.1, slot = '', bare = false, outline = false) {
  const [kit, coat] = what.split('~'),
    [gun, ...parts] = kit.split(/[+ ]/) as [WeaponId, ...string[]];
  await room.show(
    gun,
    legal(gun, Object.fromEntries(parts.map((p, i) => [i, p])) as never),
    (coat || 'factory') as FinishId,
  );
  room.reset();
  room.turn(yaw, pitch - 0.1);
  if (slot) room.look(slot as PartSlot);
  room.bare(bare, outline);
  for (let i = 0; i < 90; i++) room.update(1 / 30);
  (r as any)._nodes.nodeFrame.update();
  room.render();
}
if (q.has('x')) room.place = { x: +q.get('x')!, y: +(q.get('y') || 0), fill: +(q.get('fill') || 0.62), floor: 0.33 };
/** One gun as a picture with a clear background. */
async function cut(gun: string) {
  const c = document.getElementById('c') as HTMLCanvasElement,
    grab = async (outline: boolean) => {
      const o = new OffscreenCanvas(c.width, c.height).getContext('2d', { willReadFrequently: true })!;
      await draw(gun, 0, 0.1, '', true, outline);
      o.drawImage(c, 0, 0);
      return o.getImageData(0, 0, c.width, c.height);
    },
    a = await grab(false),
    m = await grab(true);
  for (let i = 0; i < a.data.length; i += 4) {
    const k = m.data[i] / 255;
    // Edge pixels were blended with black: undo that, or guns get a dark fringe.
    for (let j = 0; j < 3; j++)
      a.data[i + j] = k > 0.02 ? 255 * Math.min(1, a.data[i + j] / 255 / k ** 0.6) ** 0.78 : 0;
    a.data[i + 3] = m.data[i];
  }
  const o = document.createElement('canvas');
  o.width = c.width;
  o.height = c.height;
  o.getContext('2d')!.putImageData(a, 0, 0);
  return o.toDataURL('image/png');
}
Object.assign(window, { room, bench: draw, cut, guns: Object.keys(WEAPONS) });
await draw(q.get('g') || 'rifle', +(q.get('yaw') || 0), +(q.get('pitch') || 0.1), q.get('slot') || '');
await new Promise((f) => setTimeout(f, 300));
document.title = 'ready';
