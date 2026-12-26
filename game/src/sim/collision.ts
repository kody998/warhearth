import RAPIER from '@dimforge/rapier3d-compat'; import type { V3 } from './math'; import type { Surface } from './types'; import { type MapData, PROP_SHAPES } from './map';
export const G_WORLD = 0x0001, G_CHAR = 0x0002; const groups = (m: number, f: number) => (m << 16) | f;
export interface Hit { t: number; p: V3; n: V3; surface: Surface; collider: RAPIER.Collider }
/** One solid volume; both physics and the navmesh are built from this list, so they can never disagree. */
export interface Solid { kind: 'box' | 'cyl'; c: V3; h: V3; yaw: number; pitch: number; surface: Surface; nav: boolean; bullets: boolean }
export const quat = (yaw: number, pitch = 0) => { const a = Math.sin(yaw / 2), b = Math.cos(yaw / 2), c = Math.sin(pitch / 2), d = Math.cos(pitch / 2); return { x: b * c, y: a * d, z: -a * c, w: b * d }; };
export function solidsOf(map: MapData): Solid[] {
  const out: Solid[] = [];
  for (const b of map.boxes) if (!b.ghost) out.push({ kind: 'box', c: { x: b.c[0], y: b.c[1], z: b.c[2] }, h: { x: b.s[0] / 2, y: b.s[1] / 2, z: b.s[2] / 2 }, yaw: b.yaw || 0, pitch: b.pitch || 0, surface: b.surf, nav: !b.clip, bullets: !b.clip });
  for (const p of map.props) for (const s of PROP_SHAPES[p.id] || []) { const k = p.s || 1, c = Math.cos(p.yaw), n = Math.sin(p.yaw), x = s.c[0] * k, z = s.c[2] * k; out.push({ kind: s.cyl ? 'cyl' : 'box', c: { x: p.p[0] + x * c + z * n, y: p.p[1] + s.c[1] * k, z: p.p[2] - x * n + z * c }, h: { x: s.s[0] * k / 2, y: s.s[1] * k / 2, z: s.s[2] * k / 2 }, yaw: p.yaw + (s.yaw || 0), pitch: 0, surface: s.surf, nav: !s.clip, bullets: !s.clip }); }
  return out;
}
export class Collision {
  world: RAPIER.World; kcc: RAPIER.KinematicCharacterController; private surf = new Map<number, Surface>(); private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  static async init() { await RAPIER.init(); }
  constructor(public solids: Solid[]) {
    const w = this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    for (const s of solids) { const d = (s.kind === 'box' ? RAPIER.ColliderDesc.cuboid(s.h.x, s.h.y, s.h.z) : RAPIER.ColliderDesc.cylinder(s.h.y, s.h.x)).setTranslation(s.c.x, s.c.y, s.c.z).setRotation(quat(s.yaw, s.pitch)).setCollisionGroups(groups(s.bullets ? G_WORLD : 4, 0xffff)); this.surf.set(w.createCollider(d).handle, s.surface); }
    this.kcc = w.createCharacterController(0.02); this.kcc.enableAutostep(0.42, 0.18, false); this.kcc.enableSnapToGround(0.32); this.kcc.setMaxSlopeClimbAngle(0.95); this.kcc.setMinSlopeSlideAngle(1.05); this.kcc.setSlideEnabled(true); w.step();
  }
  makeCapsule(r: number, half: number) { return this.world.createCollider(RAPIER.ColliderDesc.capsule(half, r).setCollisionGroups(groups(G_CHAR, G_WORLD | 4))); }
  /** Moves a capsule through the static world with step-up, slopes and ground snapping. `walls` holds the normals of anything too steep to stand on. */
  move(c: RAPIER.Collider, d: V3) { const k = this.kcc; k.computeColliderMovement(c, d, undefined, groups(G_CHAR, G_WORLD | 4)); const m = k.computedMovement(), walls: V3[] = []; for (let i = 0; i < k.numComputedCollisions(); i++) { const h = k.computedCollision(i); if (h && Math.abs(h.normal1.y) < .5) walls.push({ x: h.normal1.x, y: 0, z: h.normal1.z }); } return { x: m.x, y: m.y, z: m.z, grounded: k.computedGrounded(), walls }; }
  cast(o: V3, d: V3, max: number, solid = true): Hit | null { const r = this.ray; r.origin.x = o.x; r.origin.y = o.y; r.origin.z = o.z; r.dir.x = d.x; r.dir.y = d.y; r.dir.z = d.z; const h = this.world.castRayAndGetNormal(r, max, solid, undefined, groups(0xffff, G_WORLD)); if (!h) return null; const t = h.timeOfImpact; return { t, p: { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t }, n: h.normal, surface: this.surf.get(h.collider.handle) || 'concrete', collider: h.collider }; }
  blocked(a: V3, b: V3) { const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, l = Math.hypot(d.x, d.y, d.z) || 1; const r = this.ray; r.origin.x = a.x; r.origin.y = a.y; r.origin.z = a.z; r.dir.x = d.x / l; r.dir.y = d.y / l; r.dir.z = d.z / l; return !!this.world.castRay(r, l - 0.05, true, undefined, groups(0xffff, G_WORLD)); }
  exitDepth(c: RAPIER.Collider, p: V3, d: V3, max: number) { const t = c.castRay(new RAPIER.Ray({ x: p.x + d.x * 0.005, y: p.y + d.y * 0.005, z: p.z + d.z * 0.005 }, d), max, false); return t < 0 || t > max ? -1 : t; }
}
