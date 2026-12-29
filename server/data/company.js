#!/usr/bin/env node
// Looks up what others play with the featured decks' commanders ahead of time, so the first person to open one gets good advice straight away.
//     node server/data/company.js
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { bundled, FEATURED, initPrecons, sold } from '../precons.js';
import { initCompany, company } from '../company.js';
const dir = await mkdtemp(join(tmpdir(), 'company-')), box = await bundled(), out = {}; await initPrecons(dir, box); await initCompany(dir, sold);
for (const id of FEATURED) { const names = box.decks[id].cards.filter(c => c[2]).map(c => box.cards[c[0]].name), c = await company(names); if (c?.n > 5) out[names.map(n => n.split(' // ')[0].toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()).sort().join('+')] = c; console.log(names.join(' + '), c?.n, 'decks'); }
await writeFile(new URL('company.json.gz', import.meta.url), gzipSync(JSON.stringify(out), { level: 9 })); await rm(dir, { recursive: true, force: true }); process.exit(0);
