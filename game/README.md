# Slagline

A first-person military shooter that runs in a desktop browser. Two sides fight over four small original maps in eleven modes. Bots fill every other slot, so you can play alone.

## Play

Install [Node.js](https://nodejs.org), then paste this one line in a terminal on Mac or Windows. It downloads the game, opens it, and leaves a **Play Slagline** file on the desktop for next time.

```sh
node -e "fetch('https://raw.githubusercontent.com/kody998/warhearth/claude/elegant-ride-y5og0v/game/play.mjs').then(r=>r.text()).then(t=>import('data:text/javascript,'+encodeURIComponent(t)))"
```

To work on it instead:

```sh
cd game
npm install
npm run dev      # then open the address it prints
```

Use a desktop version of Chrome or Edge. WebGPU is used where it works and WebGL2 everywhere else. `npm run build` writes a static site to `dist/`; `npm run preview` serves it.

| | Keyboard and mouse | DualSense |
|---|---|---|
| Move, look | WASD, mouse | Left stick, right stick |
| Fire, aim | Left click, right click | R2, L2 |
| Sprint, slide | Left Shift, then C | L3, then ○ |
| Jump, climb | Space | ✕ |
| Reload | R | □ |
| Switch weapon | Q, wheel, 1, 2 | △ |
| Strike | V | R3 or R1 |
| Plant, defuse (hold) | F | □ |
| Hold breath (scoped) | Left Shift | L3 or L1 |
| Scoreboard | Tab | Touchpad |

Everything can be rebound in Settings.

### Controller

Plug in or pair a DualSense and press any button. Vibration works in Chrome and Edge without setup. For adaptive triggers, open Settings, Controller, and choose **Connect DualSense**; the browser asks once for permission.

## Maps

- **Corrow Close**: a cul-de-sac cleared in a hurry. Five buildings round a turning circle with a brick well house on the green.
- **Tuppenny Pier**: a painted funfair out over the sea. A carousel in the middle, slides you can run up or down, a dodgem rink, and a roof terrace on each side.
- **Tallow Lock**: a drained canal lock, with quays above and the chamber below.
- **Brennick Yard**: a dead steelworks, the largest of the four.

## Modes

| | |
|---|---|
| Team Deathmatch | First side to the kill limit |
| Search and Destroy | One life a round. Plant the charge at A or B, or stop it; sides swap |
| Free-for-All | Everyone for themselves |
| Strongpoints | Hold three points |
| Moving Ground | One zone that moves |
| Salvage | Pick up what the dead drop to score the kill |
| Fuel Run | Carry the other side's can home |
| No Returns | One life a round, no objective |
| Arms Ladder | A new weapon with every kill |
| One Round | One bullet; a kill earns the next |
| Long Watch | Sniper rifles only |

Enemy and team-mate skill are set separately on the deploy screen: Recruit, Regular, Veteran, Elite or Merciless. Match size, limits and hard rules are there too.

## Weapons

Nineteen: ten you carry in your hands, nine that ride on your hip or back. Pick one of each on the deploy screen. All handle differently, and heavier ones make you slower to start, stop and turn.

| Main weapon | |
|---|---|
| Harrow KR-6 | All-round carbine, 1.6x sight. Five body hits inside 35 m, 0.30 s |
| Drover 39 | Hits harder, climbs harder, goes through more wall |
| Whimbrel B3 | Suppressed three-round burst. Does not show you on the radar |
| Thrush 9 | Submachine gun. Fastest up close |
| Lapwing 50 | Fifty rounds, very light |
| Gannet 12 | Pump shotgun. One shell in a room |
| Culvert S4 | Semi-automatic shotgun |
| Breakwater 100 | Belt-fed machine gun. Chews through walls |
| Fenlark D10 | Semi-automatic marksman rifle |
| Longcoat 762 | Bolt-action sniper rifle. One hit to the chest or head |

| Second weapon | |
|---|---|
| Stave P-9 | Sidearm, quick to draw |
| Anvil 50 | Heavy pistol |
| Corbel 44 | Five-shot revolver |
| Sprat 32 | Machine pistol |
| Twin Rook | Sawn-off double barrel |
| Mallow 40 | Grenade launcher. Bursts on contact once it has flown 6 m |
| Hopper 6 | Six-shot grenade launcher. Its grenades bounce, then go off |
| Marrow 85 | Rocket launcher |
| Gantry 90 | Rocket launcher that bores through one breakable wall and bursts behind it |

### Walls and ricochets

- Bullets glance off hard surfaces at a shallow angle. Metal and concrete do it most. A bounced round can still kill, and the kill feed says so.
- Brick panels, plaster, timber and boards on every map can be shot through. Keep shooting and pieces fall out until there is a hole to see, shoot and climb through. Rockets and grenades open one at once.
- Walls are repaired at the start of each round and match. Bots see and shoot through the holes too.

## How it is put together

- `src/sim`: the whole game as plain TypeScript with no rendering. It advances in fixed 120 Hz steps, takes one command per player per step and is deterministic for a given seed, so a server can run the same code.
- `src/client`: input, picture, sound, haptics and menus. It only reads the simulation and reacts to its events.
- Picture: Three.js on its WebGPU renderer, with WebGL2 as the fallback. Physical materials (clearcoat, sheen, water film), HDRI reflections through `PMREMGenerator`, rotating soft PCF shadows, GTAO, temporal AA, bloom and an ACES filmic grade. Low drops the costly parts.
- `tools`: asset build (glTF with Meshopt and KTX2), the path-traced light bake, the sound and music builders.

```sh
npm test                 # simulation, bots, controller output, settings
npm run bake -- corrow 64   # re-bake one map's light after changing it, breakable walls aside (map, samples per texel; 5 to 13 minutes on 4 cores)
```

`tools/clip.cjs` records footage offline, one exact frame at a time, with its sound mixed separately. `tools/scout.ts` searches seeded matches for stretches worth recording, with any pair of guns.

`tools/patch-guns.py` paints out the maker's marks on the downloaded gun textures before `npm run assets:build` packs them.

`public/assets` holds everything the game needs. The raw downloads are not in the repository; `npm run assets:fetch` gets the ones that need no login.

## Credits

Sound effects are cut and mixed from real recordings by `tools/build-sfx.py`; nothing in them is synthesised. The music is original and generated by `tools/build-music.py`. `dev/reel.ts` plays every important sound once through the game's own mixer.

See [CREDITS.md](CREDITS.md) for the author, source and license of every third-party file.
