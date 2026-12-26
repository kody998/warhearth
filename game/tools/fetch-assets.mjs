// Downloads every source asset listed in sources.json into assets-src/ (not committed).
// No logins are used: Poly Haven's API, and Objaverse's public copies of CC-BY Sketchfab uploads.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'assets-src');
const S = JSON.parse(fs.readFileSync(path.join(root, 'tools/sources.json')));
const get = async (u, tries = 5) => {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(u);
      if (!r.ok) throw new Error(r.status + ' ' + u);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i >= tries) throw e;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
};
const save = async (u, f) => {
  if (fs.existsSync(f) && fs.statSync(f).size) return;
  const b = await get(u);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, b);
};
const jobs = [];
for (const [res, ids] of Object.entries(S.polyhavenModels))
  for (const id of ids)
    jobs.push(async () => {
      const f = JSON.parse(await get('https://api.polyhaven.com/files/' + id));
      const g = (f.gltf[res] || f.gltf['1k']).gltf;
      const d = path.join(out, 'polyhaven/models', id);
      await save(g.url, path.join(d, id + '.gltf'));
      for (const [p, v] of Object.entries(g.include)) await save(v.url, path.join(d, p));
    });
for (const [res, ids] of Object.entries(S.polyhavenTextures))
  for (const id of ids)
    jobs.push(async () => {
      const f = JSON.parse(await get('https://api.polyhaven.com/files/' + id));
      const d = path.join(out, 'polyhaven/textures', id);
      for (const [k, name] of [
        ['Diffuse', 'diff'],
        ['nor_gl', 'nor'],
        ['arm', 'arm'],
        ['AO', 'ao'],
        ['Rough', 'rough'],
        ['Metal', 'metal'],
      ]) {
        const t = f[k]?.[res]?.jpg || f[k]?.[res]?.png;
        if (t && !(f.arm && ['AO', 'Rough', 'Metal'].includes(k)))
          await save(t.url, path.join(d, name + path.extname(t.url)));
      }
    });
for (const [res, ids] of Object.entries(S.polyhavenHdri))
  for (const id of ids)
    jobs.push(async () => {
      const f = JSON.parse(await get('https://api.polyhaven.com/files/' + id));
      await save(f.hdri[res].hdr.url, path.join(out, 'polyhaven/hdri', id + '.hdr'));
    });
if (Object.keys(S.sketchfab).some((n) => !fs.existsSync(path.join(out, 'sketchfab', n + '.glb')))) {
  const base = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/';
  const paths = JSON.parse(zlib.gunzipSync(await get(base + 'object-paths.json.gz')));
  for (const [n, uid] of Object.entries(S.sketchfab))
    jobs.push(() => save(base + paths[uid], path.join(out, 'sketchfab', n + '.glb')));
}
let i = 0,
  bad = 0;
await Promise.all(
  Array.from({ length: 8 }, async () => {
    while (i < jobs.length) {
      const j = jobs[i++];
      try {
        await j();
      } catch (e) {
        bad++;
        console.error('FAILED', e.message);
      }
    }
  }),
);
console.log(`done: ${jobs.length - bad}/${jobs.length}`);
process.exit(bad ? 1 : 0);
