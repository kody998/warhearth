import * as THREE from 'three/webgpu';
import { S, type N } from './tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { LitMaterial } from './lighting';
import { LIGHT } from '../../shared/faces';
import type { Level } from './level';
const {
  pass,
  mrt,
  output,
  normalView,
  packNormalToRGB,
  unpackRGBToNormal,
  velocity,
  sample,
  vec2,
  vec3,
  vec4,
  float,
  Fn,
  uniform,
  mix,
  smoothstep,
  clamp,
  max,
  min,
  dot,
  exp,
  pow,
  screenUV,
  screenCoordinate,
  screenSize,
  normalize,
  Loop,
  int,
  interleavedGradientNoise,
  luminance,
  texture,
  time,
  length,
  fract,
  sin,
  step,
  getViewPosition,
  convertToTexture,
  acesFilmicToneMapping,
  sRGBTransferOETF,
  frameId,
} = S;
export interface PostOpts {
  ao: number;
  taa: boolean;
  bloom: boolean;
  rays: number;
  scale: number;
}
/** Scene pass → ambient occlusion → haze and light shafts → temporal AA → bloom → grade. Build it after the static shadow map exists. */
export class Post {
  pipe: THREE.RenderPipeline;
  readonly u = {
    exposure: uniform(1),
    hurt: uniform(0),
    low: uniform(0),
    scope: uniform(0),
    aspect: uniform(1.78),
    fade: uniform(1),
    camW: uniform(new THREE.Matrix4()),
    camP: uniform(new THREE.Vector3()),
    invP: uniform(new THREE.Matrix4()),
    rays: uniform(1),
    /** 1 on a bright map: more colour, thinner haze. */ vivid: uniform(0),
  };
  scene: N;
  private parts: N[] = [];
  constructor(
    r: THREE.WebGPURenderer,
    scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    private level: Level,
    o: PostOpts,
  ) {
    const u = this.u,
      P = (this.pipe = new THREE.RenderPipeline(r)),
      S = (this.scene = pass(scene, camera, { samples: 0 }));
    if (o.scale !== 1) S.setResolutionScale(o.scale);
    const tgt: N = { output };
    if (o.ao) tgt.normal = packNormalToRGB(normalView);
    if (o.taa) tgt.velocity = velocity;
    if (o.ao || o.taa) {
      const m = mrt(tgt),
        B = new THREE.BlendMode(THREE.NormalBlending);
      m.setBlendMode('normal', B);
      m.setBlendMode('velocity', B);
      S.setMRT(m);
    }
    if (o.ao) S.getTexture('normal').type = THREE.UnsignedByteType;
    const color = S.getTextureNode('output'),
      depth = S.getTextureNode('depth');
    let occ: N = float(1);
    if (o.ao) {
      const nrm = S.getTextureNode('normal'),
        a = ao(
          depth,
          sample((uv: N) => unpackRGBToNormal(nrm.sample(uv))),
          camera,
        ) as N;
      a.resolutionScale = 0.5;
      a.radius.value = 0.85;
      a.thickness.value = 0.7;
      a.distanceExponent.value = 1.5;
      a.scale.value = 1.3;
      a.samples.value = o.ao;
      a.useTemporalFiltering = o.taa;
      occ = a.getTextureNode().sample(screenUV).r;
      this.parts.push(a);
    }
    const L = LIGHT.sunDir,
      sun = vec3(L.x, L.y, L.z),
      sunC = vec3(LIGHT.sun[0], LIGHT.sun[1] * 0.9, LIGHT.sun[2]),
      shadowM = uniform(level.sun.shadow.matrix),
      map = level.sun.shadow.map;
    const shadowTex = map ? texture(map.depthTexture) : null;
    const lit = Fn(() => {
      const c = color.rgb.toVar(),
        d = depth.r.toVar(),
        vp = getViewPosition(screenUV, d, u.invP).toVar(),
        wp = u.camW.mul(vec4(vp, 1)).xyz.toVar(),
        ray = wp.sub(u.camP).toVar(),
        len = length(ray).toVar(),
        dir = ray.div(len).toVar(),
        dist = min(len, 260),
        sky = step(0.99999, d);
      if (o.ao) {
        const a = mix(occ, float(1), smoothstep(0.8, 4, luminance(c)).mul(0.8)).toVar();
        c.mulAssign(mix(vec3(a), vec3(1), sky));
      }
      const mu = max(dot(dir, sun), 0).toVar(),
        g = pow(mu, 5).mul(0.75).add(pow(mu, 48).mul(0.9)).clamp(0, 1),
        hz = float(1)
          .sub(exp(dist.mul(-0.0048)))
          .mul(sky.oneMinus());
      c.assign(
        mix(
          c,
          mix(vec3(0.6, 0.66, 0.74), vec3(1.85, 1.45, 1.15), g).mul(0.42),
          hz.mul(mix(float(0.85), float(0.5), u.vivid)),
        ),
      );
      if (o.rays && shadowTex) {
        const m = min(len, 46).toVar(),
          j = interleavedGradientNoise(screenCoordinate.xy.add(float(frameId.mod(32)).mul(5.588238))).toVar(),
          acc = float(0).toVar();
        Loop({ start: int(0), end: int(o.rays), type: 'int', condition: '<' }, ({ i }: N) => {
          const p = u.camP.add(dir.mul(m.mul(float(i).add(j).div(o.rays)))).toVar(),
            s = shadowM.mul(vec4(p, 1)).xyz.toVar();
          acc.addAssign(
            shadowTex
              .sample(vec2(s.x, s.y.oneMinus()))
              .compare(s.z.sub(0.0006))
              .mul(exp(p.y.mul(-0.07))),
          );
        });
        c.addAssign(sunC.mul(acc.div(o.rays)).mul(m).mul(0.00062).mul(pow(mu, 4).mul(1.7).add(0.42)).mul(u.rays));
      }
      return vec4(c, 1);
    })();
    let out: N;
    if (o.taa) {
      out = traa(lit, depth, S.getTextureNode('velocity'), camera);
      this.parts.push(out);
    } else out = convertToTexture(lit);
    const glow = o.bloom ? (bloom(out, 0.3, 0.68, 1.7) as N) : null;
    if (glow) this.parts.push(glow);
    const graded = Fn(() => {
      const uv0 = screenUV,
        q = uv0.sub(0.5).mul(vec2(u.aspect, 1)),
        r2 = dot(q, q).toVar();
      let c: N = out.sample ? out.sample(uv0).rgb : out.rgb;
      if (o.taa && out.getTextureNode) c = out.getTextureNode().sample(uv0).rgb;
      if (o.taa) {
        const T = out.getTextureNode ? out.getTextureNode() : out,
          px = vec2(1).div(screenSize),
          b = T.sample(uv0.add(vec2(px.x, 0)))
            .rgb.add(T.sample(uv0.sub(vec2(px.x, 0))).rgb)
            .add(T.sample(uv0.add(vec2(0, px.y))).rgb)
            .add(T.sample(uv0.sub(vec2(0, px.y))).rgb)
            .mul(0.25);
        c = clamp(c.add(c.sub(b).mul(0.32)), 0, 60);
      }
      if (glow) c = c.add(glow.rgb);
      c = acesFilmicToneMapping(c, u.exposure).toVar();
      const pre = luminance(c);
      // Full contrast in the light, less in the shadows, so a dark room stays readable against a bright door.
      c = pow(max(c, 0), vec3(mix(float(0.94), float(1.04), smoothstep(0, 0.24, pre))));
      c = max(mix(vec3(luminance(c)), c, mix(float(1.06), float(1.24), u.vivid)), 0);
      c = mix(c, c.mul(vec3(0.9, 1.0, 1.07)), smoothstep(0.4, 0.02, pre).mul(0.75));
      c = mix(c, c.mul(vec3(1.05, 1.0, 0.92)), smoothstep(0.35, 0.95, pre).mul(0.7));
      c = c.mul(mix(float(1), float(0.6), smoothstep(0.14, 1.05, r2).mul(u.scope.oneMinus())));
      const l = luminance(c),
        n = fract(sin(dot(screenCoordinate.xy.add(fract(time).mul(97)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(
          0.5,
        );
      const edge = smoothstep(0.16, 0.95, r2);
      c = mix(c, vec3(l).mul(vec3(1.0, 0.84, 0.82)), u.low.mul(0.7));
      c = mix(
        c,
        vec3(l)
          .mul(vec3(0.62, 0.05, 0.035))
          .add(vec3(0.06, 0.003, 0.002)),
        edge.mul(u.hurt.mul(0.9).add(u.low.mul(0.5)).clamp(0, 0.95)),
      );
      const s = sRGBTransferOETF(clamp(c, 0, 1)) as N;
      return vec4(s.add(n.mul(0.022).mul(l.oneMinus())).mul(u.fade), 1);
    })();
    P.outputColorTransform = false;
    P.outputNode = o.taa ? graded : fxaa(graded);
  }
  render(exposure: number) {
    const c = this.camera,
      u = this.u;
    c.updateMatrixWorld();
    u.camW.value.copy(c.matrixWorld);
    u.camP.value.setFromMatrixPosition(c.matrixWorld);
    u.invP.value.copy(c.projectionMatrixInverse);
    u.aspect.value = c.aspect;
    u.exposure.value = exposure;
    LitMaterial.fill.value = 1 / exposure;
    this.pipe.render();
  }
  dispose() {
    this.pipe.dispose();
    for (const p of this.parts) p?.dispose?.();
    this.scene.dispose?.();
  }
}
