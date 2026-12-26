// Light versions of the guns for third-person use.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, weld, simplify, prune, meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const tris = (d) =>
  d
    .getRoot()
    .listMeshes()
    .reduce(
      (n, m) =>
        n +
        m
          .listPrimitives()
          .reduce((k, p) => k + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0),
      0,
    );
for (const n of ['gun_rifle', 'gun_sniper', 'gun_pistol']) {
  const d = await io.read(`public/assets/models/${n}.glb`),
    a = tris(d);
  await d.transform(
    dequantize(),
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio: 0.14, error: 0.012, lockBorder: false }),
  );
  const b = tris(d);
  for (const t of d.getRoot().listTextures()) {
    t.dispose();
  }
  await d.transform(
    prune({ keepAttributes: true, keepSolidTextures: true }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  await io.write(`public/assets/models/${n}_lod.glb`, d);
  console.log(n, a | 0, '->', b | 0);
}
