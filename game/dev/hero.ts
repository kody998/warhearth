// The stand-in for a human in recorded footage: a bot that aims well but turns at a human pace.
import type { Match } from '../src/sim/match';
import type { MapId } from '../src/sim/mapkit';
import type { MatchOptions } from '../src/sim/types';
export const heroOptions = (seed: number, map: MapId = 'corrow'): MatchOptions => ({
  seed,
  difficulty: 1,
  scoreLimit: 75,
  timeLimit: 600,
  playerLoadout: ['rifle', 'pistol'],
  playerTeam: 0,
  teamSize: 6,
  warmup: 1,
  map,
});
export function hero(m: Match, id: number) {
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
  return b.s;
}
