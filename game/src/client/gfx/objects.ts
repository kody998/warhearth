import * as THREE from 'three/webgpu';
import { S, type N } from './tsl';
import type { Assets } from './assets';
import { LAYER } from './level';
import { LitMaterial } from './lighting';
import { ghost } from './effects';
import type { Item, Zone } from '../../sim/modes';
import type { Soldier } from '../../sim/soldier';
const { uv, vec3, vec4, uniform, smoothstep, abs } = S;
type Kind = Item['kind'];
/** Model, resting tilt and size for each thing a mode puts on the ground. */
const LOOK: Record<Kind, { model: string; h: number }> = {
  charge: { model: 'charge', h: 0.34 },
  can: { model: 'jerrycan', h: 0.5 },
  case: { model: 'ammo_box', h: 0.24 },
};
const SIDE = { ally: [0.3, 0.62, 0.9], foe: [1, 0.24, 0.12], none: [0.85, 0.84, 0.8] };
/** Your colour and theirs, for the ground each side holds. */
export function sides(ally: THREE.Color, foe: THREE.Color) {
  SIDE.ally = ally.toArray();
  SIDE.foe = foe.toArray();
}
/** The things modes put into the world: charge, fuel cans, supply cases, and a painted edge around each zone. */
export class Objects {
  group = new THREE.Group();
  private proto = new Map<Kind, THREE.Object3D>();
  private live = new Map<number, { o: THREE.Object3D; k: Kind }>();
  private rings: { m: THREE.Mesh; c: { value: THREE.Color } }[] = [];
  private led!: THREE.Sprite;
  async load(A: Assets) {
    await Promise.all(
      (Object.keys(LOOK) as Kind[]).map(async (k) => {
        const g = await A.model(LOOK[k].model),
          o = g.scene.clone(true),
          b = new THREE.Box3().setFromObject(o),
          s = LOOK[k].h / (b.max.y - b.min.y),
          c = b.getCenter(new THREE.Vector3()),
          wrap = new THREE.Group();
        o.position.set(-c.x * s, -b.min.y * s, -c.z * s);
        o.scale.multiplyScalar(s);
        o.traverse((x) => {
          const m = x as THREE.Mesh;
          if (!m.isMesh) return;
          m.material = LitMaterial.from(m.material as THREE.MeshStandardMaterial);
          (m.material as LitMaterial).probeOffset = 0.3;
          m.castShadow = m.receiveShadow = true;
          m.layers.enable(LAYER.DYNAMIC);
        });
        wrap.add(o);
        this.proto.set(k, wrap);
      }),
    );
    const m = new THREE.SpriteNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }) as N;
    m.colorNode = vec4(vec3(9, 0.7, 0.35).mul(smoothstep(1, 0, (uv() as N).sub(0.5).length().mul(2)).pow(3)), 1);
    ghost(m);
    this.led = new THREE.Sprite(m);
    this.led.visible = false;
    this.group.add(this.led);
  }
  /** A thin line on the ground: enough to know where a zone ends, not a hologram. */
  private ring(i: number) {
    while (this.rings.length <= i) {
      const c = uniform(new THREE.Color()) as unknown as { value: THREE.Color },
        m = new THREE.MeshBasicNodeMaterial({
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
        }) as N,
        r = (uv() as N).sub(0.5).length().mul(2);
      m.colorNode = vec4(c as N, smoothstep(0.035, 0.012, abs(r.sub(0.96))).mul(0.62));
      ghost(m);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m);
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.rings.push({ m: mesh, c });
    }
    return this.rings[i];
  }
  update(items: Item[], zones: Zone[], S: Soldier[], team: number, solo: boolean, time: number, fuse: number) {
    const seen = new Set<number>();
    this.led.visible = false;
    for (const i of items) {
      // Carried things ride on the carrier's back and are shown by their marker.
      if (i.state === 'gone' || (i.state === 'carried' && !S[i.carrier].alive)) continue;
      seen.add(i.id);
      let e = this.live.get(i.id);
      if (!e) {
        e = { o: this.proto.get(i.kind)!.clone(true), k: i.kind };
        this.live.set(i.id, e);
        this.group.add(e.o);
      }
      if (i.state === 'carried') {
        const s = S[i.carrier],
          f = i.kind === 'charge' ? 0.2 : 0.27;
        e.o.visible = s.isBot;
        e.o.position.set(
          s.pos.x + Math.sin(s.yaw) * f,
          s.pos.y + s.height * (i.kind === 'charge' ? 0.56 : 0.52),
          s.pos.z + Math.cos(s.yaw) * f,
        );
        e.o.rotation.set(0, s.yaw + (i.kind === 'can' ? Math.PI / 2 : 0), 0);
      } else {
        e.o.visible = true;
        e.o.position.set(i.p.x, i.p.y, i.p.z);
        e.o.rotation.set(0, i.yaw, 0);
        if (i.state === 'set') {
          const rate = fuse > 20 ? 1 : fuse > 10 ? 2 : fuse > 4 ? 4 : 8;
          this.led.visible = (time * rate) % 1 < 0.16 || fuse < 1;
          this.led.position.set(i.p.x, i.p.y + 0.39, i.p.z);
          this.led.scale.setScalar(0.34);
        }
      }
      e.o.updateMatrixWorld(true);
    }
    for (const [id, e] of this.live)
      if (!seen.has(id)) {
        this.group.remove(e.o);
        this.live.delete(id);
      }
    zones.forEach((z, i) => {
      const r = this.ring(i),
        k = z.contested || z.owner < 0 || solo ? SIDE.none : z.owner === team ? SIDE.ally : SIDE.foe,
        d = z.next ? 0.35 : 1;
      r.c.value.setRGB(k[0] * d, k[1] * d, k[2] * d);
      r.m.position.set(z.p.x, z.p.y + 0.03, z.p.z);
      r.m.scale.setScalar(z.r);
      r.m.visible = true;
      r.m.updateMatrixWorld();
    });
    for (let i = zones.length; i < this.rings.length; i++) this.rings[i].m.visible = false;
  }
  clear() {
    for (const e of this.live.values()) this.group.remove(e.o);
    this.live.clear();
    this.led.visible = false;
    for (const r of this.rings) r.m.visible = false;
  }
}
