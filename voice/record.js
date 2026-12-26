// Records the game's voices with ElevenLabs. The recordings are part of the game, so only this script needs the key.
// Put ELEVENLABS_API_KEY=... in a file named .env next to package.json (it is never committed), have ffmpeg installed, then run:
//   npm run voices            records what has no take yet, and builds the sound files the game loads
//   npm run voices -- out two records those lines again
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
if (!process.env.ELEVENLABS_API_KEY) { console.error('ELEVENLABS_API_KEY is not set. Put it in .env, then run: npm run voices'); process.exit(1); }
const at = p => fileURLToPath(new URL(p, import.meta.url)), json = p => JSON.parse(readFileSync(at(p))), TAKES = at('../data/takes/'), LEARN = at('../public/assets/learn/'), SFX = at('../public/assets/sfx/'), again = new Set(process.argv.slice(2));
mkdirSync(TAKES, { recursive: true });
const el = new ElevenLabsClient(), ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { maxBuffer: 1 << 28 });
// One voice for everything: an old wizard running the table like a Dungeon Master, designed for this game. He booms from across the hall
// during play, and sits close by in the lesson. The id is the voice in the account that made it; design your own at elevenlabs.io.
const WIZARD = process.env.WIZARD_VOICE || 'QrePX7GYJlQx8IoipcVs', CAST = { announcer: { id: WIZARD, settings: { stability: .4, similarityBoost: .85 } }, guide: { id: WIZARD, settings: { stability: .6, similarityBoost: .8 } } };
const N = 'zero one two three four five six seven eight nine ten'.split(' ');
// 3/3 is read "three three", and a few names need help.
const said = t => t.replaceAll('+1/+1', 'plus one, plus one').replaceAll('+3/+3', 'plus three, plus three').replace(/\b(\d+)\/(\d+)\b/g, (_, a, b) => `${N[a]} ${N[b]}`).replaceAll('Llanowar', 'Lannowar').replace(/[“”]/g, '').replaceAll('’', "'").replaceAll(' 21 ', ' twenty-one ');
async function take(name, who, text, more = {}) {
  const f = TAKES + name + '.mp3'; if (existsSync(f) && !again.has(name) && !again.has(name.split('.')[0])) return f; const c = CAST[who];
  for (let n = 0; ; n++) try { const s = await el.textToSpeech.convert(c.id, { text, modelId: 'eleven_v4', languageCode: 'en', outputFormat: 'mp3_44100_192', voiceSettings: c.settings, ...more }), b = []; for await (const x of s) b.push(x); writeFileSync(f, Buffer.concat(b)); console.log(name, text); return f; }
  catch (e) { if (n > 3 || ![408, 429, 500, 502, 503].includes(e.statusCode)) throw e; await new Promise(r => setTimeout(r, 1500 * 2 ** n)); }
}
const pool = async (list, f) => { const q = [...list.entries()]; await Promise.all(Array.from({ length: 3 }, async () => { for (let x; (x = q.shift());) await f(x[1], x[0]); })); };
const EDGE = 'silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.02';

// The lesson: one file per line.
const lines = Object.entries(json('lines.json'));
await pool(lines, async ([key, text], i) => { const f = await take(key, 'guide', said(text), { previousText: i ? said(lines[i - 1][1]) : undefined }), out = LEARN + key + '.mp3'; if (!existsSync(out) || statSync(out).mtimeMs < statSync(f).mtimeMs) ff('-i', f, '-af', `${EDGE},highpass=60,acompressor=threshold=-20dB:ratio=2:attack=8:release=120,loudnorm=I=-17:TP=-2:LRA=8,apad=pad_dur=0.15,aresample=44100`, '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '64k', out); });

// The announcer: every call in one file, with a list of where each one starts. Some calls have several takes, so they don't wear out.
const RATE = 44100, calls = Object.entries(json('calls.json')).flatMap(([k, l]) => l.map((t, i) => [k, i, t])), cut = [];
await pool(calls, async ([k, i, t], n) => { const f = await take(`${k}.${i}`, 'announcer', t, { audioEffects: { environmentId: 'hall', sendLevel: .3 } }), raw = ff('-i', f, '-af', `${EDGE},areverse,silenceremove=start_periods=1:start_threshold=-52dB,areverse,highpass=65,equalizer=f=130:t=q:w=1:g=2.5,equalizer=f=3200:t=q:w=1.2:g=1.5,acompressor=threshold=-20dB:ratio=3:attack=4:release=90,loudnorm=I=-15:TP=-1.5:LRA=7,aresample=${RATE}`, '-ac', '1', '-f', 's16le', '-'); const a = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length - raw.length % 2)), fade = Math.min(4000, a.length >> 2); for (let j = 0; j < fade; j++) a[a.length - 1 - j] *= j / fade; cut[n] = a; });
const map = {}, parts = []; let t = .05; const gap = s => { parts.push(new Int16Array(Math.round(s * RATE))); }; gap(.05);
calls.forEach(([k], n) => { const d = cut[n].length / RATE; (map[k] ||= []).push([+t.toFixed(3), +d.toFixed(3)]); parts.push(cut[n]); gap(.12); t += d + .12; });
const raw = TAKES + 'calls.raw'; writeFileSync(raw, Buffer.concat(parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.byteLength)))); ff('-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', raw, '-c:a', 'libmp3lame', '-b:a', '80k', SFX + 'voice.mp3'); rmSync(raw); writeFileSync(SFX + 'voice.json', JSON.stringify(map));
console.log(`${calls.length} calls, ${t.toFixed(1)} s; ${lines.length} lesson lines`);
