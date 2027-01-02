// Runs the Forge rules engine (github.com/Card-Forge/forge, GPL-3) as a program of its own, one per table. Its rules are untouched; rules/steady.jar
// stands in for eight of its classes, so that its threads take turns and taking back stays cheap (see rules/steady/README.md).
// Warhearth talks to it over a local socket: every seat at the table is one connection.
import { safely } from '../mishap.js';
import { spawn, execFile } from 'node:child_process';
import { mkdir, writeFile, rm, access } from 'node:fs/promises';
import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';
import { join, delimiter } from 'node:path';
import { totalmem, setPriority } from 'node:os';
import WebSocket from 'ws';

const OPEN = ['java.util', 'java.lang', 'java.lang.reflect', 'java.text', 'java.math', 'java.util.concurrent', 'java.net', 'java.nio', 'jdk.internal.misc', 'sun.nio.ch'].flatMap(p => ['--add-opens', `java.base/${p}=ALL-UNNAMED`]);
// The memory this program may use, in MB: the container's limit where there is one, or else the whole computer's.
export const MEMORY = Math.min(totalmem(), process.constrainedMemory?.() || Infinity) / 2 ** 20;
// How many games with full rules fit beside each other.
export const TABLES = Number(process.env.RULES_TABLES) || Math.min(8, Math.max(1, Math.floor((MEMORY - 600) / 900)));
// Trying a deck alone takes a place as well, but only while enough stay free for people who want to play each other.
export const SPARE = TABLES > 3 ? 2 : TABLES > 1 ? 1 : 0, SOLOS = Math.ceil(TABLES / 2);
// How much of it one game's engine gets. A six-player game fits in a small free host's 512 MB, with a leaner Java.
// While other tables stand empty, a game gets some of what they'd need too, since thousands of tokens take room. What's promised to the rest is never touched.
const awake = new Set(), JAVA = 250, MOST = 1500;
export function heapFor(players, solo) {
  const fixed = Number(process.env.RULES_MEMORY); if (fixed) return fixed; if (solo) return 460; const base = Math.max(260, Math.min(players > 4 ? 800 : 650, MEMORY - 450)); let used = 0; for (const e of awake) used += e.memory + JAVA;
  return Math.round(Math.max(base, Math.min(MOST, MEMORY - 600 - used - 900 * Math.max(0, TABLES - awake.size - 1) - JAVA)));
}
const LEAN = ['-XX:TieredStopAtLevel=1', '-XX:ReservedCodeCacheSize=48m', '-XX:MaxMetaspaceSize=140m'];
const freePort = () => new Promise((ok, no) => { const s = createServer().once('error', no).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const run = (file, args) => new Promise(ok => execFile(file, args, { timeout: 15000 }, (e, out, err) => ok(e ? null : out + err)));
const exists = p => access(p).then(() => true, () => false);

// The engine's settings. The two UI_SHOW lines make it say which cards can be played. It sends every seat these defaults as a game opens and
// then switches those two on, but may handle the two messages in the wrong order. Were they off here, that seat couldn't play a card all game.
export const PREFS = ['UI_ENABLE_ONLINE_IMAGE_FETCHER=false', 'LOAD_CARD_SCRIPTS_LAZILY=true', 'ENFORCE_DECK_LEGALITY=true', 'MULLIGAN_RULE=London', 'USE_SENTRY=false', 'DECKGEN_MAXIMUM_COMMANDER_BRACKET=5', 'YIELD_DECLINE_SCOPE_STACK_YIELD=NEVER', 'YIELD_DECLINE_SCOPE_NO_ACTIONS=NEVER', 'UI_SHOW_ACTIONABLE_HIGHLIGHTS=true', 'UI_SHOW_AUTOTAP_PREVIEW=true', ''].join('\n');
// Where the engine and its card scripts live, and which Java runs it.
export async function findEngine(home) {
  const jar = join(home, 'engine.jar'), java = [process.env.WARHEARTH_JAVA, join(home, 'java/Contents/Home/bin/java'), join(home, 'java/bin/java')].filter(Boolean);
  if (!await exists(jar) || !await exists(join(home, 'res'))) return null;
  // A Mac without Java has a stand-in "java" that only opens a dialog, so ask the system where the real one is.
  const real = process.platform === 'darwin' ? (await run('/usr/libexec/java_home', ['-v', '17+']))?.trim() : null; java.push(process.platform === 'darwin' ? real && join(real, 'bin/java') : 'java');
  const steady = process.env.RULES_STEADY !== '0' && await exists(join(home, 'steady.jar')) ? join(home, 'steady.jar') : null;
  for (const j of java) if (j && Number(/version "(\d+)/.exec(await run(j, ['-version']))?.[1]) >= 17) return { home, jar, java: j, steady };
  return null;
}

export class Engine {
  constructor({ home, jar, java, steady, dir, memory = 900, lean = memory < 400, log = process.env.RULES_LOG ? l => console.log('[rules]', l) : () => {}, pick = freePort }) { Object.assign(this, { home, jar, java, steady, dir, memory, lean, log, pick, tail: [], dead: false, token: randomBytes(16).toString('hex') }); }
  // Another program can take the port in the moment between choosing it and using it. Then the engine is started again on a new one.
  async start(timeout = 120000) {
    for (let go = 1; ; go++) try { return await this.launch(timeout); } catch (e) { const p = this.proc; if (go === 3 || this.stopped || !this.taken()) { this.stop(); throw e; } this.proc = null; this.dead = false; this.tail = []; if (p && p.exitCode === null && p.signalCode === null) await new Promise(ok => { p.once('exit', ok); p.kill('SIGKILL'); }); }
  }
  // After every big clear-out the engine says how much is still in use. From then on it's known how close the game is to more than it can hold.
  breath(l) { const x = /Pause Full .*?\b(\d+)M->(\d+)M\(/.exec(l); if (!x) return; this.full = x[2] / this.memory; if (process.env.RULES_BREATH) console.log('full', l, this.full.toFixed(2)); this.onFull?.(this.full); }
  // The game had more on the table than its memory could hold.
  get burst() { return this.tail.some(l => /OutOfMemoryError|GC overhead/.test(l)); }
  // The thread that plays the game can trip over a mistake while the program around it lives on. Then nothing would ever be heard from it again.
  trip(l) {
    if (/^Game-\d+ > /.test(l)) { this.fell = [l]; if (/StackOverflowError/.test(l)) this.fall(); } else if (this.fell && /^\s+at /.test(l)) { this.fell.push(l); if (/HostedMatch\.(lambda\$)?startGame/.test(l)) this.fall(); } else if (this.fell && !/^\s*(Caused by|\.\.\. \d+ more)/.test(l)) this.fell = null;
  }
  fall() { const why = this.fell; this.fell = null; this.onFall?.(why); }
  taken() { return this.tail.some(l => /Address already in use|BindException/.test(l)); }
  async launch(timeout) {
    const prefs = join(this.dir, { darwin: 'Library/Application Support/Forge', win32: 'Forge' }[process.platform] || '.forge', 'preferences'); this.port = await this.pick();
    await rm(this.dir, { recursive: true, force: true }); await mkdir(prefs, { recursive: true });
    await writeFile(join(prefs, 'forge.preferences'), PREFS);
    await writeFile(join(prefs, 'server.preferences'), `WEB_JOIN_TOKEN=${this.token}\nUPnP=NEVER\nWEB_OPEN_BROWSER=false\nWEB_QUIT_WHEN_EMPTY=false\n`);
    const opts = { 'java.awt.headless': true, 'file.encoding': 'UTF-8', 'io.netty.tryReflectionSetAccessible': true, 'forge.web.port': this.port, 'forge.web.noBrowser': true, 'forge.web.noConsole': true, 'forge.web.keepOpen': true, 'user.home': this.dir };
    // A game that outgrows its memory stops at once, instead of grinding on and slowing the others.
    const p = this.proc = spawn(this.java, [`-Xmx${this.memory}m`, '-Xss2m', '-XX:+UseSerialGC', '-XX:+ExitOnOutOfMemoryError', '-Xlog:gc:stdout:uptime', ...(this.lean ? LEAN : []), ...OPEN, ...Object.entries(opts).map(([k, v]) => `-D${k}=${v}`), ...(this.steady ? ['-cp', [this.steady, this.jar].join(delimiter), 'forge.web.WebMain'] : ['-jar', this.jar])], { cwd: this.home, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, APPDATA: this.dir, LOCALAPPDATA: this.dir } });
    // If the machine ever runs short, one game's engine goes before the server that runs them all, and the server always gets its turn first.
    awake.add(this); if (p.pid) { try { setPriority(p.pid, 5); } catch { /* not allowed here */ } if (process.platform === 'linux') writeFile(`/proc/${p.pid}/oom_score_adj`, '700').catch(() => {}); }
    const line = l => { if (/^\[[\d.]+s\] /.test(l)) this.breath(l); else if (l.trim()) { this.tail.push(l); if (this.tail.length > 400) this.tail.shift(); this.log(l); this.trip(l); } }, hear = b => { for (const l of String(b).split('\n')) line(l); };
    // A line can arrive in two halves, so the unfinished end of each piece waits for the next one.
    for (const from of [p.stdout, p.stderr]) { let rest = ''; from.setEncoding('utf8').on('data', b => { const ls = (rest + b).split('\n'); rest = ls.pop(); ls.forEach(line); }).on('end', () => { if (rest) line(rest); }); }
    p.on('error', e => { if (this.proc !== p) return; this.dead = true; awake.delete(this); hear(e.message); }); p.on('exit', code => { if (this.proc !== p) return; this.dead = true; awake.delete(this); rm(this.dir, { recursive: true, force: true }).catch(() => {}); this.onExit?.(code); });
    for (const end = Date.now() + timeout; Date.now() < end; await new Promise(r => setTimeout(r, 250))) {
      if (this.taken()) throw new Error('The rules engine’s port was taken.'); if (this.dead) throw new Error('The rules engine stopped while starting. ' + this.tail.slice(-3).join(' '));
      const r = await fetch(`http://127.0.0.1:${this.port}/text?token=${this.token}`, { signal: AbortSignal.timeout(2000) }).catch(() => null); if (r?.ok) { await r.arrayBuffer(); return this; }
    }
    throw new Error('The rules engine took too long to start.');
  }
  seat(client, onMessage) { return new Seat(this, client, onMessage); }
  stop() { this.stopped = true; if (!this.dead) { this.proc?.kill(); const p = this.proc; setTimeout(() => { if (p && p.exitCode === null) p.kill('SIGKILL'); }, 4000).unref(); } }
}

// One player's connection. Reconnects by itself, since the engine keeps the seat and re-sends everything.
export class Seat {
  constructor(engine, client, onMessage) { Object.assign(this, { engine, client, onMessage, queue: [], shut: false }); this.open(); }
  open() {
    const { port, token } = this.engine, ws = this.ws = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${token}&client=${encodeURIComponent(this.client)}`, { origin: `http://127.0.0.1:${port}`, maxPayload: 1 << 27 });
    ws.on('open', () => { for (const m of this.queue.splice(0)) ws.send(m); });
    ws.on('message', safely('a game', b => { let m; try { m = JSON.parse(b); } catch { return; } this.onMessage(m); }));
    ws.on('error', () => {}); ws.on('close', () => { if (!this.shut && !this.engine.dead) setTimeout(() => this.open(), 400); });
  }
  send(t, fields = {}) { const m = JSON.stringify({ t, ...fields }); if (this.ws.readyState === 1) this.ws.send(m); else this.queue.push(m); }
  close() { this.shut = true; this.ws.close(); }
}
