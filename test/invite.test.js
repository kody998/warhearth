// Inviting friends by text: what the phone is told to open, and what the link in it can and can't do.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tidy, isPhone, smsLink, fromContacts } from '../shared/phone.js';
import { newKey } from '../shared/ranks.js';
import * as L from '../server/league.js';
let dir; const [a, b, c, d, e] = Array.from({ length: 5 }, () => L.idOf(newKey())), real = Date.now, later = days => { Date.now = () => real() + days * 864e5; };
before(async () => { dir = await mkdtemp(join(tmpdir(), 'wh-')); await L.initLeague(dir); [['Ana', a], ['Bo', b], ['Cy', c], ['Dee', d], ['Eve', e]].forEach(([name, id]) => L.touch(id, { name })); });
after(async () => { Date.now = real; process.removeAllListeners('exit'); await rm(dir, { recursive: true, force: true }); });
const from = id => [L.codeOf(id), L.home(id).me.invite];

test('phone numbers are read however they are written', () => {
  for (const [s, n] of [['(555) 010-4477', '5550104477'], ['+1 555.010.4477', '+15550104477'], ['\u202a+44 7700 900123\u202c', '+447700900123'], ['５５５0104477', '5550104477'], ['555-01', null], ['call me', null], ['', null], [null, null], ['+1 555 010 4477 ext 9', null]]) assert.equal(tidy(s), n, String(s));
  assert.ok(isPhone('555 010 4477')); assert.ok(!isPhone('Wizard 5550104477')); assert.ok(!isPhone('AB23CD'));
});
test('the text opens written on Apple’s phones and on all others', () => {
  assert.equal(smsLink('+15550104477', 'Hi & bye: http://x/#a', true), 'sms:+15550104477&body=Hi%20%26%20bye%3A%20http%3A%2F%2Fx%2F%23a'); assert.equal(smsLink('5550104477', 'Hi', false), 'sms:5550104477?body=Hi'); assert.equal(smsLink('', 'Hi', true), 'sms:&body=Hi');
});
test('contacts become one line for each number', () => { assert.deepEqual(fromContacts([{ name: ['Sam'], tel: ['+1 555 010 4477', '+15550104477', '555 010 9999'] }, { name: [], tel: ['5550104477'] }, { name: ['No number'] }]).map(x => [x.name, x.tel]), [['Sam', '+15550104477'], ['Sam', '5550109999'], ['', '5550104477']]); assert.deepEqual(fromContacts(null), []); });
test('a texted invite makes two people friends with one tap', () => {
  const [code, t] = from(a); assert.match(t, /^[A-HJ-NP-Z2-9]{11}$/); assert.equal(L.invitation(code, t, null).ok, true); assert.equal(L.invitation(code, t, null).who.name, 'Ana'); assert.throws(() => L.accept('nobody', code, t), /name/); assert.throws(() => L.accept(a, code, t), /own/);
  assert.equal(L.accept(b, code, t).tie, 'yes'); assert.equal(L.home(a).friends[0].name, 'Bo'); assert.equal(L.home(b).friends[0].name, 'Ana'); assert.equal(L.accept(b, code, t).tie, 'yes');
  L.befriend(c, a, 'add'); assert.equal(L.accept(c, code, t).tie, 'yes', 'also when they had asked before'); assert.equal(L.home(a).asks.length, 0);
});
test('a made-up or old invite only asks, and so does one from before you parted', () => {
  const [code, t] = from(a), bad = t.slice(0, 10) + (t[10] === 'A' ? 'B' : 'A'); assert.equal(L.invitation(code, bad, d).ok, false); assert.equal(L.accept(d, code, bad).tie, 'out'); assert.equal(L.home(a).asks[0].name, 'Dee'); assert.throws(() => L.invitation('ZZZZZZ', t, d), /new one/); assert.equal(L.accept(e, code, from(b)[1]).tie, 'out', 'someone else’s seal doesn’t fit'); L.befriend(e, a, 'drop');
  L.befriend(a, b, 'drop'); assert.equal(L.accept(b, code, t).tie, 'out', 'an old text can’t undo that'); L.befriend(b, a, 'drop'); later(2); assert.equal(L.accept(b, ...from(a)).tie, 'yes', 'a new text can');
  later(29); assert.equal(L.invitation(code, t, e).ok, true); later(31); assert.equal(L.invitation(code, t, e).ok, false); later(-1); assert.equal(L.invitation(code, t, e).ok, false); Date.now = real;
});
test('someone who was turned down can’t get in with a text', () => { L.befriend(e, a, 'add'); L.befriend(a, e, 'no'); L.accept(e, ...from(a)); assert.ok(!L.home(a).friends.some(f => f.name === 'Eve')); assert.ok(!L.home(a).asks.some(f => f.name === 'Eve')); });
