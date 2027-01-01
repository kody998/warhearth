"""Sculpting with formulas: shapes that melt into each other, turned into a mesh. Used by deep.py for the creatures under the glass."""
import math
import numpy as np
from skimage.measure import marching_cubes
from scipy.spatial import cKDTree

def V(*a): return np.array(a, float)
class Field:
    """A distance field on a grid. Everything added melts into what's there."""
    def __init__(f, lo, hi, step):
        f.lo = np.array(lo, float); f.step = step; n = np.ceil((np.array(hi)-f.lo)/step).astype(int)+1
        g = np.meshgrid(*[f.lo[i]+np.arange(n[i])*step for i in range(3)], indexing='ij'); f.p = np.stack(g, -1).astype(np.float32); f.d = np.full(f.p.shape[:3], 9., np.float32)
    def add(f, d, k=.1):
        if k <= 0: f.d = np.minimum(f.d, d); return f
        h = np.clip(.5+.5*(f.d-d)/k, 0, 1); f.d = f.d*(1-h)+d*h-k*h*(1-h); return f
    def cut(f, d, k=.05): h = np.clip(.5-.5*(f.d+d)/k, 0, 1); f.d = f.d*(1-h)-d*h+k*h*(1-h); return f
    def ball(f, c, r):
        r = np.array(r if hasattr(r, '__len__') else (r,)*3, float); q = (f.p-np.array(c, np.float32))/r; k0 = np.linalg.norm(q, axis=-1); k1 = np.linalg.norm(q/r, axis=-1); return k0*(k0-1)/np.maximum(k1, 1e-5)
    def bone(f, a, b, ra, rb=None, flat=(1, 1, 1)):
        """A stick that goes from one thickness to another. flat squeezes it along x, y or z."""
        rb = ra if rb is None else rb; s = np.array(flat, np.float32); p = f.p/s; a = np.array(a, np.float32)/s; b = np.array(b, np.float32)/s; ab = b-a; t = np.clip(((p-a)@ab)/(ab@ab), 0, 1); return (np.linalg.norm(p-a-t[..., None]*ab, axis=-1)-(ra+(rb-ra)*t))*float(s.min())
    def path(f, pts, r, k=.05, flat=(1, 1, 1)):
        n = len(pts)-1
        for i in range(n): f.add(f.bone(pts[i], pts[i+1], r(i/n), r((i+1)/n), flat), k if i == 0 else .03)
        return f
    def mesh(f):
        v, t, _, _ = marching_cubes(f.d, 0, spacing=(f.step,)*3); v = v+f.lo; vol = (v[t[:, 0]]*np.cross(v[t[:, 1]], v[t[:, 2]])).sum(); return v, t if vol > 0 else t[:, ::-1] # the outside is always out
    def at(f, v):
        """How far inside or outside some points are."""
        from scipy.ndimage import map_coordinates
        return map_coordinates(f.d, ((v-f.lo)/f.step).T, order=1, mode='nearest')

def both(fn):
    for s in (1, -1): fn(s)
def arc(pts, n=16):
    """A smooth line through some points."""
    p = [np.array(q, float) for q in pts]; p = [2*p[0]-p[1]]+p+[2*p[-1]-p[-2]]; out = []
    for i in range(1, len(p)-2):
        for j in range(n if i < len(p)-3 else n+1): t = j/n; a, b, c, d = p[i-1:i+3]; out.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return out
def normals(v, t):
    n = np.zeros_like(v); f = np.cross(v[t[:, 1]]-v[t[:, 0]], v[t[:, 2]]-v[t[:, 0]])
    for i in range(3): np.add.at(n, t[:, i], f)
    return n/np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
def scatter(v, size, seed=0):
    """Points on a surface, no two nearer than size says for that spot."""
    r = np.random.RandomState(seed); order = r.permutation(len(v)); keep = []; tree = None; cell = {}
    g = float(np.min(size)); key = np.floor(v/g).astype(int)
    for i in order:
        k = key[i]; s = size[i]; m = int(math.ceil(s/g)); ok = True
        for a in range(-m, m+1):
            for b in range(-m, m+1):
                for c in range(-m, m+1):
                    for j in cell.get((k[0]+a, k[1]+b, k[2]+c), ()):
                        if ((v[i]-v[j])**2).sum() < s*s: ok = False; break
                    if not ok: break
                if not ok: break
            if not ok: break
        if ok: keep.append(i); cell.setdefault(tuple(k), []).append(i)
    return np.array(keep)
def scales(v, n, size, lift, back, seed=0):
    """Overlapping scales: every point belongs to its nearest one, which rises toward its tip (the way `back` points) and drops off there. Gives the height, and how near the edge it is."""
    c = scatter(v, size, seed); tr = cKDTree(v[c]-back[c]*size[c, None]*.35); d, i = tr.query(v, k=3); a, b = d[:, 0], d[:, 1]; edge = np.clip((b-a)/size*1.6, 0, 1); along = ((v-v[c[i[:, 0]]])*back[c[i[:, 0]]]).sum(1)/size; h = np.clip(edge*2.2, 0, 1)*(.45+.6*np.clip(along+.5, 0, 1)); return v+n*(h*lift)[:, None], edge, i[:, 0]
