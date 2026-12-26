import './style.css';
import { createRenderer, type Quality } from './gfx/renderer';
import { Stage, Game } from './game';
import { Hud } from './hud';
import { Menu } from './menu';
import { Input } from './input';
import { Haptics } from './haptics';
import { Mixer } from './audio';
import { loadSettings, type Settings } from './settings';
import { buildMap } from '../sim/map';
import { Match } from '../sim/match';
import { BASE } from './gfx/assets';
import type { MatchOptions } from '../sim/types';

const q = new URLSearchParams(location.search);
const canvas = document.getElementById('view') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud')!;
const uiRoot = document.getElementById('ui')!;

/** Slow camera moves over the yard while bots fight below the menu. */
const VIEWS: [number, number, number, number, number, number, number][] = [
  // x, y, z, yaw°, pitch°, drift along view-right in m/s, seconds
  [-39, 3.4, 17, -78, -5, 0.35, 15],
  [-9, 4.9, -6.9, -128, -13, 0.25, 14],
  [-20, 5.6, 16.5, -52, -14, 0.4, 15],
  [-37, 2.2, -18.5, -84, 1, 0.12, 13],
];

async function boot() {
  const settings = loadSettings();
  const haptics = new Haptics(settings);
  const input = new Input(canvas, settings, haptics);
  let mixer: Mixer | null = null;
  let stage: Stage | null = null;
  let game: Game | null = null;
  let live = false;
  let paused = false;
  let tour = 0;
  let tourT = 0;
  let baseScale = settings.scale;

  const menu = new Menu(uiRoot, settings, input, haptics, () => mixer, {
    deploy: () => start(),
    again: () => start(),
    resume: () => resume(),
    quit: () => toMenu(),
    changed: (k) => changed(k),
  });
  const progress = menu.load();
  hudRoot.classList.add('hide');

  const { r, api } = await createRenderer(canvas, q.has('gl'));
  menu.api = api;
  const map = buildMap();
  const hud = new Hud(hudRoot, map);
  stage = new Stage(r, (q.get('q') as Quality) || settings.quality);
  stage.assets.onProgress = (done, total, name) => progress(Math.min(0.9, (done / Math.max(total, 60)) * 0.9), name);
  mixer = new Mixer(settings);
  const sound = mixer.load(BASE).catch((e) => console.warn('Sound failed to load', e));
  await Promise.all([stage.load(map), Match.load()]);
  progress(0.93, 'Sound');
  await sound;
  progress(0.96, 'Shaders');
  stage.scale = baseScale;
  await r.compileAsync(stage.scene, stage.cam);

  const options = (demo: boolean): MatchOptions => ({
    seed: (Math.random() * 1e9) | 0,
    difficulty: demo ? 2 : settings.difficulty,
    scoreLimit: demo ? 999 : settings.score,
    timeLimit: demo ? 3600 : 600,
    playerLoadout: settings.loadout,
    playerTeam: settings.team,
    teamSize: 6,
    warmup: demo ? 0 : 4,
  });

  function toMenu() {
    live = paused = false;
    input.enabled = false;
    input.release();
    game?.dispose();
    game = new Game(stage!, options(true), settings, null, null, mixer, null, -1);
    hud.show(false);
    hud.clear();
    menu.main();
    mixer!.track('menu');
  }
  function start() {
    game?.dispose();
    hud.clear();
    game = new Game(stage!, options(false), settings, input, haptics, mixer, hud, 0);
    game.onOver = () => {
      live = false;
      input.enabled = false;
      input.release();
      hud.show(false);
      menu.end(game!.match.world, game!.me.team);
    };
    live = true;
    mixer!.track('start', false);
    resume();
  }
  function resume() {
    paused = false;
    menu.close();
    hud.show(true);
    input.enabled = true;
    input.clear();
    input.lock();
    mixer!.resume();
  }
  function pause() {
    if (!live || paused) return;
    paused = true;
    input.enabled = false;
    input.release();
    haptics.stop();
    mixer!.stopFoley();
    menu.pause();
  }
  function changed(k: keyof Settings) {
    if (k === 'master' || k === 'sfx' || k === 'music') mixer!.volumes();
    if (k === 'scale' || k === 'autoScale') {
      baseScale = stage!.scale = settings.scale;
      stage!.resize();
    }
    if (k === 'quality') stage!.setup(settings.quality);
  }

  stage.setup(stage.quality);
  toMenu();
  mixer.ambience(true);
  void haptics.hid.resume();
  input.onLock = (on) => {
    if (!on && input.device !== 'pad') pause();
  };
  input.onDevice = () => menu.deviceChanged();
  document.addEventListener('visibilitychange', () => document.hidden && pause());
  addEventListener('pointerdown', () => mixer!.resume());
  addEventListener('keydown', () => mixer!.resume());
  addEventListener('resize', () => stage!.resize());
  canvas.addEventListener('click', () => live && !paused && input.lock());

  // -------------------------------------------------------------- frame loop
  let last = performance.now();
  let slow = 0;
  let fast = 0;
  function frame(now: number) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); // the first frame's stamp can predate `last`
    last = now;
    input.poll();
    menu.update(dt);
    if (live && !paused && input.pressed('pause')) pause();
    if (!live && game && game.eyes < 0) fly(dt);
    if (game && !paused) game.frame(dt);
    haptics.update(); // after the step, so a shot reaches the motors in the frame it was fired
    if (paused || !live) input.endFrame();
    draw();
    if (settings.autoScale && live && !paused) adapt(dt);
  }
  function fly(dt: number) {
    tourT += dt;
    let v = VIEWS[tour];
    if (tourT > v[6]) {
      tourT = 0;
      tour = (tour + 1) % VIEWS.length;
      v = VIEWS[tour];
    }
    const yaw = (v[3] * Math.PI) / 180;
    const c = stage!.cam;
    const d = v[5] * tourT;
    c.position.set(v[0] + Math.cos(yaw) * d, v[1], v[2] - Math.sin(yaw) * d);
    c.rotation.set((v[4] * Math.PI) / 180, yaw, 0);
    c.fov = 46;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }
  function draw() {
    if (!stage?.post || !game) return;
    stage.post.render(game.exposure);
  }
  /** Drops render resolution in steps when frames run long and recovers slowly, so it never oscillates. */
  function adapt(dt: number) {
    if (dt > 1 / 54) {
      slow += dt;
      fast = 0;
    } else {
      slow = Math.max(0, slow - dt * 0.5);
      if (dt < 1 / 58) fast += dt;
    }
    if (slow > 1.2 && stage!.scale > 0.5) {
      stage!.scale = Math.max(0.5, stage!.scale - 0.1);
      stage!.resize();
      slow = 0;
    } else if (fast > 12 && stage!.scale < baseScale) {
      stage!.scale = Math.min(baseScale, stage!.scale + 0.05);
      stage!.resize();
      fast = 0;
    }
  }
  if (q.has('dev'))
    Object.assign(window, {
      slag: {
        stage,
        input,
        menu,
        mixer,
        haptics,
        settings,
        hud,
        start,
        toMenu,
        pause,
        resume,
        draw,
        frame,
        get game() {
          return game;
        },
      },
    });
  if (!q.has('manual')) r.setAnimationLoop(frame);
  document.title = q.has('dev') ? 'ready' : 'Slagline';
}

boot().catch((e) => {
  console.error(e);
  const ui = document.getElementById('ui')!;
  ui.innerHTML = '<div class="screen solid load"><div class="err"><h2>Could not start</h2><p></p></div></div>';
  ui.querySelector('p')!.textContent =
    `${(e as Error)?.message || e}. Slagline needs WebGPU or WebGL2 with hardware acceleration turned on. Update your browser and graphics driver, then reload.`;
  document.title = 'error';
});
