import { el, esc, planOf } from './hud';
import type { Menu } from './menu';
import { limitOf, PALETTES, saveSettings, type Settings } from './settings';
import { SKILLS } from '../sim/bots';
import { FACTIONS } from '../sim/match';
import { MAPS, buildMap, type MapData, type MapId } from '../sim/map';
import { MODES, modeOf, type ModeDef, type ModeId } from '../sim/modes';
import { WEAPONS } from '../sim/weapons';
const UI = import.meta.env.BASE_URL + 'assets/ui/';
export const still = (id: MapId, n = 0) => `${UI}maps/${id}-${n}.webp`;
const STILLS = 4,
  HOLD = 5.2;
const SKILL_NOTES = [
  'Slow to react, misses often, rarely uses cover.',
  'Holds angles, misses under pressure.',
  'Uses cover, checks corners, calls out what it sees.',
  'Quick and accurate. Flanks, trades and works the objective.',
  'Reads your last position, pre-aims it and rarely gives a second chance.',
];
const TABS = ['Map', 'Mode', 'Rules', 'Loadout'];
/** Draws a map from above with whatever a mode puts on it. */
export function plan(map: MapData, mode: ModeDef, s: Settings, px = 460) {
  const B = map.bounds,
    k = px / Math.max(B.x * 2, B.z * 2) / 1.04,
    base = planOf(map, k * 2),
    c = document.createElement('canvas'),
    g = c.getContext('2d')!,
    pal = PALETTES[s.palette],
    P = (p: readonly number[]) => [p[0] * k * 2, p[2] * k * 2] as const;
  c.width = Math.ceil(B.x * 2 * k * 2) + 16;
  c.height = Math.ceil(B.z * 2 * k * 2) + 16;
  c.className = 'plan';
  g.translate(c.width / 2, c.height / 2);
  g.drawImage(base, -base.width / 2, -base.height / 2);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const spot = (p: readonly number[], r: number, t: string, col: string) => {
    const [x, y] = P(p);
    g.beginPath();
    g.arc(x, y, Math.max(15, r * k * 2), 0, 7);
    g.globalAlpha = 0.3;
    g.fillStyle = col;
    g.fill();
    g.globalAlpha = 1;
    g.lineWidth = 3;
    g.strokeStyle = col;
    g.stroke();
    g.font = '700 27px "Barlow Condensed", sans-serif';
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(8,9,10,.85)';
    g.strokeText(t, x, y + 1);
    g.fillStyle = '#fff';
    g.fillText(t, x, y + 1);
  };
  const melt = '#ff9a45';
  if (mode.id === 'snd') map.sites.forEach((z, i) => spot(z.p, z.r, 'AB'[i], melt));
  if (mode.id === 'points') map.points.forEach((z, i) => spot(z.p, z.r, 'ABC'[i], melt));
  if (mode.id === 'ground') map.grounds.forEach((z, i) => spot(z.p, z.r, String(i + 1), melt));
  if (!mode.solo) {
    // West is side 0. Your side is always drawn in your colour.
    const mine = s.team,
      home = (t: 0 | 1) => map.bases[t];
    for (const t of [0, 1] as const) {
      const col = t === mine ? pal.ally : pal.foe,
        [x, y] = P(home(t));
      if (mode.id === 'fuel') spot(home(t), 1.2, t === mine ? 'You' : 'Can', col);
      else {
        g.save();
        g.translate(x, y);
        g.rotate(t ? -Math.PI / 2 : Math.PI / 2);
        g.beginPath();
        g.moveTo(0, -17);
        g.lineTo(14, 13);
        g.lineTo(0, 6);
        g.lineTo(-14, 13);
        g.closePath();
        g.fillStyle = col;
        g.strokeStyle = 'rgba(8,9,10,.85)';
        g.lineWidth = 4;
        g.stroke();
        g.fill();
        g.restore();
      }
    }
  }
  return c;
}
/** Where, what, against whom and with which guns, each with something to look at before you choose. */
export class Play {
  private tab = 0;
  private t = 0;
  private n = 0;
  private seen: MapId | null = null;
  private frame: HTMLElement | null = null;
  constructor(
    private m: Menu,
    private s: Settings,
  ) {}
  /** The strip across the top, shared with the loadout screen. */
  head(on: number) {
    this.tab = on;
    const h = el('header', 'strip', '<h2>Play</h2>'),
      t = el('div', 'tabs');
    t.setAttribute('role', 'tablist');
    TABS.forEach((name, i) => {
      const b = this.m.btn(name, 'tab', () => this.show(i));
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(i === on));
      t.append(b);
    });
    h.append(t);
    return h;
  }
  step(d: number) {
    this.show((this.tab + d + TABS.length) % TABS.length);
  }
  /** One line saying what is about to start. */
  summary() {
    const s = this.s,
      m = modeOf(s.mode);
    return `${m.name} at ${buildMap(s.map).name}, ${m.armed ? (m.id === 'long' ? 'bolt guns' : 'guns handed out') : s.kits[s.active].name}`;
  }
  show(i = this.tab === 3 ? 0 : this.tab) {
    const { m, s } = this;
    this.frame = null;
    this.seen = null;
    if (i === 3) {
      this.tab = 3;
      m.armoury.from = 'play';
      m.armoury.kits();
      return;
    }
    const n = m.open('play', true, () => m.main());
    n.classList.add('play');
    n.append(this.head(i));
    const body = el('div', 'bay');
    n.append(body);
    if (i === 0) this.maps(body);
    else if (i === 1) this.modes(body);
    else this.rules(body);
    const f = m.foot([
        ['ok', 'Select'],
        ['back', 'Back'],
      ]),
      go = m.btn('Drop in', 'btn go', () => m.hooks.deploy()),
      say = el('p', 'sum', esc(this.summary()));
    f.prepend(go, say);
    n.append(f);
    const at = body.querySelector('[aria-pressed="true"]') as HTMLElement | null;
    (at || go).focus({ preventScroll: true });
    at?.scrollIntoView({ block: 'nearest' });
    void s;
  }
  private told() {
    const e = this.m.node?.querySelector('.sum');
    if (e) e.textContent = this.summary();
  }
  /** Shows what is pointed at, and goes back to what is chosen when nothing is. */
  private peek(list: HTMLElement, chosen: () => string, show: (k: string) => void) {
    let cur = '';
    const go = (t: EventTarget | null) => {
      const k = ((t as HTMLElement | null)?.closest?.('[data-k]') as HTMLElement | null)?.dataset.k || chosen();
      if (k !== cur) show((cur = k));
    };
    list.addEventListener('pointerover', (e) => e.pointerType === 'mouse' && go(e.target));
    list.addEventListener('pointerleave', () => go(null));
    list.addEventListener('focusin', (e) => go(e.target));
    go(null);
  }
  private maps(body: HTMLElement) {
    const { m, s } = this,
      list = el('div', 'list maps'),
      view = el('section', 'view');
    for (const id of Object.keys(MAPS) as MapId[]) {
      const b = m.btn(
        '',
        'mapcard',
        () => {
          s.map = id;
          saveSettings(s);
          for (const c of list.children) c.setAttribute('aria-pressed', String(c === b));
          this.told();
        },
        `<img src="${still(id)}" alt="" onerror="this.remove()"><b>${esc(buildMap(id).name)}</b>`,
      );
      b.dataset.k = id;
      b.setAttribute('aria-pressed', String(s.map === id));
      list.append(b);
    }
    body.append(list, view);
    this.peek(
      list,
      () => s.map,
      (k) => {
        const map = buildMap(k as MapId),
          mode = modeOf(s.mode),
          B = map.bounds;
        view.replaceChildren();
        const frame = el('div', 'frame'),
          about = el(
            'div',
            'about',
            `<h3 class="title">${esc(map.name)}</h3><p>${esc(map.blurb)}</p><dl class="facts"><div><dt>Ground</dt><dd>${Math.round(B.x * 2)} by ${Math.round(B.z * 2)} m</dd></div><div><dt>Levels</dt><dd>${map.deck ? 'Two' : 'One, with upper floors'}</dd></div><div><dt>${esc(FACTIONS[0].name)}</dt><dd>${esc(map.sides[0])}</dd></div><div><dt>${esc(FACTIONS[1].name)}</dt><dd>${esc(map.sides[1])}</dd></div></dl>`,
          ),
          side = el('div', 'over');
        side.append(plan(map, mode, s), el('p', 'note', `Seen from above, set up for ${esc(mode.name)}.`));
        const low = el('div', 'low');
        low.append(about, side);
        view.append(frame, low);
        this.frame = frame;
        this.seen = map.id;
        this.n = 0;
        this.slide(true);
      },
    );
  }
  /** Puts the next still up over the last one. */
  private slide(first = false) {
    const f = this.frame;
    if (!f || !this.seen) return;
    this.t = 0;
    const img = el('img', 'still' + (first ? ' now' : '') + ' way' + (this.n % 4)) as HTMLImageElement;
    img.alt = '';
    img.onerror = () => img.remove();
    img.onload = () => {
      requestAnimationFrame(() => img.classList.add('now'));
      setTimeout(() => {
        while (f.children.length > 1 && f.firstChild !== img) f.firstChild!.remove();
      }, 900);
    };
    img.src = still(this.seen, this.n++ % STILLS);
    f.append(img);
  }
  private modes(body: HTMLElement) {
    const { m, s } = this,
      list = el('div', 'list modes'),
      view = el('section', 'view');
    for (const d of MODES) {
      const b = m.btn(
        '',
        'modecard',
        () => {
          s.mode = d.id;
          saveSettings(s);
          for (const c of list.children) c.setAttribute('aria-pressed', String(c === b));
          this.told();
        },
        `<b>${esc(d.name)}</b><small>${d.solo ? 'Everyone alone' : d.rounds ? 'Rounds, one life' : 'Two sides'}</small>`,
      );
      b.dataset.k = d.id;
      b.setAttribute('aria-pressed', String(s.mode === d.id));
      list.append(b);
    }
    body.append(list, view);
    this.peek(
      list,
      () => s.mode,
      (k) => {
        const d = modeOf(k as ModeId),
          map = buildMap(s.map);
        view.replaceChildren();
        const frame = el('div', 'frame'),
          v = el('video') as HTMLVideoElement;
        v.muted = v.loop = v.autoplay = v.playsInline = true;
        v.poster = `${UI}modes/${d.id}.webp`;
        // Its first picture stays up if the clip cannot play.
        v.src = `${UI}modes/${d.id}.webm`;
        void v.play?.().catch(() => {});
        frame.append(v);
        const about = el(
          'div',
          'about',
          `<h3 class="title">${esc(d.name)}</h3><p>${esc(d.blurb)}</p><dl class="facts"><div><dt>To win</dt><dd>${esc(this.win(d))}</dd></div><div><dt>${d.rounds ? 'Round length' : 'Time limit'}</dt><dd>${d.rounds ? d.time + ' s' : d.time / 60 + ' min'}</dd></div><div><dt>When you fall</dt><dd>${d.rounds ? 'Out until the next round' : 'Back in under 4 s'}</dd></div><div><dt>Guns</dt><dd>${d.id === 'long' ? 'Bolt guns and pistols' : d.armed ? 'Handed out' : 'Your loadout'}</dd></div></dl>`,
        );
        about.append(
          el('h3', '', esc(d.unit)),
          m.choice(
            d.limits.map((x) => [x, String(x)] as [number, string]),
            () => limitOf(s, d.id),
            (x) => {
              s.limits[d.id] = x;
              const e = about.querySelector('dd');
              if (e) e.textContent = this.win(d);
            },
          ),
        );
        const side = el('div', 'over');
        side.append(plan(map, d, s), el('p', 'note', `${esc(map.name)} from above.`));
        const low = el('div', 'low');
        low.append(about, side);
        view.append(frame, low);
      },
    );
  }
  private win(d: ModeDef) {
    const n = limitOf(this.s, d.id);
    return (
      (
        {
          snd: `${n} rounds`,
          elim: `${n} rounds`,
          ladder: `Climb ${n} rungs`,
          fuel: `${n} cans`,
          salvage: `${n} cases`,
        } as Record<string, string>
      )[d.id] || (/kill/i.test(d.unit) ? `${n} kills` : `${n} points`)
    );
  }
  private rules(body: HTMLElement) {
    const { m, s } = this,
      mode = modeOf(s.mode),
      map = buildMap(s.map),
      a = el('div', 'half'),
      b = el('div', 'half');
    body.classList.add('halves');
    const grp = (t: string, x: HTMLElement, cols = 0) => {
      const g = el('section', 'group', `<h3>${t}</h3>`);
      if (cols) x.classList.add('grid', 'c' + cols);
      g.append(x);
      return g;
    };
    const skills = (get: () => number, set: (v: number) => void) =>
      m.choice(
        SKILLS.map((k, i) => [i, k.name] as [number, string]),
        get,
        set,
      );
    const about = el('p', 'note', esc(SKILL_NOTES[s.difficulty])),
      foe = grp(
        mode.solo ? 'Bot skill' : 'Enemy skill',
        skills(
          () => s.difficulty,
          (v) => {
            s.difficulty = v;
            about.textContent = SKILL_NOTES[v];
          },
        ),
        5,
      );
    foe.append(about);
    a.append(foe);
    if (!mode.solo)
      a.append(
        grp(
          'Team-mate skill',
          skills(
            () => s.mates,
            (v) => {
              s.mates = v;
            },
          ),
          5,
        ),
      );
    a.append(
      grp(
        mode.unit,
        m.choice(
          mode.limits.map((v) => [v, String(v)] as [number, string]),
          () => limitOf(s, mode.id),
          (v) => {
            s.limits[mode.id] = v;
          },
        ),
      ),
    );
    b.append(
      grp(
        mode.solo ? 'Soldiers' : 'Soldiers a side',
        m.choice(
          (mode.solo ? [3, 4, 6] : [3, 4, 6, 8]).map(
            (v) => [v, String(mode.solo ? Math.min(12, v * 2) : v)] as [number, string],
          ),
          () => (mode.solo ? Math.min(6, s.size) : s.size),
          (v) => {
            s.size = v;
          },
        ),
      ),
      grp(
        'Rules',
        m.choice(
          [
            [0, 'Standard', 'Radar shows gunfire. Crosshair and enemy names on.'],
            [1, 'Hard', 'Fewer hits to kill. No crosshair, no pings, no enemy names.'],
          ],
          () => +s.hard,
          (v) => {
            s.hard = !!v;
          },
        ),
      ),
    );
    if (!mode.solo)
      b.append(
        grp(
          'Side',
          m.choice(
            [
              [0, FACTIONS[0].name, map.sides[0]],
              [1, FACTIONS[1].name, map.sides[1]],
            ],
            () => s.team,
            (v) => {
              s.team = v as 0 | 1;
            },
          ),
        ),
      );
    body.append(a, b);
  }
  /** The card on the front screen: what one press would start. */
  next() {
    const s = this.s,
      k = s.kits[s.active],
      mode = modeOf(s.mode),
      c = el(
        'aside',
        'next',
        `<img src="${still(s.map)}" alt="" onerror="this.remove()"><div><h3 class="title">${esc(mode.name)}</h3><p>${esc(buildMap(s.map).name)}. ${esc(SKILLS[s.difficulty].name)} enemies.</p><p class="kitline">${mode.armed ? 'Guns handed out' : `${esc(k.name)}: ${esc(WEAPONS[k.guns[0]].name)}, ${esc(WEAPONS[k.guns[1]].name)}`}</p></div>`,
      );
    c.querySelector('img')!.onerror = (e) => (e as Event).target && ((e as Event).target as HTMLElement).remove();
    c.lastElementChild!.append(this.m.btn('Drop in', 'btn go', () => this.m.hooks.deploy()));
    return c;
  }
  update(dt: number) {
    if (this.m.name !== 'play' || this.tab !== 0) return;
    this.t += dt;
    if (this.t > HOLD) this.slide();
  }
}
