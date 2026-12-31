// Every file the browser asks for has to be there, and has to offer what's taken from it. One wrong name and the game doesn't open at all.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
const ROOT = join(import.meta.dirname, '..'), code = f => readFileSync(f, 'utf8'), files = ['public/js', 'shared'].flatMap(d => readdirSync(join(ROOT, d), { recursive: true }).filter(f => f.endsWith('.js')).map(f => join(ROOT, d, f)));
const at = (from, spec) => (spec.startsWith('../shared/') ? join(ROOT, 'shared', spec.slice(10)) : join(dirname(from), spec)), seen = new Map();
// What a file offers: by name, all of another file, or a list.
function offers(f) {
  if (seen.has(f)) return seen.get(f); const l = new Set(); seen.set(f, l); const s = code(f);
  for (const m of s.matchAll(/\bexport (?:default )?(?:async )?(?:function\*?|class) (\w+)/g)) l.add(m[1]); for (const m of s.matchAll(/\bexport (?:const|let) (.*)$/gm)) for (const x of m[1].matchAll(/(?:^|[\s,{[(])([A-Za-z_$][\w$]*)(?=\s*(?:=|,|\}|\]|;|$))/g)) l.add(x[1]);
  for (const m of s.matchAll(/\bexport \{([^}]*)\}/g)) for (const x of m[1].split(',')) { const n = x.trim().split(/\s+as\s+/).at(-1); if (n) l.add(n); } for (const m of s.matchAll(/\bexport \* from '([^']+)'/g)) for (const x of offers(at(f, m[1]))) l.add(x); return l;
}
test('every import in the browser’s code leads to a file, and to something that file offers', () => {
  const bad = []; let n = 0; for (const f of files) for (const m of code(f).matchAll(/^(?:import|export)\s+(?:([^'";]*?)\s+from\s+)?'(\.[^']+)'/gm)) {
    const to = at(f, m[2]); n++; if (!existsSync(to)) { bad.push(`${basename(f)}: no file ${m[2]}`); continue; } const list = /\{([^}]*)\}/.exec(m[1] || '')?.[1]; if (!list) continue; const has = offers(to); for (const x of list.split(',')) { const name = x.trim().split(/\s+as\s+/)[0]; if (name && name !== 'default' && !has.has(name)) bad.push(`${basename(f)}: ${m[2]} has no ${name}`); }
  } assert.ok(n > 200, `${n} imports looked at`); assert.deepEqual(bad, []);
});
test('and so does everything that’s loaded later', () => { const bad = []; for (const f of files) for (const m of code(f).matchAll(/\bimport\('(\.[^']+)'\)/g)) if (!existsSync(at(f, m[1]))) bad.push(`${basename(f)}: ${m[1]}`); assert.deepEqual(bad, []); });
