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
    # The rest of the rack. 'dark' takes the edge off what someone else hears, for a suppressed gun or a launcher.
    'ak': dict(near=[('AK-47/C_28P', t) for t in (.6110, 3.2570, 6.0200, 9.1560)], mid=[('AK-47/C_31P', .3565), ('AK-47/C_31P', 4.4193)],
               weight=[('Tikka/W_29P', .5815), ('Tikka/W_29P', 5.66)], low=[(28, -30), (46, 0), (200, 0), (450, -7), (1500, -20), (6000, -40)], heavy=1.15, body=.75,
               eq=[(28, -24), (46, 2), (85, 6), (180, 5), (400, 0), (800, -1), (1800, 2), (3500, 2), (8000, 1), (16000, -3)], squeeze=(-23, 2.8, .014), land=-15, peak=-10, len=2.0),
    'burst': dict(near=[('Savage 10 .300 Blackout/T_27P', .9502), ('Savage 10 .300 Blackout/T_27P', 4.9682)], mid=[('Savage 10 .300 Blackout/T_17P', .8612), ('Savage 10 .300 Blackout/T_17P', 4.2542)],
                  weight=[('1911/A_42P', .9415), ('1911/A_42P', 5.0)], low=[(40, -30), (80, 0), (300, 0), (900, -12), (4000, -30)], heavy=.6, body=.2, dark=True, mech=.3,
                  eq=[(40, -24), (80, 0), (160, 3), (350, 2), (800, 0), (1800, -3), (3500, -9), (8000, -16), (16000, -26)], squeeze=(-20, 2.4, .010), land=-25, peak=-7, len=1.4),
    'smg': dict(near=[('Carl Gustav M45/G_31P', t) for t in (.3102, 3.5012, 6.7272)], mid=[('Carl Gustav M45/G_20P', 5.2662), ('Carl Gustav M45/G_20P', 2.2592)],
                weight=[('1911/A_42P', .9415), ('1911/A_42P', 5.0)], low=[(35, -30), (60, 0), (400, 0), (1500, -8), (6000, -18)], heavy=.75, body=.45,
                eq=[(35, -24), (60, 1), (110, 5), (220, 4), (450, -1), (800, -1), (1800, 2), (3500, 3), (8000, 2), (16000, -1)], squeeze=(-22, 2.6, .010), land=-17, peak=-8, len=1.5),
    'pdw': dict(near=[('PPSh/P_30P', t) for t in (.9682, 4.3872, 8.2422, 11.4212)], mid=[('Carl Gustav M45/G_20P', 2.2592), ('Carl Gustav M45/G_20P', 5.2662)],
                weight=[('Walther PPQ/X_39P', 1.4068), ('Walther PPQ/X_39P', 6.443)], low=[(40, -30), (75, 0), (400, 0), (1500, -8), (6000, -18)], heavy=.7, body=.3,
                eq=[(40, -24), (75, 0), (130, 5), (260, 3), (500, -2), (900, 0), (2000, 3), (3500, 3), (8000, 1), (16000, -2)], squeeze=(-21, 2.5, .009), land=-18, peak=-8, len=1.4),
    'mpistol': dict(near=[('Bersa/F_47P', .3302), ('Bersa/F_47P', 4.4002)], mid=[('Bersa/F_41P', .4302), ('Bersa/F_41P', 4.8002)],
                    weight=[('Walther PPQ/X_39P', 1.4068), ('Walther PPQ/X_39P', 6.443)], low=[(40, -30), (75, 0), (400, 0), (1500, -8), (6000, -18)], heavy=.6, body=.4,
                    eq=[(40, -24), (70, 1), (130, 5), (260, 3), (500, 0), (900, 1), (1800, 2), (3500, 2), (8000, 1), (16000, -2)], squeeze=(-21, 2.6, .009), land=-18, peak=-8, len=1.4),
    'pump': dict(near=[('Mossberg/N_30P', 1.6962), ('Mossberg/N_30P', 4.9612)], mid=[('Mossberg/N_26P', 4.5742), ('Mossberg/N_26P', 7.9472)],
                 weight=[('Tikka/W_29P', .5815), ('Tikka/W_29P', 5.66)], low=[(26, -30), (40, 0), (300, 0), (900, -6), (3000, -14), (10000, -28)], heavy=1.8, body=.8,
                 eq=[(24, -24), (40, 3), (80, 6), (180, 4), (400, 0), (800, -1), (1800, 1), (3500, 1), (8000, -1), (16000, -5)], squeeze=(-28, 3.3, .026), land=-15, peak=-14, len=2.4),
    'auto12': dict(near=[('Nova/O_21P', .4312), ('Nova/O_21P', 3.4652)], mid=[('Nova/O_17P', .6932), ('Nova/O_17P', 3.7082)],
                   weight=[('Tikka/W_29P', .5815), ('Tikka/W_29P', 5.66)], low=[(28, -30), (44, 0), (260, 0), (800, -7), (3000, -16), (10000, -28)], heavy=1.4, body=.8,
                   eq=[(26, -24), (44, 2), (90, 6), (190, 4), (400, 0), (800, -1), (1800, 1), (3500, 2), (8000, 0), (16000, -4)], squeeze=(-25, 3, .02), land=-16, peak=-12, len=2.0),
    'sawn': dict(near=[('Model 12/K_22P', .8422), ('Model 12/K_22P', 7.4452)], mid=[('Model 12/K_17P', .9072), ('Model 12/K_17P', 7.0572)],
                 weight=[('Tikka/W_29P', .5815), ('Tikka/W_29P', 5.66)], low=[(26, -30), (40, 0), (360, 0), (1000, -5), (3000, -12), (10000, -24)], heavy=2.1, body=.7,
                 eq=[(24, -24), (40, 4), (80, 6), (180, 5), (400, 1), (800, 0), (1800, 0), (3500, 1), (8000, 0), (16000, -4)], squeeze=(-30, 3.6, .03), land=-15, peak=-15, len=2.4),
    'lmg': dict(near=[('1917/B_24P', 1.3082), ('1917/B_24P', 6.7312)], mid=[('1917/B_16P', .6312), ('1917/B_16P', 5.9992)],
                weight=[('Tikka/W_29P', .5815), ('Tikka/W_29P', 5.66)], low=[(28, -30), (44, 0), (220, 0), (500, -6), (1500, -18), (6000, -36)], heavy=1.0, body=.95,
                eq=[(28, -24), (44, 0), (85, 4), (180, 4), (400, 0), (800, 0), (1800, 2), (3500, 3), (8000, 2), (16000, -2)], squeeze=(-24, 2.8, .014), land=-15, peak=-11, len=2.0),
    'dmr': dict(near=[('SKS/U_14P', t) for t in (3.5772, 6.7552, 10.2102, 13.2912)], mid=[('SKS/U_19P', 2.6275), ('SKS/U_19P', 8.0295)],
                weight=[('Arisaka/E_25P', .5232), ('Arisaka/E_25P', 4.0302)], low=[(26, -30), (42, 0), (300, 0), (900, -6), (3000, -14), (10000, -28)], heavy=1.5, body=.85,
                eq=[(26, -24), (42, 1), (85, 5), (180, 4), (400, -1), (800, -1), (1800, 2), (3500, 4), (8000, 3), (16000, 0)], squeeze=(-26, 3.1, .02), land=-15, peak=-13, len=2.6),
    'magnum': dict(near=[('Marlin 336/I_22P', .7402), ('Marlin 336/I_22P', 7.0032)], mid=[('CD/H_16P', .6062), ('CD/H_16P', 4.1172)],
                   weight=[('1911/A_42P', .9415), ('1911/A_42P', 5.0)], low=[(30, -30), (55, 0), (500, 0), (1500, -5), (6000, -12)], heavy=1.1, body=.5,
                   eq=[(30, -24), (50, 2), (95, 6), (200, 4), (420, 0), (800, -1), (1800, 2), (3500, 3), (8000, 2), (16000, -2)], squeeze=(-25, 3, .016), land=-16, peak=-11, len=2.0),
    'revolver': dict(near=[('Smith & Wesson 642/V_27P', .8052), ('Smith & Wesson 642/V_27P', 6.2182)], mid=[('Smith & Wesson 642/V_22P', .6732), ('Smith & Wesson 642/V_22P', 5.5062)],
                     weight=[('CD/H_21P', .4642), ('CD/H_21P', 3.0752)], low=[(30, -30), (55, 0), (500, 0), (1500, -5), (6000, -12)], heavy=1.2, body=.4,
                     eq=[(30, -24), (55, 3), (110, 6), (220, 4), (450, 0), (800, 0), (1800, 2), (3500, 2), (8000, 1), (16000, -2)], squeeze=(-25, 3, .015), land=-16, peak=-11, len=1.9),
    # A 40 mm round leaves slowly, at low pressure: the bark of a shotgun with nearly all of its top gone.
    'glauncher': dict(near=[('Model 12/K_22P', .8422), ('Model 12/K_22P', 7.4452)], mid=[('Model 12/K_17P', .9072), ('Model 12/K_17P', 7.0572)],
                      weight=[('Nova/O_21P', .4312), ('Nova/O_21P', 3.4652)], low=[(30, -30), (55, 0), (260, 0), (700, -10), (3000, -26)], heavy=1.4, body=.3, dark=True, slow=.66, mech=.16,
                      eq=[(34, -24), (60, 3), (120, 7), (260, 5), (520, 2), (1000, -6), (2200, -14), (5000, -24), (12000, -36)], squeeze=(-20, 2.6, .012), land=-24, peak=-8, len=1.4),
    'drum': dict(near=[('Mossberg/N_30P', 1.6962), ('Mossberg/N_30P', 4.9612)], mid=[('Mossberg/N_26P', 4.5742), ('Mossberg/N_26P', 7.9472)],
                 weight=[('Nova/O_21P', .4312), ('Nova/O_21P', 3.4652)], low=[(30, -30), (55, 0), (260, 0), (700, -10), (3000, -26)], heavy=1.2, body=.3, dark=True, slow=.74, mech=.2,
                 eq=[(34, -24), (60, 2), (120, 6), (260, 5), (520, 3), (1000, -5), (2200, -13), (5000, -23), (12000, -36)], squeeze=(-20, 2.6, .012), land=-24, peak=-8, len=1.4),
    # Rocket tubes: a big bore open at both ends, then the motor's own roar (added below as 'jet').
    'rocket': dict(near=[('Tikka/W_29P', .5815), ('Tikka/W_29P', 5.66)], mid=[('Tikka/W_24P', .7754), ('Tikka/W_24P', 5.4004)],
                   weight=[('Model 12/K_22P', .8422), ('Model 12/K_22P', 7.4452)], low=[(26, -30), (40, 0), (300, 0), (900, -6), (4000, -18)], heavy=1.6, body=.6, slow=.7, jet=.55,
                   eq=[(24, -24), (40, 3), (80, 5), (180, 4), (400, 1), (800, 1), (1800, 0), (3500, -2), (8000, -5), (16000, -12)], squeeze=(-28, 3.4, .03), land=-14, peak=-14, len=2.4),
    'tube': dict(near=[('Mosin Nagant/M_21P', 1.0338), ('Mosin Nagant/M_21P', 5.0225)], mid=[('Mosin Nagant/M_26P', 1.1517), ('Mosin Nagant/M_26P', 6.119)],
                 weight=[('Model 12/K_22P', .8422), ('Model 12/K_22P', 7.4452)], low=[(26, -30), (40, 0), (300, 0), (900, -6), (4000, -18)], heavy=1.8, body=.6, slow=.62, jet=.4,
                 eq=[(24, -24), (38, 4), (76, 6), (180, 4), (400, 1), (800, 1), (1800, 0), (3500, -1), (8000, -4), (16000, -10)], squeeze=(-30, 3.6, .035), land=-13, peak=-15, len=2.6),
}
# A rocket motor at full thrust, from a microphone on a launch pad.
PAD = load('assets-src/nasa/pad.wav')[:, 0]
SPLIT = .05
LAND = [(30, -12), (80, 3), (220, 1), (380, -5), (750, -5), (1500, 0), (3500, 3), (8000, 3), (16000, 0)]  # take the boxiness out of the echo
raw = {}


