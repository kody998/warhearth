import { beforeAll, describe, expect, it } from 'vitest';
import { buildMap } from '../src/sim/map';
import { Collision, solidsOf } from '../src/sim/collision';
import { Nav } from '../src/sim/nav';
import { v3 } from '../src/sim/math';
import { RADIUS, STAND } from '../src/sim/soldier';
const map = buildMap();
let nav: Nav, col: Collision;
beforeAll(async () => {
  await Promise.all([Collision.init(), Nav.init()]);
  const s = solidsOf(map);
  col = new Collision(s);
  const t = performance.now();
  nav = new Nav(s, map);
  console.log('navmesh ms', (performance.now() - t) | 0);
});
describe('Brennick Yard', () => {
  it('has a walkable route from both spawns to every point of interest', () => {
    const bad: string[] = [];
    for (const from of [map.spawns.find((s) => s.team === 0)!, map.spawns.find((s) => s.team === 1)!])
      for (const p of map.pois) if (!nav.path(v3(...from.p), v3(...p.p))) bad.push(`${from.team} -> ${p.kind} ${p.p}`);
    expect(bad).toEqual([]);
  });
  it('connects every spawn to the middle', () => {
    const bad = map.spawns.filter((s) => !nav.path(v3(...s.p), v3(5, 0, 0.8))).map((s) => s.p.join());
    expect(bad).toEqual([]);
  });
  it('never spawns anyone inside geometry', () => {
    const c = col.makeCapsule(RADIUS, STAND / 2 - RADIUS);
    const bad: string[] = [];
    for (const s of map.spawns) {
      for (const [dx, dz] of [
        [0.3, 0],
        [-0.3, 0],
        [0, 0.3],
        [0, -0.3],
      ]) {
        c.setTranslation({ x: s.p[0], y: s.p[1] + STAND / 2 + 0.05, z: s.p[2] });
        const m = col.move(c, v3(dx, 0, dz));
        if (Math.hypot(m.x, m.z) < 0.25) bad.push(s.p.join() + ` dir ${dx},${dz}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('keeps the two sides roughly equidistant from the hall', () => {
    const d = (t: number) => {
      const l = map.spawns.filter((s) => s.team === t).map((s) => Nav.length(nav.path(v3(...s.p), v3(0, 0, 6))!));
      return l.reduce((a, b) => a + b) / l.length;
    };
    expect(Math.abs(d(0) - d(1))).toBeLessThan(8);
  });
});

describe.each(['tallow', 'corrow', 'tuppenny'] as const)('%s', (id) => {
  const m = buildMap(id),
    solids = solidsOf(m);
  let n: Nav, c: Collision;
  beforeAll(() => {
    c = new Collision(solids);
    n = new Nav(solids, m);
  });
  const goals = () => [
    ...m.pois.map((p) => p.p),
    ...m.sites.map((p) => p.p),
    ...m.points.map((p) => p.p),
    ...m.grounds.map((p) => p.p),
  ];
  it('lets both sides walk to every position and objective', () => {
    const bad: string[] = [];
    for (const team of [0, 1]) {
      const from = v3(...m.spawns.find((s) => s.team === team)!.p);
      for (const p of goals()) if (!n.path(from, v3(...p))) bad.push(`${team} -> ${p}`);
    }
    expect(bad).toEqual([]);
  });
  it('has room to move at every spawn', () => {
    const body = c.makeCapsule(RADIUS, STAND / 2 - RADIUS),
      bad: string[] = [];
    for (const s of m.spawns)
      for (const [dx, dz] of [
        [0.3, 0],
        [-0.3, 0],
        [0, 0.3],
        [0, -0.3],
      ]) {
        body.setTranslation({ x: s.p[0], y: s.p[1] + STAND / 2 + 0.05, z: s.p[2] });
        const go = c.move(body, v3(dx, 0, dz));
        if (Math.hypot(go.x, go.z) < 0.25) bad.push(`${s.p} dir ${dx},${dz}`);
      }
    expect(bad).toEqual([]);
  });
  it('gives neither side a view of the other from its own spawn', () => {
    const open: string[] = [];
    for (const a of m.spawns.filter((s) => s.team === 0))
      for (const b of m.spawns.filter((s) => s.team === 1)) {
        const from = v3(a.p[0], a.p[1] + 1.65, a.p[2]),
          d = v3(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]),
          l = Math.hypot(d.x, d.y, d.z);
        if (!c.cast(from, v3(d.x / l, d.y / l, d.z / l), l)) open.push(`${a.p} > ${b.p}`);
      }
    expect(open).toEqual([]);
  });
});
