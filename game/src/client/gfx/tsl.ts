// three's shading-language typings reject many valid expressions, so shader code goes through this untyped view of it.
import * as TSL from 'three/tsl';
/* eslint-disable @typescript-eslint/no-explicit-any */
export type N = any;
const T = TSL as any;
/** smoothstep with reversed edges is undefined in WGSL and GLSL; flip it here so a falling ramp can be written naturally. */
const smoothstep = (a: any, b: any, x: any) =>
  typeof a === 'number' && typeof b === 'number' && a > b ? T.smoothstep(b, a, x).oneMinus() : T.smoothstep(a, b, x);
export const S: any = { ...T, smoothstep };
