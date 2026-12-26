// Packs speech to a quarter of its size, the same on every phone and computer (IMA ADPCM, 4 bits a sample).
// Every packet stands on its own, so a lost one is only a tiny gap: [speaker, flags, number (2), start value (2), step, sound…].
export const RATE = 24000, FRAME = 960, HEAD = 7, LAST = 1; // 40 thousandths of a second at a time
const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767], MOVE = [-1, -1, -1, -1, 2, 4, 6, 8], keep = v => (v > 32767 ? 32767 : v < -32768 ? -32768 : v);
const next = (p, code, step) => { let d = step >> 3; if (code & 1) d += step >> 2; if (code & 2) d += step >> 1; if (code & 4) d += step; return keep(code & 8 ? p - d : p + d); }, climb = (i, code) => Math.max(0, Math.min(88, i + MOVE[code & 7]));
// `state` carries the step size from one packet to the next: {i}. pcm: numbers from -1 to 1.
export function encode(pcm, state, seq = 0, flags = 0) {
  const n = pcm.length, out = new Uint8Array(HEAD + (n + 1 >> 1)), dv = new DataView(out.buffer); let p = keep(Math.round((pcm[0] || 0) * 32767)), i = state.i || 0; out[1] = flags; dv.setUint16(2, seq & 65535, true); dv.setInt16(4, p, true); out[6] = i;
  for (let k = 0; k < n; k++) { const s = keep(Math.round(pcm[k] * 32767)), step = STEP[i]; let d = s - p, c = 0; if (d < 0) { c = 8; d = -d; } if (d >= step) { c |= 4; d -= step; } if (d >= step >> 1) { c |= 2; d -= step >> 1; } if (d >= step >> 2) c |= 1; p = next(p, c, step); i = climb(i, c); out[HEAD + (k >> 1)] |= k & 1 ? c << 4 : c; } state.i = i; return out;
}
export function decode(b) {
  if (!(b?.length > HEAD) || b.length > HEAD + FRAME) return null; const dv = new DataView(b.buffer, b.byteOffset, b.length), pcm = new Float32Array((b.length - HEAD) * 2); let p = dv.getInt16(4, true), i = Math.min(88, b[6]);
  for (let k = 0; k < pcm.length; k++) { const c = k & 1 ? b[HEAD + (k >> 1)] >> 4 : b[HEAD + (k >> 1)] & 15; p = next(p, c, STEP[i]); i = climb(i, c); pcm[k] = p / 32768; } return { who: b[0], last: !!(b[1] & LAST), seq: dv.getUint16(2, true), pcm };
}
