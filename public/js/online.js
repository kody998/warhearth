// Playing other people: three ways to do it, and a look at a table before you sit down at it.
import { h, icon, btn, ibtn, sheet, toast } from './ui.js';
import { prefs as P, savePrefs } from './store.js';
import { OFFLINE, api } from './api.js';
import { art } from './menu.js';
import { crest, hereList } from './ladder.js';
import { LEAGUES } from '../shared/seasons.js';
import { place } from './places.js';
import { grade, gem, balance, ready as canGrade } from './power.js';
import * as lg from './league.js';
import * as audio from './audio.js';
const { L } = lg, M = 'assets/menu/', many = (n, w) => `${n} ${n === 1 ? w : w + 's'}`, pic = n => h('img', { src: `${M}${n}.webp`, alt: '' });
// A panel that can go back to the one before it.
export const back = (s, f) => { s.el.querySelector('header').prepend(ibtn('Back', 'back', () => { s.close(); f(); }, 'bk')); return s; };

// ---- the three ways. Nothing is chosen for you, and nothing starts until you've picked a deck or a table.
export function online(app) {
  if (OFFLINE) return sheet('Play Online', h('p', 'Online tables are in the full game. This preview plays against the computer.'));
  const go = f => () => { s.close(); f(); }, em = { ranked: h('em'), friends: h('em'), casual: h('em') }, top = h('div.tback'), way = (k, c, p, t, say, f) => h('button.way', { type: 'button', style: { '--c': c }, dataset: { way: k }, onclick: go(f) }, h('span.wpic', p), h('b', t), h('small', say), em[k]);
  const s = sheet('Play Online', [top, h('div.trio',
    way('ranked', '#33607f8c', LEAGUES.slice(-3).map(l => crest(l.b)), 'Ranked', 'Climb the ladder against decks as strong as yours.', () => app.find()),
    way('friends', '#7a26208c', pic('flag'), 'With Friends', 'Open a private table, or join one with a link or a code.', () => withFriends(app)),
    way('casual', '#8a5a1f8c', pic('mugs'), 'Casual', 'Meet new players for a relaxed game.', () => app.find(true)))], { wide: true, cls: 'online', onclose: () => off() });
  const wait = n => (n ? ` · ${n} looking now` : ''), draw = () => {
    const n = Object.entries(L.looking || {}).reduce((a, [k, x]) => (k === 'c' ? a : a + x), 0), on = L.friends.filter(f => f.on).length, c = L.calls[0];
    em.ranked.textContent = `Counts for your rank${wait(n)}`; em.casual.textContent = `Your rank stays the same${wait(L.looking?.c)}`; em.friends.textContent = c ? `${c.name} wants you at their table` : on ? `${many(on, 'friend')} here now` : 'Only people you invite'; em.friends.classList.toggle('call', !!c);
  }, off = lg.on(draw); draw(); lg.hello();
  // A game you dropped out of comes before anything else.
  last().then(t => { if (t?.mine === 'in' && t.state === 'playing' && s.el.isConnected) top.append(h('button.mban.still', { type: 'button', onclick: go(() => app.join(t.code)) }, icon('undo'), h('span', h('b', 'Your game is still going'), h('small', `Go back to table ${t.code}`)), icon('play'))); });
  return s;
}
// The last table you sat at, if it's still there.
const last = async () => { const c = P.last; if (!c) return null; try { const t = await api.table(c, P['seat:' + c]); if (t.gone) forget(c); return t.gone || t.solo || t.match && t.mine !== 'in' ? null : t; } catch { return null; } };
const forget = c => savePrefs({ ['seat:' + c]: undefined, ...(P.last === c && { last: undefined }) });

// ---- with friends
export function withFriends(app) {
  const no = h('p.tno', { role: 'alert' }), code = h('input.codein', { id: 'code', maxLength: 5, placeholder: '•••••', autocapitalize: 'characters', autocomplete: 'off', spellcheck: false, 'aria-label': 'Table code, five characters', oninput: () => { no.textContent = ''; code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); go.disabled = code.value.length !== 5; if (!go.disabled) go.focus({ preventScroll: true }); } }), go = h('button.btn.go', { type: 'submit', disabled: true }, 'Join'), again = h('div');
  // A code nobody uses is said right here, so it can be put right without starting over.
  const join = async c => { go.disabled = true; let t; try { t = await api.table(c, P['seat:' + c]); } catch (e) { no.textContent = e.message; go.disabled = false; return; } if (t.gone) { no.textContent = `No table has the code ${c}. Check it with whoever gave it to you: tables close a while after everyone has gone.`; code.focus(); code.select(); return; } s.close(); app.join(c); };
  const here = h('div'), draw = () => here.replaceChildren(hereList(app, () => s.close())), s = back(sheet('With Friends', [here, h('div.two', h('section', pic('flag'), h('h3', 'Start a table'), h('p.dim', 'You get a link, a code and a picture to scan. Send any of them to up to five friends.'), btn('Start a table', 'plus', () => { s.close(); app.host(); }, 'go')), h('section', pic('key'), h('h3', 'Join a table'), h('p.dim', 'Type the five-character code a friend sent you. You’ll see the table before you sit down.'), h('form', { onsubmit: e => { e.preventDefault(); if (code.value.length === 5) join(code.value); } }, code, go), no, again))], { wide: true, cls: 'friends', onclose: () => off() }), () => online(app)), off = lg.on(draw); draw();
  last().then(t => { if (t && s.el.isConnected) again.append(btn(`Go back to table ${t.code}`, 'undo', () => { s.close(); app.join(t.code); }, 'quiet')); }); return s;
}

