import * as THREE from 'three/webgpu';
import { S, type N } from './tsl';
import type { MapData } from '../../sim/map';
import type { Assets } from './assets';
import { LitMaterial } from './lighting';
import { ghost } from './effects';
const { texture, uv, vec2, vec3, vec4, float, smoothstep, mix, positionWorld, positionGeometry, normalMap } = S;

const FONT = (px: number, w = 900) => `${w} ${px}px "Big Shoulders Display", "Arial Narrow", sans-serif`;
/** Fits one line of text to a box. */
function line(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number) {
  g.font = FONT(h * 1.22);
  const m = g.measureText(text).width;
  g.save();
  g.translate(x, y);
  g.scale(Math.min(1.25, w / m), 1);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 0, h * 0.06);
  g.restore();
}
/** Corvane: three stacked chevrons, like a bird's folded wings. */
export function corvane(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  for (let i = 0; i < 3; i++) {
    const w = r * (1 - i * 0.24),
      t = y - r * 0.55 + i * r * 0.5;
    g.beginPath();
    g.moveTo(x - w, t);
    g.lineTo(x, t + r * 0.46);
    g.lineTo(x + w, t);
    g.lineTo(x + w, t + r * 0.24);
    g.lineTo(x, t + r * 0.7);
    g.lineTo(x - w, t + r * 0.24);
    g.closePath();
    g.fill();
  }
}
/** Ostrik: a split hexagon, the two halves of a cast ingot. */
export function ostrik(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + s * r * 0.12, y - r);
    g.lineTo(x + s * r * 0.88, y - r * 0.5);
    g.lineTo(x + s * r * 0.88, y + r * 0.5);
    g.lineTo(x + s * r * 0.12, y + r);
    g.lineTo(x + s * r * 0.12, y + r * 0.42);
    g.lineTo(x + s * r * 0.42, y + r * 0.24);
    g.lineTo(x + s * r * 0.42, y - r * 0.24);
    g.lineTo(x + s * r * 0.12, y - r * 0.42);
    g.closePath();
    g.fill();
  }
}
/** kind: paint soaks into the wall and is mostly worn away; enamel is a metal plate; cloth hangs. */
interface Art {
  kind: 'paint' | 'enamel' | 'cloth';
  draw(g: CanvasRenderingContext2D, w: number, h: number): void;
}
const plate = (g: CanvasRenderingContext2D, w: number, h: number, bg: string, fg: string) => {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = g.fillStyle = fg;
  g.lineWidth = h * 0.035;
  g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1);
};
const house = (g: CanvasRenderingContext2D, w: number, h: number, t: string) => {
  plate(g, w, h, '#1d2f45', '#e6e1d3');
  line(g, t, w / 2, h * 0.5, w * 0.5, h * 0.62);
};
const ART: Record<string, Art> = {
  foundry: {
    kind: 'paint',
    draw(g, w, h) {
      g.fillStyle = '#e9e2d2';
      line(g, 'BRENNICK', w / 2, h * 0.5, w * 0.94, h * 0.82);
    },
  },
  danger: {
    kind: 'enamel',
    draw(g, w, h) {
      plate(g, w, h, '#d8a018', '#15130f');
      g.beginPath();
      g.moveTo(w / 2, h * 0.14);
      g.lineTo(w * 0.76, h * 0.58);
      g.lineTo(w * 0.24, h * 0.58);
      g.closePath();
      g.fill();
      g.fillStyle = '#d8a018';
      g.fillRect(w * 0.48, h * 0.28, w * 0.04, h * 0.17);
      g.fillRect(w * 0.48, h * 0.48, w * 0.04, h * 0.045);
      g.fillStyle = '#15130f';
      line(g, 'HOT METAL', w / 2, h * 0.76, w * 0.78, h * 0.2);
    },
  },
  dispatch: {
    kind: 'enamel',
    draw(g, w, h) {
      plate(g, w, h, '#1f3a33', '#e6e1d3');
      line(g, 'DISPATCH', w / 2, h * 0.5, w * 0.8, h * 0.62);
    },
  },
  rail: {
    kind: 'enamel',
    draw(g, w, h) {
      plate(g, w, h, '#e6e1d3', '#7c1d14');
      line(g, 'RAIL', w / 2, h * 0.32, w * 0.7, h * 0.34);
      line(g, 'LOOK BOTH WAYS', w / 2, h * 0.7, w * 0.78, h * 0.18);
    },
  },
  bay: {
    kind: 'enamel',
    draw(g, w, h) {
      plate(g, w, h, '#1d2f45', '#e6e1d3');
      line(g, 'BAY 2', w / 2, h * 0.5, w * 0.72, h * 0.62);
    },
  },
  tallow: {
    kind: 'paint',
    draw(g, w, h) {
      g.fillStyle = '#e9e2d2';
      line(g, 'TALLOW LOCK', w / 2, h * 0.5, w * 0.94, h * 0.82);
    },
  },
  corrow: {
    kind: 'enamel',
    draw(g, w, h) {
      plate(g, w, h, '#e6e1d3', '#15130f');
      line(g, 'CORROW CLOSE', w / 2, h * 0.38, w * 0.88, h * 0.42);
      line(g, 'NO WAY THROUGH', w / 2, h * 0.76, w * 0.6, h * 0.18);
    },
  },
  cleared: {
    kind: 'enamel',
    draw(g, w, h) {
      plate(g, w, h, '#d8a018', '#15130f');
      line(g, 'CLEARED', w / 2, h * 0.28, w * 0.8, h * 0.26);
      line(g, 'RESIDENTS MAY NOT RETURN', w / 2, h * 0.56, w * 0.84, h * 0.12);
      line(g, 'BORDER WORKS OFFICE', w / 2, h * 0.76, w * 0.6, h * 0.1);
    },
  },
  tuppenny: {
    kind: 'enamel',
    draw(g, w, h) {
      plate(g, w, h, '#1f6f8c', '#fff3d6');
      line(g, 'TUPPENNY PIER', w / 2, h * 0.5, w * 0.84, h * 0.6);
    },
  },
  penny: {
    kind: 'enamel',
    draw(g, w, h) {
      plate(g, w, h, '#0f5a5c', '#ffd45a');
      line(g, 'LUCKY PENNY', w / 2, h * 0.36, w * 0.84, h * 0.4);
      line(g, 'AMUSEMENTS', w / 2, h * 0.75, w * 0.6, h * 0.2);
    },
  },
  prize: {
    kind: 'enamel',
    draw(g, w, h) {
      plate(g, w, h, '#b8321f', '#fff3d6');
      line(g, 'PRIZE BINGO', w / 2, h * 0.36, w * 0.84, h * 0.4);
      line(g, 'A WINNER EVERY NIGHT', w / 2, h * 0.75, w * 0.72, h * 0.17);
    },
  },
  funhouse: {
    kind: 'enamel',
    draw(g, w, h) {
      plate(g, w, h, '#5a3f96', '#ffd45a');
      line(g, 'FUN HOUSE', w / 2, h * 0.5, w * 0.82, h * 0.64);
    },
  },
  ices: {
    kind: 'enamel',
    draw(g, w, h) {
      plate(g, w, h, '#fff3d6', '#c8322a');
      line(g, 'ICES', w / 2, h * 0.5, w * 0.62, h * 0.66);
    },
  },
  dodgems: {
    kind: 'enamel',
    draw(g, w, h) {
      plate(g, w, h, '#d99a12', '#14284a');
      line(g, 'DODGEMS', w / 2, h * 0.42, w * 0.82, h * 0.5);
      line(g, 'ONE WAY ROUND', w / 2, h * 0.8, w * 0.5, h * 0.15);
    },
  },
  hoopla: {
    kind: 'enamel',
    draw(g, w, h) {
      plate(g, w, h, '#fff3d6', '#14284a');
      line(g, 'HOOPLA', w / 2, h * 0.5, w * 0.76, h * 0.6);
    },
  },
  deep: {
    kind: 'enamel',
    draw(g, w, h) {
      plate(g, w, h, '#fff3d6', '#b8321f');
      line(g, 'DEEP WATER', w / 2, h * 0.36, w * 0.8, h * 0.34);
      line(g, 'NO JUMPING', w / 2, h * 0.72, w * 0.62, h * 0.22);
    },
  },
  west: { kind: 'enamel', draw: (g, w, h) => house(g, w, h, 'W') },
  east: { kind: 'enamel', draw: (g, w, h) => house(g, w, h, 'E') },
  /** Depth board: a mark every ten centimetres, a figure every half metre. */
  gauge: {
    kind: 'enamel',
    draw(g, w, h) {
      g.fillStyle = '#e6e1d3';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#15130f';
      for (let i = 0; i < 22; i++) if (i % 2) g.fillRect(0, h - ((i + 1) * h) / 22, w * (i % 5 ? 0.3 : 0.46), h / 22);
      for (let i = 1; i < 5; i++) line(g, (i / 2).toFixed(1), w * 0.7, h - (i * h * 5) / 22, w * 0.42, h * 0.085);
    },
  },
  sluice: {
    kind: 'enamel',
    draw(g, w, h) {
      plate(g, w, h, '#d8a018', '#15130f');
      line(g, 'SLUICE', w / 2, h * 0.36, w * 0.76, h * 0.36);
      line(g, 'MIND YOUR HEAD', w / 2, h * 0.7, w * 0.76, h * 0.17);
    },
  },
  corvane: {
    kind: 'cloth',
    draw(g, w, h) {
      g.fillStyle = '#2b4a3c';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#d9d4c4';
      corvane(g, h * 0.62, h * 0.52, h * 0.34);
      line(g, 'CORVANE ACCORD', w * 0.61, h * 0.5, w * 0.62, h * 0.42);
    },
  },
  ostrik: {
    kind: 'cloth',
    draw(g, w, h) {
      g.fillStyle = '#6b2016';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#d9d4c4';
      ostrik(g, h * 0.62, h * 0.5, h * 0.36);
      line(g, 'OSTRIK FRONT', w * 0.61, h * 0.5, w * 0.6, h * 0.42);
    },
  },
};

