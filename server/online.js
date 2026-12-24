// Runs the game here and gives it a free public https address through a Cloudflare quick tunnel, so friends
// anywhere can join. The address is new each time and lasts for as long as this window stays open.
import { spawn } from 'node:child_process';
import { setPublicUrl, server } from './index.js';
const PORT = Number(process.env.PORT) || 3000, URL_RE = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/, args = ['tunnel', '--no-autoupdate', '--url', `http://localhost:${PORT}`];
let child, found = false, closing = false;
const say = s => console.log(s);
function run(cmd, a, next) {
  child = spawn(cmd, a, { stdio: ['ignore', 'pipe', 'pipe'] }); let tail = '';
  const read = d => { tail = (tail + d).slice(-4000); const m = tail.match(URL_RE); if (m && !found) { found = true; setPublicUrl(m[0]); say(`\n  Your table is online.\n\n  Share this link:  ${m[0]}\n\n  It can take half a minute to start working. Keep this window open while you play.\n`); } };
  child.stdout.on('data', read); child.stderr.on('data', read);
  child.on('error', () => (next ? next() : fail()));
  child.on('exit', code => { if (closing) return; if (!found) return next && code === 127 ? next() : fail(tail); setPublicUrl(null); found = false; say('\n  The online link dropped. Getting a new one…'); setTimeout(start, 3000); });
}
function fail(tail = '') { say('\n  The online link couldn’t start, but the game still works on your Wi-Fi.\n  Check your internet connection and try again.' + (tail ? `\n\n  Details: ${tail.trim().split('\n').at(-1)}` : '') + '\n'); }
function start() { run('cloudflared', args, () => { say('\n  Getting the free tunnel tool from Cloudflare (first time only)…'); run('npx', ['--yes', 'cloudflared@0.9.0', ...args]); }); }
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { closing = true; child?.kill(); server.close(); process.exit(0); });
process.on('exit', () => child?.kill());
if (server.listening) start(); else server.once('listening', start);
