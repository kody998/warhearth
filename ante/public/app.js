import { BY_ID, CARDS, HOUSES, PACK, RARITY, STARTER } from '/shared/cards.js';
import { BLOOD, DECK, ROUNDS, viewScore } from '/shared/engine.js';
import { check, newSeed } from '/shared/fair.js';
import { LOOK, LOOKS } from '/shared/looks.js';
import { back, card } from '/art.js';
import { cloth } from '/looks-art.js';

const $ = s => document.querySelector(s), app = $('#app'), ask = $('#ask'), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), n = x => Math.round(x).toLocaleString('en'), usd = c => `$${(c / 100).toFixed(2)}`, one = (k, w) => `${n(k)} ${w}${k === 1 ? '' : 's'}`;
const keep = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { return null; } };
let token = keep('ante'), me = null, rules = { tables: [], hold: 13, fee: .05, marketFee: .05, bundles: null }, tab = 'play', ws = null, tries = 0;
let deck = [], look = null, offers = null, pulled = null, aisle = 'packs'; // on the Cards and Shop pages
let wait = null, m = null, log = [], choice = null, busy = false, proof = null, fair = null; // at the table

// ---- talking to the server
async function api(path, body) {
  let r, j; try { r = await fetch(path, { method: body ? 'POST' : 'GET', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: body && JSON.stringify(body) }); j = await r.json(); } catch { throw new Error('Can’t reach the table. Check your connection.'); }
  if (r.status === 401 && token) leave();
  if (!r.ok) throw new Error(j.error); if (j.me) { me = j.me; } return j;
}
// Come in with a new key, or go back to the door.
function arrive(j) { token = j.token; keep('ante', token); deck = [...me.deck]; tab = 'play'; m = wait = pulled = offers = null; const old = ws; ws = null; old?.close(); connect(); draw(); }
function leave() { token = null; keep('ante', null); me = m = wait = null; const old = ws; ws = null; old?.close(); if (ask.open) ask.close(); draw(); }
const go = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message); } };
// A popover, so it sits above an open dialog.
let hush; const quiet = () => { clearTimeout(hush); const t = $('#toast'); if (t.matches(':popover-open')) t.hidePopover(); };
function toast(s) { quiet(); const t = $('#toast'); t.textContent = s; t.showPopover(); hush = setTimeout(quiet, 4200); }
const say = o => { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); else toast('Reconnecting…'); };
function connect() {
  if (!token) return; ws = new WebSocket(location.origin.replace('http', 'ws') + '/ws'); const w = ws;
  w.onopen = () => { tries = 0; w.send(JSON.stringify({ t: 'enter', token })); };
  w.onmessage = e => hear(JSON.parse(e.data));
  w.onclose = e => { if (ws !== w || !token) return; if (e.code === 4001) { api('/api/me').catch(x => toast(x.message)); return; } setTimeout(connect, Math.min(8000, 500 * 2 ** tries++)); };
}
async function hear(x) {
  if (x.t === 'no') { busy = false; toast(x.why); if (m) table(); }
  if (x.t === 'sealed') { proof = { print: x.print, deck: x.deck, seed: newSeed(), drawn: [] }; note(); say({ t: 'ready', seed: proof.seed }); }
  if (x.t === 'waiting') { wait = x.ante; draw(); }
  if (x.t === 'unseated') { wait = null; toast(x.why); await api('/api/me').catch(() => {}); draw(); }
  if (x.t === 'lobby') { if (wait !== null || (m && !m.end)) { wait = null; m = null; await api('/api/me').catch(() => {}); draw(); } }
  if (x.t === 'match') {
    if (!m || m.end) { log = []; choice = null; look = null; fair = null; quiet(); } wait = null; if (ask.open) ask.close(); const was = m; m = x; m.at = performance.now(); busy = false; if (x.view.phase !== 'pick' || x.view.me.pick) choice = null;
    proof ||= (() => { try { return JSON.parse(sessionStorage.proof); } catch { return null; } })(); if (proof) { for (const id of x.view.me.hand) if (!proof.drawn.includes(id)) proof.drawn.push(id); note(); }
    m.fresh = x.events.some(e => e.k === 'reveal') || (x.events.some(e => e.k === 'showdown') && 'all'); record(x, was); table();
    if (x.end) { const p = x.end.proof; try { fair = !proof?.drawn.length ? 'missed' : p.print === proof.print && p.seed === proof.seed && await check({ ...p, print: proof.print, seed: proof.seed, deck: proof.deck }) && proof.drawn.every((id, i) => p.order[i] === id) ? 'yes' : 'no'; } catch { fair = 'unable'; } proof = null; note(); await api('/api/me').catch(() => {}); if (m === x) table(); }
  }
}
const note = () => { try { proof ? sessionStorage.proof = JSON.stringify(proof) : sessionStorage.removeItem('proof'); } catch { /* private browsing */ } };

