// Playing in the browser alone, without a server: another game against the same computers.
import test from 'node:test';
import assert from 'node:assert/strict';
import './browser.js';
import { STARTERS } from './starters.js';
const { Local } = await import('../public/js/net.js');
test('a rematch offline starts at once, against the same computers, with the same deck or another', () => {
  const n = new Local({ name: 'Mia' }), errors = []; n.on('error', e => errors.push(e)); try {
    n.act({ a: 'setDeck', deck: STARTERS[0] }); n.act({ a: 'addBot', deck: STARTERS[1], name: 'Rook' }); n.act({ a: 'addBot', deck: STARTERS[2], name: 'Bramble' }); n.act({ a: 'start' }); assert.equal(n.s.status, 'playing'); n.act({ a: 'rematch' }); assert.equal(n.s.status, 'playing'); const was = n.s.startedAt;
    const over = () => { n.s.first = null; for (const i of n.s.order.slice(1)) n.s.players[i].out = true; n.s.status = 'ended'; n.s.winner = 'me'; n.s.players.me.life = 3; }; over(); n.act({ a: 'rematch', on: true }); assert.equal(n.s.status, 'playing'); assert.equal(n.s.players.me.life, 40); assert.deepEqual(n.s.order.map(i => n.s.players[i].name).sort(), ['Bramble', 'Mia', 'Rook']); assert.equal(n.s.players.b1.deck.name, STARTERS[1].name); assert.ok(n.s.startedAt >= was);
    over(); n.act({ a: 'rematch', on: true, deck: STARTERS[2] }); assert.equal(n.s.status, 'playing'); assert.equal(n.s.players.me.deck.name, STARTERS[2].name); assert.deepEqual(errors, []);
  } finally { clearInterval(n.timer); }
});
