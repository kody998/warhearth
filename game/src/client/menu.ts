import { el, esc, boardHtml } from './hud';
import {
  ACTIONS,
  ACTION_NAMES,
  DEFAULT_KEYS,
  DEFAULT_PAD,
  keyName,
  limitOf,
  mayShare,
  padName,
  saveSettings,
  type Action,
  type Settings,
} from './settings';
import type { Input } from './input';
import type { Haptics } from './haptics';
import type { Mixer } from './audio';
import { SKILLS } from '../sim/bots';
import { FACTIONS } from '../sim/match';
import { MAPS, buildMap, type MapId } from '../sim/map';
import { MODES, modeOf, type ModeId } from '../sim/modes';
import type { Soldier } from '../sim/soldier';
import { PRIMARIES, SECONDARIES, WEAPONS, type WeaponId } from '../sim/weapons';
import type { World } from '../sim/world';
import CREDITS from '../../CREDITS.md?raw';
const SKILL_NOTES = [
  'Slow to react, misses often, rarely uses cover.',
  'Holds angles, misses under pressure.',
  'Uses cover, checks corners, calls out what it sees.',
  'Quick and accurate. Flanks, trades and works the objective.',
  'Reads your last position, pre-aims it and rarely gives a second chance.',
];
export interface MenuHooks {
  deploy(): void;
  resume(): void;
  quit(): void;
  again(): void;
  changed(k: keyof Settings): void;
}
type Name = 'main' | 'deploy' | 'settings' | 'credits' | 'pause' | 'result' | 'none' | 'load' | 'error';
/** Every screen works with mouse, keyboard and pad. Focusable controls carry .nav; the pad moves between them by position. */
export class Menu {
  name: Name = 'none';
  private from: Name = 'main';
  private tab = 0;
  private rep = 0;
  private repDir = '';
  private back: (() => void) | null = null;
  api = '';
  private result: { w: World; me: Soldier } | null = null;
  private node: HTMLElement | null = null;
  constructor(
    private root: HTMLElement,
    private s: Settings,
    private input: Input,
    private hap: Haptics,
    private audio: () => Mixer | null,
    private hooks: MenuHooks,
  ) {
    root.addEventListener('pointerover', (e) => {
      const b = (e.target as HTMLElement).closest?.('.nav');
      if (b && b !== document.activeElement && e.pointerType === 'mouse') this.audio()?.uiSound('move');
    });
    addEventListener('keydown', (e) => {
      if (this.name === 'none' || this.input.onCapture) return;
      if (e.code === 'Escape' && this.back) {
        e.preventDefault();
        this.goBack();
      }
      const d = ({ ArrowUp: 'up', ArrowDown: 'down' } as Record<string, string>)[e.code];
      if (d && this.name !== 'load') {
        e.preventDefault();
        this.move(d);
      }
    });
  }
  private open(name: Name, solid: boolean, back: (() => void) | null) {
    this.name = name;
    this.back = back;
    const n = el('div', 'screen' + (solid ? ' solid' : ''));
    this.root.replaceChildren(n);
    this.node = n;
    return n;
  }
  close() {
    this.name = 'none';
    this.root.replaceChildren();
    this.node = null;
  }
  private goBack() {
    this.audio()?.uiSound('back');
    this.hap.ui();
    this.back?.();
  }
  private btn(label: string, cls: string, f: () => void, html = '') {
    const b = el('button', cls + ' nav', html || esc(label)) as HTMLButtonElement;
    b.type = 'button';
    b.onclick = () => {
      this.audio()?.resume();
      this.audio()?.uiSound('ok');
      this.hap.ui();
      f();
    };
    return b;
  }
  private foot(items: [Action | 'ok' | 'back', string][]) {
    const f = el('footer', 'foot');
    if (this.input.device === 'pad')
      f.innerHTML = items
        .map(
          ([a, t]) =>
            `<span><span class="key">${a === 'ok' ? padName(0, this.input.sony) : a === 'back' ? padName(1, this.input.sony) : padName(this.s.pad[a][0], this.input.sony)}</span>${t}</span>`,
        )
        .join('');
    else
      f.innerHTML = items
        .filter((i) => i[0] !== 'ok')
        .map(
          ([a, t]) =>
            `<span><span class="key">${a === 'back' ? 'Esc' : keyName(this.s.keys[a as Action][0])}</span>${t}</span>`,
        )
        .join('');
    return f;
  }
  private first() {
    if (this.input.device === 'pad') (this.node?.querySelector('.nav') as HTMLElement | null)?.focus();
  }
  // -------------------------------------------------------------- screens
  load() {
    const n = this.open('load', true, null);
    n.classList.add('load');
    const box = el(
      'div',
      '',
      '<h1 class="wordmark">Slagline</h1><div class="bar"><i></i></div><p class="foot" style="margin:14px 0 0">Loading</p>',
    );
    n.append(box);
    const bar = box.querySelector('i')!,
      txt = box.querySelector('p')!;
    return (k: number, what: string) => {
      bar.style.width = Math.round(k * 100) + '%';
      txt.textContent = what;
    };
  }
  error(title: string, text: string) {
    const n = this.open('error', true, null);
    n.classList.add('load');
    n.append(el('div', 'err', `<h2>${esc(title)}</h2><p>${esc(text)}</p>`));
  }
  main() {
    const n = this.open('main', false, null);
    n.append(el('header', '', '<h1 class="wordmark">Slagline</h1><div class="seam"></div>'));
    const m = el('nav', 'menu');
    m.append(
      this.btn('Deploy', '', () => this.deploy()),
      this.btn('Settings', '', () => {
        this.from = 'main';
        this.settings();
      }),
      this.btn('Credits', '', () => this.credits()),
    );
    n.append(m, this.foot([['ok', 'Select']]));
    (m.children[0] as HTMLElement).focus({ preventScroll: true });
  }
  private choice<T extends string | number>(opts: [T, string, string?][], get: () => T, set: (v: T) => void) {
    const g = el('div', 'opts');
    for (const [v, t, d] of opts) {
      const b = this.btn(
        t,
        'opt',
        () => {
          set(v);
          saveSettings(this.s);
          for (const c of g.children) c.setAttribute('aria-pressed', String(c === b));
        },
        esc(t) + (d ? `<small>${esc(d)}</small>` : ''),
      );
      b.setAttribute('aria-pressed', String(get() === v));
      g.append(b);
    }
    return g;
  }
  /** Map, mode, rules, bots and side on one screen. Changing the mode redraws it, because each mode has its own rules. */
  deploy(keep = '') {
    const s = this.s,
      old = this.name === 'deploy' ? (this.node?.scrollTop ?? 0) : 0,
      n = this.open('deploy', true, () => this.main()),
      map = buildMap(s.map),
      mode = modeOf(s.mode),
      redo = (k: string) => this.deploy(k);
    n.append(
      el(
        'header',
        '',
        `<h2>${esc(mode.name)}</h2><p class="lede">${esc(mode.blurb)} ${esc(map.name)}: ${esc(map.blurb)}</p>`,
      ),
    );
    const c = el('div', 'cols'),
      a = el('div'),
      b = el('div');
    const grp = (t: string, x: HTMLElement, cols = 0) => {
      const g = el('section', 'group', `<h3>${t}</h3>`);
      if (cols) x.classList.add('grid', 'c' + cols);
      x.dataset.g = t;
      g.append(x);
      return g;
    };
    const arm = (title: string, list: WeaponId[], slot: 0 | 1) => {
      const say = el('p', 'note'),
        tell = () => {
          const d = WEAPONS[s.loadout[slot]];
          say.textContent = `${d.name}: ${d.blurb}`;
        },
        g = grp(
          title,
          this.choice(
            list.map((w) => [w, WEAPONS[w].name, WEAPONS[w].kind] as [WeaponId, string, string]),
            () => s.loadout[slot],
            (v) => {
              s.loadout[slot] = v;
              tell();
            },
          ),
          3,
        );
      tell();
      g.append(say);
      return g;
    };
    a.append(
      grp(
        'Map',
        this.choice(
          (Object.keys(MAPS) as MapId[]).map((id) => [id, buildMap(id).name] as [MapId, string]),
          () => s.map,
          (v) => {
            s.map = v;
            redo('Map');
          },
        ),
      ),
      grp(
        'Mode',
        this.choice(
          MODES.map((m) => [m.id, m.name] as [ModeId, string]),
          () => s.mode,
          (v) => {
            s.mode = v;
            redo('Mode');
          },
        ),
        3,
      ),
      grp(
        mode.unit,
        this.choice(
          mode.limits.map((v) => [v, String(v)] as [number, string]),
          () => limitOf(s, mode.id),
          (v) => {
            s.limits[mode.id] = v;
          },
        ),
      ),
    );
    if (!mode.armed) a.append(arm('Primary', PRIMARIES, 0), arm('Secondary', SECONDARIES, 1));
    const skills = (get: () => number, set: (v: number) => void) =>
      this.choice(
        SKILLS.map((k, i) => [i, k.name] as [number, string]),
        get,
        set,
      );
    const about = el('p', 'note', esc(SKILL_NOTES[s.difficulty]));
    const foe = grp(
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
    b.append(foe);
    if (!mode.solo)
      b.append(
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
    b.append(
      grp(
        mode.solo ? 'Soldiers' : 'Soldiers a side',
        this.choice(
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
        this.choice(
          [
            [0, 'Standard', 'Radar shows gunfire. Crosshair on.'],
            [1, 'Hard', 'Fewer hits to kill. No crosshair, no pings.'],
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
          this.choice(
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
    c.append(a, b);
    n.append(c);
    const f = this.foot([
      ['ok', 'Select'],
      ['back', 'Back'],
    ]);
    const go = this.btn('Drop in', 'btn go', () => this.hooks.deploy());
    f.prepend(go);
    n.append(f);
    const back = keep && (n.querySelector(`[data-g="${keep}"] [aria-pressed="true"]`) as HTMLElement | null);
    (back || go).focus({ preventScroll: true });
    if (keep) n.scrollTop = old;
  }
  pause() {
    const n = this.open('pause', false, () => this.hooks.resume());
    n.append(el('header', '', '<h2>Paused</h2><div class="seam"></div>'));
    const m = el('nav', 'menu');
    m.append(
      this.btn('Resume', '', () => this.hooks.resume()),
      this.btn('Settings', '', () => {
        this.from = 'pause';
        this.settings();
      }),
      this.btn('Leave match', '', () => this.hooks.quit()),
    );
    const kb = this.input.device !== 'pad',
      s = this.s;
    const list: [string, string][] = kb
      ? [
          ['Move', ['forward', 'left', 'back', 'right'].map((a) => keyName(s.keys[a as Action][0])).join(' ')],
          ...(
            [
              'sprint',
              'jump',
              'crouch',
              'fire',
              'ads',
              'steady',
              'reload',
              'melee',
              'swap',
              'use',
              'scores',
            ] as Action[]
          ).map((a) => [ACTION_NAMES[a], s.keys[a].slice(0, 2).map(keyName).join(' / ')] as [string, string]),
        ]
      : (
          ['sprint', 'jump', 'crouch', 'fire', 'ads', 'steady', 'reload', 'melee', 'swap', 'use', 'scores'] as Action[]
        ).map((a) => [ACTION_NAMES[a], s.pad[a].map((b) => padName(b, this.input.sony)).join(' / ')]);
    const w = el(
      'div',
      'rows',
      list
        .map(
          ([a, k]) =>
            `<div class="row" style="min-height:36px"><span class="lab">${a}</span><span class="wide"><span class="key">${esc(k)}</span></span></div>`,
        )
        .join(''),
    );
    w.style.cssText = 'max-width:460px;margin-top:26px';
    m.append(w);
    n.append(
      m,
      this.foot([
        ['ok', 'Select'],
        ['back', 'Resume'],
      ]),
    );
    (m.children[0] as HTMLElement).focus({ preventScroll: true });
  }
  end(w: World, me: Soldier) {
    this.result = { w, me };
    const n = this.open('result', true, () => this.hooks.quit()),
      r = w.result(me),
      [mine, best] = w.standing(me),
      D = w.rules.def,
      count = (v: number, t: string) => `${v} ${t}${v === 1 ? '' : 's'}`;
    let line: string;
    if (D.solo) {
      const top = w.soldiers.find((s) => s.id === w.winnerId);
      line =
        r > 0
          ? `You finished on ${mine}, next best ${best}.`
          : `${top ? esc(top.name) : 'Nobody'} finished first. You had ${mine}.`;
    } else
      line =
        r === 0
          ? `Level at ${mine}.`
          : `${FACTIONS[w.winner as 0 | 1].name} take ${esc(w.map.name)}, ${Math.max(mine, best)} to ${Math.min(mine, best)}.`;
    n.append(
      el(
        'header',
        '',
        `<h2>${r === 0 ? 'Stalemate' : r > 0 ? 'Ground taken' : 'Ground lost'}</h2><p class="lede">${esc(D.name)}. ${line} You: ${count(me.kills, 'kill')}, ${count(me.deaths, 'death')}, ${me.headshots} to the head.</p>`,
      ),
    );
    const b = el('div', 'rows');
    b.style.maxWidth = '1160px';
    b.innerHTML = boardHtml(w, me);
    n.append(b);
    const f = this.foot([['ok', 'Select']]);
    const again = this.btn('Go again', 'btn go', () => this.hooks.again()),
      q = this.btn('Leave match', 'btn', () => this.hooks.quit());
    f.prepend(again, q);
    n.append(f);
    again.focus({ preventScroll: true });
  }
  credits() {
    const n = this.open('credits', true, () => this.main());
    n.append(el('header', '', '<h2>Credits</h2>'));
    const p = el('div', 'prose nav');
    p.tabIndex = 0;
    const link = (t: string) =>
      esc(t)
        .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
        .replace(/`([^`]+)`/g, '$1');
    let list = false;
    let h = '';
    for (const l of CREDITS.split('\n').slice(1)) {
      if (l.startsWith('- ')) {
        if (!list) h += '<ul>';
        list = true;
        h += `<li>${link(l.slice(2))}</li>`;
        continue;
      }
      if (list) {
        h += '</ul>';
        list = false;
      }
      if (l.startsWith('## ')) h += `<h3>${link(l.slice(3))}</h3>`;
      else if (l.trim()) h += `<p>${link(l)}</p>`;
    }
    p.innerHTML = h + (list ? '</ul>' : '');
    n.append(p);
    const f = this.foot([['back', 'Back']]);
    f.prepend(this.btn('Back', 'btn', () => this.goBack()));
    n.append(f);
    this.first();
  }
  settings() {
    const s = this.s,
      n = this.open('settings', true, () => (this.from === 'pause' ? this.pause() : this.main()));
    const T = ['Aim', 'Controller', 'Bindings', 'Video', 'Sound'],
      hd = el('header', '', '<h2>Settings</h2>'),
      tabs = el('div', 'tabs'),
      body = el('div', 'rows');
    tabs.setAttribute('role', 'tablist');
    T.forEach((t, i) => {
      const b = this.btn(t, 'tab', () => {
        this.tab = i;
        draw();
      });
      b.setAttribute('role', 'tab');
      tabs.append(b);
    });
    hd.append(tabs);
    n.append(hd, body);
    const row = (label: string, note: string, ...x: HTMLElement[]) => {
      const r = el(
        'div',
        'row',
        `<div class="lab">${esc(label)}${note ? `<span class="note">${esc(note)}</span>` : ''}</div>`,
      );
      r.append(...x);
      body.append(r);
      return r;
    };
    const done = (k: keyof Settings) => {
      saveSettings(s);
      this.hooks.changed(k);
    };
    const slide = (
      k: keyof Settings,
      label: string,
      lo: number,
      hi: number,
      st: number,
      fmt: (v: number) => string,
      note = '',
    ) => {
      const i = el('input', 'nav') as HTMLInputElement,
        o = el('output');
      i.type = 'range';
      i.min = String(lo);
      i.max = String(hi);
      i.step = String(st);
      i.value = String(s[k]);
      i.setAttribute('aria-label', label);
      const show = () => {
        o.textContent = fmt(+i.value);
        i.style.setProperty('--fill', ((+i.value - lo) / (hi - lo)) * 100 + '%');
      };
      i.oninput = () => {
        (s as unknown as Record<string, number>)[k] = +i.value;
        show();
        done(k);
      };
      show();
      row(label, note, i, o);
    };
    const toggle = (k: keyof Settings, label: string, note = '') => {
      const w = el('div', 'wide');
      const c = this.choice(
        [
          [1, 'On'],
          [0, 'Off'],
        ],
        () => (s[k] ? 1 : 0),
        (v) => {
          (s as unknown as Record<string, boolean>)[k] = !!v;
          done(k);
        },
      );
      c.style.width = '190px';
      w.append(c);
      row(label, note, w);
    };
    const x2 = (v: number) => v.toFixed(2),
      pc = (v: number) => Math.round(v * 100) + '%';
    const draw = () => {
      [...tabs.children].forEach((t, i) => t.setAttribute('aria-selected', String(i === this.tab)));
      body.replaceChildren();
      body.scrollTop = 0;
      const t = this.tab;
      if (t === 0) {
        slide('sens', 'Mouse sensitivity', 0.05, 6, 0.05, x2);
        slide(
          'adsSens',
          'Aiming multiplier',
          0.2,
          2,
          0.05,
          x2,
          'On top of the slowdown that matches each sight’s zoom.',
        );
        toggle('invert', 'Invert mouse Y');
        slide('fov', 'Field of view', 65, 120, 1, (v) => v + '°', 'Horizontal, measured at 16:9.');
        toggle('toggleAds', 'Toggle aim');
        toggle('toggleCrouch', 'Toggle crouch');
        toggle('toggleSprint', 'Toggle sprint');
        slide('shake', 'Camera shake', 0, 1, 0.05, pc);
      }
      if (t === 1) {
        const st = el('div', 'wide');
        st.innerHTML = `<span class="lab">${this.input.padId ? esc(this.input.padId.replace(/\s*\(.*$/, '')) : 'None detected'}</span>`;
        row('Controller', this.input.padId ? '' : 'Connect by USB or Bluetooth, then press any button.', st);
        slide('padX', 'Look speed, horizontal', 0.3, 3, 0.05, x2);
        slide('padY', 'Look speed, vertical', 0.3, 3, 0.05, x2);
        toggle('padInvert', 'Invert look Y');
        slide('deadzone', 'Right stick dead zone', 0.02, 0.35, 0.01, pc);
        toggle('assist', 'Aim assist', 'Slows the stick near enemies in plain sight. Controller only.');
        slide('vibration', 'Vibration strength', 0, 1, 0.05, pc);
        const tw = el('div', 'wide');
        tw.append(
          this.btn('Test vibration', 'btn', () => {
            this.hap.shot('sniper');
            this.hap.shot('rifle');
          }),
        );
        row(
          'Rumble motors',
          this.hap.pad && !this.hap.pad.vibrationActuator
            ? 'This browser does not expose the motors. Use Chrome or Edge.'
            : '',
          tw,
        );
        const h = this.hap.hid,
          w = el('div', 'wide');
        if (h.connected) {
          toggle('triggers', 'Adaptive triggers', 'DualSense connected.');
        } else {
          const b = this.btn('Connect DualSense', 'btn', async () => {
            try {
              if (await h.connect()) {
                draw();
                this.hap.hid.triggers('rifle', 'aim');
              }
            } catch (e) {
              row('Could not connect', String((e as Error).message || e));
            }
          }) as HTMLButtonElement;
          b.disabled = !h.supported;
          w.append(b);
          row(
            'Adaptive triggers',
            h.supported
              ? 'Lets each gun put its own pull weight on R2. Needs one-time permission.'
              : 'Needs Chrome or Edge on a desktop. Vibration works without it.',
            w,
          );
        }
      }
      if (t === 2) {
        for (const a of ACTIONS) {
          const w = el('div', 'wide'),
            kb = this.btn(s.keys[a].map(keyName).join(' / ') || 'Unbound', 'bind', () => cap(kb, 'key')),
            pb = this.btn(
              s.pad[a].map((b) => padName(b, this.input.sony)).join(' / ') ||
                (['forward', 'back', 'left', 'right'].includes(a) ? 'Left stick' : 'Unbound'),
              'bind',
              () => cap(pb, 'pad'),
            );
          const cap = (b: HTMLElement, kind: 'key' | 'pad') => {
            b.classList.add('wait');
            b.textContent = kind === 'key' ? 'Press a key' : 'Press a button';
            const wait = () => {
              this.input.onCapture = (c) => {
                if (c === 'Escape' && a !== 'pause') {
                  draw();
                  return;
                }
                if ((typeof c === 'string') !== (kind === 'key')) {
                  wait();
                  return;
                }
                const map = s[kind === 'key' ? 'keys' : 'pad'] as Record<Action, (string | number)[]>;
                for (const o of ACTIONS) if (o !== a && !mayShare(o, a)) map[o] = map[o].filter((v) => v !== c);
                map[a] = [c];
                done(kind === 'key' ? 'keys' : 'pad');
                setTimeout(draw, 0);
              };
            };
            setTimeout(wait, 30);
          };
          w.append(kb, pb);
          row(ACTION_NAMES[a], '', w);
        }
        const w = el('div', 'wide');
        w.append(
          this.btn('Reset bindings', 'btn', () => {
            s.keys = JSON.parse(JSON.stringify(DEFAULT_KEYS));
            s.pad = JSON.parse(JSON.stringify(DEFAULT_PAD));
            done('keys');
            draw();
          }),
        );
        row('Defaults', '', w);
      }
      if (t === 3) {
        const w = el('div', 'wide');
        w.append(
          this.choice(
            [
              ['low', 'Low'],
              ['medium', 'Medium'],
              ['high', 'High'],
            ],
            () => s.quality,
            (v) => {
              s.quality = v as Settings['quality'];
              done('quality');
            },
          ),
        );
        row('Quality', 'High adds denser light shafts, sharper shadows and gun-lit rooms.', w);
        toggle('autoScale', 'Hold 60 fps', 'Lowers resolution when frames run long.');
        slide('scale', 'Render resolution', 0.5, 1, 0.05, pc);
        toggle('showFps', 'Show frame rate');
        row(
          'Graphics API',
          'Falls back to WebGL2 when WebGPU is missing.',
          (() => {
            const o = el('div', 'wide', `<span class="lab">${this.api}</span>`);
            return o;
          })(),
        );
      }
      if (t === 4) {
        slide('master', 'Overall', 0, 1, 0.02, pc);
        slide('sfx', 'Effects', 0, 1, 0.02, pc);
        slide('music', 'Music', 0, 1, 0.02, pc);
      }
      if (this.input.device === 'pad') (tabs.children[t] as HTMLElement).focus();
    };
    draw();
    const f = this.foot([
      ['ok', 'Select'],
      ['back', 'Back'],
    ]);
    f.prepend(this.btn('Back', 'btn', () => this.goBack()));
    n.append(f);
    this.redraw = draw;
  }
  private redraw: (() => void) | null = null;
  /** Prompts change with the device in the player's hands. */
  deviceChanged() {
    if (this.name === 'main') this.main();
    else if (this.name === 'pause') this.pause();
    else if (this.name === 'result' && this.result) this.end(this.result.w, this.result.me);
    this.first();
  }
  // -------------------------------------------------------------- pad navigation
  update(dt: number) {
    if (this.name === 'none' || this.name === 'load' || this.input.onCapture) return;
    const I = this.input,
      [x, y] = I.stickLeft;
    if (I.device !== 'pad') return;
    const d =
      I.padPressed(12) || y < -0.55
        ? 'up'
        : I.padPressed(13) || y > 0.55
          ? 'down'
          : I.padPressed(14) || x < -0.55
            ? 'left'
            : I.padPressed(15) || x > 0.55
              ? 'right'
              : '';
    if (d) {
      this.rep -= dt;
      if (d !== this.repDir || this.rep <= 0) {
        this.rep = d === this.repDir ? 0.09 : 0.34;
        this.repDir = d;
        this.move(d);
      }
    } else {
      this.repDir = '';
      this.rep = 0;
    }
    if (I.padPressed(0)) (document.activeElement as HTMLElement | null)?.click?.();
    if (I.padPressed(1) && this.back) this.goBack();
    if (I.padPressed(9) && this.name === 'pause') this.hooks.resume();
    if (this.name === 'settings' && (I.padPressed(4) || I.padPressed(5))) {
      this.tab = (this.tab + (I.padPressed(5) ? 1 : 4)) % 5;
      this.audio()?.uiSound('move');
      this.redraw?.();
    }
  }
  private move(d: string) {
    const all = [...(this.node?.querySelectorAll('.nav') || [])].filter(
      (e) => !(e as HTMLButtonElement).disabled && (e as HTMLElement).offsetParent,
    ) as HTMLElement[];
    if (!all.length) return;
    const cur = document.activeElement as HTMLElement;
    if (!all.includes(cur)) {
      all[0].focus();
      return;
    }
    if (cur.classList.contains('prose') && (d === 'up' || d === 'down')) {
      cur.scrollBy(0, d === 'up' ? -90 : 90);
      return;
    }
    if (cur instanceof HTMLInputElement && cur.type === 'range' && (d === 'left' || d === 'right')) {
      const st = +cur.step || 1,
        big = Math.max(st, (+cur.max - +cur.min) / 40);
      cur.value = String(+cur.value + (d === 'right' ? 1 : -1) * Math.round(big / st) * st);
      cur.dispatchEvent(new Event('input'));
      return;
    }
    const a = cur.getBoundingClientRect(),
      cx = a.x + a.width / 2,
      cy = a.y + a.height / 2;
    let best: HTMLElement | null = null,
      bd = 1e9;
    for (const e of all) {
      if (e === cur) continue;
      const r = e.getBoundingClientRect(),
        ex = r.x + r.width / 2,
        ey = r.y + r.height / 2;
      let main: number, off: number;
      if (d === 'up' || d === 'down') {
        main = (ey - cy) * (d === 'down' ? 1 : -1);
        off = Math.max(0, Math.abs(ex - cx) - (r.width + a.width) / 2);
      } else {
        main = (ex - cx) * (d === 'right' ? 1 : -1);
        off = Math.abs(ey - cy);
        if (off > (a.height + r.height) / 2) continue;
      }
      if (main < 4) continue;
      const s = main + off * 1.6;
      if (s < bd) {
        bd = s;
        best = e;
      }
    }
    if (best) {
      best.focus();
      best.scrollIntoView({ block: 'nearest' });
      this.audio()?.uiSound('move');
      this.hap.ui();
    }
  }
}
