// Gets Slagline, sets it up and opens it. Paste this in a terminal the first time (Mac, Windows or Linux, with Node.js installed):
//   node -e "fetch('https://raw.githubusercontent.com/kody998/warhearth/claude/elegant-ride-y5og0v/game/play.mjs').then(r=>r.text()).then(t=>import('data:text/javascript,'+encodeURIComponent(t)))"
// It keeps the game in a Slagline folder in your home folder and puts a "Play Slagline" file on the desktop for next time.
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { finished } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';

const REPO = 'kody998/warhearth',
  BRANCH = 'claude/elegant-ride-y5og0v',
  HOME = join(homedir(), 'Slagline'),
  NOTE = join(HOME, 'installed.json'),
  WIN = process.platform === 'win32',
  MAC = process.platform === 'darwin',
  URL_ = (port) => `http://127.0.0.1:${port}/`;
const say = (s) => console.log(s);
const stop = (s) => {
  say(`\n${s}`);
  process.exit(1);
};

/** The newest version of the game, or null when it cannot be looked up. */
async function newest() {
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/commits?sha=${BRANCH}&path=game&per_page=1`, {
      signal: AbortSignal.timeout(8000),
    });
    return r.ok ? (await r.json())[0].sha.slice(0, 10) : null;
  } catch {
    return null;
  }
}
async function download(file) {
  const r = await fetch(`https://codeload.github.com/${REPO}/tar.gz/refs/heads/${BRANCH}`);
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  let got = 0,
    shown = 0;
  const body = Readable.fromWeb(r.body);
  body.on('data', (d) => {
    got += d.length;
    if (got - shown > 5e6) process.stdout.write(`\r  ${Math.round((shown = got) / 1e6)} MB so far `);
  });
  await finished(body.pipe(createWriteStream(file)));
  process.stdout.write(`\r  ${Math.round(got / 1e6)} MB, done      \n`);
}
async function install(version) {
  const dir = join(HOME, version),
    part = join(HOME, 'download'),
    pack = join(part, 'game.tar.gz');
  rmSync(part, { recursive: true, force: true });
  mkdirSync(part, { recursive: true });
  say('\n1 of 3  Downloading the game. This can take a few minutes.');
  await download(pack);
  if (spawnSync('tar', ['-xzf', 'game.tar.gz', '--strip-components=1'], { cwd: part, stdio: 'inherit' }).status !== 0)
    throw new Error('the download could not be unpacked');
  rmSync(dir, { recursive: true, force: true });
  renameSync(join(part, 'game'), dir);
  rmSync(part, { recursive: true, force: true });
  say('2 of 3  Setting it up.');
  const env = { ...process.env, PATH: dirname(process.execPath) + delimiter + process.env.PATH };
  if (
    spawnSync('npm install --no-audit --no-fund --loglevel=error', { cwd: dir, env, stdio: 'inherit', shell: true })
      .status !== 0
  )
    throw new Error('npm install failed');
  say('3 of 3  Getting it ready to play.');
  await (await vite(dir)).build({ root: dir, logLevel: 'error' });
  return dir;
}
const vite = (dir) => import(pathToFileURL(join(dir, 'node_modules', 'vite', 'dist', 'node', 'index.js')).href);

/** Leaves something to double-click. It runs the copy of this file that came with the game. */
function shortcut(dir) {
  const desk = [join(homedir(), 'Desktop'), join(homedir(), 'OneDrive', 'Desktop')].find(existsSync) || HOME,
    run = join(HOME, 'play.mjs'),
    file = join(desk, WIN ? 'Play Slagline.bat' : 'Play Slagline.command');
  writeFileSync(run, readFileSync(join(dir, 'play.mjs')));
  writeFileSync(
    file,
    WIN
      ? `@echo off\r\ntitle Slagline\r\n"${process.execPath}" "${run}"\r\npause\r\n`
      : `#!/bin/bash\n"${process.execPath}" "${run}"\n`,
  );
  if (!WIN) chmodSync(file, 0o755);
  return file;
}
/** Chrome or Edge if there is one, since the game is made for them. */
function open(url) {
  if (process.env.SLAGLINE_NO_OPEN) return;
  if (WIN) {
    const chrome = ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA']
      .map((k) => process.env[k] && join(process.env[k], 'Google', 'Chrome', 'Application', 'chrome.exe'))
      .find((p) => p && existsSync(p));
    spawnSync('cmd', ['/c', 'start', '""', chrome ? `"${chrome}"` : 'msedge', url], { windowsVerbatimArguments: true });
  } else if (MAC) {
    for (const a of [['-a', 'Google Chrome'], ['-a', 'Microsoft Edge'], []])
      if (spawnSync('open', [...a, url], { stdio: 'ignore' }).status === 0) return;
  } else spawnSync('xdg-open', [url], { stdio: 'ignore' });
}

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 20 || (major === 20 && minor < 19) || major === 21 || (major === 22 && minor < 12))
  stop(`Node.js ${process.versions.node} is too old. Install the current one from https://nodejs.org and try again.`);
say('SLAGLINE');
const old = existsSync(NOTE) ? JSON.parse(readFileSync(NOTE, 'utf8')) : null,
  want = await newest(),
  have = old && existsSync(join(HOME, old.version, 'dist', 'index.html')) ? old.version : null;
let dir = have && join(HOME, have),
  icon = old?.icon;
if (!have || (want && want !== have)) {
  if (have) say('There is a newer version.');
  try {
    const version = want || 'latest';
    dir = await install(version);
    icon = shortcut(dir);
    writeFileSync(NOTE, JSON.stringify({ version, icon }));
    if (have && have !== version) rmSync(join(HOME, have), { recursive: true, force: true });
  } catch (e) {
    if (!have) stop(`It did not work: ${e.message}.\nCheck your internet connection and paste the line again.`);
    say(`The new version could not be fetched (${e.message}), so this is the one you have.`);
    dir = join(HOME, have);
  }
}
const server = await (
    await vite(dir)
  ).preview({
    root: dir,
    logLevel: 'error',
    preview: { host: '127.0.0.1', port: 5199, strictPort: false },
  }),
  url = URL_(server.httpServer.address().port);
open(url);
say(`\nThe game is running at ${url}`);
say('If it did not open by itself, type that into Chrome or Edge on this computer.');
say('Leave this window open while you play. Close it to stop the game.');
if (icon) say(`\nNext time, just double-click: ${icon}`);