// ---- pages
const purse = () => `<span class="purse"><i class="chip"></i><b class="num">${n(me.chips)}</b> chips</span>`;
const top = () => `<header class="wrap top"><span class="mark">Red Ante</span>${purse()}<nav class="nav" aria-label="Main">${[['play', 'Play'], ['cards', 'Cards'], ['shop', 'Shop'], ['you', 'You']].map(([k, w]) => `<button data-do="tab:${k}" ${tab === k ? 'aria-current="page"' : ''}>${w}</button>`).join('')}</nav></header>`;
const pages = {
  door: () => `<main class="door"><div class="fan">${['ox', 'widow', 'deep', 'fuse'].map((id, i) => card(id, { attrs: `style="transform:rotate(${(i - 1.5) * 9}deg)"` })).join('')}</div><div><h1>Red Ante</h1></div><p>Build a deck of twelve. Hide one card. Bet on the rest. A match takes about three minutes.</p>
    <form id="join"><label class="field">Your name<input name="name" maxlength="18" autocomplete="nickname" required></label><label class="tick"><input type="checkbox" name="adult" required>I’m 21 or older</label><button class="btn main">Take 2,000 chips and sit down</button></form><p><button class="link" data-do="signin">I already have an account</button></p><p class="note">Chips are for play. They can’t be ${rules.bundles ? '' : 'bought or '}cashed out.</p></main>`,
  play: () => `${top()}<main class="wrap"><div class="lede"><h1>Pick a table</h1><p class="note">Both players put in the ante. The winner takes the pot, less ${rules.fee * 100}% for the house.</p></div>
    <div class="books">${rules.tables.map((a, i) => { const hold = a * rules.hold; return `<button class="book ${['tide', 'gilt', 'ash'][i]}" data-do="sit:${a}" ${me.chips < hold ? 'disabled' : ''}><span class="in"><b class="num">${a}</b><span>chip ante</span><small>${me.chips < hold ? `Needs ${n(hold)} chips` : `Most you can lose: ${n(hold)}`}</small></span><i></i></button>`; }).join('')}</div>
    <div class="free"><div><h2>Practice</h2><p>Play against the computer with nothing at stake.</p></div><button class="btn" data-do="practice">Play a practice match</button></div>
    ${me.topUp !== null ? `<div class="free"><div><h2>Running low?</h2><p>${me.topUp ? `Your next free chips are ready in ${Math.ceil(me.topUp / 36e5)} hours.` : 'The house will bring you back up to 1,000 chips, once a day.'}</p></div><button class="btn" data-do="topup" ${me.topUp ? 'disabled' : ''}>Take free chips</button></div>` : ''}
    ${me.login ? '' : `<div class="free"><div><h2>Keep what you win</h2><p>Your chips and cards live only in this browser. A password keeps them safe, and lets you play on any device.</p></div><button class="btn" data-do="tab:you">Save your account</button></div>`}
    <div class="strip"><h2>Your deck</h2><button class="link" data-do="tab:cards">Change it</button></div><div class="minis">${me.deck.map(id => card(id)).join('')}</div>
    <div class="row" style="margin-top:22px"><button class="link" data-do="rules">How to play</button><button class="link" data-do="limits">Limits and breaks</button></div></main>`,
  you: () => `${top()}<main class="wrap you"><section><h2>${esc(me.name)}</h2><form id="rename" class="inline"><input name="name" maxlength="18" value="${esc(me.name)}" aria-label="Name at the table" required><button class="btn quiet">Change name</button></form><p class="note">This is the name your rivals see.</p></section>
    ${me.login ? `<section><h2>Your account</h2><p>You sign in as <strong>${esc(me.login)}</strong>${me.devices > 1 ? `, and you’re signed in on ${me.devices} devices` : ''}.</p><div class="row"><button class="btn quiet" data-do="newpass">Change password</button><button class="btn quiet" data-do="newcode">New recovery code</button>${me.devices > 1 ? '<button class="btn quiet" data-do="outothers">Sign out other devices</button>' : ''}<button class="btn quiet" data-do="out">Sign out</button></div></section>`
      : `<section><h2>Save your account</h2><p>Your chips and cards live only in this browser. If it’s cleared, they’re gone. A password keeps them safe, and lets you play on any device.</p><form id="save" class="stack"><label class="field">Sign-in name<input name="login" minlength="3" maxlength="24" autocapitalize="none" autocomplete="username" spellcheck="false" required></label><label class="field">Password, 8 characters or more<input name="pass" type="password" minlength="8" autocomplete="new-password" required></label><button class="btn main">Save my account</button></form><p><button class="link" data-do="signin">I already have an account</button></p></section>`}
    <section><h2>Limits and breaks</h2><p>${me.limits.cap === null ? 'You have no daily loss limit.' : `Your daily loss limit is ${n(me.limits.cap)} chips.`}</p><div class="row"><button class="btn quiet" data-do="limits">Change limits</button></div></section>
    <p><button class="link" data-do="closing">Close my account</button></p></main>`,
  cards: () => {
    const c = look && BY_ID[look], have = look ? me.owned[look] || 0 : 0, inn = deck.includes(look), changed = deck.slice().sort().join() !== me.deck.slice().sort().join();
    return `${top()}<main class="wrap"><div class="strip"><h2>Your cards</h2><span class="tally ${deck.length === DECK ? '' : 'short'}"><b class="num">${deck.length}</b> of ${DECK} in your deck</span></div>
    <div class="grid">${CARDS.map(x => { const k = me.owned[x.id] || 0; return card(x.id, { tag: 'button', count: k, attrs: `data-do="look:${x.id}" aria-label="${esc(x.name)}. ${x.cost} blood, ${x.power} power. ${esc(x.text)} ${k ? deck.includes(x.id) ? 'In your deck.' : 'Not in your deck.' : 'You don’t own this.'}"` }).replace('class="card', `class="${k ? deck.includes(x.id) ? 'in' : 'out' : 'none'}${look === x.id ? ' sel' : ''} card`); }).join('')}</div></main>
    <div class="bar"><div class="in"><div class="say">${c ? `<strong>${esc(c.name)}</strong>${c.text || 'No tricks. Just weight.'} <span>${HOUSES[c.house]}, ${RARITY[c.rarity].toLowerCase()}</span>` : 'Bright cards are in your deck. Tap any card to read it.'}</div><div class="row">${c && have ? `<button class="btn" data-do="swap" ${!inn && deck.length >= DECK ? 'disabled' : ''}>${inn ? 'Take out' : deck.length >= DECK ? 'Deck is full' : 'Add to deck'}</button>${have > 1 || !STARTER.includes(look) && !me.deck.includes(look) ? '<button class="btn quiet" data-do="sell">Sell one</button>' : ''}` : c ? '<button class="btn quiet" data-do="tab:shop">Find it in the shop</button>' : ''}${changed ? `<button class="btn main" data-do="save" ${deck.length !== DECK ? 'disabled' : ''}>Save deck</button>` : ''}</div></div></div>`;
  },
  shop: () => {
    const shelf = kind => LOOKS.filter(l => l.kind === kind).map(l => { const on = me.wear[kind] === l.id, have = !l.price || me.looks.includes(l.id); return `<div class="look">${kind === 'back' ? back(undefined, l.id) : `<div class="swatch" style="${cloth(l.id)}">${card('siren')}${back(2, me.wear.back)}<div class="slot">3</div></div>`}<h3>${esc(l.name)}</h3>${on ? '<span class="on">In use</span>' : have ? `<button class="btn quiet" data-do="wear:${l.id}">Use</button>` : `<button class="btn" data-do="buylook:${l.id}" ${me.chips < l.price ? 'disabled' : ''}>${n(l.price)} chips</button>`}</div>`; }).join('');
    const aisles = {
      packs: () => `${pulled ? `<div class="pulled">${pulled.map((p, i) => `<figure style="animation-delay:${i * .16}s">${card(p.card)}<figcaption>${p.fresh ? '<em>New.</em> ' : ''}${BY_ID[p.card].text || 'No tricks. Just weight.'}</figcaption></figure>`).join('')}</div>` : ''}<section class="packs">${back(undefined)}<div><h2>${me.packs ? `You have ${one(me.packs, 'pack')}` : 'Packs'}</h2><p>${PACK.size} cards. Each one is ${Object.entries(PACK.odds).map(([k, o]) => `${Math.round(o * 100)}% ${k}`).join(', ')}.</p><div class="row">${me.packs ? '<button class="btn main" data-do="open">Open a pack</button>' : ''}<button class="btn ${me.packs ? 'quiet' : 'main'}" data-do="buy" ${me.chips < PACK.price ? 'disabled' : ''}>Buy a pack for ${PACK.price} chips</button></div></div></section>`,
      backs: () => `<p class="note">Your rival looks at this every time you hide a card. It doesn’t change how you play.</p><div class="looks">${shelf('back')}</div>`,
      tables: () => `<p class="note">Your side of the table, on your screen and your rival’s. It doesn’t change how you play.</p><div class="looks wide">${shelf('cloth')}</div>`,
      market: () => !offers ? '<p class="note">Looking…</p>' : !offers.length ? '<p class="note">Nobody is selling right now. To sell a spare, open Cards, tap it, and choose Sell one.</p>' : `<div class="offers">${offers.map(o => `<div class="offer">${card(o.card)}<div><h3>${esc(BY_ID[o.card].name)}</h3><p>${o.mine ? 'Yours, waiting for a buyer' : `From ${esc(o.name)}${me.owned[o.card] ? `. You own ${me.owned[o.card]}` : ''}`}</p></div>${o.mine ? `<button class="btn quiet" data-do="take:${o.id}">Take back</button>` : `<button class="btn" data-do="take:${o.id}" ${me.chips < o.price ? 'disabled' : ''}>${n(o.price)} chips</button>`}</div>`).join('')}</div>`,
      chips: () => `<p class="practice">Test checkout. No card is asked for and no money moves.</p><div class="tills">${rules.bundles.map(b => `<div class="till"><h3>${esc(b.name)}</h3><b class="num">${n(b.chips)}</b>chips<button class="btn" data-do="order:${b.id}">${usd(b.cents)}</button></div>`).join('')}</div><p class="note" style="margin-top:16px">Chips are for play. They can never be cashed out.</p>`,
    };
    return `${top()}<main class="wrap"><div class="aisles" role="navigation" aria-label="Shop">${[['packs', 'Packs'], ['backs', 'Card backs'], ['tables', 'Tables'], ['market', 'Market'], ...(rules.bundles ? [['chips', 'Chips']] : [])].map(([k, w]) => `<button data-do="aisle:${k}" ${aisle === k ? 'aria-current="page"' : ''}>${w}</button>`).join('')}</div>${aisles[aisle]()}</main>`;
  },
  waiting: () => `<main class="waiting"><div class="fan">${back(undefined, me.wear.back)}${back(undefined, me.wear.back)}</div><h1>Waiting for a rival</h1><div class="burn"></div><p>Table ante: ${wait} chips. Your seat is held while this page is open.</p><button class="btn quiet" data-do="leave">Leave the table</button></main>`,
};
function draw() { if (m) return table(); const on = document.activeElement?.dataset?.do; app.innerHTML = !me ? pages.door() : wait !== null ? pages.waiting() : pages[tab](); if (on) app.querySelector(`[data-do="${on}"]`)?.focus({ preventScroll: true }); }

// ---- the table
const unit = () => m.ante || 10, who = w => w === 'me' ? 'You' : esc(m.rival), verb = (w, a, b) => `${who(w)} ${w === 'me' ? a : b}`;
function record(x, was) {
  const add = (s, c = '') => log.push([s, c]); if (!log.length) add('Round 1', 'rnd');
  for (const e of x.events) {
    const amt = n((e.n || 0) * unit());
    if (e.k === 'reveal') for (const w of ['me', 'foe']) { const c = x.view[w].line[e.round]; add(!c ? verb(w, 'passed.', 'passed.') : c.id && !c.veiled ? `${verb(w, 'played', 'played')} ${BY_ID[c.id].name}.` : w === 'me' ? `You veiled ${BY_ID[c.id].name}.` : `${esc(x.rival)} veiled a card that cost ${c.cost}.`); }
    if (e.k === 'draw') add(`Bone Page: ${verb(e.who, 'draw', 'draws')} a card.`); if (e.k === 'blood') add(`Bellows Hag: ${verb(e.who, 'gain', 'gains')} 1 blood.`); if (e.k === 'peek') add(e.who === 'me' ? 'Fathom Seer: you see their hand.' : `Fathom Seer: ${esc(x.rival)} sees your hand.`);
    if (e.k === 'check') add(verb(e.who, 'check.', 'checks.')); if (e.k === 'bet') add(verb(e.who, `bet ${amt}.`, `bets ${amt}.`)); if (e.k === 'raise') add(verb(e.who, `raise by ${amt}.`, `raises by ${amt}.`)); if (e.k === 'call') add(verb(e.who, 'call.', 'calls.')); if (e.k === 'fold') add(verb(e.who, 'fold.', 'folds.'));
  }
  if (was && !was.end && x.view.round > was.view.round) add(`Round ${x.view.round + 1}`, 'rnd');
}
function status(v) {
  const amt = n(v.bet * unit()), last = m.events.findLast(e => ['bet', 'raise', 'check'].includes(e.k) && e.who === 'foe');
  if (v.phase === 'pick') return v.me.pick ? `${v.me.pick.pass ? 'You’re passing this round' : `${BY_ID[v.me.pick.card].name} is ${v.me.pick.veil ? 'veiled' : 'ready'}`}. Waiting for ${esc(m.rival)}.` : v.foe.ready ? `${esc(m.rival)} has chosen. Your turn.` : `Round ${v.round + 1} of ${ROUNDS}. Choose a card.`;
  if (v.turn === 'foe') return `Waiting for ${esc(m.rival)} to ${v.foe.put < v.me.put ? 'answer your bet' : 'check or bet'}.`;
  return v.due ? `${esc(m.rival)} ${last?.k === 'raise' ? 'raises' : 'bets'} ${amt}. Will you match it?` : last?.k === 'check' ? `${esc(m.rival)} checks. Check, or bet ${amt}?` : `Your turn. Check, or bet ${amt}?`;
}
function result(v) {
  const { how, winner, total } = v.over, $$ = m.end.money, f = { yes: '✓ Shuffle checked by this device: nobody changed it.', no: 'This shuffle didn’t match its fingerprint. Keep a screenshot and tell the house.', unable: 'This device couldn’t check the shuffle.', missed: 'This device joined partway through, so it can’t check the shuffle.' }[fair] || 'Checking the shuffle…';
  const why = how === 'fold' ? winner === 'me' ? `${esc(m.rival)} folded.` : 'You folded.' : how === 'power' ? `${total[0]} power against ${total[1]}.` : how === 'blood' ? `${total[0]} power each. ${winner === 'me' ? 'You' : esc(m.rival)} had more blood left.` : 'Level on power and on blood.';
  const h = winner === null ? 'A tie' : winner === 'me' ? $$ ? `You win ${n($$.net)} chips` : 'You win' : $$ ? `You lose ${n(-$$.net)} chips` : 'You lose';
  return `<div class="result ${winner === 'me' ? '' : 'bad'}"><h1>${h}</h1><p>${why} ${$$ ? winner === null ? 'Everyone keeps their chips.' : `The pot was ${n($$.pot)}${$$.fee ? `, and the house took ${n($$.fee)}` : ', with no house fee'}.` : 'Practice, so no chips moved.'}</p><p class="fair ${fair === 'yes' ? '' : 'off'}">${f}</p></div>`;
}
function table() {
  const v = m.view, sc = viewScore(v), on = document.activeElement?.dataset?.do, u = unit(), hidden = v.foe.line.some(e => e?.veiled && !e.id), pick = v.phase === 'pick' && !v.me.pick, c = look && BY_ID[look];
  const pips = p => `<span class="pips" role="img" aria-label="${p.blood} blood left">${Array.from({ length: BLOOD }, (_, i) => `<svg viewBox="0 0 20 24" class="${i < p.blood ? '' : 'gone'}"><path d="M10 0C13 7 19 10 19 16A9 8 0 0 1 1 16C1 10 7 7 10 0Z"/></svg>`).join('')}<b class="num">${p.blood}</b></span>`;
  const line = (w, k) => `<div class="line ${w === 'me' ? 'mine' : ''}" style="${cloth(m.wear[w].cloth)}">${Array.from({ length: ROUNDS }, (_, i) => {
    const e = v[w].line[i], now = m.fresh && (m.fresh === 'all' ? e?.veiled && w === 'foe' : i === v[w].line.length - 1), fl = now ? 'flip' : '';
    if (e === undefined) { const wait = i === v.round && v.phase === 'pick'; return wait && v[w].ready || wait && w === 'me' && v.me.pick ? `<div class="slot set">${back(undefined, m.wear[w].back)}</div>` : `<div class="slot ${wait ? 'now' : ''}">${i + 1}</div>`; }
    if (!e) return '<div class="slot passed">Passed</div>'; if (!e.id) return `<div class="slot set ${fl}">${back(e.cost, m.wear[w].back, 'title="Veiled. The number is what it cost."')}</div>`;
    const s = sc.cards[k][i]; return `<div class="slot set ${fl}">${card(e.id, { now: s.power, silent: s.silent, veiled: e.veiled && !v.over, tag: 'button', attrs: `data-do="look:${e.id}"` })}</div>`; }).join('')}</div>`;
  const acts = v.over ? `<button class="btn quiet" data-do="done">Leave</button><button class="btn main" data-do="again">${m.practice ? 'Practice again' : `Another at ${m.ante}`}</button>`
    : pick ? choice ? `<button class="btn quiet" data-do="unpick">Back</button>${v.me.veiled ? '' : '<button class="btn" data-do="play:veil">Play it veiled</button>'}<button class="btn main" data-do="play">Play it</button>` : '<button class="btn quiet" data-do="pass">Pass this round</button>'
    : v.options.length ? v.options.map(o => ({ fold: '<button class="btn quiet" data-do="act:fold">Fold</button>', check: '<button class="btn" data-do="act:check">Check</button>', call: `<button class="btn" data-do="act:call">Call ${n(v.due * u)}</button>`, bet: `<button class="btn main" data-do="act:bet">Bet ${n(v.bet * u)}</button>`, raise: `<button class="btn main" data-do="act:raise">Raise by ${n(v.bet * u)}</button>` })[o]).join('') : '';
  const tip = v.peek && !v.over && !c ? `<p><strong>You saw their hand in round ${v.peek.round + 1}</strong>${v.peek.hand.map(id => BY_ID[id].name).join(', ')}</p>` : c ? `<p><strong>${esc(c.name)}</strong>${c.text || 'No tricks. Just weight.'} <span>${HOUSES[c.house]}, costs ${c.cost}, power ${c.power}</span></p>` : `<p><span>${pick ? v.me.veiled ? 'Tap a card to read it. You’ve used your veil.' : 'Tap a card to read it. You can veil one card a match: your rival sees only its cost.' : 'Tap any card on the table to read it.'}</span></p>`;
  const ms = m.left && Math.max(0, m.left - (performance.now() - m.at));
  app.innerHTML = `<main class="match"><div class="side"><h2>${esc(m.rival)}</h2><div class="facts"><span>${one(v.foe.cards, 'card')}</span>${pips(v.foe)}</div></div>${line('foe', 1)}
    <div class="mid"><div class="pow ${sc.total[0] > sc.total[1] ? 'ahead' : ''}"><b class="num">${sc.total[0]}</b>your power</div><div class="pot"><b class="num">${n((v.me.put + v.foe.put) * u)}</b>${m.practice ? 'pretend pot' : 'in the pot'}</div><div class="pow ${sc.total[1] > sc.total[0] ? 'ahead' : ''}"><b class="num">${sc.total[1]}${hidden ? '+?' : ''}</b>their power</div><div class="recent">${log.filter(l => !l[1]).slice(-3).map(l => l[0]).join('<br>')}</div></div>
    ${line('me', 0)}<div class="side mine"><div class="facts">${pips(v.me)}</div><div class="facts"><span>You’ve put in ${n(v.me.put * u)}</span></div></div>
    ${v.over ? result(v) : `<div class="play"><div class="status" role="status">${status(v)}${m.left ? `<div class="clock"><i style="--from:${Math.min(1, ms / 45000)};--ms:${ms}ms;animation-duration:${ms}ms"></i></div>` : ''}</div><div class="tip">${tip}</div><div class="hand" style="--n:${Math.max(5, v.me.hand.length)}">${v.me.hand.map(id => { const dear = BY_ID[id].cost > v.me.blood; return card(id, { tag: 'button', attrs: `data-do="hold:${id}" aria-label="${esc(BY_ID[id].name)}. ${BY_ID[id].cost} blood, ${BY_ID[id].power} power. ${esc(BY_ID[id].text)}${dear ? ' You can’t afford it.' : ''}"` }).replace('class="card', `class="${choice === id || look === id && !choice ? 'sel ' : ''}${v.me.pick?.card === id ? 'picked ' : v.phase !== 'pick' || v.me.pick ? 'rest ' : ''}${dear ? 'dear ' : ''}card`); }).join('')}</div></div>`}
    <div class="acts">${acts}</div><aside class="log"><h2>So far</h2><ol>${log.map(([s, k]) => `<li class="${k}">${s}</li>`).join('')}</ol></aside></main>`;
  m.fresh = false; for (const b of app.querySelectorAll('.acts .btn')) if (busy) b.disabled = true; const l = app.querySelector('.log'); l.scrollTop = l.scrollHeight; if (on) app.querySelector(`[data-do="${on}"]`)?.focus({ preventScroll: true });
}

// ---- dialogs
const pop = html => { ask.innerHTML = html; if (!ask.open) ask.showModal(); ask.scrollTop = 0; }, shut = '<button class="btn quiet" data-do="shut">Close</button>';
const talk = {
  rules: () => pop(`<h2>How to play</h2><p>Four rounds. The most power at the end takes the pot, unless somebody folds first.</p>
    <h3>Each round</h3><ul><li>Both players secretly choose a card, or pass. Then both turn over.</li><li>Cards cost blood. You have ${BLOOD} for the whole match.</li><li>Then you bet: check, bet, call, raise or fold. Bets are one ante in rounds 1 and 2, and two antes in rounds 3 and 4. Each round allows one bet and one raise.</li></ul>
    <h3>The veil</h3><p>Once a match you can play a card face down. Your rival sees what it cost, and nothing else until the end. “When revealed” text doesn’t happen on a veiled card.</p>
    <h3>Facing</h3><p>The cards you both play in the same round face each other.</p><h3>Ties</h3><p>Level on power, whoever has more blood left wins. Still level, everyone keeps their chips.</p>
    <h3>Chips</h3><p>Sitting down sets aside ${rules.hold} antes, the most you could lose. What you don’t bet comes straight back. The house takes ${rules.fee * 100}% of a won pot, and nothing if somebody folds in round 1.</p>
    <h3>Fair shuffles</h3><p>The server locks in its half of your shuffle before your device adds the other half. After each match your browser repeats the shuffle and compares.</p><div class="row">${shut}</div>`),
  limits: () => { const l = me.limits; pop(`<h2>Limits and breaks</h2><p>In the last 24 hours you’re ${l.lost ? `down ${n(l.lost)} chips` : 'not down'}.</p><h3>Daily loss limit</h3><p>${l.cap === null ? 'You have no limit.' : `Your limit is ${n(l.cap)} chips.`} ${l.next ? `It changes to ${l.next.cap === null ? 'no limit' : n(l.next.cap)} on ${new Date(l.next.at).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' })}.` : ''}</p><form id="cap" class="row"><input name="cap" type="number" min="0" step="1" inputmode="numeric" aria-label="Daily loss limit in chips" placeholder="Chips a day" style="flex:1 1 140px" value="${l.cap ?? ''}"><button class="btn main">Set limit</button>${l.cap !== null ? '<button class="btn quiet" type="button" data-do="nocap">Remove</button>' : ''}</form><p style="margin-top:9px">A lower limit starts now. A higher one starts tomorrow.</p>
    <h3>Take a break</h3><p>${l.away ? `You’re on a break until ${new Date(l.away).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. ` : ''}Staked tables close to you for the time you choose. A break can’t be cut short.</p><div class="row">${[1, 7, 30].map(d => `<button class="btn quiet" data-do="away:${d}">${one(d, 'day')}</button>`).join('')}</div><h3>Need to talk?</h3><p>The National Council on Problem Gambling lists free, confidential help at ncpgambling.org.</p><div class="row">${shut}</div>`); },
  signin: () => pop(`<h2>Sign in</h2><form id="in" class="stack"><label class="field">Sign-in name<input name="login" maxlength="24" autocapitalize="none" autocomplete="username" spellcheck="false" required></label><label class="field">Password<input name="pass" type="password" autocomplete="current-password" required></label>${me && !me.login ? `<p>You’re playing as a guest. Signing in leaves ${esc(me.name)}’s chips and cards behind.</p>` : ''}<button class="btn main">Sign in</button></form><div class="row">${shut}<button class="btn quiet" data-do="lostpass">I forgot my password</button></div>`),
  lostpass: () => pop(`<h2>Use your recovery code</h2><p>It’s the code you were given when you saved your account. It signs out every other device.</p><form id="rescue" class="stack" style="margin-top:14px"><label class="field">Sign-in name<input name="login" maxlength="24" autocapitalize="none" autocomplete="username" spellcheck="false" required></label><label class="field">Recovery code<input name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label><label class="field">New password, 8 characters or more<input name="pass" type="password" minlength="8" autocomplete="new-password" required></label><button class="btn main">Set new password</button></form><div class="row">${shut}</div>`),
  code: c => pop(`<h2>Write this down</h2><p>If you forget your password, this code is the only way back in. We can’t show it again.</p><p class="code">${esc(c)}</p><div class="row"><button class="btn quiet" data-do="copy:${esc(c)}">Copy it</button><button class="btn main" data-do="shut">I’ve saved it</button></div>`),
  newpass: () => pop(`<h2>Change password</h2><p>Your other devices will be signed out.</p><form id="pass" class="stack" style="margin-top:14px"><input name="login" value="${esc(me.login)}" autocomplete="username" hidden><label class="field">Current password<input name="old" type="password" autocomplete="current-password" required></label><label class="field">New password, 8 characters or more<input name="pass" type="password" minlength="8" autocomplete="new-password" required></label><button class="btn main">Change password</button></form><div class="row">${shut}</div>`),
  newcode: () => pop(`<h2>New recovery code</h2><p>Your old code will stop working.</p><form id="code" class="stack" style="margin-top:14px"><label class="field">Password<input name="pass" type="password" autocomplete="current-password" required></label><button class="btn main">Get a new code</button></form><div class="row">${shut}</div>`),
  closing: () => pop(`<h2>Close your account?</h2><p>Your chips, cards, packs, card backs and tables will be gone, and so will your name. Nobody can bring them back.</p><form id="close" class="stack" style="margin-top:14px">${me.login ? '<label class="field">Password<input name="pass" type="password" autocomplete="current-password" required></label>' : ''}<button class="btn main">Close it for good</button></form><div class="row">${shut}</div>`),
  checkout: o => pop(`<h2>${esc(o.name)}</h2><p>${n(o.chips)} chips for ${usd(o.cents)}.</p><p class="practice" style="margin-top:14px">This is a test. No card is asked for and no money moves.</p><div class="row">${shut}<button class="btn main" data-do="pretend:${o.order}">Pretend to pay ${usd(o.cents)}</button></div>`),
  sell: () => { const c = BY_ID[look]; pop(`<h2>Sell ${esc(c.name)}</h2><p>You get the price less ${rules.marketFee * 100}% for the house. You can take the card back until somebody buys it.</p><form id="offer" class="row"><input name="price" type="number" min="1" max="1000000" step="1" inputmode="numeric" required aria-label="Price in chips" placeholder="Price in chips" style="flex:1 1 140px"><button class="btn main">Put it up for sale</button></form><div class="row">${shut}</div>`); },
  away: d => pop(`<h2>Take a ${one(+d, 'day').replace('s', '')} break?</h2><p>You won’t be able to play for chips until it ends, and it can’t be undone. Practice stays open.</p><div class="row"><button class="btn quiet" data-do="limits">Back</button><button class="btn main" data-do="reallyaway:${d}">Start the break</button></div>`),
};

// ---- what buttons do
const sit = o => { if (busy) return; wait = null; say({ t: 'sit', ...o }); };
const send = a => { if (busy) return; busy = true; say({ t: 'act', a }); table(); };
const does = {
  tab: t => { tab = t; look = null; pulled = null; deck = [...me.deck]; draw(); scrollTo(0, 0); if (t === 'shop') aisle = 'packs'; },
  aisle: a => { aisle = a; pulled = null; draw(); if (a === 'market') { offers = null; draw(); api('/api/market').then(j => { offers = j.offers; draw(); }).catch(e => toast(e.message)); } },
  buylook: go(async id => { await api('/api/look/buy', { item: id }); toast(`${LOOK[id].name} is yours, and in use.`); draw(); }), wear: go(async id => { await api('/api/look/wear', { item: id }); draw(); }),
  order: go(async id => { if (!me.login) { does.tab('you'); toast('Save your account first, so what you buy can’t be lost.'); return; } talk.checkout(await api('/api/order', { bundle: id })); }), pretend: go(async o => { await api('/api/order/pretend', { order: o }); ask.close(); toast('Chips added.'); draw(); }),
  signin: () => talk.signin(), lostpass: () => talk.lostpass(), newpass: () => talk.newpass(), newcode: () => talk.newcode(), closing: () => talk.closing(), copy: go(async c => { try { await navigator.clipboard.writeText(c); } catch { throw new Error('Couldn’t copy it. Press and hold the code to select it.'); } toast('Copied.'); }),
  out: go(async () => { await api('/api/account/out', {}); leave(); }), outothers: go(async () => { await api('/api/account/out-others', {}); toast('Your other devices are signed out.'); draw(); }),
  sit: a => sit({ ante: +a }), practice: () => sit({ practice: true }), leave: () => say({ t: 'leave' }), topup: go(async () => { await api('/api/top-up', {}); draw(); }),
  look: id => { look = id; draw(); }, swap: () => { deck = deck.includes(look) ? deck.filter(x => x !== look) : [...deck, look]; draw(); }, save: go(async () => { await api('/api/deck', { deck }); toast('Deck saved.'); draw(); }),
  buy: go(async () => { await api('/api/pack/buy', {}); pulled = null; draw(); }), open: go(async () => { pulled = (await api('/api/pack/open', {})).cards; draw(); scrollTo(0, 0); }),
  take: go(async id => { const o = offers.find(x => x.id === id); try { const j = await api('/api/market/take', { id, price: o.price }); offers = j.offers; toast(o.mine ? 'Back in your collection.' : `${BY_ID[j.card].name} is yours.`); } catch (e) { offers = (await api('/api/market')).offers; toast(e.message); } draw(); }),
  hold: id => { look = id; choice = m.view.phase === 'pick' && !m.view.me.pick && BY_ID[id].cost <= m.view.me.blood ? id : null; table(); }, unpick: () => { choice = look = null; table(); },
  play: veil => { const c = choice; look = null; send({ do: 'play', card: c, veil: veil === 'veil' }); }, pass: () => send({ do: 'pass' }), act: a => { look = null; send({ do: a }); },
  done: () => { m = null; look = null; draw(); }, again: () => { const o = m.practice ? { practice: true } : { ante: m.ante }; m = null; look = null; draw(); sit(o); },
  shut: () => ask.close(), rules: () => talk.rules(), limits: () => talk.limits(), sell: () => talk.sell(), away: d => talk.away(d), nocap: go(async () => { await api('/api/limit', { cap: null }); talk.limits(); }), reallyaway: go(async d => { await api('/api/away', { days: +d }); talk.limits(); draw(); }),
};
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (!b || b.disabled) return; quiet(); const [k, ...a] = b.dataset.do.split(':'); does[k]?.(a.join(':')); });
const forms = {
  join: async f => { arrive(await api('/api/join', { name: f.name, adult: f.adult === 'on' })); talk.rules(); },
  cap: async f => { if (f.cap === '') return; await api('/api/limit', { cap: +f.cap }); talk.limits(); if (!m) draw(); },
  offer: async f => { await api('/api/market/offer', { card: look, price: +f.price }); ask.close(); toast(`${BY_ID[look].name} is up for sale.`); draw(); },
  rename: async f => { await api('/api/account/name', { name: f.name }); toast('Name changed.'); draw(); },
  save: async f => { const { code } = await api('/api/account/save', f); draw(); talk.code(code); },
  in: async f => { const j = await api('/api/account/in', f); ask.close(); arrive(j); toast(`Welcome back, ${me.name}.`); },
  rescue: async f => { const j = await api('/api/account/rescue', f); arrive(j); talk.code(j.code); },
  pass: async f => { await api('/api/account/pass', { old: f.old, pass: f.pass }); ask.close(); toast('Password changed.'); draw(); },
  code: async f => talk.code((await api('/api/account/code', f)).code),
  close: async f => { await api('/api/account/close', f); leave(); toast('Your account is closed.'); },
};
document.addEventListener('submit', async e => {
  e.preventDefault(); quiet(); const b = e.submitter; if (b) b.disabled = true;
  try { await forms[e.target.id](Object.fromEntries(new FormData(e.target))); } catch (x) { toast(x.message); } finally { if (b) b.disabled = false; }
});

try { rules = await api('/api/rules'); if (token) { await api('/api/me'); deck = [...me.deck]; connect(); } } catch (e) { toast(e.message); }
draw();
