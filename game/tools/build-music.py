"""Original score for Slagline, synthesised here. D minor, slow and heavy; the percussion is struck foundry metal (CC0 recordings)."""
import sys, numpy as np; sys.path.insert(0, 'tools'); from snd import *; from concurrent.futures import ProcessPoolExecutor
O = 'assets-src/oga/'; hz = lambda m: 440 * 2 ** ((m - 69) / 12); HALL = room(3.4, 4600, .02, [(.05, .15, .4), (.11, .12, -.5)])
def saw(f, d, voices=5, spread=.009, seed=1):
    n = int(d * SR); t = np.arange(n) / SR; r = np.random.default_rng(seed); o = np.zeros((n, 2)); K = min(42, int(9000 / f))
    for v in range(voices):
        det = 1 + spread * (v / max(1, voices - 1) - .5) * 2; ph = r.random() * 6.28; w = 2 * np.pi * f * det * t + ph; x = np.zeros(n)
        for k in range(1, K + 1): x += np.sin(w * k) / k
        p = v / max(1, voices - 1); o[:, 0] += x * (1 - p * .8); o[:, 1] += x * (.2 + p * .8)
    return o / voices
def adsr(n, a, r, s=1.0): e = np.ones(n) * s; A, R = min(n, int(a * SR)), min(n, int(r * SR)); e[:A] = np.linspace(0, 1, A) ** 1.6 * s; e[-R:] *= np.linspace(1, 0, R) ** 1.6; return e[:, None]
def sweep(x, lo, hi, shape):
    """Time-varying low-pass by crossfading three filtered copies."""
    a = eq(x, [(lo * .7, 0), (lo * 2.2, -24), (12000, -60)]); b = eq(x, [((lo * hi) ** .5 * .8, 0), ((lo * hi) ** .5 * 2.4, -24), (14000, -60)]); c = eq(x, [(hi * .8, 0), (hi * 2.4, -24), (16000, -50)]); s = shape[:, None]; return a * np.clip(1 - s * 2, 0, 1) + b * (1 - np.abs(s * 2 - 1)) + c * np.clip(s * 2 - 1, 0, 1)
def pad(notes, d, lo=260, hi=1500, seed=1): n = int(d * SR); x = sum(saw(hz(m), d, 5, .008, seed + i) * (.9 if m < 50 else .6) for i, m in enumerate(notes)); return sweep(x, lo, hi, np.sin(np.pi * np.linspace(0, 1, n)) ** 1.5) * adsr(n, d * .22, d * .3)
def bass(m, d, g=1): n = int(d * SR); x = saw(hz(m), d, 3, .005, 3); t = np.arange(n) / SR; sub = np.sin(2 * np.pi * hz(m) * t)[:, None]; return (sat(sweep(x, 140, 900, np.exp(-t * 5)) * 1.6, 1.8) * .7 + sub * .55) * adsr(n, .006, min(.12, d * .4)) * g
def brass(m, d, g=1): n = int(d * SR); t = np.linspace(0, 1, n); x = saw(hz(m), d, 5, .006, 9) + saw(hz(m - 12), d, 3, .004, 5) * .7; return sat(sweep(x, 300, 2600, np.minimum(1, t * 5) ** .8 * (1 - .45 * t)) * 1.7, 1.7) * adsr(n, .05, .35) * g
def pluck(m, d=1.6, bright=.5):
    f = hz(m); N = int(SR / f); r = np.random.default_rng(m); b = r.uniform(-1, 1, N); n = int(d * SR); rows = n // N + 2; o = np.empty((rows, N)); 
    for i in range(rows): o[i] = b; b = (b + np.roll(b, 1)) * .5 * (.9965 if bright > .4 else .99)
    x = o.ravel()[:n]; return np.stack([x, np.roll(x, 90)], 1) * adsr(n, .001, .3)
def taiko(g=1, f=62): x = thump(f * 2.6, f, .26, 1.5, 1.8); at(x, eq(noise(int(.12 * SR)) * env(int(.12 * SR), .018), [(150, 0), (900, -4), (4000, -22)]), 0, 1.1); return np.stack([x, x], 1) * g
KIT = {}
def metal(k, g=1, p=1.0, pan=0):
    f = {'anvil': 'x_sfx_breaking_and_falling/**/bfh1_metal_hit_01.ogg', 'plate': 'x_100-CC0-wood-metal-SFX/**/metal_slam_01.ogg', 'chain': 'x_100-CC0-wood-metal-SFX/**/metal_falling_01.ogg', 'pipe': 'x_100-CC0-wood-metal-SFX/**/metal_hit_03.ogg', 'sheet': 'x_100-CC0-wood-metal-SFX/**/metal_sheet_02.ogg'}[k]
    if k not in KIT: KIT[k] = norm(load(O + f, True)[:int(1.6 * SR)])
    x = fade(pitch(KIT[k], p), .0005, .2); return np.stack([x * (1 - pan), x * (1 + pan)], 1) * g
