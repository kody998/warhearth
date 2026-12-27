import { World } from './world';
import { Nav } from './nav';
import { Bot, SKILLS, Squad } from './bots';
import { Cover } from './cover';
import { modeOf } from './modes';
import { Soldier } from './soldier';
import { buildMap, type MapData, type MapId } from './map';
import { Collision, solidsOf } from './collision';
import type { MatchOptions, Team } from './types';
import { LONG_GUNS, SQUAD, type Kit } from './weapons';
/** Invented surnames; both factions draw from mixed lists. */
const NAMES: [string[], string[]] = [
  [
    'Halloran',
    'Quist',
    'Adeyemi',
    'Brandt',
    'Moreau',
    'Tamsin',
    'Okafor',
    'Lindqvist',
    'Vance',
    'Sorrel',
    'Pike',
    'Navarro',
  ],
  [
    'Dragan',
    'Yusupov',
    'Kestrel',
    'Morozko',
    'Ilves',
    'Teleki',
    'Varga',
    'Bohdan',
    'Rusk',
    'Zelenko',
    'Orlic',
    'Stane',
  ],
];
export const FACTIONS = [
  { name: 'Corvane Accord', short: 'ACCORD' },
  { name: 'Ostrik Front', short: 'FRONT' },
] as const;
interface Ground {
  map: MapData;
  nav: Nav;
  cover: Cover;
}
const shared = new Map<MapId, Ground>();
/** One match: the world, its bots, and at most one human slot (id 0). Runs headless; a server could host it unchanged. */
export class Match {
  world: World;
  bots: Bot[] = [];
  nav: Nav;
  static async load(id: MapId = 'brennick') {
    await Promise.all([Collision.init(), Nav.init()]);
    let g = shared.get(id);
    if (!g) {
      const map = buildMap(id),
        solids = solidsOf(map),
        nav = new Nav(solids, map),
        col = new Collision(solids);
      g = { map, nav, cover: new Cover(nav, col, map.bounds) };
      col.world.free();
      shared.set(id, g);
    }
    return g;
  }
  constructor(
    public opt: MatchOptions,
    human = true,
  ) {
    const g = shared.get(opt.map || 'brennick');
    if (!g) throw new Error('Match.load() first');
    this.nav = g.nav;
    const w = (this.world = new World(g.map, opt)),
      mode = modeOf(opt.mode || 'tdm'),
      squads = [new Squad(), new Squad()],
      mine = opt.playerTeam,
      foes = (1 - mine) as Team;
    const names = NAMES.map((l) => {
      const a = [...l];
      for (let i = a.length - 1; i > 0; i--) {
        const j = w.rng.int(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    });
    let id = 0;
    if (human) w.addSoldier(new Soldier(id++, opt.playerTeam, 'You', false, opt.playerLoadout, opt.playerBuilds));
    const bot = (t: Team, i: number, n: number) => {
      // Each side draws from the same rack, starting at a different place, with one long gun among them.
      const lo: Kit =
          n > 2 && i === n - 1
            ? LONG_GUNS[(opt.seed + t) % LONG_GUNS.length]
            : SQUAD[(i + (opt.seed % 5) * 2 + (mode.solo ? 0 : t * 6)) % SQUAD.length],
        s = w.addSoldier(new Soldier(id++, t, names[t][i % 12] + (i > 11 ? ' II' : ''), true, lo)),
        skill = SKILLS[!mode.solo && t === mine ? (opt.mates ?? opt.difficulty) : opt.difficulty];
      this.bots.push(new Bot(w, this.nav, s, w.rng, skill, mode.solo ? null : squads[t], g.cover));
    };
    if (mode.solo) {
      // Everyone but you wears the other side's colours, so there is never a doubt about whom to shoot.
      const n = Math.min(12, opt.teamSize * 2) - (human ? 1 : 0);
      for (let i = 0; i < n; i++) bot(foes, i, 99);
    } else
      for (let i = 0; i < opt.teamSize; i++)
        for (const t of [0, 1] as Team[]) if (!(human && i === 0 && t === mine)) bot(t, i, opt.teamSize);
    w.ready();
  }
  step() {
    for (const b of this.bots) b.update();
    const w = this.world,
      n = w.events.length;
    w.step();
    for (let i = n; i < w.events.length; i++) {
      const e = w.events[i];
      if (e.type === 'shot' || e.type === 'step' || e.type === 'hit' || e.type === 'boom')
        for (const b of this.bots) b.hear(e);
    }
  }
}
