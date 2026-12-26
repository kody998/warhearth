"""Minimal BVH reader: global joint rotations and positions as numpy arrays."""
import numpy as np
def rot(ax, d):
    c, s = np.cos(d), np.sin(d); m = np.zeros(d.shape + (3, 3)); i, j, k = {'X': (0, 1, 2), 'Y': (1, 2, 0), 'Z': (2, 0, 1)}[ax]; m[..., i, i] = 1; m[..., j, j] = c; m[..., k, k] = c; m[..., k, j] = s; m[..., j, k] = -s; return m
def read(path):
    L = open(path).read().split('\n'); names, off, par, ch, st, i = [], [], [], [], [], 0; end = False
    while True:
        w = L[i].split(); i += 1
        if not w: continue
        if w[0] in ('ROOT', 'JOINT'): names.append(w[1]); par.append(st[-1] if st else -1); off.append([0, 0, 0]); ch.append([]); cur = len(names) - 1; end = False
        elif w[0] == 'End': end = True; cur = None
        elif w[0] == '{': st.append(cur if cur is not None else -9)
        elif w[0] == '}': st.pop()
        elif w[0] == 'OFFSET' and cur is not None: off[cur] = [float(v) for v in w[1:4]]
        elif w[0] == 'CHANNELS': ch[cur] = w[2:]
        elif w[0] == 'MOTION': break
    n = int(L[i].split()[1]); dt = float(L[i + 1].split()[2]); D = np.array([np.fromstring(l, sep=' ') for l in L[i + 2:i + 2 + n]]); R = np.zeros((n, len(names), 3, 3)); P = np.zeros((n, len(names), 3)); c = 0
    for j, nm in enumerate(names):
        r = np.broadcast_to(np.eye(3), (n, 3, 3)); t = np.tile(np.array(off[j]), (n, 1))
        for k in ch[j]:
            v = D[:, c]; c += 1
            if k.endswith('position'): t[:, 'XYZ'.index(k[0])] = v
            else: r = r @ rot(k[0], np.radians(v))
        if par[j] < 0: R[:, j], P[:, j] = r, t
        else: R[:, j] = R[:, par[j]] @ r; P[:, j] = P[:, par[j]] + np.einsum('nab,nb->na', R[:, par[j]], t)
    return names, np.array(off), par, dt, R, P
