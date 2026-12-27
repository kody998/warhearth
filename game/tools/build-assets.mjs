// assets-src/ -> public/assets/: bakes transforms, extracts parts, simplifies, then compresses to KTX2 + Meshopt.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { MODELS, TEXTURES } from './asset-config.mjs';
const self = fileURLToPath(import.meta.url),
  root = path.resolve(path.dirname(self), '..'),
  SRC = path.join(root, 'assets-src'),
  OUT = path.join(root, 'public/assets');
if (isMainThread) {
  const only = process.argv.slice(2).filter((a) => a !== '--force'),
    force = process.argv.includes('--force');
  fs.mkdirSync(OUT + '/models', { recursive: true });
  fs.mkdirSync(OUT + '/textures', { recursive: true });
  const jobs = [
    ...Object.keys(MODELS).map((n) => ['model', n, `${OUT}/models/${n}.glb`]),
    ...Object.keys(TEXTURES).map((n) => ['texture', n, `${OUT}/textures/${n}_nor.ktx2`]),
  ].filter(([, n, f]) => (!only.length || only.includes(n)) && (force || only.length || !fs.existsSync(f)));
  let k = 0,
    bad = 0;
  await Promise.all(
    Array.from(
      { length: Math.min(os.cpus().length, jobs.length) },
      () =>
        new Promise((res) => {
          const w = new Worker(self, { workerData: 1 });
          const next = () => (k < jobs.length ? w.postMessage(jobs[k++]) : (w.terminate(), res()));
          w.on('message', (m) => {
            console.log(m.msg);
            if (m.bad) bad++;
            next();
          });
          w.on('error', (e) => {
            console.log('worker error', e);
            bad++;
            res();
          });
          next();
        }),
    ),
  );
  console.log(`built ${jobs.length - bad}/${jobs.length}`);
  process.exit(bad ? 1 : 0);
} else {
  const { NodeIO, Document, PropertyType } = await import('@gltf-transform/core');
  const { ALL_EXTENSIONS, EXTMeshoptCompression, KHRTextureBasisu } = await import('@gltf-transform/extensions');
  const F = await import('@gltf-transform/functions');
  const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = await import('meshoptimizer');
  const sharp = (await import('sharp')).default;
  sharp.concurrency(1);
  const { encodeToKTX2 } = await import('ktx2-encoder');
  console.log = () => {}; // the WASM encoder logs every mip slice
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  await MeshoptSimplifier.ready;
  const { Logger } = await import('@gltf-transform/core');
  const io = new NodeIO()
    .setLogger(new Logger(Logger.Verbosity.WARN))
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const imageDecoder = async (b) => {
    const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data: new Uint8Array(data), width: info.width, height: info.height };
  };
  const pot = (n) => 2 ** Math.round(Math.log2(n));
  const enc = async (img, { size, kind, hq, alpha }) => {
    const m = await sharp(img).metadata();
    const w = Math.min(size, pot(m.width)),
      h = Math.min(size, pot(m.height));
    const im = sharp(img).resize(w, h, { fit: 'fill' });
    if (!alpha) im.removeAlpha();
    const png = await im.png({ compressionLevel: 1 }).toBuffer();
    const nor = kind === 'normal',
      uastc = nor && size >= 1024 && hq !== false;
    return Buffer.from(
      await encodeToKTX2(new Uint8Array(png), {
        isUASTC: uastc,
        isKTX2File: true,
        generateMipmap: true,
        isNormalMap: nor,
        isPerceptual: kind === 'color',
        isSetKTX2SRGBTransferFunc: kind === 'color',
        qualityLevel: kind === 'color' ? 190 : 170,
        compressionLevel: 1,
        needSupercompression: uastc,
        uastcLDRQualityLevel: 1,
        enableDebug: false,
        imageDecoder,
      }),
    );
  };
  const model = async (name, outFile) => {
    const c = MODELS[name];
    const d = await io.read(path.join(SRC, c.src));
    const r = d.getRoot();
    const scene = r.getDefaultScene() || r.listScenes()[0];
    for (const m of r.listMaterials()) {
      if (c.opaque && !(c.blend || []).includes(m.getName())) m.setAlphaMode('OPAQUE');
      if (!m.getOcclusionTexture() && c.src.startsWith('polyhaven') && m.getMetallicRoughnessTexture())
        m.setOcclusionTexture(m.getMetallicRoughnessTexture());
    }
    if (r.listExtensionsUsed().some((e) => e.extensionName === 'KHR_materials_pbrSpecularGlossiness'))
      await d.transform(F.metalRough());
    for (const [m, file] of Object.entries(c.patch || {}))
      r.listMaterials()
        .find((x) => x.getName() === m)
        .getBaseColorTexture()
        .setImage(
          await sharp(path.join(root, 'tools/patches', file))
            .png()
            .toBuffer(),
        )
        .setMimeType('image/png');
    for (const [m, file] of Object.entries(c.patchNormal || {}))
      r.listMaterials()
        .find((x) => x.getName() === m)
        .getNormalTexture()
        .setImage(
          await sharp(path.join(root, 'tools/patches', file))
            .png()
            .toBuffer(),
        )
        .setMimeType('image/png');
    for (const a of c.skinned ? [] : r.listAnimations()) a.dispose();
    if (!c.skinned) {
      // Bake world matrices, then regroup geometry into the named output nodes.
      const S = c.scale || 1;
      const items = [];
      const buf = r.listBuffers()[0] || d.createBuffer();
      for (const n of r.listNodes()) {
        const m = n.getMesh();
        if (!m) continue;
        const w = n.getWorldMatrix().map((v, i) => (i % 4 < 3 ? v * S : v));
        const mm = m.clone();
        mm.listPrimitives().forEach((p) => {
          mm.removePrimitive(p);
          const q = p.clone();
          for (const s of q.listSemantics()) q.setAttribute(s, q.getAttribute(s).clone());
          if (q.getIndices()) q.setIndices(q.getIndices().clone());
          F.transformPrimitive(q, w);
          mm.addPrimitive(q);
        });
        items.push([n.getName(), mm]);
      }
      let groups = c.pieces || c.parts || { [name]: '.' };
      const nodes = {};
      if (c.split) {
        // separate loose clusters of bags into individual pieces
        const p = items[0][1].listPrimitives()[0];
        const pos = p.getAttribute('POSITION'),
          idx = p.getIndices().getArray(),
          n = pos.getCount(),
          par = Int32Array.from({ length: n }, (_, i) => i),
          f = (i) => {
            while (par[i] !== i) i = par[i] = par[par[i]];
            return i;
          };
        const key = new Map();
        for (let i = 0; i < n; i++) {
          const k = pos
            .getElement(i, [])
            .map((v) => Math.round(v * 500))
            .join();
          if (key.has(k)) par[f(i)] = f(key.get(k));
          else key.set(k, i);
        }
        for (let i = 0; i < idx.length; i += 3) {
          par[f(idx[i])] = f(idx[i + 1]);
          par[f(idx[i + 1])] = f(idx[i + 2]);
        }
        const box = new Map();
        for (let i = 0; i < n; i++) {
          const g = f(i),
            q = pos.getElement(i, []);
          const b = box.get(g) || [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
          for (let a = 0; a < 3; a++) {
            b[a] = Math.min(b[a], q[a]);
            b[a + 3] = Math.max(b[a + 3], q[a]);
          }
          box.set(g, b);
        }
        const gs = [...box.keys()],
          gp = new Map(gs.map((g) => [g, g])),
          ff = (g) => {
            while (gp.get(g) !== g) g = gp.get(g);
            return g;
          };
        for (const a of gs)
          for (const b of gs) {
            const A = box.get(a),
              B = box.get(b),
              e = 0.03;
            if (
              A[0] < B[3] + e &&
              B[0] < A[3] + e &&
              A[1] < B[4] + e &&
              B[1] < A[4] + e &&
              A[2] < B[5] + e &&
              B[2] < A[5] + e
            )
              gp.set(ff(a), ff(b));
          }
        const cl = new Map();
        for (let i = 0; i < idx.length; i += 3) {
          const g = ff(f(idx[i]));
          (cl.get(g) || cl.set(g, []).get(g)).push(idx[i], idx[i + 1], idx[i + 2]);
        }
        items.length = 0;
        groups = {};
        [...cl.values()]
          .sort((a, b) => b.length - a.length)
          .forEach((ix, i) => {
            if (c.only !== undefined && i !== c.only) return;
            const q = p
              .clone()
              .setIndices(d.createAccessor().setType('SCALAR').setArray(new Uint32Array(ix)).setBuffer(buf));
            for (const s of q.listSemantics()) q.setAttribute(s, q.getAttribute(s).clone());
            F.compactPrimitive(q);
            const mm = d.createMesh().addPrimitive(q);
            items.push([`${name}_${i}`, mm]);
            groups[`${name}_${i}`] = `^${name}_${i}$`;
          });
      }
      for (const [out, pat] of Object.entries(groups)) {
        const re = new RegExp(pat);
        const prims = items.filter(([n]) => re.test(n)).flatMap(([, m]) => m.listPrimitives());
        if (!prims.length) throw new Error(`${name}: nothing matches ${pat}`);
        const by = new Map();
        for (const p of prims) {
          const m = p.getMaterial();
          (by.get(m) || by.set(m, []).get(m)).push(p);
        }
        const mesh = d.createMesh(out);
        for (const [, ps] of by) {
          const sem = ps.map((p) => p.listSemantics()).reduce((a, b) => a.filter((s) => b.includes(s)));
          ps.forEach((p) =>
            p
              .listSemantics()
              .forEach((s) => (sem.includes(s) && !/COLOR|TANGENT|TEXCOORD_[1-9]/.test(s)) || p.setAttribute(s, null)),
          );
          mesh.addPrimitive(ps.length > 1 ? F.joinPrimitives(ps) : ps[0]);
        }
        nodes[out] = d.createNode(out).setMesh(mesh);
      }
      for (const n of scene.listChildren()) scene.removeChild(n);
      for (const [, n] of Object.entries(nodes)) {
        scene.addChild(n);
        if (!c.keep) {
          const b = F.getBounds(n),
            t = [-(b.min[0] + b.max[0]) / 2, -b.min[1], -(b.min[2] + b.max[2]) / 2];
          n.getMesh()
            .listPrimitives()
            .forEach((p) => F.transformPrimitive(p, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...t, 1]));
        }
      }
    }
    await d.transform(
      F.unpartition(),
      F.dedup({ propertyTypes: [PropertyType.TEXTURE, PropertyType.MATERIAL, PropertyType.ACCESSOR] }),
      F.prune({ keepLeaves: !!c.skinned, keepAttributes: false }),
      F.weld(),
    );
    if (c.crush) {
      // CAD models are hundreds of loose, finely cut parts: drop the fixings, merge by position, reduce, then rebuild the shading.
      for (const m of r.listMeshes())
        for (const p of m.listPrimitives()) {
          for (const k of p.listSemantics()) if (k !== 'POSITION') p.setAttribute(k, null);
          F.weldPrimitive(p);
          const pos = p.getAttribute('POSITION'),
            idx = p.getIndices().getArray(),
            par = Int32Array.from({ length: pos.getCount() }, (_, i) => i),
            f = (i) => {
              while (par[i] !== i) i = par[i] = par[par[i]];
              return i;
            };
          for (let i = 0; i < idx.length; i += 3) {
            par[f(idx[i])] = f(idx[i + 1]);
            par[f(idx[i + 1])] = f(idx[i + 2]);
          }
          const box = new Map();
          for (let i = 0; i < par.length; i++) {
            const g = f(i),
              q = pos.getElement(i, []),
              b = box.get(g) || box.set(g, [...q, ...q]).get(g);
            for (let a = 0; a < 3; a++) {
              b[a] = Math.min(b[a], q[a]);
              b[a + 3] = Math.max(b[a + 3], q[a]);
            }
          }
          const big = (g) => {
              const b = box.get(g);
              return Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) > c.crush.min;
            },
            keep = [];
          for (let i = 0; i < idx.length; i += 3) if (big(f(idx[i]))) keep.push(idx[i], idx[i + 1], idx[i + 2]);
          const [cut] = MeshoptSimplifier.simplify(
            new Uint32Array(keep),
            new Float32Array(pos.getArray()),
            3,
            Math.floor((keep.length * c.crush.ratio) / 3) * 3,
            c.crush.err,
          );
          const n = cut.length,
            P = new Float32Array(n * 3),
            N = new Float32Array(n * 3),
            face = [];
          for (let i = 0; i < n; i++) P.set(pos.getElement(cut[i], []), i * 3);
          for (let i = 0; i < n; i += 3) {
            const [A, B, C] = [0, 1, 2].map((k) => P.subarray((i + k) * 3, (i + k) * 3 + 3)),
              u = [0, 1, 2].map((k) => B[k] - A[k]),
              v = [0, 1, 2].map((k) => C[k] - A[k]);
            face.push([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
          }
          const at = new Map(),
            unit = (v) => v.map((x) => x / (Math.hypot(...v) || 1));
          for (let i = 0; i < n; i++) (at.get(cut[i]) || at.set(cut[i], []).get(cut[i])).push((i / 3) | 0);
          for (let i = 0; i < n; i++) {
            const me = unit(face[(i / 3) | 0]),
              s = [0, 0, 0];
            for (const t of at.get(cut[i])) {
              const o = unit(face[t]);
              if (o[0] * me[0] + o[1] * me[1] + o[2] * me[2] > 0.75) for (let k = 0; k < 3; k++) s[k] += face[t][k];
            }
            N.set(unit(s), i * 3);
          }
          const buf = r.listBuffers()[0],
            acc = (type, a) => d.createAccessor().setType(type).setArray(a).setBuffer(buf);
          p.setAttribute('POSITION', acc('VEC3', P))
            .setAttribute('NORMAL', acc('VEC3', N))
            .setIndices(
              acc(
                'SCALAR',
                Uint32Array.from({ length: n }, (_, i) => i),
              ),
            );
        }
      await d.transform(F.prune({ keepAttributes: true }), F.weld());
    }
    if (c.ratio)
      await d.transform(
        F.simplify({ simplifier: MeshoptSimplifier, ratio: c.ratio, error: c.err || 0.004, lockBorder: false }),
      );
    let tex = 0;
    for (const t of r.listTextures()) {
      const slots = F.listTextureSlots(t);
      const kind = slots.some((s) => /normal/i.test(s))
        ? 'normal'
        : slots.some((s) => /baseColor|emissive|diffuse/i.test(s))
          ? 'color'
          : 'data';
      const b = await enc(t.getImage(), {
        size: kind === 'normal' ? Math.min(1024, c.tex) : c.tex,
        kind,
        hq: !!c.hq,
        alpha: kind === 'color' && t.listParents().some((m) => m.getAlphaMode && m.getAlphaMode() !== 'OPAQUE'),
      });
      t.setImage(b).setMimeType('image/ktx2');
      tex += b.length;
    }
    if (r.listTextures().length) d.createExtension(KHRTextureBasisu).setRequired(true);
    await d.transform(
      F.reorder({ encoder: MeshoptEncoder }),
      F.quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }),
    );
    d.createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    let tris = 0;
    r.listMeshes().forEach((m) => m.listPrimitives().forEach((p) => (tris += p.getIndices().getCount() / 3)));
    await io.write(outFile, d);
    return `${name}: ${tris} tris, ${(fs.statSync(outFile).size / 1024) | 0}k (textures ${(tex / 1024) | 0}k)`;
  };
  const texture = async (name) => {
    const dir = path.join(SRC, 'polyhaven/textures', TEXTURES[name]);
    let t = 0;
    const size = ['asphalt', 'rubble', 'brick', 'concrete', 'floor', 'corrugated'].includes(name) ? 2048 : 1024;
    for (const [k, kind] of [
      ['diff', 'color'],
      ['arm', 'data'],
      ['nor', 'normal'],
    ]) {
      const f = fs.readdirSync(dir).find((x) => x.startsWith(k + '.'));
      if (!f) throw new Error(name + ' missing ' + k);
      const b = await enc(fs.readFileSync(path.join(dir, f)), { size, kind });
      fs.writeFileSync(`${OUT}/textures/${name}_${k}.ktx2`, b);
      t += b.length;
    }
    return `texture ${name}: ${(t / 1024) | 0}k`;
  };
  parentPort.on('message', async ([type, name, f]) => {
    const t0 = Date.now();
    try {
      const msg = type === 'model' ? await model(name, f) : await texture(name);
      parentPort.postMessage({ msg: `${msg} in ${((Date.now() - t0) / 1000).toFixed(1)}s` });
    } catch (e) {
      parentPort.postMessage({ bad: 1, msg: `FAILED ${name}: ${e.stack}` });
    }
  });
}
