import * as THREE from 'three/webgpu';
import { PRESETS, type Quality } from './gfx/renderer';
import { Assets } from './gfx/assets';
import { buildLevel, LAYER, type Level } from './gfx/level';
import { Post } from './gfx/post';
import { Viewmodel } from './gfx/viewmodel';
import { SoldierFactory, type SoldierView } from './gfx/soldiers';
import { Effects } from './gfx/effects';
import { Match } from '../sim/match';
import { TICK, SPEED } from '../sim/world';
import type { MapData } from '../sim/map';
import type { MatchOptions, SimEvent } from '../sim/types';
import type { Soldier } from '../sim/soldier';
import type { V3 } from '../sim/math';
import { WEAPONS } from '../sim/weapons';
import type { Input } from './input';
import type { Haptics, TriggerFeel } from './haptics';
import type { Mixer } from './audio';
import { Hud } from './hud';
import { keyName, padName, type Action, type Settings } from './settings';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  lerp = THREE.MathUtils.lerp,
  clamp = THREE.MathUtils.clamp,
  damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt)),
  wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)),
  rad = Math.PI / 180;
interface Snap {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  h: number;
}
/** Everything on the graphics card that outlives a single match. */
export class Stage {
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.035, 420);
  level!: Level;
  vm = new Viewmodel();
  men = new SoldierFactory();
  fx!: Effects;
  post: Post | null = null;
  assets: Assets;
  private built = '';
  scale = 1;
  map!: MapData;
  constructor(
    public r: THREE.WebGPURenderer,
    public quality: Quality,
  ) {
    this.assets = new Assets(r, PRESETS[quality].aniso);
    this.cam.rotation.order = 'YXZ';
    this.scene.add(this.cam);
  }
  async load(map: MapData) {
    this.map = map;
    const P = PRESETS[this.quality];
    const [level] = await Promise.all([
      buildLevel(map, this.assets, this.scene, { shadow: P.shadow, props: true }),
      this.vm.load(this.assets),
      this.men.load(this.assets),
    ]);
    this.level = level;
    this.cam.add(this.vm.root);
    this.fx = new Effects(null as never, level, this.quality === 'high' ? 3 : this.quality === 'medium' ? 2 : 0);
    await this.fx.load(this.assets);
    this.scene.add(this.fx.group);
  }
  resize() {
    const w = innerWidth,
      h = innerHeight;
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.r.setPixelRatio(Math.min(devicePixelRatio, 1.5) * PRESETS[this.quality].pixel * this.scale);
    this.r.setSize(w, h);
  }
  /** (Re)builds the post chain. The static shadow map is drawn first because the haze samples it. */
  setup(q = this.quality) {
    const P = PRESETS[q];
    if (this.built === q) return;
    const s = this.level.sun.shadow;
    if (this.quality !== q || !s.map) {
      this.quality = q;
      if (s.mapSize.x !== P.shadow) {
        s.mapSize.set(P.shadow, P.shadow);
        s.map?.dispose();
        s.map = null;
      }
      s.needsUpdate = true;
    }
    this.fx.density = P.fx;
    this.post?.dispose();
    this.post = null;
    this.resize();
    const t = new THREE.RenderTarget(8, 8);
    this.r.setRenderTarget(t);
    this.r.render(this.scene, this.cam);
    this.r.setRenderTarget(null);
    t.dispose();
    this.post = new Post(this.r, this.scene, this.cam, this.level, { ...P, scale: 1 });
    this.built = q;
  }
  /** Keeps the small moving-shadow map around the camera, snapped to whole texels so edges do not crawl. */
  shadows(p: THREE.Vector3, yaw: number) {
    const d = this.level.dyn,
      dir = this.level.sun.position.clone().normalize(),
      c = V(p.x - Math.sin(yaw) * 9, p.y - 1, p.z - Math.cos(yaw) * 9),
      right = V(0, 1, 0).cross(dir).normalize(),
      up = dir.clone().cross(right),
      px = 30 / 1024,
      a = Math.round(c.dot(right) / px) * px,
      b = Math.round(c.dot(up) / px) * px,
      e = c.dot(dir);
    const t = right.multiplyScalar(a).addScaledVector(up, b).addScaledVector(dir, e);
    d.target.position.copy(t);
    d.position.copy(t).addScaledVector(dir, 40);
    d.target.updateMatrixWorld();
    d.updateMatrixWorld();
  }
}
/** One running match as seen from one pair of eyes: steps the simulation, interpolates, and turns events into picture, sound and rumble. */
export class Game {
  static gain = 1;
  match: Match;
  me: Soldier;
  private views: SoldierView[] = [];
  private a: Snap[] = [];
  private b: Snap[] = [];
  private acc = 0;
  time = 0;
  private eyeY = 0;
  private bob = 0;
  private punch = V();
  private punchV = V();
  private expo = 0.6;
  private hurtFx = 0;
  private deadT = 0;
  private killer = -1;
  private dieYaw = 0;
  private rec: [number, number] = [0, 0];
  private bolt = -1;
  private trail = new Map<number, THREE.Vector3>();
  private lastAds = false;
  private fps = 60;
  private slow = 0;
  private ended = 0;
  over = false;
  private roll = 0;
  private look = { x: 0, y: 0 };
  private camPos = V();
  private camYaw = 0;
  private camPitch = 0;
  onOver: () => void = () => {};
  playing: boolean;
  private shots = 0;
  private lowBeep = 99;
  constructor(
    public st: Stage,
    public opt: MatchOptions,
    private s: Settings,
    private input: Input | null,
    private hap: Haptics | null,
    private au: Mixer | null,
    public hud: Hud | null,
    public eyes: number,
  ) {
    this.playing = !!input;
    this.match = new Match(opt, this.playing);
    const w = this.match.world;
    this.me = w.soldiers[Math.max(0, eyes)];
    st.fx.col = w.col;
    st.fx.clear();
    st.fx.onShell = (p, n) => au?.shell(p, n);
    for (const s of w.soldiers) {
      const v = st.men.make(s.team);
      v.probe = (x, y, z) => {
        const h = w.col.cast({ x, y, z }, { x: 0, y: -1, z: 0 }, 1.1);
        return h ? h.p.y : y - 0.5;
      };
      this.views.push(v);
      st.scene.add(v.root);
    }
    this.see(this.me, eyes < 0);
    this.a = w.soldiers.map((s) => this.snap(s));
    this.b = this.a.map((x) => ({ ...x }));
    this.events(w.drain());
    input?.reset(this.me.yaw);
    this.eyeY = this.me.eye().y;
    st.vm.hide = eyes < 0;
    st.vm.root.visible = eyes >= 0;
  }
  private see(s: Soldier, on: boolean) {
    this.views[s.id].root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        if (on) o.layers.enable(0);
        else o.layers.disable(0);
        (o as THREE.Mesh).castShadow = on;
      }
    });
  }
  private snap(s: Soldier): Snap {
    return { x: s.pos.x, y: s.pos.y, z: s.pos.z, yaw: s.yaw, pitch: s.aimPitch(), h: s.height };
  }
  dispose() {
    for (const v of this.views) {
      this.st.scene.remove(v.root);
      v.root.traverse((o) => (o as THREE.SkinnedMesh).skeleton?.dispose());
    }
    this.st.fx.clear();
    this.au?.stopFoley();
    this.hap?.stop();
  }
  /** dt is real seconds since the last frame. The simulation always advances in whole ticks. */
  frame(dt: number) {
    const w = this.match.world,
      me = this.me,
      I = this.input;
    this.time += dt;
    if (I && me.alive) {
      const l = I.look(dt, me, w, me.def.zoom);
      this.look.x = damp(this.look.x, l.x * Math.min(3, 0.0166 / Math.max(dt, 0.001)) * 0.05, 22, dt);
      this.look.y = damp(this.look.y, l.y * Math.min(3, 0.0166 / Math.max(dt, 0.001)) * 0.05, 22, dt);
    } else if (!I && this.eyes >= 0) {
      const a = this.a[me.id],
        b = this.b[me.id];
      this.look.x = damp(this.look.x, (-wrap(b.yaw - a.yaw) / TICK / 60 / 0.0011) * 0.05, 22, dt);
      this.look.y = damp(this.look.y, (-(b.pitch - a.pitch) / TICK / 60 / 0.0011) * 0.05, 22, dt);
    }
    this.acc += Math.min(dt, 0.1);
    let n = 0;
    while (this.acc >= TICK) {
      this.acc -= TICK;
      n++;
      w.soldiers.forEach((s, i) => Object.assign(this.a[i], this.b[i]));
      if (I) me.cmd = I.command(me);
      this.match.step();
      w.soldiers.forEach((s, i) => {
        const b = this.b[i],
          o = this.a[i];
        Object.assign(b, this.snap(s));
        if (Math.abs(b.x - o.x) + Math.abs(b.y - o.y) + Math.abs(b.z - o.z) > 3) Object.assign(o, b);
      });
      if (I) {
        const f = w.foldRecoil(me);
        I.pitch += f;
      }
      if (this.au) this.au.lag = (n - 1) * TICK;
      this.events(w.drain());
    }
    if (this.au) this.au.lag = 0;
    if (n) I?.endFrame();
    this.present(dt, this.acc / TICK);
  }
  private events(L: SimEvent[]) {
    const w = this.match.world,
      me = this.me,
      { fx, vm } = this.st,
      au = this.au,
      hap = this.hap,
      mine = (id: number) => id === me.id && this.eyes >= 0,
      S = w.soldiers;
    for (const e of L)
      switch (e.type) {
        case 'shot': {
          if (mine(e.who)) {
            vm.shot(e.weapon);
            au?.shot(e.weapon, e.last, e.origin);
            hap?.shot(e.weapon);
            this.shots++;
            const m = vm.world(vm.muzzle);
            fx.muzzle(m, e.dir, e.weapon, true, this.scoped);
            if (e.weapon !== 'sniper') this.eject(false);
            const k = (e.weapon === 'sniper' ? 2.4 : e.weapon === 'pistol' ? 0.7 : 0.42) * this.s.shake;
            this.punchV.x += (Math.random() - 0.5) * k * 0.5;
            this.punchV.z += (Math.random() - 0.5) * k;
          } else {
            const v = this.views[e.who];
            v.shot(e.weapon);
            const m = v.muzzle.clone().applyMatrix4(v.root.matrixWorld);
            if (this.camPos.distanceTo(m) < 90) fx.muzzle(m, e.dir, e.weapon, false);
            au?.shotAt(e.weapon, e.origin, w.col.blocked(e.origin, this.camPos));
            if (S[e.who].team !== me.team) this.hud?.ping(e.who);
          }
          break;
        }
        case 'path': {
          const my = mine(e.who);
          let m: THREE.Vector3 | null = null;
          if (e.first)
            m = my
              ? vm.world(vm.muzzle)
              : this.views[e.who].muzzle.clone().applyMatrix4(this.views[e.who].root.matrixWorld);
          fx.path(e, m, WEAPONS[e.weapon].tracerEvery === 1 || e.id % WEAPONS[e.weapon].tracerEvery === 0);
          if (e.weapon === 'sniper') {
            const from = m || V(e.from.x, e.from.y, e.from.z);
            fx.trail(from, e.to);
          }
          if (S[e.who].team !== me.team && me.alive) {
            const p = this.camPos,
              d = V(e.to.x - e.from.x, e.to.y - e.from.y, e.to.z - e.from.z),
              l = d.length();
            if (l > 0.01) {
              d.divideScalar(l);
              const t = p
                .clone()
                .sub(e.from as THREE.Vector3)
                .dot(d);
              if (t > 0 && t <= l) {
                const q = V(e.from.x, e.from.y, e.from.z).addScaledVector(d, t),
                  r = q.distanceTo(p);
                if (r < 3.6) {
                  au?.bullet(q, e.weapon, r);
                  hap?.whizz();
                }
              }
            }
          }
          break;
        }
        case 'impact':
          if (this.camPos.distanceToSquared(e.pos as THREE.Vector3) < 70 * 70)
            fx.impact(e.pos, e.normal, e.dir, e.surface, e.weapon, e.exit);
          if (!e.exit) au?.impact(e.pos, e.surface);
          break;
        case 'hit':
          this.views[e.who].hit(e.dir);
          if (e.weapon === 'melee' && e.by !== e.who)
            fx.blood(V(e.pos.x, e.pos.y, e.pos.z), V(e.dir.x, e.dir.y, e.dir.z), 1);
          if (mine(e.who)) {
            this.hurtFx = Math.min(1, this.hurtFx + e.dmg / 55);
            hap?.hurt(e.dmg);
            if (e.by !== e.who) this.hud?.hurt(e.dir);
            au?.voice('hurt', null);
            const k = Math.min(1, e.dmg / 40) * this.s.shake;
            this.punchV.x += k * 1.1;
            this.punchV.y += (Math.random() - 0.5) * k * 1.5;
            this.punchV.z += (Math.random() - 0.5) * k * 2;
          } else if (!e.killed) au?.voice('hurt', e.pos);
          if (mine(e.by) && e.by !== e.who) {
            this.hud?.hit(e.killed);
            if (e.killed) {
              au?.killmark(e.part === 'head');
              hap?.kill();
            } else {
              au?.hitmark(e.part === 'head');
              hap?.hit();
            }
          }
          break;
        case 'kill': {
          const v = this.views[e.who],
            s = S[e.who],
            by = S[e.by];
          const f = e.weapon === 'sniper' ? 7.5 : e.weapon === 'melee' ? 4 : e.weapon === 'pistol' ? 3.2 : 4;
          if (mine(e.who)) {
            this.see(s, true);
            v.update(s, { dt: 0, time: this.time, pos: s.pos, yaw: s.yaw, pitch: s.pitch, near: false });
            this.deadT = 0;
            this.killer = e.by;
            this.dieYaw = this.camYaw;
            hap?.death();
            au?.stopFoley();
          }
          v.die(s, { x: s.pos.x, y: s.pos.y + s.height * (e.head ? 0.9 : 0.68), z: s.pos.z }, e.dir, f, w.col);
          au?.voice('death', mine(e.who) ? null : s.pos);
          this.hud?.kill(w, s, by, e.weapon, e.head, me);
          if (mine(e.by) && e.by !== e.who)
            this.hud?.pop(
              e.head ? 150 : 100,
              (e.head ? 'Head shot ' : '') +
                s.name +
                (e.dist > 40 ? ` ${Math.round(e.dist)} m` : e.wall ? ' through cover' : ''),
            );
          break;
        }
        case 'spawn': {
          const v = this.views[e.who];
          v.spawn();
          const s = S[e.who];
          if (this.a[s.id]) {
            Object.assign(this.a[s.id], this.snap(s));
            Object.assign(this.b[s.id], this.snap(s));
          }
          if (mine(e.who)) {
            this.see(s, false);
            this.input?.reset(s.yaw);
            this.eyeY = s.eye().y;
            this.killer = -1;
            this.hurtFx = 0;
            this.punch.set(0, 0, 0);
            this.punchV.set(0, 0, 0);
          }
          break;
        }
        case 'step': {
          const p = S[e.who].pos;
          if (mine(e.who)) {
            au?.step(null, e.surface, e.loud);
            if (e.loud > 0.5) hap?.step(e.loud > 0.9);
          } else au?.step(p, e.surface, e.loud, S[e.who].team !== me.team);
          if (e.loud > 0.9 && e.surface !== 'metal' && this.camPos.distanceTo(p as THREE.Vector3) < 28)
            fx.dust(p, e.surface, 0.4);
          break;
        }
        case 'reload':
          if (mine(e.who)) {
            au?.reload(S[e.who].def.id, e.empty, e.time);
            hap?.reload(S[e.who].def.id, e.empty, e.time);
          } else au?.reloadAt(S[e.who].def.id, S[e.who].pos);
          break;
        case 'bolt':
          if (mine(e.who)) {
            au?.bolt();
            hap?.bolt(S[e.who].def.boltTime);
            this.bolt = this.time + 0.4;
          } else au?.boltAt(S[e.who].pos);
          break;
        case 'dry':
          if (mine(e.who)) {
            au?.dry();
            hap?.dry();
          }
          break;
        case 'swap':
          if (mine(e.who)) au?.swap();
          break;
        case 'melee':
          if (mine(e.who)) {
            au?.swing(null);
            vm.swing();
            hap?.melee(e.hit);
          } else au?.swing(S[e.who].pos);
          break;
        case 'jump':
        case 'mantle':
          au?.body(e.type, mine(e.who) ? null : S[e.who].pos);
          if (mine(e.who)) vm.jump();
          break;
        case 'land':
          if (mine(e.who)) {
            vm.land(e.speed);
            hap?.land(e.speed);
            this.punchV.x -= e.speed * 0.07 * this.s.shake;
          }
          au?.body('land', mine(e.who) ? null : S[e.who].pos, clamp(e.speed / 7, 0.3, 1.3));
          if (e.speed > 6) fx.dust(S[e.who].pos, e.surface, 1);
          break;
        case 'slide':
          if (mine(e.who)) hap?.slide();
          au?.body('slide', mine(e.who) ? null : S[e.who].pos);
          fx.dust(S[e.who].pos, e.surface, 1.4);
          break;
        case 'phase':
          if (e.phase === 'live' && this.eyes >= 0) {
            this.hud?.big('Take the yard', `First to ${this.opt.scoreLimit}`, 2.6);
          }
          break;
        case 'over':
          if (this.eyes >= 0) {
            const win = e.winner === me.team;
            au?.track(e.winner < 0 ? 'lose' : win ? 'win' : 'lose', false);
            this.hud?.big(
              e.winner < 0 ? 'Stalemate' : win ? 'Yard taken' : 'Yard lost',
              `${w.score[me.team]} to ${w.score[1 - me.team]}`,
              8,
            );
            this.ended = 1e-6;
          }
          break;
      }
  }
  private eject(big: boolean) {
    const { vm, fx, cam } = this.st,
      p = vm.world(vm.eject),
      q = cam.quaternion,
      v = V(1.7 + Math.random() * 0.9, 1.35 + Math.random() * 0.8, 0.35 + Math.random() * 0.5).applyQuaternion(q);
    v.x += this.me.vel.x;
    v.z += this.me.vel.z;
    fx.shell(p, v, big);
  }
  private key(a: Action) {
    const I = this.input;
    if (!I) return '';
    return `<span class="key">${I.device === 'pad' ? padName(this.s.pad[a][0], I.sony) : keyName(this.s.keys[a][0] || '')}</span>`;
  }
  // -------------------------------------------------------------- picture
  private present(dt: number, k: number) {
    const { st, me } = this,
      { cam, vm, fx } = st,
      w = this.match.world,
      I = this.input,
      P: V3[] = [],
      L = w.soldiers;
    if (this.eyes >= 0) {
      const a = this.a[me.id],
        b = this.b[me.id],
        sw = me.sway();
      const yaw = I ? I.yaw : a.yaw + wrap(b.yaw - a.yaw) * k,
        pitch = I ? I.pitch : lerp(a.pitch, b.pitch, k) - me.recP - me.absorb - sw.p;
      const raw = lerp(a.y + a.h, b.y + b.h, k) - 0.17;
      this.eyeY = me.grounded && Math.abs(raw - this.eyeY) < 0.7 ? damp(this.eyeY, raw, 26, dt) : raw;
      this.rec[0] = me.recY + sw.y;
      this.rec[1] = me.absorb + me.recP + sw.p;
      const sp = Math.hypot(me.vel.x, me.vel.z),
        mv = me.grounded && me.sliding <= 0 ? sp / SPEED.walk : 0;
      this.bob += (dt * mv * SPEED.walk) / (me.sprinting ? 2.15 : 1.75);
      const amt = mv * (1 - me.ads * 0.85) * this.s.shake,
        ph = this.bob * Math.PI;
      for (const c of ['x', 'y', 'z'] as const) {
        this.punchV[c] += (-this.punch[c] * 210 - this.punchV[c] * 19) * dt;
        this.punch[c] += this.punchV[c] * dt;
      }
      const cy = Math.cos(yaw),
        sy = Math.sin(yaw),
        side = me.vel.x * cy - me.vel.z * sy;
      this.roll = damp(this.roll, -side * 0.0021 + (me.sliding > 0 ? 0.05 : 0), 9, dt);
      if (me.alive) {
        this.camPos.set(
          lerp(a.x, b.x, k) + cy * Math.sin(ph) * 0.011 * amt,
          this.eyeY - Math.abs(Math.cos(ph)) * 0.018 * amt,
          lerp(a.z, b.z, k) - sy * Math.sin(ph) * 0.011 * amt,
        );
        this.camYaw = yaw + this.rec[0];
        this.camPitch = pitch + this.rec[1];
        cam.rotation.set(
          clamp(this.camPitch + this.punch.x * 0.05, -1.55, 1.55),
          this.camYaw + this.punch.y * 0.05,
          this.roll * this.s.shake + this.punch.z * 0.05,
        );
        cam.position.copy(this.camPos);
      } else {
        this.deadT += dt;
        const v = this.views[me.id].doll,
          c = v ? V(v.p[6], v.p[7], v.p[8]) : V(me.pos.x, me.pos.y + 1, me.pos.z),
          K = L[this.killer];
        if (K && K !== me && this.deadT > 0.45)
          this.dieYaw += wrap(Math.atan2(c.x - K.pos.x, c.z - K.pos.z) - this.dieYaw) * (1 - Math.exp(-3.4 * dt));
        const e = Math.min(1, this.deadT / 0.6),
          back = lerp(0.5, 2.7, e * e * (3 - 2 * e)),
          at = c.clone().add(V(Math.sin(this.dieYaw) * back, 0.35 + e * 0.75, Math.cos(this.dieYaw) * back)),
          o = c.clone().add(V(0, 0.35, 0)),
          d = at.clone().sub(o),
          l = d.length();
        d.divideScalar(l);
        const h = w.col.cast(o, d, l + 0.25);
        if (h) at.copy(o).addScaledVector(d, Math.max(0.2, h.t - 0.25));
        this.camPos.lerp(at, 1 - Math.exp(-11 * dt));
        cam.position.copy(this.camPos);
        const t = c.sub(this.camPos);
        cam.rotation.set(Math.atan2(t.y + 0.15, Math.hypot(t.x, t.z)), Math.atan2(-t.x, -t.z), 0);
        this.camYaw = cam.rotation.y;
        this.camPitch = cam.rotation.x;
      }
      const d = me.def,
        z = d.scoped
          ? me.ads > 0.62
            ? d.zoom
            : 1 + me.ads * 0.35
          : Math.pow(d.zoom, me.ads * me.ads * (3 - 2 * me.ads)),
        kick = 1 + (me.sprintT * 0.035 + (me.sliding > 0 ? 0.06 : 0)) * (1 - me.ads),
        v0 = Math.atan(((Math.tan((this.s.fov * rad) / 2) * 9) / 16) * kick) * 2,
        target = (2 * Math.atan(Math.tan(v0 / 2) / (me.alive ? z : 1))) / rad;
      cam.fov =
        d.scoped && me.ads > 0.62 !== this.scoped
          ? target
          : damp(cam.fov, target, d.scoped && me.ads > 0.62 ? 60 : 30, dt);
      this.scoped = d.scoped && me.ads > 0.62;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      vm.hide = !me.alive || this.scoped || (w.phase === 'over' && this.ended > 3);
      if (me.alive) {
        vm.update({
          dt,
          s: me,
          wt: me.wt,
          ads: me.ads,
          lookX: -this.look.x,
          lookY: -this.look.y,
          speed: sp,
          side: clamp(side / SPEED.walk, -1.4, 1.4),
          bob: this.bob,
          vy: me.grounded ? 0 : me.vel.y,
          fovCam: cam.fov,
          time: this.time,
        });
      } else {
        vm.root.visible = false;
      }
      vm.root.visible = !vm.hide;
      vm.root.updateMatrixWorld(true);
      if (this.bolt > 0 && this.time > this.bolt) {
        this.bolt = -1;
        if (me.alive && !vm.hide) this.eject(true);
      }
      const ads = me.ads > 0.3;
      if (ads !== this.lastAds) {
        this.lastAds = ads;
        if (me.alive) this.au?.ads(ads);
      }
    }
    for (const s of L) {
      const i = s.id,
        a = this.a[i],
        b = this.b[i];
      P[i] = { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) };
      if (s === me && s.alive && this.eyes >= 0) continue;
      const near = cam.position.distanceToSquared(P[i] as THREE.Vector3) < 24 * 24;
      this.views[i].update(s, {
        dt,
        time: this.time,
        pos: P[i],
        yaw: a.yaw + wrap(b.yaw - a.yaw) * k,
        pitch: lerp(a.pitch, b.pitch, k),
        near,
      });
      this.views[i].root.updateMatrixWorld(true);
      if (!s.alive && this.views[i].dead > 1.6 && !this.pooled.has(i)) {
        this.pooled.add(i);
        const p = this.views[i].doll?.p;
        if (p) fx.pool({ x: p[6], y: p[7], z: p[8] });
      }
      if (s.alive) this.pooled.delete(i);
    }
    const c = cam.position;
    st.shadows(c, cam.rotation.y);
    fx.update(dt, c);
    this.hurtFx = damp(this.hurtFx, 0, 1.9, dt);
    const fw = V(0, 0, -1).applyQuaternion(cam.quaternion),
      ahead = w.col.cast(c, fw, 14),
      far = c.clone().addScaledVector(fw, (ahead ? ahead.t : 14) * 0.85),
      A0 = st.level.baked.ambient(c),
      A1 = st.level.baked.ambient(far),
      amb = Math.pow(A0 + 0.01, 0.68) * Math.pow(A1 + 0.01, 0.32),
      want = clamp(1.02 / Math.pow(amb + 0.08, 0.6), 0.55, 3.1) * Game.gain;
    this.expo = this.time < 0.2 ? want : damp(this.expo, want, want > this.expo ? 1.4 : 2.6, dt);
    const post = st.post;
    if (post) {
      post.u.hurt.value = this.eyes >= 0 ? this.hurtFx : 0;
      post.u.low.value = this.eyes >= 0 && me.alive ? clamp((45 - me.health) / 45, 0, 1) : 0;
      if (this.eyes >= 0 && !me.alive) post.u.low.value = 0.75;
      post.u.scope.value = this.scoped ? 1 : 0;
    }
    this.au?.listen(c, cam.rotation.y, cam.rotation.x);
    this.au?.frame(dt, w.col, me.alive ? me.health : 100, this.eyes >= 0, () => this.hap?.heart());
    this.overlay(dt);
    this.feel();
    if (this.ended > 0) {
      this.ended += dt;
      if (this.ended > 6.5 && !this.over) {
        this.over = true;
        this.onOver();
      }
    } else if (this.eyes >= 0 && w.phase === 'live') {
      const near = Math.max(...w.score) >= this.opt.scoreLimit - 8 || w.timeLeft() < 45;
      if (near) this.au?.track('tension');
      const t = Math.ceil(w.timeLeft());
      if (t <= 10 && t < this.lowBeep) {
        this.lowBeep = t;
        this.au?.uiSound('low');
      }
    }
  }
  private scoped = false;
  private pooled = new Set<number>();
  private frames = 0;
  private ft = 0;
  private fpsText = '';
  private overlay(dt: number) {
    const h = this.hud,
      me = this.me,
      w = this.match.world,
      I = this.input;
    if (!h || this.eyes < 0) return;
    this.frames++;
    this.ft += dt;
    if (this.ft > 0.5) {
      this.fps = this.frames / this.ft;
      this.frames = this.ft = 0;
      this.fpsText = this.s.showFps ? `${Math.round(this.fps)} fps` : '';
    }
    const d = me.def,
      mv = clamp(Math.hypot(me.vel.x, me.vel.z) / SPEED.walk, 0, 1.4),
      air = me.grounded ? 0 : 1.6,
      spread = (d.hipSpread + d.moveSpread * (mv + air) + me.heat * 1.2) * (1 - me.crouch * 0.25) * (1 - me.ads);
    let hint = '';
    const warm = w.phase === 'warmup';
    if (me.alive && I) {
      if (I.device === 'mouse' && !I.locked) hint = 'Click to take control';
      else if (warm) hint = '';
      else if (me.slot.ammo === 0 && me.slot.reserve === 0) hint = `${this.key('swap')}Out of ammunition`;
      else if (me.slot.ammo <= d.mag * 0.2 && me.wstate === 'ready' && me.slot.reserve > 0)
        hint = `${this.key('reload')}Reload`;
      else if (this.scoped && me.breath > 0.95 && me.steady < 0.1 && this.time < 90)
        hint = `${this.key('steady')}Hold breath`;
    }
    let foe = false;
    if (me.alive && me.ads < 0.4 && this.frames % 3 === 0) {
      const e = me.eye(),
        y = this.camYaw,
        p = this.camPitch,
        dir = { x: -Math.sin(y) * Math.cos(p), y: Math.sin(p), z: -Math.cos(y) * Math.cos(p) };
      for (const s of w.soldiers) {
        if (!s.alive || s.team === me.team) continue;
        const dx = s.pos.x - e.x,
          dy = s.pos.y + 1.1 - e.y,
          dz = s.pos.z - e.z,
          t = dx * dir.x + dy * dir.y + dz * dir.z;
        if (t < 1 || t > 50) continue;
        if (
          Math.hypot(dx - dir.x * t, dz - dir.z * t) < 0.35 &&
          Math.abs(dy - dir.y * t) < 0.85 &&
          !w.col.blocked(e, { x: s.pos.x, y: s.pos.y + 1.2, z: s.pos.z })
        )
          foe = true;
      }
      this.foe = foe;
    }
    const K = w.soldiers[this.killer];
    const t = Math.max(0, me.respawnAt - w.time);
    const dead =
      me.alive || w.phase === 'over'
        ? ''
        : K && K !== me
          ? `Killed by ${K.name}|${K.def.name}, ${Math.ceil(K.health)} health left. Back in ${Math.ceil(t)}`
          : `You fell|Back in ${Math.ceil(t)}`;
    if (warm) {
      const s = Math.ceil(w.timeLeft());
      if (s !== this.lastWarm) {
        this.lastWarm = s;
        h.big(s > 0 ? String(s) : 'Go', 'Brennick Yard', 1.05);
        this.au?.uiSound('low');
      }
    }
    h.update(dt, w, me, {
      yaw: this.camYaw,
      spread,
      vfov: this.st.cam.fov,
      scope: this.scoped ? 1 : 0,
      hint,
      onFoe: this.foe,
      board: !!I?.held2('scores'),
      dead,
      fps: this.fpsText,
      limit: this.opt.scoreLimit,
    });
  }
  private foe = false;
  private lastWarm = -1;
  /** Trigger resistance follows the gun in hand. */
  private feel() {
    const h = this.hap;
    if (!h || !this.input) return;
    if (!this.s.triggers || !this.me.alive) {
      h.hid.triggers('off', 'off');
      return;
    }
    const me = this.me,
      w = me.def.id,
      firing = me.wstate === 'ready' && this.match.world.time - me.lastShot < 0.1;
    const r: TriggerFeel =
      me.slot.ammo === 0 || me.wstate === 'reload' ? 'empty' : w === 'rifle' ? (firing ? 'rifleFire' : 'rifle') : w;
    const hp = me.health / 100;
    h.hid.light(255, 40 + 80 * hp, 20 * hp);
    h.hid.triggers(r, w === 'sniper' ? 'aimHeavy' : 'aim');
  }
  get exposure() {
    return this.expo;
  }
  get rate() {
    return this.fps;
  }
}
