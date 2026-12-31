// The community's playmats and card backs: look through them, put one on, and share your own. The owner's desk, where new ones are looked at, is here as well.
import { h, icon, btn, ibtn, sheet, ask, toast } from './ui.js';
import { L, send, hello } from './league.js';
import { api, OFFLINE } from './api.js';
import { mine, picture, ready } from './pics.js';
import { shrink } from './art.js';
import { cartLink } from '../shared/shop.js';
import * as audio from './audio.js';
export const NAME = { mat: 'playmat', sleeve: 'card back' }, SMALL = { mat: [480, 280], sleeve: [240, 334] };
// What goes on the table when you choose one.
export const worn = i => (i.kind === 'mat' ? { id: 'custom', url: i.url, name: i.name, by: i.by } : 'pic:' + i.url);
const same = (now, i) => (i.kind === 'mat' ? now?.url === i.url : now === 'pic:' + i.url), many = (n, w) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`, list = o => send('gallery?' + new URLSearchParams(o)), blobOf = data => fetch(data).then(r => r.blob());
const state = i => (!i.mine ? '' : i.ok ? (i.uses ? `Used by ${many(i.uses, 'player')}` : 'Everyone can see it') : 'Waiting to be checked');
const tile = (i, on, tap) => { const say = state(i) || `by ${i.by}`; return i.kind === 'mat' ? h('button.mat', { type: 'button', class: on ? 'on' : '', onclick: tap }, h('img', { src: i.small, alt: '', loading: 'lazy', decoding: 'async' }), h('span', h('b', i.name), say)) : h('button.sl', { type: 'button', class: on ? 'on' : '', onclick: tap }, h('i.slp', h('img.art', { src: i.small, alt: '', loading: 'lazy', decoding: 'async' })), h('span', i.name), h('small', say)); };

// The wall of pictures. `now` is what you're using, `pick` puts one on.
export function wall(app, kind, { now, pick, page: whole }) {
  let sort = 'new', page = 1, seq = 0; const grid = h('div', { class: kind === 'mat' ? 'mats' : 'slgrid' }), more = h('div.gmore'), top = h('div.gtop'), el = h('div.wall', top, grid, more), TABS = [['new', 'Newest'], ['top', 'Most used'], ['mine', 'Yours']];
  const head = () => top.replaceChildren(h('div.wishes', TABS.map(([k, t]) => h('button.wish', { type: 'button', 'aria-pressed': String(k === sort), onclick: () => { sort = k; load(); } }, t))), whole ? '' : btn('Share one of yours', 'up', () => offer(app, kind, load), 'small'));
  async function load(add) {
    const my = ++seq; if (add !== true) { page = 1; head(); grid.replaceChildren(); more.replaceChildren(h('div.busy', h('div.ember'))); } try {
      const r = await list({ kind, sort, page }); if (my !== seq) return; grid.append(...r.items.map(i => tile(i, same(now, i), () => view(app, i, { now, pick, changed: load }))));
      more.replaceChildren(r.more ? btn('Show more', 'down', () => { page++; load(true); }, 'quiet') : r.total ? '' : h('p.empty', sort === 'mine' ? `You haven’t shared a ${NAME[kind]} yet.` : `Nobody has shared a ${NAME[kind]} yet. Yours could be the first.`));
    } catch (e) { if (my === seq) more.replaceChildren(h('p.empty', e.message)); }
  } load(); return el;
}
// One picture up close.
function view(app, i, { now, pick, changed }) {
  const act = (t, ic, f, cls) => btn(t, ic, async () => { try { await f(); } catch (e) { toast(e.message, true); } }, cls), said = state(i) || (i.uses ? `Used by ${many(i.uses, 'player')}` : '');
  const s = sheet(i.name, h('div.gview', { class: 'k-' + i.kind }, h('img', { src: i.url, alt: i.name }), h('p.dim', i.mine ? 'Shared by you' : `Shared by ${i.by}`, said && ` · ${said}`), h('div.row.wrap', btn(same(now, i) ? 'You’re using this one' : i.kind === 'mat' ? 'Use this playmat' : 'Use this card back', 'check', () => { s.close(); send('gallery', { what: 'use', id: i.id }).catch(() => {}); audio.sfx('page'); pick(worn(i)); }, 'go', { disabled: same(now, i) }),
    i.mine ? act('Take it back', 'trash', async () => { if (!await ask('Take it back?', { text: 'It leaves the gallery, and anyone using it goes back to their usual one.', ok: 'Take it back', bad: true })) return; await send('gallery', { what: 'back', id: i.id }); s.close(); toast('It’s out of the gallery.'); changed(); }, 'quiet') : act('Report', 'flag', () => report(app, i, () => { s.close(); changed(); }), 'quiet'))), { wide: i.kind === 'mat', cls: 'gsheet' }); return s;
}
const known = async app => { if (!await app.needName()) return false; await hello(); if (!L.me) toast('Can’t reach the game server. Check your connection.', true); return !!L.me; };
async function report(app, i, done) { if (!await known(app)) return; const s = sheet('What’s wrong with it?', h('div.list', [['rude', 'It’s hateful, sexual or gory'], ['mine', 'It’s my art, and I didn’t share it'], ['other', 'Something else']].map(([why, t]) => btn(t, null, async () => { s.close(); try { await send('gallery', { what: 'tell', id: i.id, why }); toast('Thanks. You won’t see it again, and it’ll be looked at.'); done(); } catch (e) { toast(e.message, true); } }, 'wide')))); }

// ---- sharing
// Picks one of your own pictures to share.
export async function offer(app, kind, done) {
  await ready; const l = mine(kind); if (!l.length) return void toast(`Add a ${NAME[kind]} of your own first, with “Your own picture”.`); if (l.length === 1) return share(app, kind, l[0].id, done);
  const s = sheet(`Which ${NAME[kind]}?`, h('div', { class: kind === 'mat' ? 'mats' : 'slgrid' }, l.map(x => (kind === 'mat' ? h('button.mat', { type: 'button', 'aria-label': 'Share this playmat', onclick: () => { s.close(); share(app, kind, x.id, done); } }, h('img', { src: x.data, alt: '' })) : h('button.sl', { type: 'button', 'aria-label': 'Share this card back', onclick: () => { s.close(); share(app, kind, x.id, done); } }, h('i.slp', h('img.art', { src: x.data, alt: '' })))))), { wide: true });
}
export async function share(app, kind, id, done) {
  if (OFFLINE) return toast('Sharing is in the full game.'); if (!await known(app)) return; const data = picture(id); if (!data) return;
  const name = h('input', { id: 'gal-name', type: 'text', maxLength: 32, placeholder: 'What’s it called?', autocomplete: 'off', 'aria-label': 'Name of the picture' }), mayI = h('input', { type: 'checkbox', id: 'gal-ok' }), go = h('button.btn.go', { type: 'submit' }, icon('up'), h('span', 'Share it'));
  const s = sheet('Share with everyone', h('form.gshare', { class: 'k-' + kind, onsubmit: async e => {
    e.preventDefault(); if (!name.value.trim()) { toast('Give it a name first.'); return name.focus(); } if (!mayI.checked) return toast('Tick the box if you may share this picture.'); go.disabled = true; go.lastChild.textContent = 'Sending…';
    try { const b = await blobOf(data), c = await shrink(b, ...SMALL[kind]), sm = await new Promise(r => c.toBlob(r, 'image/jpeg', .84)), [url, small] = await Promise.all([api.upload(b), api.upload(sm)]), r = await send('gallery', { kind, name: name.value.trim(), url, small }); s.close(); audio.sfx('play'); toast(r.ok ? 'It’s in the gallery.' : 'Sent. Everyone will see it once it’s been checked.'); hello(); done?.(); } catch (x) { toast(x.message, true); go.disabled = false; go.lastChild.textContent = 'Share it'; }
  } }, h('img', { src: data, alt: '' }), name, h('label.cbas', mayI, 'I made this picture, or I’m allowed to share it'), h('p.dim', 'Everyone who plays here can use it, with your name on it. New pictures are checked before they show up. Keep it clean: nothing hateful, sexual or gory.'), h('div.row.end', go)), { cls: 'gsheet' }); if (!matchMedia('(pointer:coarse)').matches) setTimeout(() => name.focus(), 80);
}

// ---- the page of its own
export async function galleryPage(app, { wear, bring, prefs }) {
  let kind = 'mat'; const box = h('div'), top = h('div'), boss = h('div.gboss'), draw = () => { top.replaceChildren(h('div.bigseg', { role: 'tablist' }, [['mat', 'image', 'Playmats', 'Under your cards'], ['sleeve', 'cards', 'Card backs', 'What others see']].map(([k, ic, a, b]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(kind === k), onclick: () => { kind = k; draw(); } }, icon(ic), h('span', h('b', a), h('small', b)))))); fill(); };
  const fill = () => box.replaceChildren(OFFLINE ? h('p.empty', 'The community gallery is in the full game.') : wall(app, kind, { page: true, now: prefs[kind], pick: async v => { await wear(kind, v); toast(kind === 'mat' ? 'That’s your playmat now.' : 'That’s your card back now.'); fill(); } }));
  const mineToo = () => boss.replaceChildren(L.boss == null ? '' : btn(L.boss ? `${many(L.boss, 'thing')} waiting for you` : 'Owner’s desk', 'shield', () => desk(app, () => { mineToo(); fill(); }), L.boss ? 'go' : 'quiet')); if (!OFFLINE) hello().then(mineToo); mineToo(); draw();
  return h('main.page.gal', h('div.phead', h('h1', 'Gallery'), h('div.row.wrap', boss, btn('Share yours', 'plus', () => bring(kind, fill), 'go'))), h('p.dim', 'Playmats and card backs from the people who play here. Tap one to use it.'), top, box);
}

// ---- the owner's desk
export async function desk(app, done) {
  if (OFFLINE || !await known(app)) return; let D; try { D = await send('owner'); } catch { const c = await ask('Owner’s code', { text: 'This is for the person who runs the game. It unlocks the tools for looking at shared pictures.', input: { placeholder: 'ABCD-EFGH-JKMN-PQRS-TUVW', max: 40 }, ok: 'Unlock' }); if (!c?.trim()) return; try { D = await send('owner', { code: c }); toast('Welcome. This device is the owner’s now.'); } catch (e) { return void toast(e.message, true); } }
  const body = h('div.desk2'), to = async o => { try { D = await send('owner', o); L.boss = D.waiting.length + D.told.length + (D.reports?.length || 0); draw(); return true; } catch (e) { toast(e.message, true); } }, SAY = { rude: 'hateful, sexual or gory', mine: 'says it’s their art', other: 'something else' };
  const card = i => h('div.dcard', { class: 'k-' + i.kind }, h('div.dpair', h('img', { src: i.url, alt: i.name }), h('figure', h('img', { src: i.small, alt: '' }), h('figcaption', 'In the list'))), h('b', i.name), h('small', `${i.kind === 'mat' ? 'Playmat' : 'Card back'} by ${i.by}`), i.told.length ? h('p.bhold', icon('flag'), h('span', 'Reported: ' + i.told.map(([w, n]) => `${SAY[w]}${n > 1 ? ` (${n})` : ''}`).join(', '))) : '', h('div.row', btn(i.told.length ? 'Keep it' : 'Approve', 'check', () => to({ id: i.id, what: 'yes' }), 'go'), btn('Turn down', null, () => to({ id: i.id, what: 'no' }), 'quiet'), ibtn('Turn down, and stop this player from sharing', 'ban', async () => { if (await ask(`Stop ${i.by} from sharing?`, { text: 'All of their pictures leave the gallery, and they can’t share any more.', ok: 'Stop them', bad: true })) to({ id: i.id, what: 'ban' }); })));
  const draw = () => {
    const aff = h('input', { id: 'own-aff', type: 'url', value: D.aff, placeholder: 'https://partner.tcgplayer.com/c/…', 'aria-label': 'TCGplayer affiliate link', autocomplete: 'off', autocapitalize: 'off', spellcheck: false });
    const day = t => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }), one = r => h('div.drep', h('b', r.what), h('small', `${r.id}, ${day(r.at)}${r.card ? `, ${r.card.name}` : ''}`), r.text && h('p', r.text), h('div.row', btn('Copy it all', 'copy', () => navigator.clipboard.writeText(JSON.stringify(r, null, 1)).then(() => toast('Copied. Paste it to whoever fixes the game.'), () => sheet(r.id, h('textarea', { rows: 14, readOnly: true, value: JSON.stringify(r, null, 1), 'aria-label': 'The report' }))), 'quiet'), btn('Done with it', 'check', () => to({ fixed: r.id }), 'go')));
    body.replaceChildren(D.reports?.length ? h('section', h('h3', `Problems players reported (${D.reports.length})`), h('div.dreps', D.reports.map(one))) : '', D.told.length ? h('section', h('h3', 'Reported'), h('div.dgrid2', D.told.map(card))) : '', h('section', h('h3', D.waiting.length ? `Waiting (${D.waiting.length})` : 'Nothing is waiting'), D.waiting.length ? h('div.dgrid2', D.waiting.map(card)) : h('p.dim', `${many(D.shared, 'picture')} in the gallery. New ones turn up here, and only you see them until you approve.`), h('label.cbas', h('input', { type: 'checkbox', checked: D.open, onchange: e => to({ open: e.target.checked }) }), 'Show new pictures right away, and let me check them after')),
      h('section', h('h3', 'TCGplayer affiliate link'), h('p.dim', D.aff ? 'It’s on every buy link in the game, and players are told it’s an affiliate link.' : 'Once TCGplayer accepts you into their affiliate program, paste your link here. Every buy link in the game then goes through it.'), h('form.dform', { onsubmit: e => { e.preventDefault(); to({ aff: aff.value }).then(ok => ok && toast(D.aff ? 'Saved. Buy links use it from now on.' : 'Buy links are plain again.')); } }, aff, h('button.btn.go', { type: 'submit' }, 'Save')), D.aff && h('a.link', { href: cartLink([[1, 7357]], D.aff), target: '_blank', rel: 'noopener' }, 'Try it with one card')));
  }; draw(); sheet('Owner’s desk', body, { wide: true, onclose: () => done?.() });
}