/** Things that only decorate: signs, lamp glow, pipe runs and cables. None of it collides. */
export async function buildDressing(
  map: MapData,
  A: Assets,
  noise: THREE.Texture,
  group: THREE.Group,
  statics: (o: THREE.Object3D) => void,
) {
  await Promise.all([document.fonts.load(FONT(40)), document.fonts.load(FONT(40, 700))]).catch(() => undefined);
  // ---- signs ----
  const arts = new Map<string, THREE.Material>();
  for (const s of map.signs) {
    const art = ART[s.id];
    let mat = arts.get(s.id);
    if (!mat) {
      const c = document.createElement('canvas');
      c.height = s.h > 1.2 ? 512 : 256;
      c.width = Math.min(2048, Math.round((c.height * s.w) / s.h));
      const g = c.getContext('2d')!;
      art.draw(g, c.width, c.height);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      const m = new LitMaterial();
      m.probeOffset = 0.3;
      m.side = art.kind === 'cloth' ? THREE.DoubleSide : THREE.FrontSide;
      const p = positionWorld,
        q = vec2(p.x.add(p.z), p.y),
        a = texture(t, uv()) as N,
        n1 = texture(noise, q.mul(0.31).add(0.37)) as N,
        n2 = texture(noise, q.mul(1.7)) as N;
      const worn = n1.r.mul(0.6).add(n2.g.mul(0.4));
      if (art.kind === 'paint') {
        m.colorNode = vec4(a.rgb.mul(mix(0.5, 0.82, n2.b)), a.a.mul(smoothstep(0.22, 0.34, worn.oneMinus())));
        m.alphaTest = 0.5;
        m.roughness = 0.95;
        m.polygonOffset = true;
        m.polygonOffsetFactor = m.polygonOffsetUnits = -4;
      } else if (art.kind === 'enamel') {
        const rust = smoothstep(0.7, 0.78, worn);
        m.colorNode = vec4(mix(a.rgb.mul(mix(0.55, 0.9, n1.b)), vec3(0.13, 0.055, 0.025), rust), 1);
        m.roughnessNode = mix(float(0.42), float(0.95), rust);
      } else {
        m.colorNode = vec4(a.rgb.mul(mix(0.45, 0.85, n1.b)), 1);
        m.roughness = 0.95;
      }
      arts.set(s.id, (mat = m));
    }
    let geo: THREE.BufferGeometry;
    if (art.kind === 'cloth') {
      const pg = new THREE.PlaneGeometry(s.w, s.h, 48, 10),
        P = pg.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i),
          y = P.getY(i),
          k = 0.5 - y / s.h;
        P.setZ(i, 0.05 + (Math.sin(x * 3.1 + y) * 0.035 + Math.sin(x * 7.3) * 0.012) * (0.3 + k));
        P.setY(i, y - Math.sin(((x / s.w + 0.5) * Math.PI * 4) % Math.PI) * 0.05 * (1 - k));
      }
      pg.computeVertexNormals();
      geo = pg;
    } else geo = art.kind === 'enamel' ? new THREE.BoxGeometry(s.w, s.h, 0.02) : new THREE.PlaneGeometry(s.w, s.h);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'sign:' + s.id;
    mesh.position.set(...s.p);
    mesh.rotation.y = s.yaw;
    statics(mesh);
    mesh.castShadow = art.kind === 'cloth';
    group.add(mesh);
  }
  // ---- lamp halo: a soft additive card in front of each lit globe ----
  {
    const m = new THREE.SpriteNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }) as N;
    const d = uv().sub(0.5).length().mul(2);
    m.colorNode = vec4(
      vec3(1, 0.66, 0.34)
        .mul(smoothstep(1, 0, d).pow(3))
        .mul(0.55),
      1,
    );
    ghost(m);
    for (const l of map.lamps) {
      const s = new THREE.Sprite(m);
      s.position.set(l.p[0] + Math.sin(l.yaw || 0) * 0.14, l.p[1] - 0.05, l.p[2] + Math.cos(l.yaw || 0) * 0.14);
      s.scale.setScalar(0.5 + l.power * 0.07);
      s.name = 'halo';
      group.add(s);
    }
  }
  // ---- pipe runs and cables ----
  const [rust, green] = await Promise.all([A.set('rust'), A.set('green')]);
  const pipeMat = (t: { diff: THREE.Texture; arm: THREE.Texture; nor: THREE.Texture }, tint: number[]) => {
    const m = new LitMaterial();
    m.probeOffset = 0.25;
    const U = uv() as N;
    m.colorNode = vec4(texture(t.diff, U).rgb.mul(vec3(tint[0], tint[1], tint[2])), 1);
    const arm = texture(t.arm, U) as N;
    m.roughnessNode = arm.g;
    m.metalnessNode = arm.b.mul(0.6);
    m.normalNode = normalMap(texture(t.nor, U));
    return m;
  };
  const mats = [pipeMat(rust, [1, 1, 1]), pipeMat(green, [1.1, 1.1, 1])];
  const put = (g: THREE.BufferGeometry, m: THREE.Material, name: string) => {
    const o = new THREE.Mesh(g, m);
    o.name = name;
    statics(o);
    group.add(o);
  };
  /** Straight legs joined by short bends, with a flange every few metres. */
  const pipe = (pts: number[][], r: number, mat: THREE.Material) => {
    const P = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      path = new THREE.CurvePath<THREE.Vector3>(),
      bend = r * 2.4;
    let a = P[0];
    for (let i = 1; i < P.length; i++) {
      const b = P[i],
        d = b
          .clone()
          .sub(P[i - 1])
          .normalize();
      if (i === P.length - 1) {
        path.add(new THREE.LineCurve3(a, b));
        break;
      }
      const e = P[i + 1].clone().sub(b).normalize(),
        in1 = b.clone().addScaledVector(d, -bend),
        out = b.clone().addScaledVector(e, bend);
      path.add(new THREE.LineCurve3(a, in1));
      path.add(new THREE.QuadraticBezierCurve3(in1, b, out));
      a = out;
    }
    for (const c of path.curves) {
      const L = c.getLength(),
        g = new THREE.TubeGeometry(c as THREE.Curve<THREE.Vector3>, c instanceof THREE.LineCurve3 ? 1 : 8, r, 14),
        u = g.attributes.uv;
      for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * L * 0.8, u.getY(i) * Math.PI * 2 * r * 1.6);
      put(g, mat, 'pipe');
      if (c instanceof THREE.LineCurve3 && L > 0.8) {
        const dir = c.v2.clone().sub(c.v1).normalize();
        for (let k = 0.3; k < L; k += 3.4) {
          const f = new THREE.CylinderGeometry(r * 1.45, r * 1.45, r * 0.5, 14);
          f.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
          const q = c.v1.clone().addScaledVector(dir, k);
          f.translate(q.x, q.y, q.z);
          put(f, mat, 'pipe');
        }
      }
    }
  };
  for (const p of map.pipes) pipe(p.pts, p.r, mats[p.m]);
  const cable = new LitMaterial();
  cable.color.setRGB(0.02, 0.02, 0.022);
  cable.roughness = 0.7;
  for (const [a, b, sag] of map.cables) {
    const pts = Array.from({ length: 17 }, (_, i) => {
      const t = i / 16;
      return new THREE.Vector3(
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
        a[2] + (b[2] - a[2]) * t,
      );
    });
    put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.016, 5), cable, 'cable');
  }
  strings(map, group, cable, statics);
}
/** Strings of little cloth flags, and strings of coloured bulbs. */
function strings(map: MapData, group: THREE.Group, line: THREE.Material, statics: (o: THREE.Object3D) => void) {
  const hang =
    ([a, b, sag]: [number[], number[], number]) =>
    (t: number) =>
      new THREE.Vector3(
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
        a[2] + (b[2] - a[2]) * t,
      );
  const each = (
    list: [number[], number[], number][] | undefined,
    gap: number,
    f: (p: THREE.Vector3, yaw: number) => void,
  ) => {
    for (const s of list || []) {
      const at = hang(s),
        L = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1], s[1][2] - s[0][2]),
        n = Math.floor(L / gap),
        yaw = -Math.atan2(s[1][2] - s[0][2], s[1][0] - s[0][0]),
        wire = new THREE.Mesh(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => at(i / 12))),
            20,
            0.009,
            4,
          ),
          line,
        );
      wire.name = 'cable';
      statics(wire);
      group.add(wire);
      for (let i = 0; i < n; i++) f(at((i + 0.5) / n), yaw);
    }
  };
  const batch = (g: THREE.BufferGeometry, m: THREE.Material, M: THREE.Matrix4[], C: THREE.Color[], name: string) => {
    if (!M.length) return;
    const I = new THREE.InstancedMesh(g, m, M.length);
    M.forEach((x, i) => {
      I.setMatrixAt(i, x);
      I.setColorAt(i, C[i]);
    });
    I.name = name;
    I.computeBoundingSphere();
    statics(I);
    group.add(I);
  };
  const FLAGS = [
      [0.62, 0.05, 0.04],
      [0.8, 0.48, 0.05],
      [0.05, 0.36, 0.4],
      [0.72, 0.7, 0.62],
      [0.72, 0.2, 0.33],
      [0.08, 0.2, 0.5],
    ].map((c) => new THREE.Color().setRGB(c[0], c[1], c[2])),
    BULBS = [
      [1, 0.62, 0.28],
      [1, 0.18, 0.1],
      [0.3, 0.75, 1],
      [0.35, 1, 0.45],
    ].map((c) => new THREE.Color().setRGB(c[0], c[1], c[2]));
  {
    const g = new THREE.BufferGeometry(),
      M: THREE.Matrix4[] = [],
      C: THREE.Color[] = [];
    // A pennant with a slight belly, so it catches light like cloth.
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-0.13, 0, 0, 0.13, 0, 0, 0, -0.17, 0.035, 0, -0.34, 0.01]), 3),
    );
    g.setIndex([0, 2, 1, 0, 3, 2, 2, 3, 1]);
    g.computeVertexNormals();
    const m = new LitMaterial();
    m.side = THREE.DoubleSide;
    m.roughness = 0.9;
    m.probeOffset = 0.2;
    each(map.bunting, 0.36, (p, yaw) => {
      const e = Math.sin(p.x * 7.1 + p.z * 5.3) * 0.38;
      M.push(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(e, yaw, 0, 'YXZ')).setPosition(p));
      C.push(FLAGS[C.length % FLAGS.length]);
    });
    batch(g, m, M, C, 'bunting');
  }
  {
    const M: THREE.Matrix4[] = [],
      C: THREE.Color[] = [];
    const m = ghost(new THREE.MeshBasicNodeMaterial());
    m.colorNode = vec4(3.4, 3.4, 3.4, 1);
    each(map.bulbs, 0.62, (p) => {
      M.push(new THREE.Matrix4().makeTranslation(p.x, p.y - 0.06, p.z));
      C.push(BULBS[C.length % BULBS.length]);
    });
    batch(new THREE.SphereGeometry(0.045, 8, 6), m, M, C, 'bulbs');
  }
}
/** Lights the glass half of the lamp model. */
export function lampGlass(mat: LitMaterial, geo: THREE.BufferGeometry) {
  geo.computeBoundingBox();
  const b = geo.boundingBox!,
    t = (positionGeometry as N).y.sub(b.min.y).div(b.max.y - b.min.y);
  mat.emissiveNode = vec3(1, 0.62, 0.3)
    .mul(smoothstep(0.56, 0.44, t))
    .mul(5.5);
}
