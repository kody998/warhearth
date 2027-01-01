// How ranking works, as pictures: the climb through the ranks, what one game is worth, what counts, and the scale decks are graded on.
// Every number is worked out by the rules that keep the score (shared/ranks.js and shared/power.js), so the pictures can't fall behind them.
import { h, icon, sheet } from './ui.js';
import { OFFLINE, api } from './api.js';
import { L } from './league.js';
import { decks as mine } from './store.js';
import { gem, grade, ready } from './power.js';
import { TIERS, badgeUrl, WIDE, STEP, rankOf, scoreReal, scoreNpc, nth } from '../shared/ranks.js';
import { BRACKETS, bandOf, room } from '../shared/power.js';
import { LEAGUES, carry } from '../shared/seasons.js';
const url = badgeUrl, sign = n => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0'), pic = (src, cls) => h('img', { src, alt: '', class: cls, draggable: false }), part = (t, sub, ...k) => h('section.xp', h('h3', t), sub && h('p.xs', sub), ...k);
const pick = (label, l, now, f) => h('div.xpick', { role: 'group', 'aria-label': label }, l.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === now), disabled: k === null, onclick: () => f(k) }, t)));

// ---- the climb, and what one game does from the stair you tap
const PRICE = ['Nothing to lose', 'Losses cost half', 'Losses cost ¾', 'Losses cost in full'], price = t => PRICE[Math.min(t, 3)];
function climb() {
  const me = L.me, best = me?.real.n ? me.real.p : me?.npc.n ? me.npc.p : null; let at = rankOf(best ?? 0).t, board = me && !me.real.n && me.npc.n ? 'npc' : 'real', n = 4, than = 0;
  const stairs = h('div.climb'), game = h('div'), from = () => (best != null && rankOf(best).t === at ? best : at * WIDE + (at ? STEP : 0));
  const draw = () => {
    stairs.replaceChildren(...TIERS.map((T, i) => h('button.stair', { type: 'button', style: { '--i': i, '--tc': T.color }, 'aria-pressed': String(i === at), 'aria-label': `${T.name}, from ${i * WIDE} points. ${price(i)}.`, onclick: () => { at = i; draw(); } }, best != null && rankOf(best).t === i && h('u', 'You'), pic(url(T.id)), h('b', T.name), h('span.sb', h('i', i === TIERS.length - 1 ? 'The top' : ['III', 'II', 'I'].map((s, k) => h('em', { class: best != null && rankOf(best).t === i && rankOf(best).k === k ? 'on' : '' }, s))), h('small', i === TIERS.length - 1 ? `${i * WIDE} and up` : `${i * WIDE} – ${(i + 1) * WIDE - 1}`)), h('small.sp', price(i)))));
    const p = from(), r = rankOf(p); if (!at && than < 0) than = 0; let rows;
    if (board === 'real') { const o = Math.max(0, p + than * WIDE * 2); rows = Array.from({ length: n }, (_, k) => [k ? `You’re ${nth(k + 1)}` : 'You win', scoreReal(Array.from({ length: n }, (_, i) => ({ id: i === k ? 'me' : 'o' + i, p: i === k ? p : o, place: i + 1 })), k ? 'o0' : 'me').me.d]); }
    else rows = [['You win', scoreNpc(p, true, n - 1).d], ['You lose', scoreNpc(p, false, n - 1).d]];
    const top = Math.max(150, ...rows.map(x => Math.abs(x[1])));
    game.replaceChildren(h('div.xset', pick('Kind of game', [['real', 'Real players'], ['npc', 'Computer']], board, k => { board = k; draw(); }), h('label', h('span', board === 'real' ? 'At the table' : 'Computer players'), pick('How many', (board === 'real' ? [2, 3, 4, 5, 6] : [1, 2, 3, 4, 5]).map(x => [board === 'real' ? x : x + 1, String(x)]), n, k => { n = k; draw(); })), board === 'real' && h('label', h('span', 'The others are'), pick('Their rank', [[at ? -1 : null, 'Two ranks lower'], [0, 'Your rank'], [1, 'Two ranks higher']], than, k => { than = k; draw(); }))),
      h('div.xbars', rows.map(([t, d], i) => h('div', { class: d > 0 ? 'up' : d < 0 ? 'down' : 'nil' }, h('span', t), h('i', h('i', { style: { '--v': Math.abs(d) / top } })), h('b', sign(d))))), h('p.xs', best != null && p === best ? `For you, at ${p} points.` : `For a player at ${r.title}, with ${p} points.`, ' ', at === 0 ? 'Apprentices can’t lose any.' : ''));
  }; draw();
  return [part('The climb', `Every ${STEP} points is a step, and three steps take you to the next rank. Tap a rank to see what a game is worth there.`, stairs, h('div.xprice', { 'aria-hidden': 'true' }, PRICE.map((t, i) => h('span', { style: { gridColumn: i === 3 ? '4 / 8' : i + 1 } }, t)))), part('What one game is worth', null, game)];
}
const box = (ic, t, s, cls = '') => h('div.fbox', { class: cls }, h('b', ic && icon(ic), h('span', t)), s && h('small', s));
const flow = () => part('Two ranks, kept apart', null, h('div.flow', box('play', 'Finish a game', 'Under the full Magic rules', 'start'), h('div.fork', h('div', h('u'), box('users', 'A ranked game against people', 'Found under “Ranked”, or a table set to ranked'), h('u'), box('trophy', 'Your real-player rank', null, 'end')), h('div', h('u'), box('cpu', 'Only you and the computer', null), h('u'), box('trophy', 'Your computer rank', null, 'end')))),
  h('ul.xnote', [['Someone leaves in the first two rounds', 'It counts for nobody.'], ['You leave later than that', 'It counts as a loss.'], ['You play with friends, or in Casual', 'It’s in your record and counts for prizes, and no rank moves. At a table with friends, the host can make the game ranked. Then everybody has to agree.']].map(([a, b]) => h('li', h('b', a), h('span', b)))));

