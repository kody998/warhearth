// The stand-in for a human in recorded footage: a bot that aims well but turns at a human pace.
import type { Match } from '../src/sim/match';
import type { MapId } from '../src/sim/mapkit';
import type { ModeId } from '../src/sim/modes';
import { WEAPONS, type Kit } from '../src/sim/weapons';
import type { MatchOptions } from '../src/sim/types';
export const heroOptions = (seed: number, map: MapId = 'corrow', mode: ModeId = 'tdm'): MatchOptions => ({
  seed,
  mode,
  difficulty: 1,
  scoreLimit: 75,
  timeLimit: 600,
  playerLoadout: ['rifle', 'pistol'],
  playerTeam: 0,
  teamSize: 6,
  warmup: 1,
  map,
});
/** `kit` swaps in a pair of guns; a launcher in it comes out far more often than a real bot would bother. */
export function hero(m: Match, id: number, kit?: Kit) {
  const b = m.bots.find((x) => x.s.id === id)!;
  b.skill = {
    ...b.skill,
    react: 0.24,
    err0: 3,
    errMin: 0.42,
    settle: 3.4,
    turn: 6.4,
    fov: 1.3,
    sight: 110,
    burst: 1.1,
    comp: 0.9,
  };
  if (kit) {
    b.s.loadout = kit;
    m.world.gear(b.s);
    if (WEAPONS[kit[1]].round) {
      const a = b as unknown as { boomT: number },
        update = b.update.bind(b);
      b.update = () => {
        a.boomT = Math.min(a.boomT, m.world.time + 2.5);
        update();
      };
    }
  }
  return b.s;
}
