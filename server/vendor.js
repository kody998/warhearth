// Copies the browser libraries out of node_modules into public/vendor, so the game never depends on a CDN.
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const R = join(dirname(fileURLToPath(import.meta.url)), '..'), N = join(R, 'node_modules'), V = join(R, 'public/vendor');
const put = async (a, b) => { await mkdir(dirname(join(V, b)), { recursive: true }); await cp(join(N, a), join(V, b), { recursive: true }); };
await put('three/build/three.module.js', 'three/three.module.js'); await put('three/build/three.core.js', 'three/three.core.js'); await put('three/LICENSE', 'three/LICENSE');
const done = new Set(); // follow each add-on's relative imports
async function addon(p) { if (done.has(p)) return; done.add(p); await put('three/examples/jsm/' + p, 'three/addons/' + p); const t = await readFile(join(N, 'three/examples/jsm', p), 'utf8'); for (const m of t.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) await addon(join(dirname(p), m[1])); }
for (const p of ['loaders/GLTFLoader.js', 'postprocessing/EffectComposer.js', 'postprocessing/RenderPass.js', 'postprocessing/UnrealBloomPass.js', 'postprocessing/OutputPass.js']) await addon(p);
await put('tesseract.js/dist/tesseract.min.js', 'ocr/tesseract.min.js'); await put('tesseract.js/dist/worker.min.js', 'ocr/worker.min.js'); await put('tesseract.js/LICENSE.md', 'ocr/LICENSE.md');
for (const k of ['', '-simd', '-relaxedsimd']) await put(`tesseract.js-core/tesseract-core${k}-lstm.wasm.js`, `ocr/tesseract-core${k}-lstm.wasm.js`).catch(e => console.warn('skipped', k, e.message));
await put('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'ocr/eng.traineddata.gz');
for (const f of ['grenze-gotisch', 'figtree']) for (const s of ['latin', 'latin-ext']) await put(`@fontsource-variable/${f}/files/${f}-${s}-wght-normal.woff2`, `fonts/${f}-${s}.woff2`);
for (const w of ['500-normal', '600-normal', '700-normal', '500-italic']) await put(`@fontsource/grenze/files/grenze-latin-${w}.woff2`, `fonts/grenze-latin-${w}.woff2`);
for (const w of [400, 700]) await put(`@fontsource/almendra/files/almendra-latin-${w}-normal.woff2`, `fonts/almendra-latin-${w}-normal.woff2`); await put('@fontsource/eczar/files/eczar-latin-700-normal.woff2', 'fonts/eczar-latin-700-normal.woff2'); for (const w of [500, 700]) await put(`@fontsource/gelasio/files/gelasio-latin-${w}-normal.woff2`, `fonts/gelasio-latin-${w}-normal.woff2`);
console.log('vendor files ready');