// ---- the scale decks are graded on. A bracket is as wide as it is on the scale from 1 to 10.
const edge = b => { let n = 1; while (bandOf(n) < b) n = Math.round(n * 10 + 1) / 10; return n; }, SPAN = b => (b === 5 ? 10 : edge(b + 1)) - edge(b), x = n => `${(n - 1) / 9 * 100}%`;
const KINDS = [['gc', 'Game Changers'], ['fast', '… that make fast mana'], ['two', 'Two-card combos'], ['turn', 'Extra-turn cards'], ['deny', 'Shutting off everyone’s lands']], fits = (k, b) => { const n = room(k, b); return n === Infinity ? (k === 'two' || k === 'deny' ? 'yes' : 'any') : n ? (n === 1 ? 'one' : `up to ${n}`) : k === 'two' || k === 'deny' ? 'no' : 'none'; };
function scale() {
  const pins = h('div.xpins'), sold = h('div.xsold'); (async () => {
    await ready(); const rows = [], l = (await mine()).slice(0, 8).map(d => ({ name: d.name, n: grade(d.cards)?.power })).filter(d => d.n).sort((a, b) => a.n - b.n);
    if (l.length) pins.before(h('p.xs', 'Your own decks:')); pins.append(...l.map(d => h('span', { class: d.n > 5.5 ? 'l' : '', dataset: { b: bandOf(d.n) }, style: { left: x(d.n) } }, h('b', d.n.toFixed(1)), h('em', d.name))));
    // A name that would run into another one moves down a line.
    const W = pins.clientWidth || 300; [...pins.children].forEach((e, i) => { const at = (l[i].n - 1) / 9 * W, w = e.offsetWidth, a = l[i].n > 5.5 ? at + 16 - w : at - 16; let r = rows.findIndex(u => u.every(([c, d]) => a > d + 10 || a + w < c - 10)); if (r < 0) r = rows.push([]) - 1; rows[r].push([a, a + w]); e.style.setProperty('--r', r); }); pins.style.setProperty('--n', rows.length);
    if (OFFLINE) return; const all = (await api.precons().catch(() => [])).map(d => d.power?.n).filter(Boolean).sort((a, b) => a - b); if (all.length > 20) { sold.style.left = x(all[0]); sold.style.width = `${(all.at(-1) - all[0]) / 9 * 100}%`; sold.append(h('span', `Ready-made decks: ${all[0].toFixed(1)} to ${all.at(-1).toFixed(1)}, usually about ${Math.round(all[all.length >> 1])}`)); sold.classList.add('on'); }
  })().catch(() => {});
  return part('The power scale', 'The number on a deck’s gem says how strong it is, from 1 to 10. Its color is the Commander bracket that number belongs to.', h('div.xscale', h('div.xband', [2, 3, 4, 5].map(b => h('i', { dataset: { b }, style: { width: `${SPAN(b) / 9 * 100}%` } }, h('b', String(b)), h('span', BRACKETS[b][0])))), h('div.xtick', Array.from({ length: 10 }, (_, i) => h('span', { style: { left: x(i + 1) } }, String(i + 1)))), sold, pins));
}
const pair = (a, b, t, s) => h('div.xpair', h('div', gem({ n: a, b: bandOf(a) }), h('i'), gem({ n: b, b: bandOf(b) })), h('b', t), h('small', s));
const power = () => [scale(),
  part('Where a grade comes from', null, h('div.flow two', h('div.fork in', h('div', box('cards', 'What’s in the deck', 'Checked against the official bracket rules'), h('u')), h('div', box('shuffle', 'How it plays', 'Speed, consistency, interaction and finishing, dealt out 400 times'), h('u'))), box('trophy', 'The higher one decides the bracket', null, 'end'))),
  part('What each bracket allows', null, h('div.xtab', { role: 'table' }, h('div', { role: 'row' }, h('span'), [2, 3, 4, 5].map(b => h('b', { role: 'columnheader', dataset: { b } }, String(b), h('small', BRACKETS[b][0])))), KINDS.map(([k, t]) => h('div', { role: 'row' }, h('span', { role: 'rowheader' }, t), [2, 3, 4, 5].map(b => fits(k, b)).map(v => h('em', { role: 'cell', class: v === 'no' || v === 'none' ? 'no' : '' }, v))))), h('p.xs', 'Game Changers are the cards Wizards lists as strong enough to swing a game alone. Bracket 1, Exhibition, is for theme decks made just for fun, so only you can choose it.')),
  part('What makes a fair table', null, h('div.xpairs', pair(3.2, 4.1, 'Fair', 'Up to 1.5 apart'), pair(3.2, 5.4, 'A bit uneven', 'Up to 3 apart'), pair(3.2, 7.9, 'Not a fair fight', 'More than 3 apart')), h('p.xs', 'A grade is a good guess, not a promise. It can’t see how well someone plays. It also says nothing about computer players, who don’t know how to use the strongest cards.'))];

