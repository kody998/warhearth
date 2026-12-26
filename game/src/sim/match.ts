import { World } from './world';
import { Nav } from './nav';
import { Bot, SKILLS } from './bots';
import { Soldier } from './soldier';
import { buildMap, type MapData } from './map';
import { Collision, solidsOf } from './collision';
import type { MatchOptions, Team } from './types';
import type { LoadoutId } from './weapons';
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
let shared: { map: MapData; nav: Nav } | null = null;
/** One match: the world, its bots, and at most one human slot (id 0). Runs headless; a server could host it unchanged. */
export class Match {
  world: World;
  bots: Bot[] = [];
  nav: Nav;
  static async load() {
    await Promise.all([Collision.init(), Nav.init()]);
    if (!shared) {
      const map = buildMap();
      shared = { map, nav: new Nav(solidsOf(map)) };
    }
    return shared;
  }
  constructor(
    public opt: MatchOptions,
    human = true,
  ) {
    if (!shared) throw new Error('Match.load() first');
    this.nav = shared.nav;
    const w = (this.world = new World(shared.map, opt));
    const names = NAMES.map((l) => {
      const a = [...l];
      for (let i = a.length - 1; i > 0; i--) {
        const j = w.rng.int(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    });
    let id = 0;
    if (human) w.addSoldier(new Soldier(id++, opt.playerTeam, 'You', false, opt.playerLoadout));
    for (let i = 0; i < opt.teamSize; i++)
      for (const t of [0, 1] as Team[]) {
        if (human && i === 0 && t === opt.playerTeam) continue;
        const lo: LoadoutId = i === opt.teamSize - 1 ? 'marksman' : 'rifleman',
          s = w.addSoldier(new Soldier(id++, t, names[t][i], true, lo));
        this.bots.push(new Bot(w, this.nav, s, w.rng, SKILLS[opt.difficulty]));
      }
  }
  step() {
    for (const b of this.bots) b.update();
    const w = this.world,
      n = w.events.length;
    w.step();
    for (let i = n; i < w.events.length; i++) {
      const e = w.events[i];
      if (e.type === 'shot' || e.type === 'step' || e.type === 'hit') for (const b of this.bots) b.hear(e);
    }
  }
}