def tickk(g=1): n = int(.05 * SR); x = eq(noise(n) * env(n, .008), [(3000, -14), (7000, 0)]); return np.stack([x, x], 1) * g
def swell(d, g=1): n = int(d * SR); x = np.stack([noise(n), noise(n)], 1); t = np.linspace(0, 1, n); return sweep(x, 300, 6000, t) * (t ** 3)[:, None] * g * .5
def master(dry, wet, amt=.5, loud=1.5, pk=.89): x = dry + norm(conv(wet, HALL)[:len(dry)], np.abs(wet).max() * 1.1) * amt; x = eq(x, [(28, -24), (45, 0), (300, -1.5), (3000, 1), (9000, 2), (15000, 0)]); return norm(sat(norm(x) * loud, 1.25), pk)
def wrap(x, n): o = x[:n].copy(); t = x[n:]; o[:len(t)] += t; return o
CH = [(38, [50, 57, 62, 65]), (34, [46, 58, 62, 65]), (31, [43, 55, 58, 62]), (33, [45, 57, 61, 64])]
def menu():
    bpm = 72; b = 60 / bpm; bar = 4 * b; bars = 24; N = int(bars * bar * SR); dry, wet = np.zeros((N + 6 * SR, 2)), np.zeros((N + 6 * SR, 2))
    for i in range(bars):
        t = i * bar; r, c = CH[(i // 2) % 4]; sec = i // 8
        if i % 2 == 0: p = pad([m + (12 if sec == 2 and m > 55 else 0) for m in c], 2 * bar + 1.4, 240, [900, 1500, 2100][sec], 11 + i); at(dry, p, t, .34); at(wet, p, t, .4); at(dry, bass(r - 12 if r > 36 else r, 2 * bar * .96, .4), t)
        for k in range(8):
            m = [c[0] + 12, c[1] + 12, c[2] + 12, c[1] + 12, c[3] + 12, c[2] + 12, c[1] + 12, c[2] + 12][k]; q = pluck(m, 1.5, .5); g = (.2 if k % 4 == 0 else .13) * (1 if sec else .7); at(dry, q, t + k * b / 2, g); at(wet, q, t + k * b / 2, g * 1.2)
        if sec >= 1 or i >= 6:
            for q, g in ((0, .8), (2.5, .42), (3, .55)): x = taiko(g * (.7 + .15 * sec)); at(dry, x, t + q * b); at(wet, x, t + q * b, .35)
        if i % 2 == 0 and i >= 2: x = metal('anvil', .3, .62, .25); at(dry, x, t + 1 * b, .6); at(wet, x, t + 1 * b, 1.2)
        if sec >= 1 and i % 2: x = metal('pipe', .22, .8, -.4); at(dry, x, t + 3.5 * b, .6); at(wet, x, t + 3.5 * b, 1)
        if sec == 2:
            for k in range(16): at(dry, tickk(.12 if k % 4 else .2), t + k * b / 4)
    MEL = [(8, 0, 62, 3), (8, 3, 65, 1), (9, 0, 64, 2), (9, 2, 57, 2), (10, 0, 62, 3), (10, 3, 58, 1), (11, 0, 60, 4), (12, 0, 58, 3), (12, 3, 62, 1), (13, 0, 67, 2), (13, 2, 65, 2), (14, 0, 64, 4), (15, 0, 61, 3.6), (16, 0, 69, 3), (16, 3, 70, 1), (17, 0, 69, 2), (17, 2, 65, 2), (18, 0, 70, 3), (18, 3, 69, 1), (19, 0, 65, 4), (20, 0, 67, 3), (20, 3, 70, 1), (21, 0, 69, 2), (21, 2, 67, 2), (22, 0, 69, 4), (23, 0, 61, 3.4)]
    for i, q, m, d in MEL: x = brass(m - 12 if i < 16 else m, d * b, 1); g = .2 if i < 16 else .24; at(dry, x, i * bar + q * b, g); at(wet, x, i * bar + q * b, g * 1.3)
    return wrap(master(dry, wet, .55, 1.4), N)
def tension():
    bpm = 132; b = 60 / bpm; bar = 4 * b; bars = 16; N = int(bars * bar * SR); dry, wet = np.zeros((N + 5 * SR, 2)), np.zeros((N + 5 * SR, 2))
    for i in range(bars):
        t = i * bar; r = [38, 38, 41, 36][(i // 2) % 4]
        for k in range(8): at(dry, bass(r + (12 if k in (3, 6) else 0), b * .42, .5 if k % 2 == 0 else .36), t + k * b / 2)
        for q, g in ((0, .9), (1.5, .5), (2, .75), (3.5, .5)): x = taiko(g, 58); at(dry, x, t + q * b, .8); at(wet, x, t + q * b, .2)
        for k in range(16): at(dry, tickk(.2 if k % 4 == 2 else .1), t + k * b / 4)
        x = metal('anvil', .3, 1.05, .3); at(dry, x, t + 1 * b, .8); at(dry, x, t + 3 * b, .8); at(wet, x, t + 3 * b, .6)
        if i % 4 == 3: x = metal('plate', .4, .8); at(dry, x, t + 3.5 * b); at(wet, x, t + 3.5 * b)
        if i % 2 == 0: c = [r + 12, r + 19, r + 24, r + 27 if r != 41 else r + 28]; p = pad(c, 2 * bar + .5, 400, 2200, 40 + i); at(dry, p, t, .26); at(wet, p, t, .25)
        if i >= 8 and i % 2 == 0: x = brass(r + 24, bar * 1.5, 1); at(dry, x, t, .2); at(wet, x, t, .25)
    return wrap(master(dry, wet, .3, 1.7), N)
def sting(kind):
    d = {'start': 7, 'win': 13, 'lose': 13}[kind]; N = int(d * SR); dry, wet = np.zeros((N + 4 * SR, 2)), np.zeros((N + 4 * SR, 2)); both = lambda x, t, g, w=1: (at(dry, x, t, g), at(wet, x, t, g * w))
    if kind == 'start':
        both(swell(1.7), 0, .8); [both(taiko(g, 60), t, .9, .4) for t, g in ((0, .6), (.85, .7), (1.7, 1.1), (3.4, .9), (4.25, .5), (4.67, .6), (5.1, 1.1))]; both(metal('plate', .6, .7), 1.7, .8); both(metal('anvil', .5, .6), 5.1, .8); [both(brass(m, 1.6), 1.7, .3) for m in (38, 50, 57)]; [both(brass(m, 1.6), 3.4, .3) for m in (41, 53, 60)]; [both(brass(m, 1.7), 5.1, .34) for m in (38, 50, 57, 62)]
    else:
        W = kind == 'win'; prog = [(0, [38, 50, 57, 62]), (2.2, [46, 58, 62, 65]), (4.4, [41, 53, 60, 65]), (6.6, [36, 52, 55, 60] if W else [33, 45, 52, 57]), (8.8, [38, 50, 57, 62, 66] if W else [38, 50, 53, 57])]
        for j, (t, c) in enumerate(prog):
            L = 3.4 if j == 4 else 2.4; both(pad(c, L + 1, 400, 2600 if W else 900, 70 + j), t, .4, .8); both(bass(c[0] - (12 if c[0] > 40 else 0), L * .95), t, .4, .1); both(taiko(1 if W else .6, 58), t, .8, .4)
            if W: [both(brass(m, L * .9), t, .22) for m in c[1:]]; both(metal('anvil', .4, .62), t, .7); [both(taiko(.5), t + q, .7, .3) for q in (1.1, 1.65, 1.92)] if j < 4 else None
        mel = [(0, 62, 1.1), (1.1, 65, 1.1), (2.2, 67, 1.1), (3.3, 65, 1.1), (4.4, 69, 1.65), (6.05, 67, .55), (6.6, 67, 1.1), (7.7, 64, 1.1), (8.8, 66, 3)] if W else [(0, 65, 2.2), (2.2, 62, 2.2), (4.4, 60, 2.2), (6.6, 57, 2.2), (8.8, 62, 3)]
        for t, m, L in mel: both(brass(m, L, 1) if W else pluck(m + 12, 3), t, .3 if W else .4, 1.2)
    x = master(dry, wet, .5, 1.5)[:N]; return fade(x, .001, 2.5)
JOBS = {'menu': menu, 'tension': tension, 'start': lambda: sting('start'), 'win': lambda: sting('win'), 'lose': lambda: sting('lose')}
def run(k): x = JOBS[k](); opus(x, f'public/assets/audio/music_{k}.ogg', 112); return k, len(x) / SR, float(np.sqrt((x ** 2).mean()))
if __name__ == '__main__':
    with ProcessPoolExecutor(4) as ex:
        for r in ex.map(run, JOBS): print('%s %.1fs rms %.3f' % r)