// ---- leagues: which one a deck plays in, and how a month goes
const shield = l => pic(`assets/leagues/${l.id}.webp`, 'crest'), leagues = () => [
  part('Your deck picks the league', 'There’s one for each power level, so strong decks only meet strong decks.', h('div.xlg', LEAGUES.map(l => h('div', { style: { '--lc': l.color } }, shield(l), h('b', l.name), h('span', `Power ${l.power}`), h('small', l.about))))),
  part('What counts for a league', null, h('div.flow', box('users', 'A game against real people', 'Found under “Ranked”, or a friends’ table set to ranked', 'start'), h('div.fork', h('div', h('u'), box('check', 'All decks from one league', null), h('u'), box('trophy', 'That league, and your all-time rank', null, 'end')), h('div', h('u'), box('shuffle', 'Decks from different leagues', null), h('u'), box('trophy', 'Your all-time rank only', null, 'end'))))),
  part('A season lasts a month', null, h('div.xsea', h('div', h('b', 'The 1st'), h('span', 'A new season begins')), h('i'), h('div', h('b', 'All month'), h('span', 'Every win moves you up')), h('i'), h('div', h('b', 'The last day'), h('span', 'The best three in each league win a trophy')), h('i'), h('div', h('b', 'And again'), h('span', `Everyone keeps half: 600 points become ${carry(600)}`))), h('p.xs', 'You need at least three games in a league to win its trophy. You can play in all four at once, with different decks.')),
  part('In a match', null, h('ul.xnote', [['You leave, or you’re gone for more than a minute and a half', 'It counts as a loss.'], ['You think for too long', 'A rope burns down. Then the game goes on without your choice, and the third time you’re out.'], ['Talking', 'Strangers can only use ready-made phrases, and you see their uploaded pictures only if you want to.']].map(([a, b]) => h('li', h('b', a), h('span', b)))))];

// ---- the page. `on` is 'rank', 'league' or 'deck'.
export function explain(on = 'rank') {
  const body = h('div.xpl'), tabs = h('div.seg'), draw = () => { tabs.replaceChildren(...[['rank', 'Ranks'], ['league', 'Leagues'], ['deck', 'Deck power']].map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === on), onclick: () => { on = k; draw(); s.body.scrollTop = 0; } }, t))); body.replaceChildren(...on === 'rank' ? [...climb(), flow()] : on === 'league' ? leagues() : power()); }, s = sheet('How ranking works', [tabs, body], { wide: true, cls: 'explain' }); draw(); return s;
}
