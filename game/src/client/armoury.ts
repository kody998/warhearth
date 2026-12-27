import { el, esc } from './hud';
import type { Menu } from './menu';
import { buildsOf, gunOf, KIT_NAME, kitOf, padName, saveSettings, type SavedGun, type Settings } from './settings';
import { FINISH_IDS, FINISHES, type FinishDef, type FinishId } from './finishes';
import type { Showroom } from './gfx/showroom';
import {
  FITS,
  PARTS,
  SLOT_NAMES,
  STAT_NAMES,
  stats,
  tune,
  type Build,
  type PartId,
  type PartSlot,
  type Stats,
} from '../sim/builds';
import { BOLT_GUNS, PRIMARIES, SECONDARIES, WEAPONS, type WeaponDef, type WeaponId } from '../sim/weapons';
export const thumb = (w: WeaponId) => `${import.meta.env.BASE_URL}assets/ui/guns/${w}.webp`;
const SLOTS: PartSlot[] = ['optic', 'muzzle', 'under', 'mag', 'laser'],
  BARE: Record<PartSlot, [string, string]> = {
    optic: ['As issued', 'The sight it came with.'],
    muzzle: ['Bare muzzle', 'Nothing on the end.'],
    under: ['No grip', 'Hand on the handguard.'],
    mag: ['Standard', 'The magazine it came with.'],
    laser: ['No laser', 'Nothing to give you away.'],
  };
