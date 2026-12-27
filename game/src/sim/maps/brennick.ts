import { kit, type MapData, type N3, type Open, type Poi } from '../mapkit';
import type { Team } from '../types';
/** Brennick Yard: a dead foundry between a rail yard (north) and a loading street (south). */
export function brennick(): MapData {
  const {
    boxes,
    props,
    lamps,
    spawns,
    pois,
    signs,
    pipes,
    cables,
    box,
    put,
    G,
    wall,
    beam,
    stairs,
    railing,
    bags,
    barrels,
  } = kit();
  // ---- ground and perimeter ----
  box('asphalt', 0, -0.5, 0, 130, 0.5, 110, { hidden: true });
  for (const [z, s] of [
    [-31, -1],
    [31, 1],
  ] as const) {
    wall('x', z, -45.2, 45.2, 0, 3.6, 0.3, 'slab');
    box('concrete', 0, 3.6, z, 90.6, 0.14, 0.42, G);
    for (let x = -45; x <= 45; x += 4.5) box('concrete', x, 0, z - s * 0.2, 0.34, 3.75, 0.3, G);
    box('slab', 0, 3.6, z, 90, 9, 0.2, { clip: true });
  }
  for (const [x, s] of [
    [-45, -1],
    [45, 1],
  ] as const) {
    wall('z', x, -31, 31, 0, 3.6, 0.3, 'slab');
    box('concrete', x, 3.6, 0, 0.42, 0.14, 62, G);
    for (let z = -30; z <= 30; z += 4.6) box('concrete', x - s * 0.2, 0, z, 0.3, 3.75, 0.34, G);
    box('slab', x, 3.6, 0, 0.2, 9, 62, { clip: true });
  }
  for (const [x, z, y] of [
    [-24, -38.5, 1],
    [13, -39.5, 1],
    [-31, 38.6, -1],
    [8, 40, -1],
    [40, 38, -1],
  ] as const)
    put('brick_building', x, z, (y * Math.PI) / 2);
  put('brick_building', -52.8, -6, 0);
  put('brick_building', 53, 8, Math.PI);
  put('chem_tank', 50, -25, 0, 0, 1.6);
  put('chem_tank', -50, 26, 1.57, 0, 1.6);

  // ---- casting hall: x -17..17, z -10..9 ----
  const H = 8.4,
    clear = (xs: number[], w = 3.4): Open[] => xs.map((a) => ({ a, w, y: 5.5, h: 1.8, win: true }));
  wall('x', -10, -17, 17, 0, H, 0.4, 'brick', [
    { a: -11.5, w: 2.2, y: 0, h: 2.6, door: true },
    { a: 5.5, w: 2.4, y: 0, h: 2.6, door: true },
    { a: -4, w: 2.6, y: 1.05, h: 1.35, win: true },
    { a: 12, w: 2.6, y: 1.05, h: 1.35, win: true },
    { a: -5, w: 2.4, y: 4.4, h: 1.7, win: true },
    { a: 2.5, w: 2.4, y: 4.4, h: 1.7, win: true },
    { a: 10, w: 2.4, y: 4.4, h: 1.7, win: true },
  ]);
  wall('x', 9, -17, 17, 0, H, 0.4, 'brick', [
    { a: -6.5, w: 3, y: 0, h: 3, door: true },
    { a: 10, w: 2.4, y: 0, h: 2.6, door: true },
    { a: 2.4, w: 3.2, y: 1.05, h: 1.4, win: true },
    { a: -12.6, w: 2.6, y: 1.05, h: 1.4, win: true },
    ...clear([-13.5, -9, -4.5, 0, 4.5, 9, 13.5]),
  ]);
  wall('z', -17, -10, 9, 0, H, 0.4, 'brick', [
    { a: -1.8, w: 4.6, y: 0, h: 4.2, door: true },
    { a: 6.4, w: 1.8, y: 0, h: 2.5, door: true },
    ...clear([-7, 3]),
  ]);
  wall('z', 17, -10, 9, 0, H, 0.4, 'brick', [
    { a: 1.2, w: 4.6, y: 0, h: 4.2, door: true },
    { a: -8.1, w: 1.8, y: 0, h: 2.5, door: true },
    ...clear([-4, 6.2]),
  ]);
  box('floor', 0, 0, -0.5, 33.6, 0.03, 18.6, G);
  for (const [x, z] of [
    [-17, -10],
    [17, -10],
    [-17, 9],
    [17, 9],
  ])
    box('brick', x, 0, z, 0.85, H + 0.5, 0.85);
  for (const x of [-11.3, -5.6, 0, 5.6, 11.3]) {
    box('brick', x, 0, 9.28, 0.7, H, 0.25, G);
    if (Math.abs(x) > 6) box('brick', x + 3.2, 0, -10.28, 0.6, H, 0.25, G);
  }
  box('concrete', 0, H, -10, 34.7, 0.35, 0.65);
  box('concrete', 0, H, 9, 34.7, 0.35, 0.65);
  box('concrete', -17, H, -0.5, 0.65, 0.35, 19.4);
  box('concrete', 17, H, -0.5, 0.65, 0.35, 19.4);
  // Roof sheets with three skylight slots.
  for (const [x0, x1] of [
    [-17, -12.5],
    [-9, -3],
    [0.5, 6.5],
    [10, 17],
  ])
    box('corrugated_worn', (x0 + x1) / 2, H + 0.1, -0.5, x1 - x0, 0.1, 19);
  for (const [x0, x1] of [
    [-12.5, -9],
    [-3, 0.5],
    [6.5, 10],
  ]) {
    const x = (x0 + x1) / 2;
    box('corrugated_worn', x, H + 0.1, -7.8, x1 - x0, 0.1, 4.4);
    box('corrugated_worn', x, H + 0.1, 6.8, x1 - x0, 0.1, 4.4);
    for (let z = -5.2; z <= 4.4; z += 1.6) box('rust', x, H + 0.08, z, x1 - x0, 0.06, 0.06, G);
    box('rust', x, H + 0.08, -0.5, 0.06, 0.06, 10, G);
  }
  for (const x of [-14, -8.4, -2.8, 2.8, 8.4, 14]) {
    box('rust', x, H - 0.1, -0.5, 0.2, 0.18, 18.6, G);
    box('rust', x, H - 1.1, -0.5, 0.16, 0.14, 18.6, G);
    for (let i = 0; i < 8; i++)
      boxes.push({
        c: [x, H - 0.55, -9 + i * 2.4 + 0.1],
        s: [0.08, 0.08, 1.5],
        pitch: i % 2 ? 0.75 : -0.75,
        mat: 'rust',
        surf: 'metal',
        ghost: true,
      });
  }
  for (const x of [-11.3, -5.6, 5.6, 11.3]) beam(x, 4.9, H - 1.1);
  for (const x of [-9.6, -3, 3.6, 10.2]) beam(x, -6.35, H - 1.1);
  // Crane rails and gantry.
  for (const z of [-6.35, 4.9]) box('rust', 0, 6.5, z, 33, 0.3, 0.24, G);
  props.push(
    { id: 'crane_beam', p: [-7.2, 7.25, -0.72], yaw: Math.PI / 2, s: 0.95 },
    { id: 'crane_winch', p: [-7.2, 7.25, 1.4], yaw: Math.PI / 2, s: 0.95 },
  );
  // Mezzanine along the north wall.
  box('tread', 3.4, 3.3, -8.1, 26.8, 0.12, 3.4);
  box('rust', 3.4, 3.06, -6.45, 26.8, 0.24, 0.14, G);
  box('rust', 3.4, 3.06, -9.6, 26.8, 0.24, 0.14, G);
  for (let x = -9; x < 17; x += 2.6) box('rust', x, 3.12, -8.1, 0.1, 0.18, 3.3, G);
  stairs(-14.75, -8.6, -Math.PI / 2, 0, 3.42, 4.75, 1.7, 'tread');
  stairs(14.9, -1.65, 0, 0, 3.42, 4.75, 1.7, 'tread');
  railing(-9.9, -6.42, 13.9, -6.42, 3.42);
  railing(-9.95, -7.7, -9.95, -6.42, 3.42);
  // Hall contents.
  put('chem_tank', 0.4, -0.6, Math.PI / 2);
  box('concrete', 0.4, 0, -0.6, 7.2, 0.12, 3.6);
  box('rust', -11.2, 0, 0.6, 2.6, 2.3, 2.2);
  box('rust', -11.2, 2.3, 0.6, 1.5, 1.1, 1.3);
  box('tread', -11.2, 0, 1.95, 1.9, 0.5, 0.55); // cold furnace
  box('green', 11.6, 0, -2.2, 2.9, 1.25, 1.5);
  box('rust', 11.6, 1.25, -2.2, 1.7, 0.55, 1.0);
  box('green', 10.6, 0, -2.2, 0.4, 2.1, 0.7); // press
  put('forklift', 7.6, 3.4, 2.5);
  put('crate_mil', -4.6, 4.2, 0.3);
  put('crate_mil', -4.65, 4.2, 0.12, 0.46);
  put('crate_mil', -5.9, 4.5, 1.4);
  put('crate_old', 5.4, -3.6, 0.5);
  put('crate_old', 5.35, -3.55, 1.0, 0.29);
  put('crate_mil', -6.6, -3.4, 1.5);
  put('crate_mil', -6.6, -3.4, 1.62, 0.46);
  put('crate_wood', -7.5, -3.3, 0.2);
  barrels([
    ['barrel_a', -14.9, 3.6],
    ['barrel_c', -15.4, 4.3],
    ['barrel_b', -14.6, 4.5],
    ['barrel_a', 15.6, 7.4],
    ['barrel_b', 14.8, 7.8],
    ['barrel_c', 4.6, -9.0],
    ['barrel_a', 8.3, -8.9],
    ['barrel_b', 3.2, 8.3],
    ['barrel_c', -1.6, 8.2],
  ]);
  put('tool_chest', 6.2, 8.5, Math.PI);
  put('drill_press', 5.0, 8.4, Math.PI, 0.0);
  put('utility_box_b', -15.2, 8.5, Math.PI);
  put('hand_truck', -9.2, 8.3, 2.7);
  put('generator', 13.4, 5.4, 0.7);
  put('jerrycan', 14.3, 5.1, 0.4);
  put('propane', 7.3, 8.4);
  put('propane', 7.7, 8.5);
  put('pallet_a', 12.6, 3.0, 0.1);
  put('cement_bag', 12.4, 2.8, 0.1, 0.14);
  put('cement_bag', 12.95, 2.85, 0.2, 0.14);
  put('cement_bag', 12.65, 3.2, 1.6, 0.14);
  put('cement_bag', 12.55, 2.95, 0.5, 0.31);
  put('pallet_b', -1.6, -8.9, 0.05);
  put('pallet_a', -1.6, -8.9, 0.2, 0.15);
  put('pallet_b', -1.6, -8.9, -0.1, 0.3);
  put('cardboard', 13.2, -9.0, 0.4);
  put('cardboard', 13.7, -9.1, 1.2);
  put('cardboard', 13.35, -9.05, 0.9, 0.34);
  put('crate_old', 0, -7.4, 0.2, 3.42);
  put('crate_mil', 7.2, -9.2, 0, 3.42);
  put('ammo_box', 7.0, -9.1, 0.5, 3.88);
  put('crate_mil', -7.4, -7.2, 1.57, 3.42);
  put('cardboard', 12.6, -7.0, 0.3, 3.42);
  bags(2.5, -9.55, 0, 3, 3);
  boxes[boxes.length - 1].c[1] += 3.42;
  props.slice(-8).forEach((p) => {
    if (p.id === 'sandbags') p.p[1] += 3.42;
  });

  // ---- north: rail yard ----
  for (const z of [-16.4, -24.2]) {
    for (const o of [-0.76, 0.76]) {
      box('rust', 0, 0.1, z + o, 88, 0.06, 0.14, G);
      box('rust', 0, 0.14, z + o, 88, 0.1, 0.07, G);
    }
    for (let x = -43.6; x < 44; x += 0.82)
      box('planks', x + ((x * 7.3) % 1) * 0.05, -0.02, z, 0.25, 0.12, 2.5, { ...G, yaw: ((x * 3.7) % 1) * 0.03 });
  }
  const car = (x: number, z: number) => {
    put('freight_car', x, z, Math.PI / 2, 0.16);
    box('planks', x, 1.35, z, 2.2, 2.4, 2.5, G);
  };
  car(-13, -16.4);
  car(13.5, -16.4);
  car(-1.5, -24.2);
  car(-31, -24.2);
  car(30, -24.2);
  put('container_shut', -24.5, -12.6, 0.04);
  put('container_shut', 23.5, -28.4, Math.PI + 0.03);
  put('container_shut', -17.5, -28.5, 0.02);
  put('container_shut', -17.2, -28.45, Math.PI - 0.05, 2.79);
  put('container_open', 24.6, -13.0, Math.PI + 0.05);
  put('container_shut', 7.6, -28.6, -0.03);
  for (const [x, z, y] of [
    [-6.4, -20.4, 0.1],
    [-4.8, -20.3, 0],
    [4.8, -19.9, -0.1],
    [20.4, -20.6, 1.45],
    [20.6, -22.2, 1.6],
    [-21, -20.4, 1.7],
    [-33.2, -19.2, 1.5],
    [33.6, -20.8, 1.65],
  ])
    put('barrier', x, z, y);
  bags(-29.5, -20.3, 1.45, 4, 5);
  bags(28.8, -19.0, 1.7, 4, 5);
  bags(1.2, -13.2, 0.12, 5, 4);
  put('crate_mil', -10.6, -21.3, 0.4);
  put('crate_mil', -10.5, -21.3, 0.55, 0.46);
  put('crate_wood', 11.2, -21.8, 0.9);
  put('crate_old', -1, -12.4, 0.8);
  put('utility_box_b', -8, -10.6, 0);
  put('utility_box_a', 14.7, -10.6, 0);
  barrels([
    ['barrel_c', -20.4, -13.3],
    ['barrel_a', -20.6, -12.4],
    ['barrel_b', 18.7, -11.2],
    ['barrel_a', 19.3, -11.7],
    ['barrel_c', 1.2, -27.8],
    ['barrel_a', 1.8, -28.5],
    ['barrel_b', -26.8, -27.5],
    ['barrel_a', 34.8, -28.4],
    ['barrel_c', 6.6, -13.0],
  ]);
  put('pallet_a', 17.5, -12.6, 0.3);
  put('pallet_b', 17.5, -12.6, 0.5, 0.15);
  put('tyre', -22.4, -11.1, 0.3, 0.08, 1.5, [Math.PI / 2, 0, 0]);
  put('tyre', -22.4, -11.1, 0.9, 0.3, 1.5, [Math.PI / 2, 0, 0]);

  // ---- south: loading street and dispatch office (x -7..7, z 20..29.4) ----
  const F2 = 3.3,
    T = 0.28;
  wall('x', 20, -7, 7, 0, 6.7, T, 'plaster', [
    { a: 3.4, w: 1.5, y: 0, h: 2.4, door: true },
    { a: -3.4, w: 2.2, y: 1.05, h: 1.3, win: true },
    { a: -4, w: 2, y: 4.3, h: 1.35, win: true },
    { a: 0, w: 2, y: 4.3, h: 1.35, win: true },
    { a: 4, w: 2, y: 4.3, h: 1.35, win: true },
  ]);
  wall('x', 29.4, -7, 7, 0, 6.7, T, 'plaster', [{ a: -4, w: 2, y: 4.3, h: 1.35, win: true }]);
  wall('z', -7, 20, 29.4, 0, 6.7, T, 'plaster', [
    { a: 26.6, w: 1.5, y: 0, h: 2.4, door: true },
    { a: 22.6, w: 1.4, y: F2 + 0.12, h: 2.3, door: true },
  ]);
  wall('z', 7, 20, 29.4, 0, 6.7, T, 'plaster', [
    { a: 22.6, w: 1.6, y: 0, h: 2.4, door: true },
    { a: 23, w: 2, y: 4.3, h: 1.35, win: true },
    { a: 27, w: 2, y: 4.3, h: 1.35, win: true },
  ]);
  box('planks', 0, 0, 24.7, 13.8, 0.03, 9.2, G);
  box('concrete', -1.15, F2 - 0.1, 24.7, 11.45, 0.22, 9.2);
  box('concrete', 5.75, F2 - 0.1, 21.0, 2.35, 0.22, 1.8);
  box('planks', -1.15, F2 + 0.12, 24.7, 11.4, 0.02, 9.1, G);
  box('concrete', 0, 6.7, 24.7, 14.9, 0.22, 10.2);
  box('concrete', 0, 6.92, 19.75, 14.9, 0.4, 0.2);
  box('concrete', 0, 6.92, 29.65, 14.9, 0.4, 0.2);
  stairs(5.75, 27.6, 0, 0, F2 + 0.12, 5.7, 1.7, 'tread');
  railing(4.55, 22.0, 4.55, 29.2, F2 + 0.12);
  wall('z', 0.8, 23.6, 29.4, 0, F2 - 0.1, 0.16, 'plaster', [{ a: 25, w: 1.3, y: 0, h: 2.3, door: true }]);
  wall('z', -1.4, 20, 25.6, F2 + 0.12, 3.1, 0.16, 'plaster', [{ a: 24.2, w: 1.4, y: 0, h: 2.3, door: true }]);
  // Outside steel stair up to the west door.
  box('tread', -8.0, F2, 22.6, 1.7, 0.12, 1.8);
  stairs(-8.0, 28.2, 0, 0, F2 + 0.12, 4.75, 1.4, 'tread');
  railing(-8.82, 21.7, -8.82, 23.45, F2 + 0.12);
  railing(-8.82, 21.7, -7.2, 21.7, F2 + 0.12);
  for (const z of [21.8, 23.4]) box('rust', -8.75, 0, z, 0.1, F2, 0.1);
  put('crate_mil', -5.7, 21.0, 0, F2 + 0.14);
  put('crate_old', 2.6, 21.0, 0.2, F2 + 0.14);
  put('tool_chest', -6.4, 24.6, 1.57);
  put('utility_box_a', 0.4, 28.7, Math.PI);
  put('cardboard', 2.0, 28.6, 0.3);
  put('cardboard', 2.5, 28.7, 0.9);
  put('cardboard', -5.8, 28.5, 0.5, F2 + 0.14);
  put('crate_wood', -3.6, 28.6, 1.57, F2 + 0.14);
  put('truck_ural', 2.2, 14.6, Math.PI / 2 + 0.06);
  put('truck_kamaz', -23.5, 14.8, -1.3);
  put('covered_car', 14.6, 24.6, 0.12);
  put('covered_car', -13.4, 27.6, 1.5);
  put('container_shut', 21.6, 15.6, 1.53);
  put('container_open', -17.8, 21.6, -0.08 + Math.PI / 2);
  put('container_shut', -29.2, 27.6, 0.03);
  put('container_shut', 27, 27.8, -0.02);
  put('container_shut', 27.2, 27.7, Math.PI + 0.06, 2.79);
  put('dumpster_a', -14.6, 10.3, 0);
  put('dumpster_b', 14.2, 10.4, 0);
  put('trashbag', -13.3, 10.1, 1);
  put('trashbag', -12.9, 10.5, 2.4);
  put('trashbag', 12.6, 10.0, 0.4);
  put('trash_can', 8.0, 20.9, 0.4);
  put('trash_can', 6.7, 9.8, 2);
  for (const [x, z, y] of [
    [-9.4, 13.8, 1.5],
    [-9.3, 15.4, 1.62],
    [10.8, 16.6, 1.5],
    [10.9, 18.2, 1.45],
    [-14.4, 17.6, 0.12],
    [31.8, 20.2, 1.6],
    [-32, 12.8, 1.5],
    [15.8, 19.2, 0.3],
    [-1.4, 18.4, 0.02],
  ])
    put('barrier', x, z, y);
  bags(-26.8, 21.8, 1.5, 4, 5);
  bags(26.6, 20.4, 1.62, 4, 5);
  bags(9.6, 13.0, 1.5, 3, 4);
  bags(-11, 21.4, 0.3, 4, 4);
  put('crate_mil', 17.2, 11.4, 0.3);
  put('crate_mil', 17.2, 11.4, 0.5, 0.46);
  put('crate_old', 18.4, 12.1, 1);
  put('crate_wood', -20.4, 11.1, 0.4);
  put('crate_mil', -19, 28.2, 0.1);
  put('generator', 11.2, 28.8, 3);
  put('pallet_a', -11.4, 11.1, 0.4);
  put('pallet_b', 8.4, 26.6, 0.2);
  put('cement_bag', 8.3, 26.5, 0.4, 0.14);
  put('cement_bag', 8.6, 26.9, 1.4, 0.14);
  barrels([
    ['barrel_b', -4.2, 10.0],
    ['barrel_a', -20.6, 25.0],
    ['barrel_c', -19.9, 25.6],
    ['barrel_a', 24.6, 13.0],
    ['barrel_b', 24.8, 13.8],
    ['barrel_c', 31.2, 25.2],
    ['barrel_a', -8.3, 18.6],
    ['barrel_b', 34, 12.6],
  ]);
  put('tyre', 5.6, 17.0, 0, 0.12, 1.7, [Math.PI / 2, 0, 0]);

  // ---- spawn cover, point-symmetric ----
  for (const s of [1, -1]) {
    const X = (x: number) => x * s,
      yw = s > 0 ? 0 : Math.PI;
    wall('z', X(-33.4), Math.min(-9.5 * s, -3.5 * s), Math.max(-9.5 * s, -3.5 * s), 0, 3.0, 0.3, 'concrete');
    wall('z', X(-33.4), Math.min(5 * s, 9.5 * s), Math.max(5 * s, 9.5 * s), 0, 3.0, 0.3, 'concrete');
    put('container_shut', X(-27.6), -4.2 * s, 1.55 + yw);
    put('barrier', X(-24.6), 2.6 * s, 1.5);
    put('barrier', X(-24.5), 4.3 * s, 1.62);
    put('crate_mil', X(-28), 7.4 * s, 0.4 + yw);
    put('crate_mil', X(-28), 7.4 * s, 0.6 + yw, 0.46);
    bags(X(-21.6), -1.0 * s, 1.57, 4, 4);
    put('barrier', X(-38.6), -14 * s, 1.55);
    put('barrier', X(-38.4), -15.7 * s, 1.5);
    put('barrier', X(-38.4), 17 * s, 1.55);
    put('barrel_a', X(-34.2), -2.7 * s);
    put('barrel_c', X(-34.1), 4.2 * s);
    put('utility_box_b', X(-44.4), 4 * s, s > 0 ? Math.PI / 2 : -Math.PI / 2);
    put('dumpster_b', X(-43.4), -11 * s, s > 0 ? Math.PI / 2 : -Math.PI / 2);
    put('crate_wood', X(-41.6), 24.6 * s, 0.5);
  }
  for (let i = 0; i < 26; i++) {
    const a = Math.sin(i * 12.9898) * 43758.5453,
      b = Math.sin(i * 78.233) * 24634.6345,
      x = (a - Math.floor(a) - 0.5) * 84,
      z = (b - Math.floor(b) - 0.5) * 58;
    if ((Math.abs(x) < 18 && z > -11 && z < 10.6) || (Math.abs(x) < 9.5 && z > 19)) continue;
    put('rock', x, z, i, -0.01, 1 + (i % 3) * 0.5);
  }
  const weeds: [number, number][] = [
    [-17.6, -10.6],
    [-16, -10.7],
    [-2, -10.6],
    [9, -10.7],
    [17.7, -9.8],
    [17.6, 7],
    [-17.7, 8.7],
    [-10, 9.8],
    [-17.8, 3],
    [16.2, 9.9],
    [-7.5, 19.6],
    [7.6, 25],
    [-30, -30.4],
    [-12, -30.5],
    [3, -30.4],
    [16, -30.5],
    [38, -30.4],
    [-44.4, -20],
    [-44.3, 12],
    [44.3, -12],
    [44.4, 18],
    [-22, 30.4],
    [-6, 30.4],
    [12, 30.5],
    [22, 30.4],
    [36, 30.4],
    [-26, -11],
    [27, -11.4],
    [-20, -26.8],
    [10, -26.9],
    [-9, -17.9],
    [18, -17.8],
    [-26, -22.6],
    [25, -22.5],
  ];
  weeds.forEach(([x, z], i) => {
    for (let k = 0; k < 3; k++)
      put(
        ['weed_a', 'weed_b', 'weed_c'][(i + k) % 3],
        x + Math.sin(i * 5 + k * 2.1) * 0.5,
        z + Math.cos(i * 3 + k * 2.4) * 0.16,
        i * 1.3 + k * 2,
        0,
        0.8 + ((i * 3 + k) % 4) * 0.18,
      );
  });

  // ---- lights, signs ----
  const warm: N3 = [1, 0.72, 0.42],
    cold: N3 = [0.75, 0.9, 1];
  const lamp = (x: number, y: number, z: number, yaw: number, power = 7, color = warm) =>
    lamps.push({ p: [x, y, z], yaw, power, color, kind: 'wall' });
  lamp(-11.5, 3.05, -10.3, Math.PI, 6);
  lamp(5.5, 3.05, -10.3, Math.PI, 6);
  lamp(-6.5, 3.5, 9.3, 0, 6);
  lamp(10, 3.05, 9.3, 0, 6);
  lamp(3.4, 2.85, 19.75, Math.PI, 5);
  lamp(-7.25, 2.8, 26.6, -Math.PI / 2, 5);
  lamp(-16.65, 4.8, -1.8, Math.PI / 2, 9);
  lamp(16.65, 4.8, 1.2, -Math.PI / 2, 9);
  lamp(-3, 2.6, 29.15, Math.PI, 5, cold);
  lamp(-4.5, 5.9, 29.15, Math.PI, 5, cold);
  lamp(3.6, 5.9, 20.25, 0, 4, warm);
  lamp(-1, 2.5, -9.7, 0, 5);
  lamp(10.5, 2.5, -9.7, 0, 5);
  lamp(0, 5.0, 8.7, Math.PI, 9);
  lamp(-33.6, 2.6, -6.5, -Math.PI / 2, 4);
  lamp(33.6, 2.6, 6.5, Math.PI / 2, 4);
  signs.push(
    { p: [-17.22, 6.55, -2.0], yaw: -Math.PI / 2, w: 5.7, h: 1.15, id: 'foundry' },
    { p: [17.22, 6.6, 1.2], yaw: Math.PI / 2, w: 5.7, h: 1.15, id: 'foundry' },
    { p: [-2, 2.2, 9.22], yaw: 0, w: 1.1, h: 1.1, id: 'danger' },
    { p: [3.4, 3.05, 19.84], yaw: Math.PI, w: 2.4, h: 0.5, id: 'dispatch' },
    { p: [-7.6, 1.8, -10.22], yaw: Math.PI, w: 0.9, h: 0.9, id: 'rail' },
    { p: [8.6, 1.9, -10.22], yaw: Math.PI, w: 0.9, h: 0.9, id: 'danger' },
    { p: [-9.0, 1.9, 9.22], yaw: 0, w: 1.0, h: 0.7, id: 'bay' },
    { p: [30, 2.1, 30.83], yaw: Math.PI, w: 5, h: 1.3, id: 'corvane' },
    { p: [-30, 2.1, -30.83], yaw: 0, w: 5, h: 1.3, id: 'ostrik' },
  );

  // Fixtures without collision; see gfx/dressing.ts for pipes, cables and sign art.
  for (const l of lamps) {
    const y = l.yaw || 0;
    put('security_light', l.p[0] - Math.sin(y) * 0.1, l.p[2] - Math.cos(y) * 0.1, y, l.p[1] + 0.15);
  }
  for (const [x, z, y, h] of [
    [-9.7, -10.2, Math.PI, 1.3],
    [-4.6, 9.2, 0, 1.25],
    [12, 9.2, 0, 1.3],
    [-16.8, -4.9, Math.PI / 2, 1.3],
    [16.8, 4.3, -Math.PI / 2, 1.35],
    [5.2, 19.86, Math.PI, 1.3],
    [-7.14, 25.2, -Math.PI / 2, 1.3],
  ])
    put('power_box', x, z, y, h);
  put('shutter_window', -17.34, -7.2, -Math.PI / 2, 1.0);
  put('shutter_window', 17.34, 6.0, Math.PI / 2, 1.0);
  put('shutter_door', -1.2, -10.34, Math.PI, 0);
  put('shutter_door', 5.4, 29.68, 0, 0);

  // ---- spawns and points of interest ----
  for (const s of [1, -1] as const) {
    const team: Team = s > 0 ? 0 : 1;
    for (const [x, z] of [
      [-42.5, -6],
      [-41, -2.5],
      [-42.5, 0.8],
      [-40.6, 3.6],
      [-42, 7],
      [-38.6, 0],
      [-40, -9.4],
      [-39.8, 11],
    ])
      spawns.push({ p: [x * s, 0, z * s], yaw: s > 0 ? -Math.PI / 2 : Math.PI / 2, team });
  }
  for (const [x, z, y] of [
    [-42, -27, -2.2],
    [-41, 27, -0.9],
    [42, 27, 0.9],
    [41, -27, 2.3],
    [-30.5, -29, -1.9],
    [33, 28.6, 1.1],
    [-35.4, 28.6, -1],
    [36.6, -28.8, 2],
    [-13, -29.4, Math.PI],
    [13.6, -29.2, Math.PI],
    [9.4, 29.3, 0.3],
    [-10.4, 29.2, -0.4],
    [-38, -21, -1.57],
    [38, 21, 1.57],
    [-37.5, 21, -1.57],
    [37.5, -21, 1.57],
  ])
    spawns.push({ p: [x, 0, z], yaw: y, team: -1 });
  const poi = (kind: Poi['kind'], x: number, y: number, z: number, lx: number, lz: number) =>
    pois.push({ p: [x, y, z], kind, look: [lx, lz] });
  poi('hot', -4, 0, 1.5, 17, 1);
  poi('hot', 5, 0, 0.8, -17, -2);
  poi('hot', -9, 0, -5, 5, 5);
  poi('hot', 9.5, 0, 6, -10, 0);
  poi('hot', 0, 0, 6, 0, 20);
  poi('hot', -13.6, 0, -4, 10, 0);
  poi('hot', 13.4, 0, 1, -10, 0);
  poi('hot', 5.5, 0, -12, 0, -24);
  poi('hot', -11.5, 0, -12.6, -11, -24);
  poi('hot', 0, 0, -20.2, 30, -20);
  poi('hot', -16, 0, -20.4, 30, -20);
  poi('hot', 16, 0, -20.4, -30, -20);
  poi('hot', 7.6, 0, 18.4, 30, 16);
  poi('hot', -6.5, 0, 12, 0, 20);
  poi('hot', 15, 0, 14, -10, 14);
  poi('hot', -14, 0, 14.4, 10, 14);
  poi('hot', 3.4, 0, 22, 3, 10);
  poi('hot', -24, 0, 4.8, 0, 0);
  poi('hot', 24, 0, -4.8, 0, 0);
  poi('hot', 0, 0, -27, 30, -26);
  poi('sniper', 2.5, 3.45, -8.7, 2, -24);
  poi('sniper', -5, 3.45, -9, -10, -26);
  poi('sniper', 10, 3.45, -9, 14, -26);
  poi('sniper', -28.6, 0, -20.3, 30, -19);
  poi('sniper', 27.9, 0, -19.2, -30, -20);
  poi('sniper', 0, F2 + 0.14, 20.9, 0, 9);
  poi('sniper', 4, F2 + 0.14, 21, 20, 12);
  poi('sniper', -4, F2 + 0.14, 21, -24, 12);
  poi('sniper', -27.8, 0, 21.9, 20, 20);
  poi('sniper', 27.6, 0, 20.5, -20, 20);
  poi('hold', 12, 3.45, -7.2, -2, 4);
  poi('hold', -8.6, 3.45, -7.3, 6, 4);
  poi('hold', -11.8, 0, 7.6, -8, 20);
  poi('hold', 2.4, 0, 8.2, 2, 20);
  poi('hold', -4, 0, -9.2, -4, -24);
  poi('hold', 12, 0, -9.2, 12, -24);
  poi('hold', -23, 0, -0.8, -10, -1);
  poi('hold', 23, 0, 0.8, 10, 1);
  poi('hold', 1, 0, -14.2, 1, -28);
  poi('hold', -11, 0, 22.4, -20, 12);
  // ---- pipe runs and cables, drawn by gfx/dressing.ts ----
  pipes.push(
    {
      pts: [
        [-16.4, 0, 9.42],
        [-16.4, 4.75, 9.42],
        [16.3, 4.75, 9.42],
        [16.3, 0, 9.42],
      ],
      r: 0.11,
      m: 0,
    },
    {
      pts: [
        [-15.8, 5.15, 9.4],
        [15.9, 5.15, 9.4],
      ],
      r: 0.06,
      m: 1,
    },
    {
      pts: [
        [-16.62, 3.3, -9.6],
        [-16.62, 3.3, -4.6],
        [-16.62, 7.4, -4.6],
        [-16.62, 7.4, 8.4],
      ],
      r: 0.09,
      m: 1,
    },
    {
      pts: [
        [16.6, 0, 8.4],
        [16.6, 7.2, 8.4],
        [16.6, 7.2, -5.6],
      ],
      r: 0.12,
      m: 0,
    },
    {
      pts: [
        [-0.6, 3.1, -0.6],
        [-0.6, 6.0, -0.6],
        [-0.6, 6.0, 8.62],
        [-0.6, 7.6, 8.62],
        [-14.6, 7.6, 8.62],
      ],
      r: 0.13,
      m: 1,
    },
    {
      pts: [
        [1.7, 3.0, -0.6],
        [1.7, 6.9, -0.6],
        [1.7, 6.9, -9.6],
      ],
      r: 0.1,
      m: 0,
    },
    {
      pts: [
        [-15.6, 0, -10.42],
        [-15.6, 7.7, -10.42],
        [15.4, 7.7, -10.42],
      ],
      r: 0.12,
      m: 0,
    },
    {
      pts: [
        [7.32, 0, 28.8],
        [7.32, 6.2, 28.8],
        [7.32, 6.2, 20.4],
      ],
      r: 0.07,
      m: 0,
    },
  );
  cables.push(
    [[-12, 8.6, 9.3], [-6.8, 6.9, 19.8], 0.7],
    [[-11.5, 8.6, 9.3], [-6.4, 6.9, 19.8], 0.9],
    [[9, 8.6, 9.3], [6.6, 6.9, 19.8], 0.6],
    [[-16.8, 8.6, -9.6], [-44.8, 3.9, -24], 2.2],
    [[16.8, 8.6, -9.4], [44.8, 3.9, -22], 2.4],
    [[17, 8.6, 8.6], [44.8, 3.9, 24], 2.2],
    [[-17, 8.6, 8.6], [-44.8, 3.9, 22], 2.1],
    [[-4, 8.6, -10.3], [-2, 3.9, -30.8], 1.4],
  );
  return {
    id: 'brennick',
    name: 'Brennick Yard',
    blurb:
      'A dead steelworks on the border line. Rail yard to the north, casting hall in the middle, loading street to the south.',
    sides: ['Starts west, by the brick row.', 'Starts east, by the rail spur.'],
    dirt: (_x, z) => z < -11.2,
    dirtZ: -10.6,
    deck: 0,
    sites: [
      { p: [8.6, 0, 1.2], r: 2.6 },
      { p: [20.4, 0, 21.6], r: 2.8 },
    ],
    points: [
      { p: [-21, 0, 8.6], r: 3.6 },
      { p: [-4, 0, 1.4], r: 3.6 },
      { p: [21, 0, -8.6], r: 3.6 },
    ],
    grounds: [
      { p: [-4, 0, 1.4], r: 3.8 },
      { p: [7.6, 0, 18], r: 3.8 },
      { p: [0, 0, -20.3], r: 3.8 },
      { p: [-16, 0, 14.6], r: 3.8 },
      { p: [13.4, 0, 0.4], r: 3.8 },
    ],
    bases: [
      [-37, 0, 0.6],
      [37, 0, -0.6],
    ],
    views: [
      [-39, 3.4, 17, -78, -5, 0.35, 15],
      [-9, 4.9, -6.9, -128, -13, 0.25, 14],
      [-20, 5.6, 16.5, -52, -14, 0.4, 15],
      [-37, 2.2, -18.5, -84, 1, 0.12, 13],
    ],
    drops: [],
    bounds: { x: 45, z: 31, h: 12 },
    boxes,
    props,
    lamps,
    spawns,
    pois,
    signs,
    pipes,
    cables,
  };
}
