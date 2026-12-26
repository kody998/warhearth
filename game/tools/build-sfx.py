"""Cuts and mixes the game's sound effects into public/assets/audio/sfx.{json,bin}.

Every sound here starts as a recording. Nothing is synthesised: no oscillators, no generated noise, no
distortion. The only tools are cutting, lining microphones up, broad equalising, and a compressor.
"""
import sys, os, json, tempfile
import numpy as np
sys.path.insert(0, 'tools')
from snd import SR, load, eq, norm, fade, cut, pitch, at, opus
from concurrent.futures import ThreadPoolExecutor

O, G, H = 'assets-src/oga/', 'assets-src/ffsl/', 'assets-src/airchive/'
APP, BRK, WM = O + 'x_apparel/', O + 'x_sfx_breaking_and_falling/**/bfh1_', O + 'x_100-CC0-wood-metal-SFX/**/'
out = {}
put = lambda k, x, kb=80: out.__setitem__(k, (x, kb))
mono = lambda x: x.mean(1) if x.ndim == 2 else x
db = lambda v: 10 ** (v / 20)


def start(x, t, before=.002, after=.004):
    """Exact first sample of a transient close to t."""
    i = max(0, int((t - before) * SR))
    s = np.abs(mono(x[i:i + int((before + after) * SR)]))
    return i + int(np.argmax(s > s.max() * .2))


