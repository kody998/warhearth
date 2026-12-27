import './style.css';
import { createRenderer, type Quality } from './gfx/renderer';
import { Stage, Game } from './game';
import { Hud } from './hud';
import { Menu } from './menu';
import { Input } from './input';
import { Haptics } from './haptics';
import { Mixer } from './audio';
import { buildsOf, gunOf, kitOf, limitOf, loadSettings, PALETTES, type Settings } from './settings';
import { Showroom } from './gfx/showroom';
import { sides } from './gfx/objects';
import { Color } from 'three/webgpu';
import { buildMap } from '../sim/map';
import { Match } from '../sim/match';
import { modeOf } from '../sim/modes';
import { BASE } from './gfx/assets';
import type { MatchOptions } from '../sim/types';

const q = new URLSearchParams(location.search);
const canvas = document.getElementById('view') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud')!;
const uiRoot = document.getElementById('ui')!;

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
    handover: () => (live && game ? game.handover() : ''),
    armed: () => !!game?.armed,
  });
  const progress = menu.load();
  hudRoot.classList.add('hide');

  const { r, api } = await createRenderer(canvas, q.has('gl'));
  menu.api = api;
  let map = buildMap(settings.map);
  const hud = new Hud(hudRoot);
  hud.setMap(map, settings.hard);
  palette();
  stage = new Stage(r, (q.get('q') as Quality) || settings.quality);
  stage.assets.onProgress = (done, total, name) => progress(Math.min(0.9, (done / Math.max(total, 60)) * 0.9), name);
  mixer = new Mixer(settings);
  const sound = mixer.load(BASE).catch((e) => console.warn('Sound failed to load', e));
  await Promise.all([stage.load(map), Match.load(map.id)]);
  progress(0.93, 'Sound');
  await sound;
  progress(0.96, 'Shaders');
  stage.scale = baseScale;
  await r.compileAsync(stage.scene, stage.cam);
  stage.vm.finishOf = (w) => gunOf(settings, w).finish;
  const bench = (menu.armoury.room = new Showroom(r, stage.vm)),
    first = kitOf(settings)[0];
  await bench.warm(first, gunOf(settings, first).parts, gunOf(settings, first).finish);

  const options = (demo: boolean): MatchOptions => ({
    seed: (Math.random() * 1e9) | 0,
    map: map.id,
    mode: demo ? 'tdm' : settings.mode,
    difficulty: demo ? 3 : settings.difficulty,
    mates: demo ? 3 : settings.mates,
    hard: !demo && settings.hard,
    scoreLimit: demo ? 9999 : limitOf(settings, settings.mode),
    timeLimit: demo ? 3600 : modeOf(settings.mode).time,
    playerLoadout: kitOf(settings),
    playerBuilds: buildsOf(settings),
    playerTeam: settings.team,
    teamSize: demo ? 6 : settings.size,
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
  let busy = false;
  /** Only the ground, its light and its nav mesh change between maps, so this takes a moment rather than a full load. */
  async function travel() {
    if (map.id === settings.map) return;
    const bar = menu.load(),
      next = buildMap(settings.map);
    game?.dispose();
    game = null;
    bar(0.2, next.name);
    await Promise.all([Match.load(next.id), stage!.change(next)]);
    bar(0.85, 'Shaders');
    map = next;
    stage!.setup(stage!.quality);
    await r.compileAsync(stage!.scene, stage!.cam);
    tour = tourT = 0;
  }
  async function start() {
    if (busy) return;
    busy = true;
    try {
      await travel();
    } catch (e) {
      console.error(e);
      menu.error('Could not load the map', String((e as Error)?.message || e));
      return;
    } finally {
      busy = false;
    }
    game?.dispose();
    hud.clear();
    hud.setMap(map, settings.hard);
    game = new Game(stage!, options(false), settings, input, haptics, mixer, hud, 0);
    game.onOver = () => {
      live = false;
      input.enabled = false;
      input.release();
      hud.show(false);
      menu.end(game!.match.world, game!.me);
    };
    live = true;
    mixer!.track('start', false);
    resume();
  }
  function resume() {
    if (paused) game?.outfit();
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
  /** Out of the fight and onto the bench, straight from the kit key. */
  function rearm() {
    if (!live || paused || !game || game.armed || game.match.world.phase === 'over') return;
    pause();
    menu.armoury.from = 'match';
    menu.armoury.kits();
  }
  /** Your colour and theirs, everywhere they appear. */
  function palette() {
    const p = PALETTES[settings.palette];
    document.documentElement.style.setProperty('--ally', p.ally);
    document.documentElement.style.setProperty('--foe', p.foe);
    hud.colors = { ally: p.ally, foe: p.foe };
    sides(new Color(p.ally), new Color(p.foe));
    game?.tint();
  }
  function changed(k: keyof Settings) {
    if (k === 'palette') palette();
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
    else if (live && !paused && input.pressed('kit')) rearm();
    const benched = menu.armoury.on;
    hudRoot.classList.toggle('away', benched);
    if (benched) menu.armoury.update(dt);
    if (!live && game && game.eyes < 0) fly(dt);
    if (game && !paused && !benched) game.frame(dt);
    haptics.update(); // after the step, so a shot reaches the motors in the frame it was fired
    if (paused || !live) input.endFrame();
    draw();
    if (settings.autoScale && live && !paused) adapt(dt);
  }
  function fly(dt: number) {
    tourT += dt;
    const views = map.views;
    let v = views[tour % views.length];
    if (tourT > v[6]) {
      tourT = 0;
      tour = (tour + 1) % views.length;
      v = views[tour];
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
    if (menu.armoury.on) return bench.render();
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
