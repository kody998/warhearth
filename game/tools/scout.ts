// Finds good stretches of play for footage. Plays seeded matches headlessly and ranks windows by how much happens to one soldier.
// Usage: scout <first seed> <last seed> <soldier id> <window seconds> [map] [gun+gun]
import { Match } from '../src/sim/match';
import { TICK } from '../src/sim/world';
import type { MapId } from '../src/sim/mapkit';
import { WEAPONS, type Kit, type WeaponId } from '../src/sim/weapons';
import { wallsOf } from '../src/sim/walls';
import { hero, heroOptions } from '../dev/hero';
const [from, to, id, win] = process.argv.slice(2, 6).map(Number),
  map = process.argv[6] as MapId | undefined,
  kit = process.argv[7]?.split('+') as Kit | undefined;
/** Launchers and rockets. */
const big = (w: WeaponId | 'melee' | 'blast') => w === 'blast' || (w !== 'melee' && !!WEAPONS[w].round);
await Match.load(heroOptions(0, map).map);
const out: { score: number; line: string }[] = [];
for (let seed = from; seed <= to; seed++) {
  const m = new Match(heroOptions(seed, map), false),
    me = hero(m, id, kit),
    W = wallsOf(m.world.map),
    /** In front of the soldier and close enough to fill some of the picture. */
    near = (i: number) => {
      const dx = W[i].c.x - me.pos.x,
        dz = W[i].c.z - me.pos.z,
        d = Math.hypot(dx, dz);
      return d < 18 && (-Math.sin(me.yaw) * dx - Math.cos(me.yaw) * dz) / d > 0.85;
    },
    T: { t: number; k: string; v: number }[] = [];
  for (let i = 0; i < 110 / TICK; i++) {
    m.step();
    const t = m.world.time;
    for (const e of m.world.drain()) {
      if (e.type === 'kill' && e.by === id && e.who !== id)
        T.push({
          t,
          k: e.bounce
            ? 'BOUNCE'
            : e.wall
              ? 'WALL'
              : big(e.weapon)
                ? 'BLAST'
                : e.head
                  ? 'HEAD'
                  : e.weapon === 'melee'
                    ? 'melee'
                    : 'kill',
          v: 3 + (e.head ? 1 : 0) + (e.dist > 30 ? 1 : 0) + (big(e.weapon) || e.wall || e.bounce ? 2 : 0),
        });
      else if (e.type === 'kill' && e.who === id) T.push({ t, k: 'DIED', v: -20 });
      else if (e.type === 'launch' && e.who === id) T.push({ t, k: 'launch', v: 2 });
      else if (e.type === 'break' && e.hard >= 1 && near(e.wall)) T.push({ t, k: 'break', v: 1 });
      else if (e.type === 'reload' && e.who === id) T.push({ t, k: 'reload', v: 0.8 });
      else if (e.type === 'slide' && e.who === id) T.push({ t, k: 'slide', v: 0.8 });
      else if (e.type === 'mantle' && e.who === id) T.push({ t, k: 'climb', v: 0.6 });
      else if (e.type === 'hit' && e.who === id) T.push({ t, k: 'hurt', v: 0.15 });
      else if (e.type === 'shot' && e.who === id) T.push({ t, k: 'shot', v: 0.03 });
    }
  }
  let best = { score: -99, line: '' };
  for (let a = 3; a < 110 - win; a += 0.5) {
    const L = T.filter((x) => x.t >= a && x.t < a + win),
      s = L.reduce((n, x) => n + x.v, 0),
      times = [a, ...L.filter((x) => x.v >= 0.6 && x.k !== 'reload').map((x) => x.t), a + win];
    let gap = 0;
    for (let i = 1; i < times.length; i++) gap = Math.max(gap, times[i] - times[i - 1]);
    const score = s - Math.max(0, gap - 4) * 1.2;
    if (score > best.score)
      best = {
        score,
        line:
          `${score.toFixed(1)} seed ${seed} id ${id} at ${a.toFixed(1)}  ` +
          L.filter((x) => x.k !== 'shot' && x.k !== 'hurt')
            .map((x) => x.k + '@' + (x.t - a).toFixed(1))
            .join(' ') +
          `  shots ${L.filter((x) => x.k === 'shot').length} hurt ${L.filter((x) => x.k === 'hurt').length}`,
      };
  }
  out.push(best);
}
out.sort((a, b) => b.score - a.score);
console.log(
  out
    .slice(0, 6)
    .map((x) => x.line)
    .join('\n'),
);