def squeeze(x, thr, ratio, release=.05, ahead=.0008, hold=.003):
    """Look-ahead compressor: turns the shock front down so the body and the tail of the same recording come up."""
    e = np.abs(x) if x.ndim == 1 else np.abs(x).max(1)
    k = max(1, int(ahead * SR))
    # peak hold over the look-ahead window and a moment after, then an exponential release, 16 samples at a time
    n = len(e) // 16 + 1
    b = np.pad(e, (0, n * 16 - len(e))).reshape(n, 16).max(1)
    w = k // 16 + 1
    b = np.max(np.stack([np.concatenate([b[j:], np.zeros(j)]) for j in range(w + 1)]), 0)
    b = np.max(np.stack([np.concatenate([np.zeros(j), b[:n - j]]) for j in range(int(hold * SR) // 16 + 1)]), 0)
    r = np.exp(-16 / (release * SR))
    for i in range(1, n):
        b[i] = max(b[i], b[i - 1] * r)
    g = np.minimum(1, (np.maximum(b, 1e-9) / db(thr)) ** (1 / ratio - 1))
    g = np.interp(np.arange(len(e)), np.arange(n) * 16 + 8, g)
    return x * (g if x.ndim == 1 else g[:, None])


def level(x, target=-17, pk=.92):
    """Sets how loud something is (its loudest 50 ms, bass discounted) rather than how tall its spike is."""
    y = eq(np.pad(mono(x), (0, SR // 10)), [(40, -20), (150, -6), (400, 0), (2000, 2), (12000, 1)])
    e = max(np.sqrt((y[i:i + 2400] ** 2).mean()) for i in range(0, len(y) - 2400, 600))
    x = x * db(target) / e
    over = np.abs(x).max() / pk
    return norm(squeeze(x / over, -20 * np.log10(over) - .5, 20, .004, .0005, .0006), pk) if over > 1.02 else x


def ramp(n, a, b):
    """0 before a seconds, 1 after b, equal power in between."""
    return np.sin(np.clip((np.arange(n) / SR - a) / (b - a), 0, 1) * np.pi / 2)


# ------------------------------------------------------------------ gunshots
# Each weapon is one real firearm, heard by a microphone beside the shooter and by one down range. Down-range
# microphones hear a rifle bullet's crack first, so those times are the muzzle blast that follows it.
# 'weight' is the low end of a heavier real gun's near microphone, laid under the same shot.
GUN = {
    'rifle': dict(near=[('AR-15/D_32P', .7038), ('AR-15/D_32P', 5.654)], mid=[('AR-15/D_24P', .5822), ('AR-15/D_24P', 3.9371)],
                  weight=[('Tikka/W_29P', .5815), ('Tikka/W_29P', 5.66)], low=[(28, -30), (50, 0), (180, 0), (450, -7), (1500, -20), (6000, -40)], heavy=1.0, body=.7,
                  eq=[(28, -24), (50, 1), (90, 6), (180, 5), (400, -2), (800, -2), (1800, 1), (3500, 4), (8000, 4), (16000, 0)], squeeze=(-22, 2.6, .012), land=-15, peak=-9, len=2.0),
    'sniper': dict(near=[('Mosin Nagant/M_21P', t) for t in (1.0338, 5.0225, 9.163, 14.143)], mid=[('Mosin Nagant/M_26P', t) for t in (1.1517, 6.119, 10.7568)],
                   weight=[('Tikka/W_29P', .5815), ('Tikka/W_29P', 5.66)], low=[(26, -30), (42, 0), (400, 0), (1200, -5), (4000, -12), (12000, -24)], heavy=2.0, body=.9,
                   eq=[(24, -24), (40, 2), (80, 5), (160, 4), (400, -1), (800, -2), (1800, 1), (3500, 4), (8000, 3), (16000, 0)], squeeze=(-30, 3.6, .03), land=-16, peak=-15, len=3.0),
    'pistol': dict(near=[('Walther PPQ/X_39P', t) for t in (1.4068, 6.443, 10.663)], mid=[('1911/A_34P', 1.5424), ('1911/A_34P', 6.6624)],
                   weight=[('1911/A_42P', .9415), ('1911/A_42P', 5.0)], low=[(35, -30), (65, 0), (500, 0), (1500, -6), (6000, -14)], heavy=.9, body=.3,
                   eq=[(35, -24), (65, 2), (120, 6), (240, 4), (450, -1), (800, -1), (1800, 1), (3500, 3), (8000, 3), (16000, 0)], squeeze=(-22, 2.6, .010), land=-17, peak=-8, len=1.5),
}
SPLIT = .05
LAND = [(30, -12), (80, 3), (220, 1), (380, -5), (750, -5), (1500, 0), (3500, 3), (8000, 3), (16000, 0)]  # take the boxiness out of the echo
raw = {}


def take(f, t, d):
    x = raw.setdefault(f, load(G + f + '.wav'))
    i = start(x, t) - int(.0004 * SR)
    y = x[i:i + int(d * SR)].copy()
    y = np.pad(y, ((0, int(d * SR) - len(y)), (0, 0)))
    y[:16] *= np.linspace(0, 1, 16)[:, None]
    return y / np.abs(y[:int(.03 * SR)]).max()


for w, g in GUN.items():
    N, M, W = ([take(*n, g['len']) for n in g[k]] for k in ('near', 'mid', 'weight'))
    W = [fade(eq(x, g['low'])[:int(.2 * SR)], .0004, .13) for x in W]
    shots = []
    for i in range(4):
        x = N[i % len(N)] + M[(i // len(N) + i) % len(M)] * g['body']
        at(x, W[(i // 2) % len(W)], 0, g['heavy'])
        x = eq(x, g['eq'])
        x = x / np.abs(x).max()
        x = norm(squeeze(x, *g['squeeze']), 1)
        shots.append(norm(squeeze(x, g['peak'], 20, .004, .0005, .0006)))
    n = len(shots[0])
    rise = ramp(n, SPLIT, .13)[:, None]
    fall = np.sqrt(1 - rise ** 2)
    for i, x in enumerate(shots):  # the shot itself, up to where its echoes begin
        put(f'{w}_close{i}', fade((x * fall)[:int(.14 * SR)], .0002, .01), 160)
    for i in range(2):  # and the same shot's own echoes, so the two together are one continuous recording
        put(f'{w}_tail{i}', fade(eq(shots[i] * rise, LAND)[int(SPLIT * SR):] * db(g['land']), .001, .5), 112)
    for i in range(2):  # someone else's gun: down-range microphone alone
        m = eq(mono(M[i]), [(30, -24), (60, 0), (120, 4), (260, 2), (400, -2), (800, -2), (1800, 1), (3500, 3), (8000, 2), (16000, -2)])
        late = ramp(len(m), .035, .06)
        early = 1 - late
        m = m / np.abs(m).max()
        ring = np.sqrt((m[int(.06 * SR):int(.16 * SR)] ** 2).mean())
        shot = norm(squeeze(norm(squeeze(m * early, -20, 2.4, .015), 1), -7, 20, .004, .0005, .0006))
        put(f'{w}_mid{i}', fade(norm(shot + squeeze(m * late / ring * db(-20), -14, 3, .03))[:int(1.1 * SR)], .0002, .5), 96)
        # further off, the blast has spread out and lost its top while the land still answers it
        f = eq(shot + squeeze(m * late / ring * db(-15), -10, 3, .05), [(30, -12), (70, 4), (200, 3), (400, -1), (800, -1), (1800, -3), (4000, -10), (9000, -28)])
        put(f'{w}_far{i}', fade(norm(f, .9), .002, .8), 72)

# Bullets going past: the crack alone, as the down-range microphones caught it before the blast arrived.
CR = [('AR-15/D_24P', .5488, .030), ('AR-15/D_24P', 3.9101, .024), ('Tikka/W_24P', .7546, .019), ('Tikka/W_24P', 5.377, .021), ('1917/B_16P', .6068, .022), ('1917/B_16P', 5.9721, .025)]
cracks = []
for i, (f, t, d) in enumerate(CR):
    x = raw.setdefault(f, load(G + f + '.wav'))
    k = start(x, t) - int(.0004 * SR)
    c = eq(mono(x[k:k + int(d * SR)]), [(60, -24), (250, -5), (900, 0), (6000, 1), (16000, 0)])
    cracks.append(fade(norm(c), .0002, .006))
    put(f'crack{i}', cracks[-1], 112)
# Slow pistol rounds have no crack; what is left is air moving.
for i, f in enumerate(('swish-7', 'swish-9', 'swish-3')):
    x = eq(pitch(load(O + f'x_swishes/**/{f}.wav', True), 1.25), [(200, -24), (900, -4), (3000, 0), (12000, -4)])
    put(f'whizz{i}', fade(norm(x[:int(.22 * SR)], .8), .004, .08), 56)

# ------------------------------------------------------------------ hands on the gun
CLEAN = [(60, -30), (130, -4), (300, 0), (16000, 0)]
SOFT = [(40, -20), (90, 0), (900, 0), (4000, -6), (12000, -12)]


def clip(f, t, d, g=1, q=CLEAN, p=1, tail=.05):
    x = load(f, True)
    x = eq(x - x.mean(), q)
    x = cut(x, t, d, .0015, min(tail, d * .5))
    return norm(pitch(x, p) if p != 1 else x, g)


def hit(f, t, d, g=1, q=CLEAN, p=1, tail=.05):
    """Same, starting exactly on the knock nearest to t."""
    return clip(f, start(load(f), t, .012, .012) / SR - .0015, d, g, q, p, tail)


def lay(d, *parts, pk=.85):
    b = np.zeros(int(d * SR))
    for x, t in parts:
        at(b, x, t)
    return fade(level(b, -17 + 20 * np.log10(pk / .85)), .0006, .05)


cloth = [clip(O + f'x_footsteps/**/step_cloth{i}.ogg', 0, .4, .3) for i in (1, 2, 3, 4)]
sling = [clip(APP + f'sheath-squeeze-0{i}.wav', .15, .4, .3, tail=.2) for i in (1, 3, 5, 7)]
seat = hit(APP + 'seax-sheathe-01.wav', .208, .09, .55, SOFT)  # the low knock of something heavy going home
AR, RL, EC, SG, SN = O + 'assaultriflereload1_0.wav', O + 'reload.wav', O + 'equipmentclicks.wav', O + 'shotguncock_0.wav', O + 'x_gun_reload_-_starninjas/**/gun_reload.1.ogg'
put('rifle_out', lay(.45, (clip(AR, .19, .3, .8), 0), (sling[0], .04)))
put('rifle_in', lay(.5, (clip(O + 'gunreload1.wav', .11, .24, .8), 0), (seat, .093), (cloth[1], .02)))
put('rifle_bolt', lay(.5, (clip(AR, 1.03, .5, .9), 0), (seat * .6, .245)))
put('rifle_tap', lay(.3, (hit(RL, 1.184, .13, .6), 0), (seat, .002)))
put('sniper_lift', lay(.25, (hit(O + 'x_metal_interactions/metal_interactions/metal_button_press1.wav', .005, .2, .8), 0)))
put('sniper_back', lay(.35, (clip(SG, .045, .17, .9), 0), (sling[1], .02)))
put('sniper_fwd', lay(.4, (clip(SG, .215, .3, .9), 0), (seat * .5, .026)))
put('sniper_down', lay(.3, (clip(RL, .648, .2, .9), 0)))
for i, (t, p) in enumerate(((.12, 1), (.12, .97), (.12, 1.03))):
    put(f'round_in{i}', lay(.3, (clip(O + 'singlebullet1.wav', t, .2, .8, p=p), 0), (hit(O + 'clipload2.wav', .072, .08, .35, p=p), .05)))
put('pistol_out', lay(.35, (clip(EC, 1.135, .25, .8), 0), (cloth[2], .03)))
put('pistol_in', lay(.35, (hit(O + 'clipload2.wav', .072, .13, .9), 0), (seat * .6, .032)))
put('pistol_slide', lay(.45, (clip(SN, .265, .2, .8), 0), (clip(SN, .585, .3, .9), .12)))
put('dry', lay(.2, (hit(EC, 2.064, .1, .7), 0), pk=.7))
for i, (a, t) in enumerate(((0, 3.785), (2, 2.055), (3, 5.455))):
    put(f'swap{i}', lay(.5, (sling[a] * 1.5, 0), (cloth[a], .03), (clip(EC, t, .3, .35), .14)))
put('ads', lay(.3, (sling[2], 0), (cloth[3], .01), pk=.6))
# Brass: short, dry, high metal. The second knock is the bounce.
BK = [hit(APP + f'belt-buckle-0{i}.wav', t, d, 1, [(700, -30), (1800, 0), (16000, 0)], tail=d * .6) for i, t, d in ((1, .036, .16), (2, .02, .16), (4, .012, .068), (4, .084, .2), (5, .136, .2))]
for i, (a, b, c, t) in enumerate(((0, 1, 4, .11), (2, 4, 1, .13), (3, 0, 1, .095), (4, 3, 2, .12))):
    put(f'case{i}', lay(.45, (BK[a], 0), (BK[b] * .4, t), (BK[c] * .16, t * 1.6), pk=.7), 72)
for i, f in enumerate(('swish-5', 'swish-9', 'swish-6')):
    put(f'swing{i}', lay(.4, (norm(load(O + f'x_swishes/**/{f}.wav', True), .7), 0), (sling[i], .02)))

# ------------------------------------------------------------------ bullets landing
def hits(k, files, d, q, snap):
    """The material breaking, with a real shock front on top for the speed of it."""
    for i, f in enumerate(files):
        x = load(f, True)
        x = eq(x / np.abs(x).max(), q)
        s = int(np.argmax(np.abs(x) > np.abs(x).max() * .2))
        y = x[max(0, s - 24):s + int(d * SR)]
        b = np.zeros(int(d * SR))
        at(b, norm(y), 0, .9)
        at(b, cracks[i % len(cracks)][:int(.008 * SR)] * np.linspace(1, 0, int(.008 * SR)), 0, snap)
        put(f'hit_{k}{i}', fade(level(norm(b), -16), .0002, .12), 80)


hits('concrete', [BRK + f'rock_{n}.ogg' for n in ('breaking_01', 'breaking_02', 'hit_01', 'falling_02')], .6, [(50, -20), (110, 2), (300, 2), (16000, 0)], .5)
hits('metal', [BRK + f'metal_hit_0{i}.ogg' for i in (1, 2, 3, 5)], .6, [(80, -20), (200, 0), (16000, 0)], .45)
hits('wood', [BRK + 'wood_hit_01.ogg', BRK + 'wood_hit_02.ogg', WM + 'wood_hit_04.ogg'], .45, [(50, -20), (110, 2), (16000, 0)], .4)
hits('dirt', [BRK + 'rock_falling_04.ogg', BRK + 'rock_falling_06.ogg', BRK + 'rock_falling_09.ogg'], .5, [(40, -20), (90, 4), (400, 2), (2500, -4), (9000, -12)], .2)
MEAT = [clip(O + 'x_qubodupImpact/**/qubodupImpactMeat01.flac', .052, .24, .9, SOFT), clip(O + 'x_qubodupImpact/**/qubodupImpactMeat02.flac', 0, .25, .9, SOFT), clip(O + 'x_qubodupImpact/**/qubodupImpactMeat01.flac', .076, .2, .9, SOFT)]
boot = [hit(APP + f'boots-leather-step-0{i}.wav', t, .3, .9, [(35, -20), (70, 0), (16000, 0)], tail=.15) for i, t in ((1, .036), (2, .032), (3, .048), (4, .032))]
drop = [clip(APP + f'boots-leather-jump-0{i}.wav', t, .45, .9, [(35, -20), (70, 0), (16000, 0)], tail=.2) for i, t in ((1, .024), (2, .165), (3, .02))]
for i, m in enumerate(MEAT):
    put(f'hit_flesh{i}', lay(.35, (m, 0), (boot[i] * .5, 0), (sling[i] * .5, .03), pk=.9))

# A round striking a person: the slap on cloth and webbing first, then the weight of the body taking it.
SLAP = [(120, -24), (400, -2), (1500, 2), (6000, 0), (14000, -8)]
DEEP = [(38, -18), (62, 4), (140, 5), (320, 0), (900, -8), (3000, -20)]
for i in range(4):
    m, d = MEAT[i % 3], drop[i % 3]
    b = lay(.42, (eq(pitch(m, .74), DEEP) * 1.5, .0015), (eq(d[int(np.argmax(np.abs(d) > .3)):], DEEP) * .9, .003), (eq(m, SLAP) * .8, 0),
            (pitch(m, 1.0 + .05 * i) * .8, .001), (cracks[i][:int(.006 * SR)] * np.linspace(1, 0, int(.006 * SR)) * .5, 0), (sling[i] * .45, .035), pk=.95)
    put(f'hit_body{i}', fade(level(b, -13), .0002, .16), 96)

# ------------------------------------------------------------------ feet and bodies
def steps(k, files, q, tex, heel):
    for i, f in enumerate(files):
        x = load(f, True)
        x = eq(x / np.abs(x).max(), q)
        s = max(0, int(np.argmax(np.abs(x) > np.abs(x).max() * .2)) - 96)
        p = boot[i % 4]
        j = max(0, int(np.argmax(np.abs(p) > .3)) - 96)
        put(f'step_{k}{i}', lay(.36, (norm(cut(x, s / SR, .34, .001, .12), tex), 0), (p[j:] * heel, 0), (sling[i % 4] * (.35 if i % 2 else .12), .03), pk=.8), 72)


NAT = [(35, -20), (80, 0), (16000, 0)]
steps('concrete', [O + f'x_Fantozzi-footsteps/**/Fantozzi-Stone{a}.flac' for a in ('L1', 'R1', 'L2', 'R2', 'L3', 'R3')], NAT, .6, .7)
steps('metal', [O + f'x_metal_steps_48k24b/**/metal_steps_{i:02d}.wav' for i in (2, 5, 8, 12, 17, 22)], NAT, .75, .5)
steps('dirt', [O + f'x_corsica_s-walking_in_snow/**/*gravel_{i:02d}.flac' for i in (1, 3, 5, 8, 11, 14)], NAT, .75, .45)
steps('wood', [WM + f'wood_hit_0{i}.ogg' for i in (2, 3, 5, 6, 7, 8)], [(50, -10), (120, 2), (900, -3), (4000, -9)], .55, .8)
grit = [load(O + f'x_corsica_s-walking_in_snow/**/*gravel_{i:02d}.flac', True) for i in (1, 3, 5, 8, 11, 14)]
b = np.zeros(int(.9 * SR))
for j in range(9):
    at(b, norm(cut(grit[j % 6], .05, .28, .04, .14)), j * .07, .55 * (1 - j * .07))
put('slide', lay(.9, (b, 0), (drop[0] * .8, 0), (sling[1] * 1.4, .05), (sling[2] * 1.4, .3), pk=.8))
put('land0', lay(.5, (drop[0], 0), (sling[0], .03), (BK[1] * .06, .06)))
put('land1', lay(.5, (drop[1], 0), (sling[3], .03), (BK[4] * .06, .08)))
put('jump', lay(.4, (sling[1] * 1.6, 0), (boot[1] * .5, .02), (cloth[0], 0), pk=.7))
put('mantle', lay(.7, (sling[2] * 1.6, 0), (boot[0] * .7, .05), (cloth[1] * 1.4, .2), (sling[3], .25), (boot[2] * .5, .42)))

# ------------------------------------------------------------------ voices
VOICE = [(70, -24), (130, 0), (9000, 0), (14000, -4)]
for i, n in enumerate((1, 5, 9, 10, 12, 15)):
    x = load(O + f'x_slightscreams/**/slightscream-{n:02d}.flac', True)
    put(f'hurt{i}', fade(norm(eq(x[max(0, int(np.argmax(np.abs(x) > .18) - .012 * SR)):], VOICE), .8), .005, .08), 72)
D = load(O + 'death*grunts.wav', True)
for i, (t, d) in enumerate(((15.85, 1.0), (20.5, 1.1), (36.02, .75), (36.78, .9), (8.34, .9))):
    put(f'death{i}', fade(norm(eq(cut(D, t, d, .005, .2), VOICE), .85), .004, .2), 72)
for i, t in enumerate((.1, 1.27, 2.42)):  # badly hurt: your own breath
    put(f'breath{i}', fade(norm(clip(O + 'breathing_tired.wav', t, .62, 1, [(120, -50), (320, -8), (700, 0), (7000, -3), (14000, -12)]), .8), .12, .25), 64)

# ------------------------------------------------------------------ hits, points and menus: things you could pick up
THUD = fade(MEAT[1][:int(.1 * SR)], .0005, .075)  # one dull knock
put('hitmark', lay(.14, (THUD, 0), (hit(O + 'x_clicks/click.7.ogg', .056, .06, .35, SOFT), 0), pk=.8))
put('hithead', lay(.3, (clip(BRK + 'metal_hit_01.ogg', .002, .14, .75, [(150, -20), (400, 0), (5000, 0), (12000, -8)], tail=.09), 0), (THUD * .8, .002), pk=.85))
put('killmark', lay(.5, (drop[2], 0), (clip(O + 'x_circuit/on.wav', .488, .2, .4, [(200, -20), (450, 0), (5000, -3), (12000, -12)], tail=.12), .012), (sling[0] * .8, .05), pk=.9))
sw = lambda f, t, g=1, q=SOFT: hit(f, t, .16, g, q, tail=.09)
put('ui_move', lay(.12, (sw(O + 'x_clicks/click.1.ogg', .016), 0), pk=.4))
put('ui_ok', lay(.2, (sw(O + 'x_lightswitch/light_switch_turn_on.mp3', .088), 0), pk=.75))
put('ui_back', lay(.2, (sw(O + 'x_lightswitch/light_switch_turn_off.mp3', .088), 0), pk=.6))
put('lowbeep', lay(.2, (sw(O + 'x_clicks/click.3.ogg', .06), 0), pk=.7))

# ------------------------------------------------------------------ the charge, and things carried
# Blast: a heavy rifle's muzzle blast slowed until it is as big as a demolition charge, a real distant explosion for the
# roll that follows it, and broken masonry coming down.
far = eq(load(O + '*Distant*Explosion.wav', True), [(26, 0), (60, 4), (160, 3), (500, 0), (2000, 2), (8000, 0)])
bang = mono(take('Tikka/W_29P', .5815, .9))
rain = [load(f, True) for f in (BRK + 'rock_falling_01.ogg', BRK + 'rock_falling_03.ogg', BRK + 'rock_falling_05.ogg', BRK + 'metal_falling_02.ogg')]
b = np.zeros(int(4.2 * SR))
at(b, norm(squeeze(norm(eq(pitch(bang, .42), [(24, -18), (40, 5), (90, 5), (300, 0), (1500, 0), (6000, 2)]), 1), -26, 3.5, .08)), 0, 1)
at(b, norm(squeeze(norm(pitch(bang, .8), 1), -24, 3, .03)), 0, .7)
at(b, norm(far)[:int(3.6 * SR)], .03, .8)
for x, t, v in zip(rain, (.32, .62, 1.05, .8), (.34, .28, .2, .14)):
    at(b, norm(x)[:int(1.6 * SR)], t, v)
put('blast', fade(level(eq(b, [(12, -60), (26, -24), (42, 0), (16000, 0)]), -9, .98), .0002, 1.2), 144)
put('tick', lay(.12, (hit(O + 'x_clicks/click.1.ogg', .016, .05, .9, [(300, -20), (900, 0), (16000, 0)]), 0), (hit(EC, 2.064, .05, .4), .001), pk=.8))
put('arm0', lay(.6, (seat, 0), (clip(BRK + 'metal_hit_05.ogg', .002, .2, .35, tail=.12), .002), (sling[0] * 1.5, .03), (cloth[1], .1)))
put('arm1', lay(.5, (BK[1] * .5, 0), (sling[2], .02), (hit(O + 'x_metal_interactions/metal_interactions/metal_button_press1.wav', .005, .2, .6), .14)))
put('arm2', lay(.4, (sw(O + 'x_lightswitch/light_switch_turn_on.mp3', .088), 0), (hit(EC, 2.064, .1, .5), .16)))
put('snip', lay(.3, (hit(RL, 1.184, .1, .8), 0), (hit(O + 'x_clicks/click.3.ogg', .06, .06, .6, [(300, -20), (900, 0), (16000, 0)]), .03)))
put('lift', lay(.5, (clip(BRK + 'metal_hit_02.ogg', .002, .3, .4, [(90, -20), (220, 0), (3000, -2), (12000, -10)], tail=.2), 0), (sling[3] * 1.6, .01), (seat * .5, .02)))

# ------------------------------------------------------------------ spaces
# Yard: what open ground really gave back to a gunshot, with the gunshot's own colour divided out.
x = load(G + '1911/A_34P.wav')
k = start(x, 1.5424)
n = 1 << 17
pad = lambda y: np.pad(y, ((0, n - len(y)), (0, 0)))
blow, land = x[k:k + int(.03 * SR)], x[k + int(.055 * SR):k + int(1.5 * SR)]
f = np.fft.rfftfreq(n, 1 / SR)
mag = np.abs(np.fft.rfft(pad(blow), axis=0)).mean(1)
q = np.geomspace(60, 16000, 60)
sm = np.interp(np.log(np.maximum(f, 20)), np.log(q), [np.sqrt((mag[(f > a / 1.2) & (f < a * 1.2)] ** 2).mean()) for a in q])
shape = 1 / np.maximum(sm, sm.max() * .03)
yard = np.fft.irfft(np.fft.rfft(pad(land), axis=0) * shape[:, None], n, axis=0)[:len(land)]
yard = eq(yard, [(60, -30), (180, -3), (400, -4), (800, -3), (1600, 0), (5000, -2), (9000, -14), (16000, -40)])
put('ir_yard', fade(np.concatenate([np.zeros((int(.035 * SR), 2)), norm(yard, .8)]), .0005, .5), 128)
# Steelworks and side rooms: a measured stone hall and a measured 21 m tunnel, less the direct sound.
for k, f, d in (('ir_hall', 'DK_IR_SWP_05_xy', 2.2), ('ir_room', 'TN_IR_BAL_02_xy', .8)):
    x = eq(load(H + f + '.wav')[int(.005 * SR):int(d * SR)], [(50, -24), (140, -3), (300, -4), (700, -4), (1500, 0), (16000, 2)])
    put(k, fade(norm(x, .8), .002, .4), 160)


def loop(x, d, f=3):
    n, k = int(d * SR), int(f * SR)
    a = x[:n + k].copy()
    w = np.sqrt(np.linspace(0, 1, k))[:, None]
    a[:k] = a[:k] * w + a[n:n + k] * np.sqrt(1 - w ** 2)
    return a[:n]


P = load(O + 'park_ambience_wind.wav')
put('amb_wind', norm(eq(loop(P[SR * 4:], 34), [(50, 0), (300, 3), (1500, -3), (5000, -16), (12000, -30)]), .5) + norm(eq(loop(P[SR * 40:], 34), [(50, 0), (300, 0), (2000, -10), (8000, -30)]), .3), 64)
put('amb_hall', norm(eq(loop(load(O + 'Factory.ogg')[SR * 22:], 44), [(50, 2), (200, 2), (1500, -4), (6000, -14)]), .6), 64)
put('boom', fade(norm(eq(load(O + '*Distant*Explosion.wav', True)[:int(4.6 * SR)], [(30, 3), (120, 2), (500, -8), (3000, -30)]), .9), .002, 1.2), 56)

os.makedirs('public/assets/audio', exist_ok=True)
tmp = tempfile.mkdtemp()


def enc(kv):
    k, (x, kb) = kv
    p = f'{tmp}/{k}.ogg'
    opus(x, p, kb)
    return k, open(p, 'rb').read(), len(x) / SR


idx, blob = {}, b''
with ThreadPoolExecutor(4) as ex:
    for k, b, d in ex.map(enc, out.items()):
        idx[k] = [len(blob), len(b), round(d, 3)]
        blob += b
open('public/assets/audio/sfx.bin', 'wb').write(blob)
json.dump(idx, open('public/assets/audio/sfx.json', 'w'), separators=(',', ':'))
print(len(idx), 'sounds', len(blob) // 1024, 'KB')
if len(sys.argv) > 1:  # keep the uncompressed cuts for checking
    np.savez(sys.argv[1], **{k: v[0] for k, v in out.items()})
