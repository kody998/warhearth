import * as THREE from 'three/webgpu';
import { PRESETS, type Quality } from './gfx/renderer';
import { Assets } from './gfx/assets';
import { buildLevel, LAYER, shadowTaps, type Level } from './gfx/level';
import { LitMaterial } from './gfx/lighting';
import { Post } from './gfx/post';
import { SPEC, Viewmodel } from './gfx/viewmodel';
import { SoldierFactory, type SoldierView } from './gfx/soldiers';
import { Effects } from './gfx/effects';
import { Objects } from './gfx/objects';
import { Match } from '../sim/match';
import { TICK, SPEED } from '../sim/world';
import type { MapData } from '../sim/map';
import type { MatchOptions, SimEvent } from '../sim/types';
import type { Soldier } from '../sim/soldier';
import type { V3 } from '../sim/math';
import { BOLT_GUNS, WEAPONS, type WeaponId } from '../sim/weapons';
import { TOUGH } from '../sim/walls';
import type { Input } from './input';
import { pull, type Haptics, type TriggerFeel } from './haptics';
import type { Mixer } from './audio';
import { Hud, type Mark, type Tag } from './hud';
import { Charge } from '../sim/modes';
import { buildsOf, keyName, kitOf, PALETTES, padName, saveSettings, type Action, type Settings } from './settings';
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
/** The empty case each gun throws out as it fires, by size. Bolt and pump guns drop theirs when worked; revolvers, break-actions and launchers keep them. */
const CASE: Partial<Record<WeaponId, number>> = {
  rifle: 2,
  ak: 2,
  burst: 2,
  lmg: 1,
  dmr: 1,
  smg: 0,
  pdw: 0,
  mpistol: 0,
  pistol: 0,
  magnum: 0,
  auto12: 3,
};
/** Everything on the graphics card that outlives a single match. */
export class Stage {
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.035, 420);
  level!: Level;
  vm = new Viewmodel();
  men = new SoldierFactory();
  fx!: Effects;
  obj = new Objects();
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
  /** Swaps the ground under everything else: guns, soldiers and effects stay loaded. */
  async change(map: MapData) {
    this.post?.dispose();
    this.post = null;
    this.built = '';
    this.fx.clear();
    this.level.dispose();
    this.map = map;
    this.level = await buildLevel(map, this.assets, this.scene, { shadow: PRESETS[this.quality].shadow, props: true });
    this.fx.level = this.level;
  }
  async load(map: MapData) {
    this.map = map;
    const P = PRESETS[this.quality];
    const [level] = await Promise.all([
      buildLevel(map, this.assets, this.scene, { shadow: P.shadow, props: true }),
      this.vm.load(this.assets),
      this.men.load(this.assets),
      this.obj.load(this.assets),
    ]);
    this.level = level;
    this.cam.add(this.vm.root);
    this.fx = new Effects(null as never, level, this.quality === 'high' ? 3 : this.quality === 'medium' ? 2 : 0);
    await this.fx.load(this.assets);
    this.scene.add(this.fx.group, this.obj.group);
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
    shadowTaps.value = P.soft;
    LitMaterial.setRich(P.rich);
    this.post?.dispose();
    this.post = null;
    this.resize();
    const t = new THREE.RenderTarget(8, 8);
    this.r.setRenderTarget(t);
    this.r.render(this.scene, this.cam);
    this.r.setRenderTarget(null);
    t.dispose();
    this.post = new Post(this.r, this.scene, this.cam, this.level, { ...P, scale: 1 });
    this.post.u.vivid.value = this.level.vivid;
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
  /** How far the knees are giving, metres, and how fast. */
  private legs = 0;
  private legsV = 0;
  /** Speed ahead and to the right as the upper body has it. */
  private torso = [0, 0];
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
  /** Where each soldier was last struck, so a body falls away from the round that did it. */
  private struck = new Map<number, { p: V3; t: number }>();
  /** Whose shoulder the camera is on once you are out for the round. */
  private watching: Soldier | null = null;
  private watchAt = V();
  private zoomKick = 0;
  /** Where everyone is drawn this frame. */
  private at: V3[] = [];
  /** Who the crosshair is on, and until when their name stays up. */
  private aim: Soldier | null = null;
  private eyed = new Map<number, number>();
  private clear = new Map<number, boolean>();
  private fallen: { p: V3; t: number }[] = [];
  private ally = new THREE.Color();
  private foeC = new THREE.Color();
  private tickT = 0;
  private workN = 0;
  private flipped = false;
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
    st.obj.clear();
    st.level.breaks.mend();
    st.fx.onShell = (p, n) => au?.shell(p, n);
    st.fx.onChunk = (p, k, v) => au?.chunk(p, k, v);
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
    this.tint();
    this.a = w.soldiers.map((s) => this.snap(s));
    this.b = this.a.map((x) => ({ ...x }));
    this.events(w.drain());
    input?.reset(this.me.yaw);
    this.eyeY = this.me.eye().y;
    st.vm.hide = eyes < 0;
    st.vm.root.visible = eyes >= 0;
  }
  /** Takes the team colours from the settings. */
  tint() {
    const p = PALETTES[this.s.palette];
    this.ally.set(p.ally);
    this.foeC.set(p.foe);
  }
  /** Whether loadouts mean anything here. */
  get armed() {
    const d = this.match.world.rules.def;
    return !!d.armed && d.id !== 'long';
  }
  /** Hands the chosen loadout over, now if things are quiet or else when they are. */
  outfit() {
    const w = this.match.world,
      me = this.me,
      kit = kitOf(this.s),
      builds = buildsOf(this.s),
      same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    if (this.armed || w.phase === 'over') return;
    if (same(me.loadout, kit) && same(me.builds, builds)) {
      me.want = null;
      return;
    }
    if (me.want && same(me.want.kit, kit) && same(me.want.builds, builds)) return;
    w.rekit(me, kit, builds);
  }
  /** When a new loadout would reach your hands, in words. */
  handover() {
    const w = this.match.world,
      t = w.kitIn(this.me);
    return t === Infinity
      ? 'You get it when the next round starts.'
      : !this.me.alive
        ? 'You come back with it.'
        : t > 0
          ? 'You get it once nobody has shot at you, or you at them, for a few seconds.'
          : 'It is in your hands as soon as you go back.';
  }
  /** On the ground waiting: number keys or left and right on the pad pick what to come back with. */
  private choose() {
    const I = this.input!,
      n = this.s.kits.length;
    let i = -1;
    for (let k = 0; k < n; k++) if (I.key('Digit' + (k + 1)) || I.key('Numpad' + (k + 1))) i = k;
    if (I.device === 'pad') {
      if (I.padPressed(14)) i = (this.s.active + n - 1) % n;
      if (I.padPressed(15)) i = (this.s.active + 1) % n;
    }
    if (i < 0 || i === this.s.active) return;
    this.s.active = i;
    saveSettings(this.s);
    this.au?.uiSound('move');
    this.hap?.ui();
    this.outfit();
  }
  /** Where the laser lands. */
  private dot() {
    const { cam } = this.st,
      d = cam.getWorldDirection(V()),
      hit = this.match.world.col.cast(cam.position as V3, d as V3, 70),
      foe = this.aim?.alive ? this.at[this.aim.id] : null,
      wall = hit ? hit.t : 70,
      t = foe ? Math.min(wall, cam.position.distanceTo(foe as THREE.Vector3) - 0.35) : wall;
    if (t < 69) this.st.fx.laser(cam.position.clone().addScaledVector(d, t - 0.03), t);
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
    this.st.obj.clear();
    this.au?.stopFoley();
    this.au?.quiet();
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
    if (I && !me.alive && !this.armed && w.phase !== 'over') this.choose();
    this.acc += Math.min(dt, 0.1);
    let n = 0;
    while (this.acc >= TICK) {
      this.acc -= TICK;
      n++;
      w.soldiers.forEach((s, i) => Object.assign(this.a[i], this.b[i]));
      if (I) me.cmd = I.command(me, w.phase === 'live' && me.alive && !!w.rules.use(me));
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
      S = w.soldiers,
      torn = new Set<number>();
    for (const e of L)
      switch (e.type) {
        case 'shot': {
          if (mine(e.who)) {
            vm.shot(e.weapon);
            au?.shot(e.weapon, e.last, e.quiet);
            hap?.shot(e.weapon);
            this.shots++;
            const m = vm.world(vm.muzzle);
            fx.muzzle(m, e.dir, e.weapon, true, this.scoped, e.quiet);
            const def = WEAPONS[e.weapon],
              size = CASE[e.weapon];
            if (size !== undefined) this.eject(size);
            const k =
              (def.bolt && def.cls === 'marksman'
                ? e.weapon === 'heavy'
                  ? 4
                  : 2.4
                : e.weapon === 'pistol'
                  ? 0.7
                  : def.hold === 'shoulder'
                    ? 3.4
                    : clamp(def.recoil.up, 0.3, 2.4)) * this.s.shake;
            this.punchV.x += (Math.random() - 0.5) * k * 0.5;
            this.punchV.z += (Math.random() - 0.5) * k;
          } else {
            const v = this.views[e.who];
            v.shot(e.weapon);
            const m = v.muzzle.clone().applyMatrix4(v.root.matrixWorld);
            if (this.camPos.distanceTo(m) < 90) fx.muzzle(m, e.dir, e.weapon, false, false, e.quiet);
            au?.shotAt(e.weapon, e.origin, w.col.blocked(e.origin, this.camPos), e.quiet);
            if (w.foe(S[e.who], me) && !e.quiet) this.hud?.ping(e.who);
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
          if (BOLT_GUNS.includes(e.weapon)) {
            const from = m || V(e.from.x, e.from.y, e.from.z);
            fx.trail(from, e.to);
          }
          if (w.foe(S[e.who], me) && me.alive) {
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
        case 'ricochet':
          if (this.camPos.distanceToSquared(e.pos as THREE.Vector3) < 80 * 80)
            fx.ricochet(e.pos, e.normal, e.dir, e.surface, e.weapon);
          au?.whine(e.pos, e.surface);
          break;
        case 'launch':
          au?.fly(e.id, WEAPONS[e.weapon].hold === 'shoulder', e.p);
          break;
        case 'bounce':
          au?.clink(e.p, e.speed, e.surface);
          break;
        case 'shell':
          if (mine(e.who)) {
            au?.feed(e.time, e.last);
            hap?.reload(S[e.who].def.id, false, e.time);
          }
          break;
        case 'break': {
          const W = this.st.level.breaks.walls[e.wall];
          torn.add(e.wall);
          fx.crumble(W, e.cells, (c) => this.st.level.breaks.middle(e.wall, c), e.dir, e.hard);
          const at = this.st.level.breaks.middle(e.wall, e.cells[e.cells.length >> 1]),
            d = this.camPos.distanceTo(at as THREE.Vector3);
          au?.crumble(at, W.kind, e.cells.length);
          if (this.eyes >= 0 && d < 9 && TOUGH[W.kind]) hap?.crumble(clamp((e.cells.length / 6) * (1 - d / 9), 0.1, 1));
          break;
        }
        case 'mend':
          this.st.level.breaks.mend();
          au?.quiet();
          torn.clear();
          break;
        case 'hit':
          this.views[e.who].hit(e.dir, e.dmg, e.part);
          this.struck.set(e.who, { p: { ...e.pos }, t: w.time });
          if (e.weapon === 'melee' && e.by !== e.who)
            fx.blood(V(e.pos.x, e.pos.y, e.pos.z), V(e.dir.x, e.dir.y, e.dir.z), 1);
          if (e.by !== e.who && e.weapon !== 'blast' && !(e.weapon !== 'melee' && WEAPONS[e.weapon].round)) {
            if (!mine(e.who) && this.camPos.distanceTo(e.pos as THREE.Vector3) < 60)
              fx.slap(e.pos, e.dir, clamp(e.dmg / 24, 0.95, 1.7), e.killed, e.part === 'head');
            au?.body2(e.pos, mine(e.by), e.killed, e.weapon);
          }
          if (mine(e.who)) {
            this.hurtFx = Math.min(1, this.hurtFx + e.dmg / 42);
            hap?.hurt(e.dmg);
            if (e.by !== e.who) this.hud?.hurt(e.dir);
            au?.voice('hurt', null);
            const k = Math.min(1, e.dmg / 28) * this.s.shake;
            this.punchV.x += k * 1.25;
            this.punchV.y += (Math.random() - 0.5) * k * 1.5;
            this.punchV.z += (Math.random() - 0.5) * k * 2;
          } else if (!e.killed) au?.voice('hurt', e.pos);
          if (mine(e.by) && e.by !== e.who) {
            const head = e.part === 'head';
            this.hud?.hit(e.killed);
            this.eyed.set(e.who, this.time + 1.3);
            // The view gives a little with every round that lands, and more when one finishes the job.
            this.punchV.x += (e.killed ? 1 : 0.34) * this.s.shake;
            this.punchV.z += (Math.random() - 0.5) * (e.killed ? 1.7 : 0.75) * this.s.shake;
            this.zoomKick = Math.max(this.zoomKick, 0.3);
            if (e.killed) {
              this.zoomKick = 1;
              au?.killmark(head);
              hap?.kill(head);
            } else {
              au?.hitmark(head);
              hap?.hit(e.dmg, head);
            }
          }
          break;
        case 'kill': {
          const v = this.views[e.who],
            s = S[e.who],
            by = S[e.by];
          const f =
            e.weapon === 'blast' || (e.weapon !== 'melee' && WEAPONS[e.weapon].round)
              ? 15
              : e.weapon !== 'melee' && BOLT_GUNS.includes(e.weapon)
                ? e.weapon === 'heavy'
                  ? 14
                  : 11.5
                : e.weapon === 'melee'
                  ? 5
                  : e.weapon === 'pistol'
                    ? 4.6
                    : WEAPONS[e.weapon].pellets
                      ? 11
                      : e.weapon === 'magnum' || e.weapon === 'revolver' || e.weapon === 'dmr'
                        ? 8
                        : 6.2;
          const at = this.struck.get(e.who),
            spot =
              at && w.time - at.t < 0.05
                ? at.p
                : { x: s.pos.x, y: s.pos.y + s.height * (e.head ? 0.9 : 0.68), z: s.pos.z };
          if (mine(e.who)) {
            this.see(s, true);
            v.update(s, { dt: 0, time: this.time, pos: s.pos, yaw: s.yaw, pitch: s.pitch, near: false });
            this.deadT = 0;
            this.killer = e.by;
            this.dieYaw = this.camYaw;
            hap?.death();
            au?.stopFoley();
          }
          v.die(s, spot, e.dir, f, w.col);
          this.eyed.delete(e.who);
          if (this.eyes >= 0 && !mine(e.who) && !w.foe(s, me)) this.fallen.push({ p: { ...s.pos }, t: this.time });
          au?.voice('death', mine(e.who) ? null : s.pos);
          this.hud?.kill(w, s, by, e.weapon, e.head, me, e.bounce);
          if (mine(e.by) && e.by !== e.who)
            this.hud?.pop(
              e.head ? 150 : 100,
              (e.head ? 'Head shot ' : '') +
                s.name +
                (e.dist > 40
                  ? ` ${Math.round(e.dist)} m`
                  : e.bounce
                    ? ' off the wall'
                    : e.wall
                      ? ' through cover'
                      : ''),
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
            this.legs = this.legsV = 0;
            this.torso = [0, 0];
            this.killer = -1;
            this.watching = null;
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
            const k = e.loud * e.loud * (1 - me.ads);
            vm.step(k);
            this.legsV -= 0.17 * k;
            this.punchV.z += (S[e.who].stepSide ? 1 : -1) * 0.34 * k * this.s.shake;
          } else au?.step(p, e.surface, e.loud, w.foe(S[e.who], me));
          if (e.loud > 0.9 && e.surface !== 'metal' && this.camPos.distanceTo(p as THREE.Vector3) < 28)
            fx.dust(p, e.surface, 0.4);
          break;
        }
        case 'reload':
          if (mine(e.who)) {
            au?.reload(S[e.who].def.id, e.empty, e.time);
            hap?.reload(S[e.who].def.id, e.empty, e.time);
            // A bolt gun run dry still has the last case in it.
            if (e.empty && S[e.who].def.bolt && !S[e.who].def.shells)
              this.bolt = this.time + e.time * (SPEC[S[e.who].def.id].play?.kind === 'mag' ? 0.735 : 0.19);
          } else au?.reloadAt(S[e.who].def.id, S[e.who].pos);
          break;
        case 'bolt':
          if (mine(e.who)) {
            const pump = S[e.who].def.id === 'pump';
            au?.bolt(pump, S[e.who].def.boltTime);
            if (pump) hap?.rack();
            else hap?.bolt(S[e.who].def.boltTime);
            this.bolt = this.time + (pump ? 0.2 : S[e.who].def.boltTime * 0.38);
          } else au?.boltAt(S[e.who].pos, S[e.who].def.id === 'pump', S[e.who].def.boltTime);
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
        case 'rekit':
          if (mine(e.who)) {
            au?.swap();
            hap?.rack();
            this.hud?.pop(0, `${this.s.kits[this.s.active].name} in hand`);
          }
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
          if (mine(e.who)) {
            vm.jump();
            this.legsV -= e.type === 'jump' ? 0.5 : 0.35;
          }
          break;
        case 'land':
          if (mine(e.who)) {
            vm.land(e.speed);
            hap?.land(e.speed);
            this.legsV -= clamp(e.speed * 0.27, 0.5, 4);
            this.punchV.x -= e.speed * 0.1 * this.s.shake;
            this.punchV.z += (Math.random() - 0.5) * e.speed * 0.16 * this.s.shake;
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
          if (this.eyes < 0) break;
          if (e.phase === 'live') {
            this.lowBeep = 99;
            this.hud?.big(w.rules.def.name, this.goal(), 3);
          }
          if (e.phase === 'warmup') {
            this.lastWarm = -1;
            fx.clear();
            if (this.flipped !== w.rules.flip) {
              this.flipped = w.rules.flip;
              this.hud?.pop(0, 'Sides swapped');
            }
          }
          break;
        case 'round':
          if (this.eyes >= 0) {
            const won = e.winner === me.team;
            if (Math.max(...w.score) < this.opt.scoreLimit) {
              this.hud?.big(
                e.winner < 0 ? 'Round drawn' : won ? 'Round won' : 'Round lost',
                `${e.why}. ${w.score[me.team]} to ${w.score[1 - me.team]}`,
                4.4,
              );
              au?.news(won);
            }
          }
          break;
        case 'award':
          if (mine(e.who)) this.hud?.pop(e.pts, e.text);
          break;
        case 'zone':
          if (this.eyes < 0) break;
          if (!e.label) {
            this.hud?.big('Ground moved', '', 1.6);
            au?.news(true);
          } else if (e.team >= 0) {
            if (w.rules.def.id === 'points') au?.news(e.team === me.team);
          }
          break;
        case 'use':
          this.workN = 0;
          this.workT = 0;
          break;
        case 'item': {
          const s = S[e.who] as Soldier | undefined,
            own = !!s && mine(e.who),
            good = !!s && s.team === me.team;
          if (e.what === 'take' || e.what === 'return') au?.lift(own ? null : e.p);
          if (own) hap?.work();
          if (this.eyes < 0 || e.kind === 'case') break;
          const who = own ? 'You' : (s?.name ?? '');
          if (e.kind === 'can') {
            const yours = e.team === me.team;
            const t =
              e.what === 'take'
                ? `${who} took ${yours ? 'your' : 'their'} can`
                : e.what === 'drop'
                  ? `${yours ? 'Your' : 'Their'} can was dropped`
                  : e.what === 'return'
                    ? `${yours ? 'Your' : 'Their'} can is back`
                    : `${who} brought it home`;
            this.hud?.note(t, e.what === 'return' ? yours : good);
            if (e.what === 'score' || e.what === 'take') au?.news(good);
          } else if (e.what === 'plant') {
            this.hud?.big('Charge set', good ? 'Guard it' : 'Cut it before it goes', 2.4);
            au?.news(good);
          } else if (e.what === 'drop' && good) this.hud?.note('The charge is down', false);
          else if (e.what === 'take' && good) this.hud?.note(`${who} picked up the charge`, true);
          break;
        }
        case 'boom': {
          fx.blast(e.p, e.weapon ? e.r * 1.05 : 9, e.n);
          au?.blast(e.p, e.weapon ? clamp(e.r / 9, 0.45, 0.8) : 1);
          au?.land(e.id);
          const d = this.camPos.distanceTo(e.p as THREE.Vector3),
            k = e.weapon ? clamp(1.05 - d / (e.r * 3.2), 0, 0.75) : clamp(1.25 - d / 42, 0.12, 1);
          this.punchV.x += 7 * k * this.s.shake;
          this.punchV.y += (Math.random() - 0.5) * 9 * k * this.s.shake;
          this.punchV.z += (Math.random() - 0.5) * 12 * k * this.s.shake;
          if (this.eyes >= 0 && k > 0.05) hap?.blast(k);
          break;
        }
        case 'over':
          if (this.eyes >= 0) {
            const r = w.result(me),
              [a, b] = w.standing(me);
            au?.track(r > 0 ? 'win' : 'lose', false);
            this.hud?.big(r === 0 ? 'Stalemate' : r > 0 ? 'Ground taken' : 'Ground lost', `${a} to ${b}`, 8);
            this.ended = 1e-6;
          }
          break;
      }
    for (const id of torn) {
      const b = w.broken.get(id);
      if (b) this.st.level.breaks.show(id, b.gone);
    }
  }
  private eject(size: number) {
    const { vm, fx, cam } = this.st,
      p = vm.port(),
      q = cam.quaternion,
      v = V(1.35 + Math.random() * 0.8, 1.2 + Math.random() * 0.8, 0.15 - Math.random() * 0.6).applyQuaternion(q);
    v.x += this.me.vel.x;
    v.z += this.me.vel.z;
    fx.shell(p, v, size);
  }
  private workT = 0;
  /** What to do, in one line, when play starts. */
  private goal() {
    const w = this.match.world,
      R = w.rules,
      n = this.opt.scoreLimit;
    if (R instanceof Charge) return R.attackers === this.me.team ? 'Plant the charge at A or B' : 'Defend A and B';
    if (R.def.id === 'elim') return 'One life. Last side standing';
    if (R.def.id === 'fuel') return 'Bring their can home';
    if (R.def.id === 'points') return `Hold A, B and C. First to ${n}`;
    if (R.def.id === 'ground') return `Hold the marked ground. First to ${n}`;
    if (R.def.id === 'salvage') return `Pick up what falls. First to ${n}`;
    if (R.def.id === 'ladder') return `${n} rungs. Each kill is the next gun`;
    return `First to ${n}`;
  }
  /** Everything worth finding, projected to the screen. Off-screen things sit at its edge. */
  private marks(): Mark[] {
    const w = this.match.world,
      me = this.me,
      R = w.rules,
      cam = this.st.cam,
      out: Mark[] = [],
      add = (id: string, p: V3, up: number, label: string, cls: string, edge = true, far = true) => {
        const q = V(p.x, p.y + up, p.z),
          d = q.distanceTo(cam.position),
          s = q.clone().applyMatrix4(cam.matrixWorldInverse),
          back = s.z > -0.05;
        q.project(cam);
        let x = back ? -q.x : q.x,
          y = back ? -q.y : q.y;
        const lx = 0.9,
          ly = 0.78,
          over = Math.max(Math.abs(x) / lx, Math.abs(y) / ly);
        if (back || over > 1) {
          if (!edge) return;
          const k = back ? 1 / Math.max(over, 0.001) : 1 / over;
          x *= k;
          y *= k;
        }
        // Fades under the sights so it never hides a target.
        const mid = Math.hypot(x * cam.aspect, y),
          a = me.alive && me.ads > 0.4 ? clamp((mid - 0.12) * 4, 0.12, 0.8) : clamp(0.35 + mid * 2.4, 0.35, 0.95);
        out.push({
          id,
          x: ((x + 1) / 2) * innerWidth,
          y: ((1 - y) / 2) * innerHeight,
          label,
          sub: far && d > 4 ? `${Math.round(d)} m` : '',
          cls,
          p,
          a,
        });
      },
      side = (t: number) => (t < 0 || R.def.solo ? '' : t === me.team ? 'ally' : 'foe');
    const set = R instanceof Charge && R.charge?.state === 'set';
    R.zones.forEach((z, i) => {
      if (set) return;
      add('z' + i + z.label, z.p, 1.7, z.label, side(z.owner) + (z.contested ? ' hot' : ''));
    });
    for (const i of R.items) {
      const up = i.state === 'carried' ? 2.15 : 0.75,
        mine = i.carrier === me.id;
      if (mine || i.state === 'gone') continue;
      if (i.kind === 'case') {
        if (V(i.p.x, i.p.y, i.p.z).distanceTo(cam.position) < 32)
          add('i' + i.id, i.p, 0.6, '◆', 'case ' + side(i.team), false, false);
      } else if (i.kind === 'can') {
        const own = i.team === me.team,
          t =
            i.state === 'home'
              ? own
                ? 'Your can'
                : 'Take'
              : i.state === 'down'
                ? own
                  ? 'Return'
                  : 'Take'
                : own
                  ? 'Stop them'
                  : 'Escort';
        // A stolen can is only called out while someone on your side could see it.
        if (i.state === 'carried' && own && w.time % 4 > 1.2) continue;
        add('i' + i.id, i.p, up, t, side(i.team));
      } else if (i.state === 'set')
        add('i' + i.id, i.p, up, 'AB'[(R as Charge).site] || 'Charge', side(i.team) + ' hot');
      else if (i.team === me.team) add('i' + i.id, i.p, up, i.state === 'down' ? 'Pick up' : 'Charge', 'ally');
    }
    return out;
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
      const stride = me.sprinting ? 2.15 : me.crouch > 0.5 ? 1.5 : 1.75;
      this.bob += (dt * mv * SPEED.walk) / stride;
      // Kept in time with the boots, so the head drops as each one lands and not somewhere near it.
      if (mv > 0.2) {
        let off = (me.stepSide + Math.min(1, me.stepDist / stride) - this.bob) % 2;
        if (off > 1) off -= 2;
        if (off < -1) off += 2;
        this.bob += off * (1 - Math.exp(-9 * dt));
      }
      const amt = mv * (1 - me.ads * 0.85) * this.s.shake,
        ph = this.bob * Math.PI;
      for (const c of ['x', 'y', 'z'] as const) {
        this.punchV[c] += (-this.punch[c] * 210 - this.punchV[c] * 19) * dt;
        this.punch[c] += this.punchV[c] * dt;
      }
      const cy = Math.cos(yaw),
        sy = Math.sin(yaw),
        side = me.vel.x * cy - me.vel.z * sy,
        ahead = -me.vel.x * sy - me.vel.z * cy;
      // Head and hands trail the legs when they start, stop or change their mind.
      this.torso[0] = damp(this.torso[0], ahead, 8, dt);
      this.torso[1] = damp(this.torso[1], side, 8, dt);
      const push: [number, number] = [ahead - this.torso[0], side - this.torso[1]];
      for (let n = Math.max(1, Math.ceil(dt / 0.006)), i = 0, h = dt / n; i < n; i++) {
        this.legsV += (-this.legs * 150 - this.legsV * 17.5) * h;
        this.legs += this.legsV * h;
      }
      this.roll = damp(this.roll, -side * 0.0021 + (me.sliding > 0 ? 0.05 : 0), 9, dt);
      if (me.alive) {
        // Down fast as the weight comes onto a foot, up slowly off it.
        const u = (ph / Math.PI) % 1,
          w0 = u < 0.36 ? (u / 0.36) * 0.5 : 0.5 + ((u - 0.36) / 0.64) * 0.5,
          sink = 0.5 - 0.5 * Math.cos(w0 * Math.PI * 2),
          sway = Math.sin(ph) * 0.012 * amt;
        this.camPos.set(
          lerp(a.x, b.x, k) + cy * sway,
          this.eyeY - (sink * 0.02 + 0.004) * amt + clamp(this.legs, -0.3, 0.05) * (0.4 + 0.6 * this.s.shake),
          lerp(a.z, b.z, k) - sy * sway,
        );
        this.camYaw = yaw + this.rec[0];
        this.camPitch = pitch + this.rec[1];
        // The chin follows the knees down; steadier behind the sights.
        const nod = clamp(this.legs, -0.3, 0.05) * 0.22 * (1 - me.ads * 0.8) * this.s.shake;
        cam.rotation.set(
          clamp(this.camPitch + this.punch.x * 0.05 + nod, -1.55, 1.55),
          this.camYaw + this.punch.y * 0.05,
          (this.roll - push[1] * 0.0022 * (1 - me.ads) - Math.sin(ph) * 0.0021 * amt * me.sprintT) * this.s.shake +
            this.punch.z * 0.05,
        );
        cam.position.copy(this.camPos);
      } else {
        this.deadT += dt;
        const v = this.views[me.id].doll,
          c = v ? V(v.p[6], v.p[7], v.p[8]) : V(me.pos.x, me.pos.y + 1, me.pos.z),
          K = L[this.killer];
        if (K && K !== me && this.deadT > 0.45)
          this.dieYaw += wrap(Math.atan2(c.x - K.pos.x, c.z - K.pos.z) - this.dieYaw) * (1 - Math.exp(-3.4 * dt));
        const out = w.rules.def.rounds && w.phase === 'live' && this.deadT > 2.8;
        if (out && (!this.watching?.alive || I?.pressed('fire'))) {
          const mates = L.filter((s) => s.alive && s !== me && !w.foe(s, me)),
            i = this.watching ? mates.indexOf(this.watching) : -1;
          this.watching = mates[(i + 1) % Math.max(1, mates.length)] || null;
          if (this.watching) this.watchAt.set(0, -99, 0);
        }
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
        const W = this.watching;
        if (W) this.shoulder(W, k, dt);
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
        target =
          (2 * Math.atan(Math.tan(v0 / 2) / (me.alive ? z * (1 + 0.035 * this.zoomKick * this.s.shake) : 1))) / rad;
      this.zoomKick = damp(this.zoomKick, 0, 11, dt);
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
          push,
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
      if (me.alive && me.slot.build.laser && me.sprintT < 0.4 && me.wstate === 'ready') this.dot();
      if (this.bolt > 0 && this.time > this.bolt) {
        this.bolt = -1;
        if (me.alive && !vm.hide) this.eject(me.def.id === 'pump' ? 3 : 1);
      }
      const ads = me.ads > 0.3;
      if (ads !== this.lastAds) {
        this.lastAds = ads;
        if (me.alive) this.au?.ads(ads);
      }
    }
    this.at = P;
    const mine0 = this.eyes >= 0;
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
      const foe = w.foe(s, me),
        c = foe ? this.foeC : this.ally,
        rim = mine0 && s !== me && s.alive && !(foe && this.opt.hard) ? this.s.glow * (foe ? 1 : 0.8) : 0;
      this.views[i].rim.set(c.r, c.g, c.b, damp(this.views[i].rim.w, rim, 9, dt));
      this.views[i].root.updateMatrixWorld(true);
      if (!s.alive && this.views[i].dead > 1.6 && !this.pooled.has(i)) {
        this.pooled.add(i);
        const p = this.views[i].doll?.p;
        if (p) fx.pool({ x: p[6], y: p[7], z: p[8] });
      }
      if (s.alive) this.pooled.delete(i);
    }
    const R = w.rules;
    st.obj.update(R.items, R.zones, L, me.team, !!R.def.solo, this.time, R instanceof Charge ? R.fuse() : 0);
    this.charge(dt);
    const c = cam.position;
    fx.rounds(w.rounds, k, TICK, dt, (r) =>
      r.who === me.id && this.eyes >= 0
        ? vm.world(vm.muzzle)
        : this.views[r.who].muzzle.clone().applyMatrix4(this.views[r.who].root.matrixWorld),
    );
    for (const r of w.rounds) this.au?.flying(r.id, r.p);
    st.level.breaks.update(dt);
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
      // Your own death drains the picture; a team mate's view after it does not.
      if (this.eyes >= 0 && !me.alive && !this.watching) post.u.low.value = 0.75;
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
      const D = w.rules.def,
        set = w.rules instanceof Charge && w.rules.charge?.state === 'set',
        near = D.rounds
          ? set || w.timeLeft() < 25
          : Math.max(...w.standing(me)) >= this.opt.scoreLimit * 0.88 || w.timeLeft() < 45;
      if (near) this.au?.track('tension');
      const t = Math.ceil(w.timeLeft());
      if (!set && t <= 10 && t < this.lowBeep) {
        this.lowBeep = t;
        this.au?.uiSound('low');
      }
    }
  }
  /** Behind and above a team mate, looking where they look. */
  private shoulder(s: Soldier, k: number, dt: number) {
    const a = this.a[s.id],
      b = this.b[s.id],
      cam = this.st.cam,
      yaw = a.yaw + wrap(b.yaw - a.yaw) * k,
      pit = clamp(lerp(a.pitch, b.pitch, k), -0.6, 0.5),
      head = V(lerp(a.x, b.x, k), lerp(a.y + a.h, b.y + b.h, k) + 0.18, lerp(a.z, b.z, k)),
      cut = this.watchAt.y < -50;
    this.dieYaw = cut ? yaw : this.dieYaw + wrap(yaw - this.dieYaw) * (1 - Math.exp(-9 * dt));
    this.camPitch = cut ? pit : damp(this.camPitch, pit, 9, dt);
    const y = this.dieYaw,
      p = this.camPitch,
      d = V(
        Math.sin(y) * Math.cos(p) + Math.cos(y) * 0.28,
        -Math.sin(p) + 0.12,
        Math.cos(y) * Math.cos(p) - Math.sin(y) * 0.28,
      ).normalize(),
      h = this.match.world.col.cast(head, d, 2.5),
      at = head.addScaledVector(d, h ? Math.max(0.25, h.t - 0.22) : 2.3);
    if (cut) this.watchAt.copy(at);
    else this.watchAt.lerp(at, 1 - Math.exp(-18 * dt));
    this.camPos.copy(this.watchAt);
    cam.position.copy(this.watchAt);
    cam.rotation.set(p - 0.04, y, 0);
  }
  /** Timer clicks from the charge, and the sounds of hands working on it. */
  private charge(dt: number) {
    const w = this.match.world,
      R = w.rules;
    if (!(R instanceof Charge) || w.phase === 'over') return;
    const f = R.fuse();
    if (f > 0 && R.charge) {
      this.tickT -= dt;
      if (this.tickT <= 0) {
        const hurry = 1 - f / 40;
        this.tickT = f > 20 ? 1 : f > 10 ? 0.5 : f > 4 ? 0.25 : 0.125;
        this.au?.tick(R.charge.p, hurry);
        if (this.eyes >= 0 && this.camPos.distanceTo(R.charge.p as THREE.Vector3) < 6) this.hap?.tick();
      }
    }
    const s = w.soldiers.find((q) => q.alive && q.use > 0);
    if (s?.useKind) {
      this.workT -= dt;
      if (this.workT <= 0) {
        this.workT = 0.62;
        this.au?.work(s.useKind, this.workN++, s === this.me ? null : s.pos);
        if (s === this.me) this.hap?.work();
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
      else if (me.use <= 0 && w.phase === 'live' && w.rules.use(me))
        hint = `${this.key('use')}Hold to ${w.rules.use(me)!.kind === 'plant' ? 'plant the charge' : 'cut the charge'}`;
      else if (me.slot.ammo === 0 && me.slot.reserve === 0)
        hint = w.rules.def.armed ? `${this.key('melee')}Strike` : `${this.key('swap')}Out of ammunition`;
      else if (me.slot.ammo <= d.mag * 0.2 && me.wstate === 'ready' && me.slot.reserve > 0)
        hint = `${this.key('reload')}Reload`;
      else if (this.scoped && me.breath > 0.95 && me.steady < 0.1 && this.time < 90)
        hint = `${this.key('steady')}Hold breath`;
    }
    if (this.frames % 2 === 0) this.sight();
    const K = w.soldiers[this.killer];
    const t = Math.max(0, me.respawnAt - w.time);
    const back = w.rules.def.rounds ? 'Out until the next round' : `Back in ${Math.ceil(t)}`;
    const dead =
      me.alive || w.phase === 'over' || w.phase === 'between' || this.watching
        ? ''
        : K && K !== me
          ? `Killed by ${K.name}|${K.def.name}, ${Math.ceil(K.health)} health left. ${back}`
          : `You fell|${back}`;
    if (warm) {
      const s = Math.ceil(w.timeLeft());
      if (s !== this.lastWarm) {
        this.lastWarm = s;
        const R = w.rules;
        h.big(
          s > 0 ? String(s) : 'Go',
          R.def.rounds ? `Round ${R.round}. ${this.goal()}` : `${R.def.name} at ${this.st.map.name}`,
          1.05,
        );
        this.au?.uiSound('low');
      }
    }
    h.update(dt, w, me, {
      yaw: this.camYaw,
      spread,
      vfov: this.st.cam.fov,
      scope: this.scoped ? 1 : 0,
      hint,
      aim: !this.aim ? '' : w.foe(this.aim, me) ? 'foe' : 'ally',
      tags: w.phase === 'over' ? [] : this.tags(),
      kits:
        me.alive || this.armed || w.phase === 'over' || !I
          ? null
          : {
              names: this.s.kits.map((k) => k.name),
              guns: this.s.kits.map((k) => WEAPONS[k.guns[0]].name),
              active: this.s.active,
              hint:
                I.device === 'pad'
                  ? `${padName(14, I.sony)} ${padName(15, I.sony)} to choose`
                  : `${this.key('kit')}Change guns`,
            },
      next: me.alive && me.want ? `${this.s.kits[this.s.active].name} next` : '',
      board: !!I?.held2('scores'),
      dead,
      fps: this.fpsText,
      limit: this.opt.scoreLimit,
      status: this.watching ? `Watching ${this.watching.name}` : w.phase === 'live' ? w.rules.status(me) : '',
      marks: w.phase === 'over' ? [] : this.marks(),
      work: me.use > 0 ? { text: me.useKind === 'plant' ? 'Planting' : 'Cutting', k: me.use } : null,
      watching: this.watching,
    });
  }
  private lastWarm = -1;
  /** Finds who the crosshair is on. Anything solid in the way and it is on nobody. */
  private sight() {
    const me = this.me,
      w = this.match.world;
    this.aim = null;
    if (!me.alive) return;
    const e = me.eye(),
      y = this.camYaw,
      p = this.camPitch,
      dir = { x: -Math.sin(y) * Math.cos(p), y: Math.sin(p), z: -Math.cos(y) * Math.cos(p) },
      reach = me.ads > 0.6 ? 45 + me.def.zoom * 25 : 50;
    let best = reach;
    for (const s of w.soldiers) {
      if (!s.alive || s === me) continue;
      const dx = s.pos.x - e.x,
        dy = s.pos.y + s.height * 0.55 - e.y,
        dz = s.pos.z - e.z,
        t = dx * dir.x + dy * dir.y + dz * dir.z;
      if (t < 1 || t > best) continue;
      const wide = 0.33 + t * 0.004;
      if (
        Math.hypot(dx - dir.x * t, dz - dir.z * t) < wide &&
        Math.abs(dy - dir.y * t) < s.height * 0.55 + t * 0.004 &&
        !w.col.blocked(e, { x: s.pos.x, y: s.pos.y + s.height * 0.72, z: s.pos.z })
      ) {
        best = t;
        this.aim = s;
      }
    }
    if (this.aim) this.eyed.set(this.aim.id, Math.max(this.eyed.get(this.aim.id) || 0, this.time + 0.45));
  }
  /** Names over heads. Your own side is always marked, faintly through walls; an enemy only while you are looking right at them. */
  private tags(): Tag[] {
    const w = this.match.world,
      me = this.me,
      from = this.watching || me,
      { cam } = this.st,
      out: Tag[] = [],
      n = w.soldiers.length,
      sharp = me.alive ? me.ads : 0;
    const add = (
      id: string,
      p: V3,
      up: number,
      f: (d: number, mid: number) => Omit<Tag, 'id' | 'x' | 'y' | 'k'> | null,
    ) => {
      const q = V(p.x, p.y + up, p.z),
        d = q.distanceTo(cam.position);
      if (q.clone().applyMatrix4(cam.matrixWorldInverse).z > -0.3) return;
      q.project(cam);
      if (Math.abs(q.x) > 1.05 || Math.abs(q.y) > 1.05) return;
      const t = f(d, Math.hypot(q.x * cam.aspect, q.y)),
        x = ((q.x + 1) / 2) * innerWidth,
        y = ((1 - q.y) / 2) * innerHeight;
      // Never over the score and the clock.
      if (y < innerHeight * 0.115 && Math.abs(x - innerWidth / 2) < innerHeight * 0.25) return;
      if (t && t.a > 0.02)
        out.push({
          id,
          x,
          y,
          k: clamp(1.06 - d * 0.009, 0.72, 1),
          ...t,
        });
    };
    for (const s of w.soldiers) {
      const p = this.at[s.id];
      if (!p || !s.alive || s === from) continue;
      const foe = w.foe(s, me);
      if (foe) {
        const left = (this.eyed.get(s.id) || 0) - this.time;
        if (this.opt.hard || left <= 0 || !me.alive) continue;
      }
      // One look per soldier every few frames is plenty.
      if (!this.clear.has(s.id) || this.frames % n === s.id)
        this.clear.set(s.id, !w.col.blocked(cam.position as V3, { x: p.x, y: p.y + s.height * 0.9, z: p.z }));
      const seen = this.clear.get(s.id)!;
      add('t' + s.id, p, s.height + 0.24, (d, mid) => {
        if (foe)
          return seen
            ? { a: clamp((this.eyed.get(s.id)! - this.time) * 5, 0, 1), name: s.name, hp: s.health, cls: 'foe' }
            : null;
        const T = this.s.tags;
        if (!T || (T === 1 && (d > 20 || !seen))) return null;
        // Out of the way of the sights, so a friend never hides a target.
        const hush = lerp(1, clamp(0.12 + (mid - 0.1) * 2.2, 0.12, 1), sharp);
        return {
          a: (seen ? clamp(1.15 - d / 160, 0.6, 1) : 0.42) * hush,
          name: seen && (d < 32 || mid < 0.16) ? s.name : '',
          hp: -1,
          cls: 'ally',
        };
      });
    }
    this.fallen = this.fallen.filter((f) => this.time - f.t < 3.4);
    for (const f of this.fallen)
      add('d' + f.t, f.p, 0.9, () => ({
        a: clamp((3.4 - (this.time - f.t)) * 1.4, 0, 0.9),
        name: '',
        hp: -1,
        cls: 'ally down',
      }));
    return out;
  }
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
    const r: TriggerFeel = me.slot.ammo === 0 || (me.wstate === 'reload' && !me.def.shells) ? 'empty' : pull(w, firing);
    const hp = me.health / 100;
    h.hid.light(255, 40 + 80 * hp, 20 * hp);
    h.hid.triggers(r, me.def.scoped || me.def.hold === 'shoulder' || w === 'lmg' ? 'aimHeavy' : 'aim');
  }
  get exposure() {
    return this.expo;
  }
  get rate() {
    return this.fps;
  }
}
