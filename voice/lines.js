// Lists every line the guide says in the lesson, as {file name: words}. Run: node voice/lines.js > voice/lines.json
import '../test/browser.js'; import { readFileSync } from 'node:fs';
const { Lesson } = await import('../public/js/lesson.js'), defs = JSON.parse(readFileSync(new URL('../public/assets/learn/cards.json', import.meta.url))), key = t => { let a = 0x811c9dc5; for (const c of t) a = Math.imul(a ^ c.codePointAt(0), 16777619) >>> 0; return a.toString(36); }, out = {};
for (const touch of [false, true]) for (const compact of [false, true]) { const n = new Lesson(structuredClone(defs), {}, { touch, compact, quick: true }); await n.run(99); for (const t of n.texts) out[key(t)] = t; }
console.log(JSON.stringify(out, null, 1));
