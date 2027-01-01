import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { mishap, mishaps, safely } from '../server/mishap.js';
const SERVER = process.env.SERVER || join(import.meta.dirname, '../server/index.js'), wait = ms => new Promise(r => setTimeout(r, ms));
test('nonsense on the line doesn’t stop the server for everybody', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mm-mishap-')), port = 23000 + Math.floor(Math.random() * 20000), p = spawn(process.execPath, [SERVER], { env: { ...process.env, PORT: port, DATA_DIR: dir, QUIET: '1' }, stdio: 'ignore' }), up = () => fetch(`http://127.0.0.1:${port}/api/health`).then(r => r.ok, () => false);
  try {
    for (let i = 0; i < 100 && !(await up()); i++) await wait(80); assert.ok(await up());
    for (const path of ['/ws', '/ws?look']) { const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`); await new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); }); ws.on('error', () => {}); for (const x of ['null', '7', '"join"', '[]', '{}', '{', 'true', '{"t":"join"}', '{"t":"join","code":null}', '{"t":"join","code":{"a":1}}', '{"t":"act"}', '{"t":"look","deck":null}', '{"t":"stop"}', '{"t":"answer"}', '{"t":"voice"}', '{"t":"poke"}']) ws.send(x); await wait(250); ws.close(); }
    // The same from somebody who sits at a table.
    const { code } = await (await fetch(`http://127.0.0.1:${port}/api/rooms`, { method: 'POST' })).json(), ws = new WebSocket(`ws://127.0.0.1:${port}/ws`); let left = false; ws.on('close', () => { left = true; }); await new Promise(ok => ws.on('open', ok)); ws.send(JSON.stringify({ t: 'join', code, name: 'Ana' })); await wait(250);
    for (const act of [null, 7, 'x', {}, { a: null }, { a: 'setDeck' }, { a: 'setDeck', deck: { cards: 5 } }, { a: 'move' }, { a: 'r' }, { a: 'throw', v: null }, { a: 'settings', v: null }, { a: 'chat' }, { a: 'dice', n: {} }]) ws.send(JSON.stringify({ t: 'act', act })); ws.send('{"t":"voice","on":{}}'); ws.send('{"t":"poke","k":null}'); await wait(400);
    assert.equal(p.exitCode, null, 'the server is still running'); assert.ok(await up()); assert.equal(left, false, 'and so is the line');
  } finally { p.kill(); await rm(dir, { recursive: true, force: true }); }
});
test('a mistake is written down, and doesn’t get any further', async () => {
  const was = console.error, said = []; console.error = x => said.push(x); try { const f = safely('here', () => { throw new Error('oh'); }), g = safely('there', async () => { throw new Error('no'); }); for (let i = 0; i < 10; i++) f(); await g()?.catch?.(() => {}); mishap('last', 'plain'); await wait(5); assert.equal(said.filter(x => /oh/.test(x)).length, 3, 'the same one isn’t told for ever'); assert.ok(mishaps.some(x => x.startsWith('there: '))); assert.equal(safely('x', a => a + 1)(1), 2); } finally { console.error = was; }
});
