// Runs the Forge rules engine (github.com/Card-Forge/forge, GPL-3) as a program of its own, unchanged, one per table.
// Warhearth talks to it over a local socket: every seat at the table is one connection.
import { spawn, execFile } from 'node:child_process';
import { mkdir, writeFile, rm, access } from 'node:fs/promises';
import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { totalmem } from 'node:os';
import WebSocket from 'ws';

const OPEN = ['java.util', 'java.lang', 'java.lang.reflect', 'java.text', 'java.math', 'java.util.concurrent', 'java.net', 'java.nio', 'jdk.internal.misc', 'sun.nio.ch'].flatMap(p => ['--add-opens', `java.base/${p}=ALL-UNNAMED`]);
// The memory this program may use, in MB: the container's limit where there is one, or else the whole computer's.
export const MEMORY = Math.min(totalmem(), process.constrainedMemory?.() || Infinity) / 2 ** 20;
// How much of it one game's engine gets. A six-player game fits in a small free host's 512 MB, with a leaner Java.
export const heapFor = players => Number(process.env.RULES_MEMORY) || Math.round(Math.max(260, Math.min(players > 4 ? 800 : 650, MEMORY - 450)));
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
  for (const j of java) if (j && Number(/version "(\d+)/.exec(await run(j, ['-version']))?.[1]) >= 17) return { home, jar, java: j };
  return null;
}

export class Engine {
  constructor({ home, jar, java, dir, memory = 900, log = process.env.RULES_LOG ? l => console.log('[rules]', l) : () => {}, pick = freePort }) { Object.assign(this, { home, jar, java, dir, memory, log, pick, tail: [], dead: false, token: randomBytes(16).toString('hex') }); }
  // Another program can take the port in the moment between choosing it and using it. Then the engine is started again on a new one.
  async start(timeout = 120000) {
    for (let go = 1; ; go++) try { return await this.launch(timeout); } catch (e) { const p = this.proc; if (go === 3 || this.stopped || !this.taken()) { this.stop(); throw e; } this.proc = null; this.dead = false; this.tail = []; if (p && p.exitCode === null && p.signalCode === null) await new Promise(ok => { p.once('exit', ok); p.kill('SIGKILL'); }); }
  }
  taken() { return this.tail.some(l => /Address already in use|BindException/.test(l)); }
  async launch(timeout) {
    const prefs = join(this.dir, { darwin: 'Library/Application Support/Forge', win32: 'Forge' }[process.platform] || '.forge', 'preferences'); this.port = await this.pick();
    await rm(this.dir, { recursive: true, force: true }); await mkdir(prefs, { recursive: true });
    await writeFile(join(prefs, 'forge.preferences'), PREFS);
    await writeFile(join(prefs, 'server.preferences'), `WEB_JOIN_TOKEN=${this.token}\nUPnP=NEVER\nWEB_OPEN_BROWSER=false\nWEB_QUIT_WHEN_EMPTY=false\n`);
    const opts = { 'java.awt.headless': true, 'file.encoding': 'UTF-8', 'io.netty.tryReflectionSetAccessible': true, 'forge.web.port': this.port, 'forge.web.noBrowser': true, 'forge.web.noConsole': true, 'forge.web.keepOpen': true, 'user.home': this.dir };
    const p = this.proc = spawn(this.java, [`-Xmx${this.memory}m`, '-Xss2m', '-XX:+UseSerialGC', ...(this.memory < 400 ? LEAN : []), ...OPEN, ...Object.entries(opts).map(([k, v]) => `-D${k}=${v}`), '-jar', this.jar], { cwd: this.home, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, APPDATA: this.dir, LOCALAPPDATA: this.dir } });
    const hear = b => { for (const l of String(b).split('\n')) if (l.trim()) { this.tail.push(l); if (this.tail.length > 400) this.tail.shift(); this.log(l); } };
    this.proc.stdout.on('data', hear); this.proc.stderr.on('data', hear);
    p.on('error', e => { if (this.proc !== p) return; this.dead = true; hear(e.message); }); p.on('exit', code => { if (this.proc !== p) return; this.dead = true; rm(this.dir, { recursive: true, force: true }).catch(() => {}); this.onExit?.(code); });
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
    ws.on('message', b => { let m; try { m = JSON.parse(b); } catch { return; } this.onMessage(m); });
    ws.on('error', () => {}); ws.on('close', () => { if (!this.shut && !this.engine.dead) setTimeout(() => this.open(), 400); });
  }
  send(t, fields = {}) { const m = JSON.stringify({ t, ...fields }); if (this.ws.readyState === 1) this.ws.send(m); else this.queue.push(m); }
  close() { this.shut = true; this.ws.close(); }
}