def take(f, t, d, slow=1):
    x = raw.setdefault(f, load(G + f + '.wav'))
    i = start(x, t) - int(.0004 * SR)
    y = x[i:i + int(d * SR)].copy()
    if slow != 1:
        y = pitch(y, slow)[:int(d * SR)]
    y = np.pad(y, ((0, int(d * SR) - len(y)), (0, 0)))
    y[:16] *= np.linspace(0, 1, 16)[:, None]
    return y / np.abs(y[:int(.03 * SR)]).max()


for w, g in GUN.items():
    N, M, W = ([take(*n, g['len'], g.get('slow', 1)) for n in g[k]] for k in ('near', 'mid', 'weight'))
    W = [fade(eq(x, g['low'])[:int(.2 * SR)], .0004, .13) for x in W]
    shots = []
    for i in range(4):
        x = N[i % len(N)] + M[(i // len(N) + i) % len(M)] * g['body']
        at(x, W[(i // 2) % len(W)], 0, g['heavy'])
        x = eq(x, g['eq'])
        x = x / np.abs(x).max()
        if 'jet' in g:  # the motor lighting as the round clears the tube
            j = PAD[int((8 + i * .7) * SR):][:int(.9 * SR)]
            j = eq(j / np.abs(j).max(), [(60, -10), (200, 0), (2000, 2), (9000, 0)]) * ramp(len(j), .004, .05) * (1 - ramp(len(j), .1, .9))
            at(x, j, .012, g['jet'])
        if 'mech' in g:  # quiet enough to hear the action
            at(x, cut(load(O + 'equipmentclicks.wav', True), 2.05, .08, .001, .04), .012, g['mech'])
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
        m = eq(mono(M[i % len(M)]), [(30, -24), (60, 0), (120, 4), (260, 2), (400, -2), (800, -2), (1800, 1), (3500, 3), (8000, 2), (16000, -2)])
        if 'dark' in g:
            m = eq(m, [(60, 0), (300, 3), (900, 0), (2200, -9), (5000, -18), (12000, -30)])
        late = ramp(len(m), .035, .06)
        early = 1 - late
        m = m / np.abs(m).max()
        ring = np.sqrt((m[int(.06 * SR):int(.16 * SR)] ** 2).mean())
        shot = norm(squeeze(norm(squeeze(m * early, -20, 2.4, .015), 1), -7, 20, .004, .0005, .0006))
        put(f'{w}_mid{i}', fade(norm(shot + squeeze(m * late / ring * db(-20), -14, 3, .03))[:int(1.1 * SR)], .0002, .5), 96)
        # further off, the blast has spread out and lost its top while the land still answers it
        f = eq(shot + squeeze(m * late / ring * db(-15), -10, 3, .05), [(30, -12), (70, 4), (200, 3), (400, -1), (800, -1), (1800, -3), (4000, -10), (9000, -28)])
        put(f'{w}_far{i}', fade(norm(f, .9), .002, .8), 72)

# The motor in flight, looped, and stopping well short of the bottom end so it can be followed by ear.
def ring(x, d, f=.3):
    n, k = int(d * SR), int(f * SR)
    a = x[:n + k].copy()
    w = np.sqrt(np.linspace(0, 1, k))
    a[:k] = a[:k] * w + a[n:n + k] * np.sqrt(1 - w ** 2)
    return a[:n]


m = PAD[int(7.5 * SR):int(10.5 * SR)]
put('motor', norm(squeeze(norm(eq(ring(pitch(m, 1.35), 1.6), [(60, -30), (160, -6), (400, 0), (2500, 3), (9000, 0)])), -14, 2.5, .05), .8), 96)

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

# Rounds skipping off a wall. What sings is a bent bullet tumbling through the air; the nearest real thing with a free
# licence is a firework's casing whistling as it falls, so these are those whistles, slowed as they go, behind the snap.
FW = O + 'x_25-CC0-bang-sfx/'


def bend(x, a, b):
    """Plays x at a rate that slides from a to b: the pitch falling as the thing slows down and leaves."""
    n = int(len(x) / ((a + b) / 2))
    t = np.cumsum(np.linspace(a, b, n))
    return np.interp(np.minimum(t, len(x) - 1), np.arange(len(x)), x)


def track(x, lo, hi, w=420):
    """Follows the one whistling line between lo and hi hertz through a noisy recording and keeps only a narrow band round it."""
    n, h = 2048, 512
    x = np.pad(x, (n, n))
    win, f, y = np.sin(np.pi * (np.arange(n) + .5) / n), np.fft.rfftfreq(n, 1 / SR), np.zeros(len(x))
    band, last = (f > lo) & (f < hi), None
    for i in range(0, len(x) - n, h):
        X = np.fft.rfft(x[i:i + n] * win)
        a = np.abs(X) * band
        if last is not None:
            a *= np.exp(-((f - last) / 500) ** 2)
        last = f[int(np.argmax(a))]
        y[i:i + n] += np.fft.irfft(X * np.exp(-((f - last) / w) ** 2)) * win * (h / n) * 2
    return y[n:-n]


W5, W4 = load(FW + 'fw_05.ogg', True), load(FW + 'fw_04.ogg', True)
SONG = [(track(W5[int(.42 * SR):int(1.12 * SR)], 4200, 7200), .92, .5), (track(W4[int(1.0 * SR):int(1.62 * SR)], 3200, 5600), 1.0, .55), (track(W5[int(.42 * SR):int(1.0 * SR)], 4200, 7200), .66, .4),
        (track(W4[int(.08 * SR):int(.62 * SR)], 4200, 6400), .84, .42), (track(W5[int(.55 * SR):int(1.12 * SR)], 4200, 7200), .5, .32)]
for i, (x, a, b) in enumerate(SONG):
    y = norm(bend(x, a, b))
    n = len(y)
    y = y * np.exp(-np.arange(n) / SR / .24)
    air = norm(eq(pitch(load(O + f"x_swishes/**/{('swish-7', 'swish-9', 'swish-3', 'swish-5', 'swish-6')[i]}.wav", True), 1.1), [(300, -20), (1200, -2), (5000, 0), (12000, -4)]))
    b = np.zeros(int(.75 * SR))
    at(b, y, .006, .62)
    at(b, air[:int(.3 * SR)], .004, .3)
    at(b, cracks[i % len(cracks)][:int(.007 * SR)] * np.linspace(1, 0, int(.007 * SR)), 0, .8)
    put(f'whine{i}', fade(level(b, -18), .0002, .2), 88)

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
# The rest of the rack: pump, shells, hinges, lids, belts and tubes.
MI, X1 = O + 'x_metal_interactions/metal_interactions/', O + 'x_100-CC0-SFX/'
heavy = [(50, -20), (110, 2), (900, 0), (5000, -3), (14000, -9)]
put('rack', lay(.55, (clip(SG, .045, .17, .95), 0), (clip(SG, .215, .3, .95), .17), (seat * .7, .2), (sling[1], .02)))
for i, p in enumerate((1, .95, 1.06)):
    put(f'shell_in{i}', lay(.35, (hit(O + 'clipload2.wav', .072, .13, .8, p=p), 0), (clip(O + 'singlebullet1.wav', .12, .2, .4, p=.8 * p), .03), (seat * .35, .035), (cloth[i], 0)))
put('break_open', lay(.45, (hit(RL, 1.184, .13, .7), 0), (clip(MI + 'metal_interaction2.wav', .015, .3, .8, heavy, tail=.18), .045), (sling[0], .02)))
put('break_shut', lay(.45, (clip(WM + 'metal_slam_01.ogg', 0, .3, .55, [(70, -20), (150, -2), (900, 2), (5000, 0), (14000, -8)], tail=.2), 0), (hit(RL, 1.184, .13, .8), .002), (seat, .002)))
put('cases', lay(.6, *((hit(APP + f'belt-buckle-0{i}.wav', t, d, 1, [(700, -30), (1800, 0), (16000, 0)], tail=d * .6) * v, w) for i, t, d, v, w in ((1, .036, .16, .8, 0), (2, .02, .16, .6, .05), (4, .012, .068, .7, .11), (5, .136, .2, .5, .17), (4, .084, .2, .4, .25))), pk=.6))
put('slug_in', lay(.4, (clip(MI + 'metal_interaction1.wav', .04, .25, .9, heavy, tail=.15), 0), (seat * .9, .05), (cloth[1], 0)))
put('slug_out', lay(.45, (clip(WM + 'metal_hit_02.ogg', .002, .22, .5, [(200, -20), (500, 0), (6000, -2), (14000, -10)], p=.8, tail=.15), .02), (sling[2], 0)))
put('lid_open', lay(.4, (hit(EC, 2.064, .1, .7), 0), (clip(WM + 'metal_open_01.ogg', .05, .28, .7, [(120, -20), (300, 0), (6000, 0), (14000, -8)], tail=.14), .03)))
put('lid_shut', lay(.4, (clip(WM + 'metal_close_01.ogg', .05, .28, .8, heavy, tail=.16), 0), (seat, .004), (hit(RL, 1.184, .13, .6), .03)))
put('box_in', lay(.45, (clip(O + 'gunreload1.wav', .11, .24, .8, p=.86), 0), (seat, .08), (clip(MI + 'metal_interaction1.wav', .04, .2, .5, heavy), .07), (sling[3], .02)))
put('belt', lay(.6, *((hit(APP + f'belt-buckle-0{(1, 2, 4)[i % 3]}.wav', (.036, .02, .012)[i % 3], .06, 1, [(500, -24), (1400, 0), (16000, -2)], tail=.04) * (.35 + .1 * (i % 4)), .045 * i + .006 * (i % 3)) for i in range(9)), (sling[1], 0), pk=.6))
put('wheel_shut', lay(.4, (clip(MI + 'metal_interaction2.wav', .015, .22, .6, heavy, p=1.1), 0), (hit(RL, 1.184, .13, .9), .012), (seat * .8, .012)))
put('rocket_in', lay(.7, (clip(APP + 'sheath-squeeze-03.wav', .1, .4, .4, tail=.2), 0), (clip(MI + 'metal_interaction1.wav', .04, .25, .7, heavy, p=.8), .1), (seat, .26), (hit(RL, 1.184, .13, .7), .27)))
put('tube_in', lay(.7, (clip(WM + 'metal_slam_01.ogg', 0, .4, .5, heavy, p=.85, tail=.25), .12), (sling[0] * 1.4, 0), (seat, .12), (hit(RL, 1.184, .13, .8), .3)))
for i, (f, p) in enumerate((('metal_hit_01', .9), ('metal_hit_03', .82), ('metal_hit_05', .95))):
    put(f'clink{i}', lay(.4, (clip(WM + f + '.ogg', .001, .25, .8, [(90, -20), (250, 0), (3000, 0), (9000, -10)], p=p, tail=.18), 0), (seat * .5, .001), pk=.75))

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

# ------------------------------------------------------------------ walls coming apart
def fall(k, n, parts, q, tgt):
    for i in range(n):
        b = np.zeros(int(1.25 * SR))
        for files, times, gain in parts:
            for j, t in enumerate(times):
                x = load(files[(i * 2 + j) % len(files)], True)
                x = x[max(0, int(np.argmax(np.abs(x) > .15 * np.abs(x).max())) - 48):]
                at(b, norm(pitch(x, 1 + .07 * ((i + j) % 3 - 1))), t * (1 + .15 * i), gain * (1 - .4 * j / len(times)))
        put(f'fall_{k}{i}', fade(level(eq(norm(b), q), tgt), .0004, .3), 88)


thudf = [WM + 'wood_slam_01.ogg', WM + 'wood_slam_02.ogg', WM + 'metal_slam_01.ogg']
rb, rf = [BRK + f'rock_breaking_0{i}.ogg' for i in (1, 2, 3)] + [O + 'x_qubodupImpact/**/qubodupImpactStone.flac'], [BRK + f'rock_falling_0{i}.ogg' for i in (1, 2, 3, 8, 7, 9, 5)]
fall('brick', 3, [(rb, (0, .05), 1), (rf, (.06, .17, .31, .5), .8), (thudf[:2], (.004,), .7)], [(40, -16), (80, 4), (260, 4), (900, 1), (3500, -2), (9000, -6)], -14)
fall('plaster', 3, [(rb[1:], (0,), .7), ([BRK + 'wood_breaking_04.ogg', BRK + 'breaking_02.ogg', BRK + 'breaking_01.ogg'], (.004,), .8), (rf[2:], (.09, .24, .42), .5), (thudf[:2], (.002,), .5)], [(50, -16), (120, 4), (400, 3), (1500, 0), (5000, -3), (12000, -8)], -16)
fall('wood', 3, [([BRK + f'wood_breaking_0{i}.ogg' for i in (3, 4, 1)], (0, .06), 1), ([WM + 'wood_breaking_01.ogg', BRK + 'wood_falling_01.ogg', BRK + 'wood_falling_02.ogg'], (.03, .22), .7), ([WM + f'wood_falling_0{i}.ogg' for i in (1, 3, 5)], (.2, .4), .5), (thudf[:2], (.001,), .8)],
     [(50, -16), (110, 4), (400, 3), (1500, 0), (5000, -2), (12000, -8)], -16)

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
# A hand-held round going off: the same recipe with less of everything, and a firework's report for the snap of it.
for i in range(3):
    b = np.zeros(int(2.6 * SR))
    at(b, norm(squeeze(norm(eq(pitch(mono(take(*(('Tikka/W_29P', .5815), ('Tikka/W_29P', 5.66), ('Mosin Nagant/M_21P', 5.0225))[i], .9)), (.56, .6, .52)[i]), [(26, -18), (44, 5), (95, 5), (300, 1), (1500, 0), (6000, 1)]), 1), -26, 3.5, .06)), 0, 1)
    k = load(FW + ('cannon_02.ogg', 'bang_10.ogg', 'cannon_05.ogg')[i], True)
    at(b, norm(eq(pitch(k[int(np.argmax(np.abs(k) > .3 * np.abs(k).max())):], .8), [(40, -10), (90, 2), (500, 1), (3000, 0), (9000, -4)])), 0, .55)
    at(b, norm(far)[:int(2.2 * SR)], .02, .45)
    for x, t, v in zip(rain[i:] + rain[:i], (.22, .45, .8), (.24, .17, .1)):
        at(b, fade(norm(eq(x, [(60, 0), (2500, 0), (6000, -6), (14000, -14)]))[:int(1.2 * SR)], .001, .4), t, v)
    put(f'burst{i}', fade(level(eq(b, [(14, -60), (28, -22), (46, 0), (16000, 0)]), -10, .97), .0002, .9), 128)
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
