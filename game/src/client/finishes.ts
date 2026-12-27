/** Paint for guns. Looks only: it changes nothing about how they shoot. */
export interface FinishDef {
  name: string;
  /** 0 plain, 1 blotches, 2 shards, 3 bands. */
  kind: 0 | 1 | 2 | 3;
  a: number;
  b?: number;
  c?: number;
  rough: number;
  metal?: number;
  /** Size of the pattern: higher is finer. */
  fine?: number;
}
export const FINISHES = {
  factory: { name: 'Factory', kind: 0, a: 0x3a3c3d, rough: 0.5 },
  sand: { name: 'Sand', kind: 0, a: 0xa58d68, rough: 0.62 },
  olive: { name: 'Olive', kind: 0, a: 0x4f5638, rough: 0.62 },
  graphite: { name: 'Graphite', kind: 0, a: 0x2b2e31, rough: 0.38 },
  frost: { name: 'Frost', kind: 1, a: 0xc9ccca, b: 0x9aa2a6, c: 0x5d666b, rough: 0.6, fine: 0.8 },
  thicket: { name: 'Thicket', kind: 1, a: 0x5a5b38, b: 0x2f3a24, c: 0x20201a, rough: 0.66 },
  dune: { name: 'Dune', kind: 1, a: 0xb39a70, b: 0x7e6647, c: 0x51402d, rough: 0.66, fine: 1.2 },
  shard: { name: 'Shard', kind: 2, a: 0x6f7a80, b: 0x343c42, c: 0x15181a, rough: 0.5 },
  cobalt: { name: 'Cobalt', kind: 0, a: 0x1d3f78, rough: 0.28, metal: 0.55 },
  ember: { name: 'Ember', kind: 3, a: 0x1d1f21, b: 0xe85c10, rough: 0.42 },
  brass: { name: 'Brass', kind: 0, a: 0xc4933a, rough: 0.24, metal: 1 },
} satisfies Record<string, FinishDef>;
export type FinishId = keyof typeof FINISHES;
export const FINISH_IDS = Object.keys(FINISHES) as FinishId[];
