// Provably fair shuffles. The same file runs on the server and in the player's browser.
//
// 1. Before you sit down the server picks a secret and shows you its fingerprint (SHA-256).
// 2. Your own device then picks a second number. The server can no longer change its secret, and couldn't have known your number.
// 3. Your shuffle comes from both. After the match the server shows the secret, and your browser repeats the shuffle and compares.
import { hmac, sha256 } from './sha256.js';

const subtle = globalThis.crypto?.subtle, enc = new TextEncoder(), hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');

export const newSeed = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const isSeed = s => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
export const fingerprint = async secret => hex(subtle ? await subtle.digest('SHA-256', enc.encode(secret)) : sha256(enc.encode(secret)));

async function* numbers(secret, label) {
  const raw = enc.encode(secret), key = subtle && await subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  for (let n = 0; ; n++) { const m = enc.encode(`${label}:${n}`), v = new DataView(subtle ? await subtle.sign('HMAC', key, m) : hmac(raw, m).buffer); for (let i = 0; i < 32; i += 4) yield v.getUint32(i); }
}
// A whole number from 0 to n - 1. Draws that would make some answers likelier are thrown away.
async function below(src, n) { const top = 2 ** 32 - 2 ** 32 % n; for (;;) { const { value } = await src.next(); if (value < top) return value % n; } }

export async function shuffle(list, secret, seed) {
  const a = [...list], src = numbers(secret, `deck:${seed}`);
  for (let i = a.length - 1; i > 0; i--) { const j = await below(src, i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Who bets first in round one comes from both players' secrets and both players' numbers.
export const coin = async (secrets, seeds) => below(numbers(secrets.join(':'), `first:${seeds.join(':')}`), 2);

export async function check({ secret, print, seed, deck, order }) {
  return await fingerprint(secret) === print && (await shuffle(deck, secret, seed)).join() === order.join();
}
