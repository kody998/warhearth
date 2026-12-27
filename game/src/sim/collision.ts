import { quat } from './collision-math';
import RAPIER from '@dimforge/rapier3d-compat';
import type { V3 } from './math';
import type { Surface } from './types';
import { cellAt, type Wall } from './walls';
export const G_WORLD = 0x0001,
  G_CHAR = 0x0002;
const groups = (m: number, f: number) => (m << 16) | f;
export interface Hit {
  t: number;
  p: V3;
  n: V3;
  surface: Surface;
  collider: RAPIER.Collider;
  /** Index of the breakable wall that was struck, or -1. */
  wall: number;
}
export { solidsOf, type Solid } from './solids';
import type { Solid } from './solids';
export class Collision {
  world: RAPIER.World;
  kcc: RAPIER.KinematicCharacterController;
  private surf = new Map<number, Surface>();
  private wallAt = new Map<number, number>();
  /** The colliders each breakable wall is made of right now: one while whole, one a cell once it has been holed. */
  private parts = new Map<number, RAPIER.Collider[]>();
  private skin = new Map<number, Surface>();
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  static async init() {
    await RAPIER.init();
  }
  constructor(public solids: Solid[]) {
    const w = (this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }));
    for (const s of solids) {
      const d = (
        s.kind === 'box' ? RAPIER.ColliderDesc.cuboid(s.h.x, s.h.y, s.h.z) : RAPIER.ColliderDesc.cylinder(s.h.y, s.h.x)
      )
        .setTranslation(s.c.x, s.c.y, s.c.z)
        .setRotation(quat(s.yaw, s.pitch))
        .setCollisionGroups(groups(s.bullets ? G_WORLD : 4, 0xffff));
      const c = w.createCollider(d);
      this.surf.set(c.handle, s.surface);
      if (s.wall !== undefined) {
        this.wallAt.set(c.handle, s.wall);
        this.parts.set(s.wall, [c]);
        this.skin.set(s.wall, s.surface);
      }
    }
    this.kcc = w.createCharacterController(0.02);
    this.kcc.enableAutostep(0.42, 0.18, false);
    this.kcc.enableSnapToGround(0.32);
    this.kcc.setMaxSlopeClimbAngle(0.95);
    this.kcc.setMinSlopeSlideAngle(1.05);
    this.kcc.setSlideEnabled(true);
    w.step();
  }
  /** Rebuilds a wall from the cells still standing. Call `refresh` once all the walls of a tick are done. */
  rebuild(w: Wall, gone: Uint8Array | null) {
    const old = this.parts.get(w.id) || [],
      surface = this.skin.get(w.id) || 'concrete',
      now: RAPIER.Collider[] = [];
    for (const c of old) {
      this.surf.delete(c.handle);
      this.wallAt.delete(c.handle);
      this.world.removeCollider(c, false);
    }
    const put = (p: V3, len: number, high: number) => {
      const c = this.world.createCollider(
        (w.axis === 0
          ? RAPIER.ColliderDesc.cuboid(len / 2, high / 2, w.thick / 2)
          : RAPIER.ColliderDesc.cuboid(w.thick / 2, high / 2, len / 2)
        )
          .setTranslation(p.x, p.y, p.z)
          .setRotation(quat(w.yaw, 0))
          .setCollisionGroups(groups(G_WORLD, 0xffff)),
      );
      this.surf.set(c.handle, surface);
      this.wallAt.set(c.handle, w.id);
      now.push(c);
    };
    if (!gone) put(w.c, w.len, w.high);
    else for (let k = 0; k < gone.length; k++) if (!gone[k]) put(cellAt(w, k), w.len / w.nx, w.high / w.ny);
    this.parts.set(w.id, now);
  }
  refresh() {
    this.world.step();
  }
  makeCapsule(r: number, half: number) {
    return this.world.createCollider(
      RAPIER.ColliderDesc.capsule(half, r).setCollisionGroups(groups(G_CHAR, G_WORLD | 4)),
    );
  }
  /** Moves a capsule through the static world with step-up, slopes and ground snapping. `walls` holds the normals of anything too steep to stand on. */
  move(c: RAPIER.Collider, d: V3) {
    const k = this.kcc;
    k.computeColliderMovement(c, d, undefined, groups(G_CHAR, G_WORLD | 4));
    const m = k.computedMovement(),
      walls: V3[] = [];
    for (let i = 0; i < k.numComputedCollisions(); i++) {
      const h = k.computedCollision(i);
      if (h && Math.abs(h.normal1.y) < 0.5) walls.push({ x: h.normal1.x, y: 0, z: h.normal1.z });
    }
    return { x: m.x, y: m.y, z: m.z, grounded: k.computedGrounded(), walls };
  }
  cast(o: V3, d: V3, max: number, solid = true): Hit | null {
    const r = this.ray;
    r.origin.x = o.x;
    r.origin.y = o.y;
    r.origin.z = o.z;
    r.dir.x = d.x;
    r.dir.y = d.y;
    r.dir.z = d.z;
    const h = this.world.castRayAndGetNormal(r, max, solid, undefined, groups(0xffff, G_WORLD));
    if (!h) return null;
    const t = h.timeOfImpact;
    return {
      t,
      p: { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t },
      n: h.normal,
      surface: this.surf.get(h.collider.handle) || 'concrete',
      collider: h.collider,
      wall: this.wallAt.get(h.collider.handle) ?? -1,
    };
  }
  blocked(a: V3, b: V3) {
    const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z },
      l = Math.hypot(d.x, d.y, d.z) || 1;
    const r = this.ray;
    r.origin.x = a.x;
    r.origin.y = a.y;
    r.origin.z = a.z;
    r.dir.x = d.x / l;
    r.dir.y = d.y / l;
    r.dir.z = d.z / l;
    return !!this.world.castRay(r, l - 0.05, true, undefined, groups(0xffff, G_WORLD));
  }
  exitDepth(c: RAPIER.Collider, p: V3, d: V3, max: number) {
    const t = c.castRay(
      new RAPIER.Ray({ x: p.x + d.x * 0.005, y: p.y + d.y * 0.005, z: p.z + d.z * 0.005 }, d),
      max,
      false,
    );
    // Rapier answers with the limit itself when the way out lies beyond it.
    return t < 0 || t > max - 1e-4 ? -1 : t;
  }
}
