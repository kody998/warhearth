// Games everybody walked away from close on their own, even if the game carries on for a while without them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, tidy } from '../server/rooms.js';
import { addPlayer } from '../shared/engine.js';
const MIN = 6e4, open = () => { const r = createRoom(); let shut = 0; r.save = function () { this.at = Date.now(); }; addPlayer(r.s, 'a', { name: 'Umbra' }); addPlayer(r.s, 'b', { name: 'Rook', bot: true }); r.s.status = 'playing'; r.rules = { close: () => shut++ }; return { r, shut: () => shut }; };
test('a game closes half an hour after the last person left, whatever the computer players are doing', () => { const { r, shut } = open(), t = Date.now(); r.left = t; r.at = t + 29 * MIN; tidy(t + 20 * MIN); assert.equal(shut(), 0); tidy(t + 28 * MIN); assert.equal(shut(), 1); assert.equal(r.rules, null); assert.equal(r.s.status, 'lobby'); clearInterval(r.timer); });
test('a game somebody is sitting at never closes, however long it takes', () => { const { r, shut } = open(), t = Date.now(); r.left = r.at = t; r.socks.set({ readyState: 0 }, 'a'); tidy(t + 5 * 60 * MIN); assert.equal(shut(), 0); assert.ok(r.rules); clearInterval(r.timer); });
