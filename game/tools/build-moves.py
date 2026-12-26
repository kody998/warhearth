"""Cuts looping gait cycles out of the 100STYLE motion capture (CC-BY-4.0) into public/assets/moves.json.
Every cycle starts on a left foot strike with the right strike at half way, so cycles can be blended freely."""
import sys, json, warnings, numpy as np; from concurrent.futures import ProcessPoolExecutor
warnings.filterwarnings('ignore'); sys.path.insert(0, 'tools'); from bvh import read
LEG, N = .905, 32  # our soldiers' hip height (m); frames per cycle
WANT = {'run_f': ('Rushed_FR', 489, 3514, 0, 2.4), 'run_b': ('Swat_BR', 560, 3906, 180, 1.35), 'run_l': ('Rushed_SR', 362, 2476, 90, 1.6), 'run_r': ('Rushed_SR', 362, 2476, -90, 1.6), 'walk_f': ('Swat_FW', 554, 5475, 0, 1.05), 'walk_b': ('Swat_BW', 506, 5634, 180, .75), 'walk_l': ('Swat_SW', 557, 3908, 90, .62), 'walk_r': ('Swat_SW', 557, 3908, -90, .62), 'idle': ('Swat_ID', 636, 1395, None, 0)}
def quat(m):
    q = np.zeros(m.shape[:-2] + (4,)); 
    for i in np.ndindex(m.shape[:-2]):
        a = m[i]; t = np.trace(a)
        if t > 0: s = np.sqrt(t + 1) * 2; q[i] = [(a[2, 1] - a[1, 2]) / s, (a[0, 2] - a[2, 0]) / s, (a[1, 0] - a[0, 1]) / s, s / 4]
        else: k = int(np.argmax(np.diag(a))); j, l = (k + 1) % 3, (k + 2) % 3; s = np.sqrt(1 + a[k, k] - a[j, j] - a[l, l]) * 2; q[i][k] = s / 4; q[i][j] = (a[j, k] + a[k, j]) / s; q[i][l] = (a[l, k] + a[k, l]) / s; q[i][3] = (a[l, j] - a[j, l]) / s
    for i in range(1, len(q)): q[i] *= np.where((q[i] * q[i - 1]).sum(-1, keepdims=True) < 0, -1, 1)
    return q