/** Guns on the wall, by what you would ask for. */
const SHELVES: [string, WeaponId[]][] = [
  ['Rifles', ['rifle', 'ak', 'burst', 'dmr']],
  ['Bolt-action snipers', BOLT_GUNS],
  ['Submachine guns', ['smg', 'pdw']],
  ['Shotguns', ['pump', 'auto12']],
  ['Machine guns', ['lmg']],
  ['Pistols', ['pistol', 'magnum', 'revolver', 'mpistol']],
  ['Shotguns', ['sawn']],
  ['Launchers', ['glauncher', 'drum', 'rocket', 'tube']],
];
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
/** A swatch that looks like the paint. */
function swatch(id: FinishId) {
  const f: FinishDef = FINISHES[id],
    [a, b, c] = [f.a, f.b ?? f.a, f.c ?? f.a].map(hex);
  if (f.kind === 1)
    return `radial-gradient(circle at 24% 30%,${b} 0 20%,transparent 21%),radial-gradient(circle at 74% 22%,${c} 0 14%,transparent 15%),radial-gradient(circle at 62% 78%,${b} 0 24%,transparent 25%),radial-gradient(circle at 20% 84%,${c} 0 13%,transparent 14%),${a}`;
  if (f.kind === 2)
    return `linear-gradient(118deg,transparent 0 34%,${b} 34% 52%,transparent 52% 76%,${c} 76%),linear-gradient(62deg,${c} 0 18%,transparent 18% 60%,${b} 60% 70%,transparent 70%),${a}`;
  if (f.kind === 3)
    return `linear-gradient(105deg,${a} 0 42%,${b} 42% 58%,${a} 58% 63%,${b} 63% 67%,${a} 67% 71%,${b} 71% 73%,${a} 73%)`;
  return f.metal
    ? `linear-gradient(135deg,${a},#fff8 48%,${a} 60%),${a}`
    : `linear-gradient(135deg,#fff2,transparent 60%),${a}`;
}
/** What a trigger pull does up close, in plain numbers. */
function facts(d: WeaponDef): [string, string][] {
  const best = d.damage[0][1],
    kill = d.round
      ? 'Direct hit'
      : d.pellets
        ? `${Math.ceil(100 / best)} of ${d.pellets[0]} pellets`
        : `${Math.ceil(100 / best)} ${Math.ceil(100 / best) === 1 ? 'hit' : 'hits'}`;
  return [
    ['Magazine', String(d.mag)],
    ['To kill, up close', kill],
    ['Aims in', d.adsTime.toFixed(2) + ' s'],
    ['Reloads in', (d.shells ? d.reload * d.mag : d.reload).toFixed(1) + ' s'],
  ];
}
/** Loadouts, the gun wall and the gunsmith. The gun itself is live 3D behind these; everything here is laid over it. */
export class Armoury {
  room!: Showroom;
  from: 'main' | 'play' | 'pause' | 'match' = 'main';
  private slot: 0 | 1 = 0;
  private calls: { slot: PartSlot; e: HTMLElement; line: SVGLineElement }[] = [];
  private node: HTMLElement | null = null;
  constructor(
    private m: Menu,
    private s: Settings,
  ) {}
  get on() {
    return ['kits', 'pick', 'smith'].includes(this.m.name);
  }
  private save() {
    saveSettings(this.s);
    this.m.hooks.changed('guns');
  }
  private open(name: 'kits' | 'pick' | 'smith', back: () => void) {
    const was = this.on,
      n = this.m.open(name, false, back);
    n.classList.add('bench', 'at-' + name);
    this.node = n;
    this.calls = [];
    this.handle(n);
    return { n, was };
  }
  /** Drag anywhere that is not a control to turn the gun; the wheel leans in. */
  private handle(n: HTMLElement) {
    let id = -1;
    const free = (t: EventTarget | null) => !(t as HTMLElement).closest?.('.nav,.panel,a,input');
    n.addEventListener('pointerdown', (e) => {
      if (!free(e.target) || e.button) return;
      id = e.pointerId;
      n.setPointerCapture(id);
      n.classList.add('grab');
    });
    n.addEventListener('pointermove', (e) => {
      if (e.pointerId === id) this.room.turn(e.movementX * 0.0062, e.movementY * 0.0045);
    });
    const end = () => {
      id = -1;
      n.classList.remove('grab');
    };
    n.addEventListener('pointerup', end);
    n.addEventListener('pointercancel', end);
    n.addEventListener('dblclick', (e) => free(e.target) && this.room.reset());
    n.addEventListener('wheel', (e) => free(e.target) && this.room.scale(Math.exp(-e.deltaY * 0.0011)), {
      passive: true,
    });
  }
  /** Calls back with the data-k of whatever is pointed at or focused, or null for nothing. */
  private peek(n: HTMLElement, on: (k: string | null) => void) {
    let cur: string | null = null;
    const go = (t: EventTarget | null) => {
      const k = ((t as HTMLElement | null)?.closest?.('[data-k]') as HTMLElement | null)?.dataset.k ?? null;
      if (k !== cur) on((cur = k));
    };
    n.addEventListener(
      'pointerover',
      (e) => e.pointerType === 'mouse' && !n.classList.contains('grab') && go(e.target),
    );
    n.addEventListener('focusin', (e) => go(e.target));
    n.addEventListener('pointerleave', () => go(null));
  }
  private bars(now: Stats, was = now) {
    return `<dl class="stats">${STAT_NAMES.map(([k, t]) => {
      const a = Math.round(was[k] * 100),
        b = Math.round(now[k] * 100),
        lo = Math.min(a, b);
      return `<dt>${t}</dt><dd><i style="width:${lo}%"></i>${a === b ? '' : `<i class="${b > a ? 'up' : 'down'}" style="width:${Math.abs(b - a)}%"></i>`}</dd>`;
    }).join('')}</dl>`;
  }
  private facts(d: WeaponDef, o = d) {
    const was = facts(o);
    return `<dl class="facts">${facts(d)
      .map(([k, v], i) => `<div><dt>${k}</dt><dd${v === was[i][1] ? '' : ' class="new"'}>${esc(v)}</dd></div>`)
      .join('')}</dl>`;
  }
  private extras(w: WeaponId) {
    const g = gunOf(this.s, w),
      l = Object.values(g.parts).map((p) => PARTS[p!].name);
    if (g.finish !== 'factory') l.push(FINISHES[g.finish].name);
    return l;
  }
  private put(w: WeaponId, g: SavedGun = gunOf(this.s, w)) {
    void this.room.show(w, g.parts, g.finish);
  }
  private keys(list: ['ok' | 'back' | 'turn' | 'swap', string][]) {
    const pad = this.m.input.device === 'pad',
      sony = this.m.input.sony,
      name = { ok: pad ? padName(0, sony) : '', back: pad ? padName(1, sony) : 'Esc' };
    const f = el('footer', 'foot');
    f.innerHTML = list
      .filter(([k]) => pad || (k !== 'ok' && k !== 'swap'))
      .map(([k, t]) => {
        const key =
          k === 'turn'
            ? pad
              ? 'Right stick'
              : 'Drag'
            : k === 'swap'
              ? `${padName(4, sony)} ${padName(5, sony)}`
              : name[k];
        return `<span><span class="key">${key}</span>${t}</span>`;
      })
      .join('');
    return f;
  }
  // -------------------------------------------------------------- five loadouts
  kits(focus = '') {
    const { m, s } = this,
      { n, was } = this.open('kits', () => this.leave());
    const play = this.from === 'play',
      mid = this.from === 'pause' || this.from === 'match';
    if (play) n.append(m.play.head(3));
    else n.append(el('header', '', `<h2>Loadouts</h2>${mid ? `<p class="lede">${esc(m.hooks.handover())}</p>` : ''}`));
    const rack = el('div', 'rack panel'),
      right = el('div', 'carry');
    const rows = s.kits.map((k, i) => {
      const b = m.btn('', 'kit', () => {
        s.active = i;
        this.save();
        rows.forEach((r, j) => r.setAttribute('aria-pressed', String(j === i)));
        draw(i);
      });
      b.dataset.k = 'k' + i;
      b.setAttribute('aria-pressed', String(i === s.active));
      rack.append(b);
      return b;
    });
    const label = (i: number) => {
      const k = s.kits[i];
      rows[i].innerHTML =
        `<span class="num">${i + 1}</span><span><b>${esc(k.name)}</b><small>${esc(WEAPONS[k.guns[0]].name)}<br>${esc(WEAPONS[k.guns[1]].name)}</small></span><img src="${thumb(k.guns[0])}" alt="">`;
    };
    s.kits.forEach((_, i) => label(i));
    let shown = -1;
    const draw = (i: number, slot: 0 | 1 = 0) => {
      const k = s.kits[i];
      if (i !== shown) {
        shown = i;
        const name = el('input', 'name nav') as HTMLInputElement;
        name.value = k.name;
        name.maxLength = KIT_NAME;
        name.spellcheck = false;
        name.setAttribute('aria-label', 'Name of this loadout');
        name.oninput = () => {
          k.name = name.value.trim() || `Loadout ${i + 1}`;
          label(i);
          saveSettings(s);
        };
        name.onkeydown = (e) => {
          if (e.key === 'Enter') name.blur();
          if (e.key !== 'Escape') e.stopPropagation();
        };
        const cards = ([0, 1] as const).map((q) => {
          const w = k.guns[q],
            d = WEAPONS[w],
            c = el('section', 'card panel'),
            x = this.extras(w);
          c.dataset.k = 'g' + q;
          const pick = m.btn(
            '',
            'gun',
            () => {
              s.active = i;
              this.pick(q);
            },
            `<img src="${thumb(w)}" alt=""><span class="which">${q ? 'Secondary' : 'Primary'}</span><b>${esc(d.name)}</b><small>${esc(d.kind)}</small>`,
          );
          pick.dataset.f = 'pick' + q;
          const smith = m.btn('Customise', 'btn', () => {
            s.active = i;
            this.smith(q);
          });
          smith.dataset.f = 'smith' + q;
          const row = el('div', 'do');
          row.append(
            m.btn('Change gun', 'btn', () => pick.click()),
            smith,
          );
          c.append(
            pick,
            el('p', 'chips', x.map((t) => `<span>${esc(t)}</span>`).join('') || '<em>As issued</em>'),
            row,
          );
          return c;
        });
        const two = el('div', 'two');
        two.append(...cards);
        right.replaceChildren(name, two);
      }
      this.put(k.guns[slot]);
    };
    const body = el('div', 'bay');
    body.append(rack, right);
    n.append(body);
    this.room.place = { x: 0.2, y: 0.36, fill: 0.5, floor: 0.02 };
    if (!was) this.room.enter();
    else this.room.look(null);
    draw(s.active);
    this.peek(n, (k) => {
      if (!k) draw(s.active);
      else if (k[0] === 'k') draw(+k[1]);
      else draw(shown, +k[1] as 0 | 1);
    });
    const f = this.keys([
      ['ok', 'Select'],
      ['turn', 'Turn the gun'],
      ['back', mid ? 'Back to the fight' : 'Back'],
    ]);
    const go = mid
      ? m.btn('Back to the fight', 'btn go', () => m.hooks.resume())
      : play
        ? m.btn('Drop in', 'btn go', () => m.hooks.deploy())
        : m.btn('Back', 'btn', () => m.goBack());
    f.prepend(go);
    n.append(f);
    const at = focus && (n.querySelector(`[data-f="${focus}"]`) as HTMLElement | null);
    (at || rows[s.active]).focus({ preventScroll: true });
  }
  private leave() {
    const { m } = this;
    if (this.from === 'play') m.play.show();
    else if (this.from === 'pause') m.pause();
    else if (this.from === 'match') m.hooks.resume();
    else m.main();
  }
  // -------------------------------------------------------------- the gun wall
  pick(slot: 0 | 1) {
    const { m, s } = this,
      kit = s.kits[s.active],
      { n } = this.open('pick', () => this.kits('pick' + slot)),
      list = slot ? SECONDARIES : PRIMARIES,
      shelf = el('div', 'shelf panel'),
      about = el('aside', 'about panel');
    this.slot = slot;
    n.append(el('header', '', `<h2>${slot ? 'Secondary' : 'Primary'}</h2><p class="lede">For ${esc(kit.name)}.</p>`));
    let first: HTMLElement | null = null;
    for (const [title, guns] of SHELVES) {
      const here = guns.filter((w) => list.includes(w));
      if (!here.length) continue;
      const g = el('div', 'wall');
      for (const w of here) {
        const b = m.btn(
          '',
          'tile',
          () => {
            kit.guns[slot] = w;
            this.save();
            this.kits('pick' + slot);
          },
          `<img src="${thumb(w)}" alt=""><b>${esc(WEAPONS[w].name)}</b>`,
        );
        b.dataset.k = w;
        const own = kit.guns[slot] === w;
        b.setAttribute('aria-pressed', String(own));
        if (own) first = b;
        g.append(b);
      }
      shelf.append(el('h3', '', title), g);
    }
    const show = (w: WeaponId) => {
      const held = kit.guns[slot],
        g = gunOf(s, w),
        d = tune(w, g.parts),
        h = tune(held, gunOf(s, held).parts),
        x = this.extras(w);
      about.innerHTML = `<h3 class="title">${esc(d.name)}</h3><p class="kind">${esc(d.kind)}</p><p>${esc(d.blurb)}</p>${this.bars(stats(d), stats(h))}${this.facts(d)}<p class="chips">${x.map((t) => `<span>${esc(t)}</span>`).join('')}</p><p class="note">${w === held ? 'You carry this now.' : `Bars compare it with your ${esc(h.name)}.`}</p>`;
      this.put(w, g);
    };
    const body = el('div', 'bay');
    body.append(shelf, about);
    n.append(body);
    this.room.place = { x: 0.06, y: 0.06, fill: 0.4, floor: 0.2 };
    this.room.look(null);
    show(kit.guns[slot]);
    this.peek(shelf, (k) => show((k as WeaponId) || kit.guns[slot]));
    const f = this.keys([
      ['ok', 'Take it'],
      ['turn', 'Turn the gun'],
      ['back', 'Back'],
    ]);
    f.prepend(m.btn('Back', 'btn', () => m.goBack()));
    n.append(f);
    (first || (shelf.querySelector('.nav') as HTMLElement)).focus({ preventScroll: true });
    first?.scrollIntoView({ block: 'nearest' });
  }
  // -------------------------------------------------------------- the gunsmith
  smith(slot: 0 | 1) {
    const { m, s } = this,
      kit = s.kits[s.active],
      w = kit.guns[slot],
      d0 = WEAPONS[w],
      { n } = this.open('smith', () => this.kits('smith' + slot)),
      g: SavedGun = { parts: { ...gunOf(s, w).parts }, finish: gunOf(s, w).finish },
      fits = FITS[w] || [],
      side = el('div', 'parts panel'),
      about = el('aside', 'about panel');
    this.slot = slot;
    n.append(el('header', '', `<h2>${esc(d0.name)}</h2><p class="lede">${esc(d0.kind)}. ${esc(d0.blurb)}</p>`));
    const slots = SLOTS.filter((q) => fits.some((p) => PARTS[p].slot === q)),
      say = el('div', 'say');
    const keep = () => {
      const own = Object.fromEntries(Object.entries(g.parts).filter(([, p]) => p)) as Build;
      g.parts = own;
      if (Object.keys(own).length || g.finish !== 'factory') s.guns[w] = { parts: { ...own }, finish: g.finish };
      else delete s.guns[w];
      this.save();
    };
    for (const q of slots) {
      const sec = el('section', '', `<h3>${SLOT_NAMES[q]}</h3>`),
        box = el('div', 'fit');
      sec.dataset.slot = q;
      const opts = [null, ...fits.filter((p) => PARTS[p].slot === q)] as (PartId | null)[];
      for (const p of opts) {
        const b = m.btn(p ? PARTS[p].name : BARE[q][0], 'opt', () => {
          if (p) g.parts[q] = p;
          else delete g.parts[q];
          keep();
          for (const c of box.children) c.setAttribute('aria-pressed', String(c === b));
          draw(q, p);
        });
        b.dataset.k = `${q}:${p || ''}`;
        b.setAttribute('aria-pressed', String((g.parts[q] ?? null) === p));
        box.append(b);
      }
      sec.append(box);
      side.append(sec);
    }
    const paint = el('section', '', '<h3>Finish</h3>'),
      sw = el('div', 'swatches');
    for (const id of FINISH_IDS) {
      const b = m.btn(
        '',
        'sw',
        () => {
          g.finish = id;
          keep();
          for (const c of sw.children) c.setAttribute('aria-pressed', String(c === b));
          draw(null, null, id);
        },
        `<i style="background:${swatch(id)}"></i>`,
      );
      b.title = FINISHES[id].name;
      b.setAttribute('aria-label', FINISHES[id].name);
      b.dataset.k = 'f:' + id;
      b.setAttribute('aria-pressed', String(g.finish === id));
      sw.append(b);
    }
    paint.append(sw);
    side.append(paint);
    if (!slots.length) side.prepend(el('p', 'note', 'This one takes paint and nothing else.'));
    // Labels pinned to the gun.
    const layer = el('div', 'calls'),
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    layer.append(svg);
    for (const q of slots) {
      const e = el('button', 'call'),
        line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      e.tabIndex = -1;
      e.onclick = () => {
        const b = side.querySelector(`[data-slot="${q}"] [aria-pressed="true"]`) as HTMLElement | null;
        b?.focus();
        this.room.look(q);
      };
      svg.append(line);
      layer.append(e);
      this.calls.push({ slot: q, e, line });
    }
    const draw = (q: PartSlot | null = null, p: PartId | null = null, finish: FinishId | null = null) => {
      const b: Build = { ...g.parts };
      if (q) {
        if (p) b[q] = p;
        else delete b[q];
      }
      const now = tune(w, b),
        own = tune(w, g.parts),
        D = p ? PARTS[p] : null;
      say.innerHTML = finish
        ? `<h3>${FINISHES[finish].name}</h3><p>Looks only. It shoots the same.</p>`
        : q
          ? `<h3>${D ? D.name : BARE[q][0]}</h3><p>${D ? D.blurb : BARE[q][1]}</p>${D ? `<ul><li class="up">${D.plus}</li><li class="down">${D.minus}</li></ul>` : ''}`
          : `<h3>As built</h3><p>${Object.keys(g.parts).length ? 'Point at a part to see what it changes.' : 'Nothing added yet. Point at a part to see what it does.'}</p>`;
      about.innerHTML = this.bars(stats(now), stats(now === own ? tune(w) : own)) + this.facts(now, own);
      about.prepend(say);
      const why = now === own && own !== tune(w) ? 'Coloured ends show what your parts change.' : '';
      if (why) about.append(el('p', 'note', why));
      this.put(w, { parts: b, finish: finish || g.finish });
      for (const c of this.calls) {
        const at = b[c.slot];
        c.e.innerHTML = `<small>${SLOT_NAMES[c.slot]}</small>${esc(at ? PARTS[at].name : BARE[c.slot][0])}`;
        c.e.classList.toggle('full', !!at);
        c.e.classList.toggle('on', c.slot === q);
      }
    };
    const body = el('div', 'bay');
    body.append(side, about);
    n.append(layer, body);
    this.room.place = { x: 0.03, y: 0.04, fill: 0.4, floor: 0.24 };
    this.room.look(null);
    draw();
    let last: PartSlot | null = null;
    this.peek(side, (k) => {
      const [a, b] = (k || '').split(':');
      const q = k && a !== 'f' ? (a as PartSlot) : null;
      draw(q, (q && (b as PartId)) || null, a === 'f' ? (b as FinishId) : null);
      if (q !== last) this.room.look((last = q));
    });
    const f = this.keys([
      ['ok', 'Fit it'],
      ['swap', 'Other gun'],
      ['turn', 'Turn the gun'],
      ['back', 'Back'],
    ]);
    f.prepend(
      m.btn('Done', 'btn go', () => m.goBack()),
      m.btn(`${slot ? 'Primary' : 'Secondary'}: ${WEAPONS[kit.guns[1 - slot]].name}`, 'btn', () =>
        this.smith((1 - slot) as 0 | 1),
      ),
      m.btn('Strip it', 'btn', () => {
        g.parts = {};
        g.finish = 'factory';
        keep();
        this.smith(slot);
      }),
    );
    n.append(f);
    (side.querySelector('[aria-pressed="true"]') as HTMLElement | null)?.focus({ preventScroll: true });
  }
  /** Every frame the bench is up. */
  update(dt: number) {
    const I = this.m.input,
      [x, y] = I.stickRight,
      { room } = this;
    if (I.device === 'pad') {
      if (x || y) room.turn(x * dt * 3.4, y * dt * 2.2);
      const z = I.trigger(7) - I.trigger(6);
      if (Math.abs(z) > 0.1) room.scale(Math.exp(z * dt * 1.4));
      if (this.m.name === 'smith' && (I.padPressed(4) || I.padPressed(5))) this.smith((1 - this.slot) as 0 | 1);
    }
    // Between the panels, whatever the window: long rifles come out smaller rather than under them.
    const a = this.node?.querySelector('.parts, .shelf')?.getBoundingClientRect().right,
      b = this.node?.querySelector('.about')?.getBoundingClientRect().left;
    room.room = 1;
    if (a && b && b > a) {
      room.place.x = (a + b) / innerWidth - 1;
      room.room = Math.max(0.2, (b - a - 36) / innerWidth);
    }
    room.update(dt);
    if (this.calls.length) this.pin(a ?? 0, b ?? innerWidth);
  }
  /** Sets each label on its own side of the gun with a line back to where the part goes. */
  private pin(from: number, to: number) {
    const at = this.room.anchors(this.calls.map((c) => c.slot)),
      H = innerHeight,
      way: Record<PartSlot, [number, number]> = {
        optic: [0.02, -0.16],
        muzzle: [-0.02, -0.13],
        laser: [-0.07, -0.2],
        under: [-0.06, 0.17],
        mag: [0.05, 0.19],
      };
    const put = this.calls.flatMap((c) => {
      const p = at.find((q) => q.slot === c.slot);
      c.e.style.display = c.line.style.display = p ? '' : 'none';
      if (!p) return [];
      const [dx, dy] = way[c.slot];
      return [
        {
          c,
          p,
          up: dy < 0,
          w: c.e.offsetWidth / 2 + 5,
          x: p.x + dx * H,
          y: Math.min(H * 0.86, Math.max(H * 0.2, p.y + dy * H)),
        },
      ];
    });
    // Side by side in the order of what they point at, clear of the panels and of each other.
    for (const up of [true, false]) {
      const row = put.filter((q) => q.up === up).sort((q, r) => q.p.x - r.p.x);
      let edge = from + 10;
      for (const q of row) edge = (q.x = Math.max(q.x, edge + q.w)) + q.w;
      edge = to - 10;
      for (const q of row.reverse()) edge = (q.x = Math.min(q.x, edge - q.w)) - q.w;
    }
    for (const { c, p, up, x, y } of put) {
      c.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,${up ? '-100%' : '0'})`;
      for (const [k, v] of [
        ['x1', p.x],
        ['y1', p.y],
        ['x2', x],
        ['y2', y],
      ] as const)
        c.line.setAttribute(k, v.toFixed(1));
    }
  }
  /** What the player will carry, for the match. */
  carry() {
    return { kit: kitOf(this.s), builds: buildsOf(this.s) };
  }
}
