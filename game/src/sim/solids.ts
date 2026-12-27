import type { V3 } from './math';
import type { Surface } from './types';
import { type MapData, PROP_SHAPES } from './map';
import { wallsOf } from './walls';
/** One solid volume; both physics and the navmesh are built from this list, so they can never disagree. */
export interface Solid {
  kind: 'box' | 'cyl';
  c: V3;
  h: V3;
  yaw: number;
  pitch: number;
  surface: Surface;
  nav: boolean;
  bullets: boolean;
  /** The breakable wall this is, if it is one. */
  wall?: number;
}
export function solidsOf(map: MapData): Solid[] {
  const out: Solid[] = [],
    walls = new Map(wallsOf(map).map((w) => [w.box, w.id]));
  map.boxes.forEach((b, i) => {
    if (!b.ghost)
      out.push({
        kind: 'box',
        c: { x: b.c[0], y: b.c[1], z: b.c[2] },
        h: { x: b.s[0] / 2, y: b.s[1] / 2, z: b.s[2] / 2 },
        yaw: b.yaw || 0,
        pitch: b.pitch || 0,
        surface: b.surf,
        nav: !b.clip,
        bullets: !b.clip,
        ...(walls.has(i) ? { wall: walls.get(i) } : {}),
      });
  });
  for (const p of map.props)
    for (const s of PROP_SHAPES[p.id] || []) {
      const k = p.s || 1,
        c = Math.cos(p.yaw),
        n = Math.sin(p.yaw),
        x = s.c[0] * k,
        z = s.c[2] * k;
      out.push({
        kind: s.cyl ? 'cyl' : 'box',
        c: { x: p.p[0] + x * c + z * n, y: p.p[1] + s.c[1] * k, z: p.p[2] - x * n + z * c },
        h: { x: (s.s[0] * k) / 2, y: (s.s[1] * k) / 2, z: (s.s[2] * k) / 2 },
        yaw: p.yaw + (s.yaw || 0),
        pitch: 0,
        surface: s.surf,
        nav: !s.clip,
        bullets: !s.clip,
      });
    }
  return out;
}
