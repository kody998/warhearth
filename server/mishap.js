// A mistake in one game must never end everybody else's. It's written down, and the server goes on.
export const mishaps = []; const seen = new Map();
export function mishap(where, e) {
  const text = String(e?.stack || e).split('\n').slice(0, 6).join('\n'), n = (seen.get(text) || 0) + 1; if (seen.size > 200) seen.clear(); seen.set(text, n); mishaps.push(`${where}: ${text}`); if (mishaps.length > 50) mishaps.shift();
  // The same one over and over is told a few times, and then now and again.
  if (n < 4 || n % 200 === 0) console.error(`mishap in ${where}${n > 1 ? ` (${n} times now)` : ''}: ${text}`);
}
export const safely = (where, f) => (...a) => { try { const r = f(...a); r?.catch?.(e => mishap(where, e)); return r; } catch (e) { mishap(where, e); } };
// For what slips past all that, such as something that happens later on a timer. A server that can't even start still stops.
export function guard(server) { for (const k of ['uncaughtException', 'unhandledRejection']) process.on(k, e => { mishap(k, e); if (!server.listening) process.exit(1); }); }