smooth = lambda a, k: np.apply_along_axis(lambda c: np.convolve(np.pad(c, k // 2, 'edge'), np.ones(k) / k, 'valid')[:len(c)], 0, a)
def one(item):
    name, (f, a, b, ang, vmin) = item; n, off, par, dt, R, P = read(f'assets-src/mocap/{f}.bvh'); ix = {k: i for i, k in enumerate(n)}; hipH = np.median(P[a:b, 0, 1]) * .01; k = LEG / hipH * .01; R, P = R[a:b], P[a:b] * k; ank = [ix['LeftAnkle'], ix['RightAnkle']]; toe = [ix['LeftToe'], ix['RightToe']]; floor = np.percentile(P[:, toe, 1], 4); P = P - [0, floor, 0]; fw = R[:, 0] @ np.array([0, 0, 1.]); yaw = np.unwrap(np.arctan2(fw[:, 0], fw[:, 2])); y = lambda t: np.array([[np.cos(t), 0, np.sin(t)], [0, 1, 0], [-np.sin(t), 0, np.cos(t)]])
    def pack(s, e, warp):
        t = np.interp(np.arange(N if ang is not None else 48) / (N if ang is not None else 48), warp[0], warp[1]); L = e - s; T = (e - s) * dt; v = (P[e, 0] - P[s, 0]) / T if ang is not None else np.zeros(3); v[1] = 0; h = yaw[s:e].mean() if ang is not None else yaw[s:e].mean(); M = y(-h); c = P[s:e, 0].mean(0) - v * T * (L - 1) / (2 * L); o = {}
        def at(arr): # sample with loop crossfade over the last 20%
            i = s + t * L; lo = np.floor(i).astype(int); fr = (i - lo).reshape((-1,) + (1,) * (arr.ndim - 1)); x = arr[lo] * (1 - fr) + arr[lo + 1] * fr; w = np.clip((t - .8) / .2, 0, 1).reshape(fr.shape) ; w = w * w * (3 - 2 * w) * .5; p = i - L; ok = p >= 0; p = np.maximum(p, 0); lp = np.floor(p).astype(int); x2 = arr[lp] * (1 - (p - lp).reshape(fr.shape)) + arr[lp + 1] * (p - lp).reshape(fr.shape); return x, x2, np.where(ok.reshape(fr.shape), w, 0)
        def seam(x): d = (x[0] - (x[-1] + (x[-1] - x[-2]))); r = np.linspace(0, 1, len(x)).reshape((-1,) + (1,) * (x.ndim - 1)); r = r ** 3; return x + d * r * .5 - d * ((1 - r.clip(0, 1)) ** 9) * .5
        tt = (t * T)[:, None]; root = c + v * tt; root[:, 1] = 0; pos = lambda j: seam(((at(P[:, j])[0] - root) @ M.T)); ori = lambda j: seam(quat(np.einsum('ab,nbc->nac', M, ortho(at(R[:, j])[0])))); r = lambda x, d=4: np.round(x, d).tolist()
        def norm(q): return q / np.linalg.norm(q, axis=-1, keepdims=True)
        kn = [];
        for hp, knj, an in (('LeftHip', 'LeftKnee', 'LeftAnkle'), ('RightHip', 'RightKnee', 'RightAnkle')): A, K, B = pos(ix[hp]), pos(ix[knj]), pos(ix[an]); d = B - A; d /= np.linalg.norm(d, axis=1, keepdims=True); p = K - A; p -= d * (p * d).sum(1, keepdims=True); p = p + np.array([0, 0, .02]); kn.append(norm(p))
        vl = M @ v; o = dict(time=round(T, 4), vel=[round(vl[0], 3), round(vl[2], 3)], hip=r(pos(0)), hipR=r(norm(ori(0))), chest=r(norm(ori(ix['Chest4']))), head=r(norm(ori(ix['Head']))), footL=r(pos(ank[0])), footR=r(pos(ank[1])), rotL=r(norm(ori(ank[0]))), rotR=r(norm(ori(ank[1]))), kneeL=r(kn[0], 3), kneeR=r(kn[1], 3)); return o
    if ang is None: return name, pack(20, 20 + 480, (np.array([0, 1]), np.array([0, 1]))), 'idle'
    # foot strikes: ankle speed drops while low
    st = []
    for j in ank:
        sp = smooth(np.linalg.norm(np.gradient(P[:, j], dt, axis=0), axis=1)[:, None], 5)[:, 0]; down = sp < .45 * vmin; e = np.flatnonzero(~down[:-1] & down[1:]) + 1; keep = [e[0]] if len(e) else []
        for q in e[1:]:
            if q - keep[-1] > .3 / dt: keep.append(q)
        st.append(np.array(keep))
    best = None
    for i in range(len(st[0]) - 1):
        s, e = st[0][i], st[0][i + 1]; T = (e - s) * dt
        if not .4 < T < 1.5 or e + 3 >= len(P): continue
        m = st[1][(st[1] > s) & (st[1] < e)]
        if len(m) != 1: continue
        half = (m[0] - s) / (e - s); v = (P[e, 0] - P[s, 0]) / T; h = yaw[s:e].mean(); lx, lz = v[0] * np.cos(h) - v[2] * np.sin(h), v[0] * np.sin(h) + v[2] * np.cos(h); sp = np.hypot(lx, lz); da = abs((np.degrees(np.arctan2(lx, lz)) - ang + 180) % 360 - 180); turn = abs(np.degrees(yaw[e] - yaw[s])); mis = np.abs((R[e] - R[s])).mean() * 10; cost = da / 12 + turn / 12 + abs(half - .5) * 12 + max(0, vmin - sp) * 5 - sp * .8 + mis
        if best is None or cost < best[0]: best = (cost, s, e, half, sp, da, turn, T)
    cost, s, e, half, sp, da, turn, T = best; return name, pack(s, e, (np.array([0, .5, 1]), np.array([0, half, 1]))), 'speed %.2f dirErr %.0f turn %.0f half %.2f T %.2f' % (sp, da, turn, half, T)
def ortho(m):
    x = m[..., :, 0]; x = x / np.linalg.norm(x, axis=-1, keepdims=True); yv = m[..., :, 1]; yv = yv - x * (x * yv).sum(-1, keepdims=True); yv /= np.linalg.norm(yv, axis=-1, keepdims=True); return np.stack([x, yv, np.cross(x, yv)], -1)
if __name__ == '__main__':
    out = {}
    with ProcessPoolExecutor(4) as ex:
        for n, o, msg in ex.map(one, WANT.items()): out[n] = o; print(n, msg, o['vel'], 'hipY %.2f..%.2f' % (min(h[1] for h in o['hip']), max(h[1] for h in o['hip'])))
    json.dump(out, open('public/assets/moves.json', 'w'), separators=(',', ':'))