// ---- a table, before you sit down: who's there, how strong the decks are, and how it plays
const SPEED = { step: 'step by step', slow: 'slow', normal: 'at normal speed', fast: 'fast' }, fact = (ic, b, t) => h('li', icon(ic), h('span', h('b', b), t && h('small', t)));
// Resolves to true once you want to sit down. A seat you already have needs no second look.
export async function lookAt(app, code) {
  const key = P['seat:' + code]; let t; try { t = await api.table(code, key); } catch (e) { if (key) return true; toast(e.message, true); return false; }
  if (t.mine) return true; if (t.gone) { forget(code); return gone(app, code); } if (t.solo || t.match) return shut(app, t);
  const ds = await app.decks().catch(() => []), d = ds.find(x => x.id === P.deck); await canGrade(); const mine = d && grade(d.cards).power;
  return new Promise(done => {
    let yes = false, was; const box = h('div.tlook'), s = sheet(t.host ? `${t.host}’s table` : `Table ${code}`, box, { cls: 'tableof', onclose: () => { clearInterval(poll); done(yes); } });
    const draw = () => {
      const k = JSON.stringify(t); if (k === was) return; was = k; const busy = t.gone || t.starting || t.state !== 'lobby', full = !busy && t.free < 1, people = t.seats?.filter(p => !p.bot && p.deck) || [], fair = mine && people.length && balance({ me: 'me', order: ['me', ...people.map((_, i) => i)], players: { me: { deck: { power: { n: mine } } }, ...people.map(p => ({ name: p.name, deck: p.deck })) } });
      const line = t.gone ? 'This table has closed.' : t.starting || t.state === 'playing' ? 'They’re playing right now. You can sit down for the next game: this page changes by itself when they’re done.' : busy ? 'Their game has just ended. You can sit down as soon as they set up the next one.' : full ? 'All six seats are taken. The host can make room by removing a computer player.' : !t.seats.some(p => !p.bot && p.here) ? 'Nobody is here right now. You can sit down and wait: whoever comes later finds you here.' : `Getting ready. ${many(t.free, 'seat')} free.`;
      const held = box.contains(document.activeElement); box.replaceChildren(h('p.tsay', { role: 'status', class: busy || full ? 'wait' : '' }, icon(busy || full ? 'moon' : 'check'), line),
        t.gone ? '' : h('div.tseats', t.seats.map(p => h('div.tseat', { style: { '--pc': p.color }, class: p.here ? '' : 'away' }, h('i.tpic', p.deck?.img ? art(p.deck.img) : icon(p.bot ? 'bot' : 'user')), h('span', h('b', p.name), h('small', p.deck?.cmd || 'Choosing a deck'), h('em', p.bot ? 'Computer player' : p.here ? '' : 'Away')), p.deck?.power && gem(p.deck.power))), !busy && t.free > 0 && h('div.tseat.free', h('i.tpic', icon('plus')), h('span', h('b', t.free > 1 ? `${t.free} free seats` : 'One free seat'), h('small', t.free > 1 ? 'One of them is yours if you want it' : 'It’s yours if you want it')))),
        t.gone ? '' : h('ul.tfacts', t.rules ? fact('check', 'Full Magic rules', 'The game follows every card and every turn for you.') : fact('hand', 'Open table', `You move the cards yourselves, like at a real table. ${t.life} life each.`), t.rules && fact('trophy', t.ranked ? 'Ranked game' : 'Friendly game', t.ranked ? 'It moves your rank against real players, up or down.' : 'Your rank stays the same.'), fact('image', place(t.arena).name), t.seats.some(p => p.bot) && fact('bot', `Computer players go ${SPEED[t.pace] || SPEED.normal}`), mine && fact('cards', `Your deck: ${d.name}`, `Power ${mine}. ${fair ? fair.text + '. ' : ''}You can still pick another one.`)),
        h('div.tgo', btn('Sit down', null, () => { yes = true; audio.unlock(); s.close(); }, 'go big', { disabled: busy || full }), btn('Not now', null, () => s.close(), 'quiet'))); if (held) box.querySelector('.go:not(:disabled)')?.focus({ preventScroll: true });
    }; draw();
    const poll = setInterval(async () => { if (!s.el.isConnected) return clearInterval(poll); if (document.hidden) return; try { t = await api.table(code, key); if (s.el.isConnected) draw(); } catch { /* it's asked again in a moment */ } }, 4000);
  });
}
// An old link or a wrong code: what it means, and what to do instead.
function gone(app, code) {
  const s = sheet('This table has closed', [h('p', `There’s no table ${code} any more. Tables close a while after everyone has gone.`), h('p.dim', 'If a friend sent you this link, ask for a new one. Or start a table and send them yours.'), h('div.row.mid', btn('Start a table', 'plus', () => { s.close(); app.host(); }, 'go'), btn('Type a code', 'edit', () => { s.close(); withFriends(app); }), btn('Close', null, () => s.close(), 'quiet'))], { cls: 'ask tgone' }); return false;
}
function shut(app, t) {
  const s = sheet(t.solo ? 'Somebody is testing a deck' : 'This is a match', [h('p', t.solo ? 'That’s somebody trying out a deck alone, so there’s no seat there.' : 'Its seats are kept for the players who were matched.'), h('div.row.mid', btn('Play Online', 'users', () => { s.close(); online(app); }, 'go'), btn('Close', null, () => s.close(), 'quiet'))], { cls: 'ask tgone' }); return false;
}
