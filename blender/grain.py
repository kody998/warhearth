"""The fine grain of every surface: scratches in metal, pores in bone, cracks in rock. Eight squares under each other that repeat without a seam.
Red and green: which way the surface leans. Blue: how deep it lies (dark in a groove). Usage: python grain.py OUT.webp [size]"""
import sys, numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, map_coordinates
from PIL import Image
OUT = sys.argv[1]; N = int(sys.argv[2]) if len(sys.argv) > 2 else 512; rs = np.random.RandomState(11); Y, X = np.mgrid[0:N, 0:N]/N
def norm(a): a = a-a.min(); return a/max(a.max(), 1e-9)
def cloud(power=2., lo=2, hi=200, stretch=(1, 1), seed=0):
    """Noise that repeats: every wave fits the square a whole number of times."""
    q = np.random.RandomState(seed); fx = np.fft.fftfreq(N)*N*stretch[0]; fy = np.fft.fftfreq(N)*N*stretch[1]; f = np.hypot(*np.meshgrid(fx, fy)); k = np.where((f >= lo) & (f <= hi), np.maximum(f, 1)**(-power/1.0), 0); a = np.real(np.fft.ifft2(np.fft.fft2(q.randn(N, N))*k)); return (a-a.mean())/a.std()
def cells(n, seed, stretch=(1, 1), jitter=1.):
    """Distance to the nearest and second nearest of some points, and which one it is. The points repeat too."""
    q = np.random.RandomState(seed); g = int(round(n**.5)); p = (np.stack(np.meshgrid(np.arange(g), np.arange(g)), -1).reshape(-1, 2)+.5+(q.rand(g*g, 2)-.5)*jitter)/g; P = np.concatenate([p+(i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)])*stretch; d, i = cKDTree(P).query(np.stack([X*stretch[0], Y*stretch[1]], -1).reshape(-1, 2), 2); return d[:, 0].reshape(N, N)*g, d[:, 1].reshape(N, N)*g, (i[:, 0] % (g*g)).reshape(N, N)
def blur(a, s): return gaussian_filter(a, s*N/512, mode='wrap')
def warp(a, dx, dy): return map_coordinates(a, [(Y*N+dy*N) % N, (X*N+dx*N) % N], order=1, mode='grid-wrap')
def scratches(n, seed, long=(.05, .5), bend=.15):
    q = np.random.RandomState(seed); a = np.zeros((N, N))
    for _ in range(n):
        x, y, t, l, c, w = q.rand(), q.rand(), q.uniform(0, 6.28), q.uniform(*long), q.uniform(-bend, bend), q.uniform(.25, 1)**2; s = np.linspace(0, l, int(l*N*1.4)); th = t+c*s/l*6; px = (x+np.cumsum(np.cos(th))/N/1.4) % 1; py = (y+np.cumsum(np.sin(th))/N/1.4) % 1; f = np.sin(np.linspace(0, np.pi, len(s)))*w; np.maximum.at(a, ((py*N).astype(int) % N, (px*N).astype(int) % N), f)
    return blur(a, .55)
sm = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))
def metal(): return -scratches(520, 1)*1.1-scratches(60, 2, (.2, .8))*1.8+cloud(1.1, 3, 220, (1, 9), 3)*.055+cloud(2, 2, 30, seed=4)*.18, .5
def hammered(): a, b, i = cells(90, 5, jitter=.8); pit = np.clip(cloud(1., 10, 90, seed=6)-1.5, 0, 2); return a**2*2.0+cloud(1.6, 3, 240, seed=7)*.16-blur(pit, .7)*.5-scratches(160, 8)*.7, 1.0
def bone(): a, b, _ = cells(1200, 9, (1, .45)); w = cloud(2.2, 2, 20, seed=10)*.02; c = np.abs(warp(cloud(1.9, 2, 120, (3.4, 1), 11), w, w)); return -np.exp(-(c/.035)**2)*.85+cloud(1.5, 3, 230, (4, 1), 12)*.24-np.exp(-(a/.24)**2)*(cloud(2, 2, 12, seed=13) > .2)*.55, .8
def scales(): a, b, i = cells(400, 14, jitter=.55); q = np.random.RandomState(1).rand(4000)[i]; e = sm(.02, .34, b-a); return e*1.3+q*.22+(1-a)*.35+cloud(1.4, 6, 230, seed=15)*.07, 1.15
def skin(): a, b, i = cells(1600, 16, jitter=.95); f = np.abs(warp(cloud(2., 3, 60, (1, 2.6), 17), cloud(2, 2, 9, seed=18)*.012, 0)); return sm(0, .3, b-a)*.55-np.exp(-(f/.07)**2)*.7+cloud(1.7, 3, 200, seed=19)*.2, .9
def rock(): a, b, i = cells(64, 20, jitter=1); r = cloud(1.75, 2, 250, seed=21); c = np.abs(warp(cloud(1.9, 2, 90, seed=22), cloud(2, 2, 14, seed=23)*.01, 0)); q = np.random.RandomState(2).rand(4000)[i]; return r*.55+np.round(r*1.6)*.16-np.exp(-(c/.045)**2)*1.1+q*.35, 1.2
def bark(): w = cloud(2.2, 2, 14, seed=24)*.035; c = warp(cloud(1.55, 2, 230, (1, 7), 25), w, 0); g = np.abs(warp(cloud(1.9, 2, 60, (1, 6), 26), w*1.5, 0)); return c*.42-np.exp(-(g/.12)**2)*1.5, 1.2
def leaf(): a, b, i = cells(190, 27, jitter=1); a2, b2, _ = cells(2600, 28); return sm(0, .12, b-a)*.9+sm(0, .25, b2-a2)*.25+cloud(1.6, 3, 200, seed=29)*.1, .8
rows = []
for f in (metal, hammered, bone, scales, skin, rock, bark, leaf):
    h, k = f(); h = (h-np.median(h)); h /= np.percentile(np.abs(h), 96); gx = (np.roll(h, -1, 1)-np.roll(h, 1, 1))*.5*N/512; gy = (np.roll(h, -1, 0)-np.roll(h, 1, 0))*.5*N/512; s = np.percentile(np.hypot(gx, gy), 97)/k; n = np.stack([-gx/s, gy/s], -1); n /= np.maximum(1, np.linalg.norm(n, axis=-1, keepdims=True)/.95)
    cav = np.clip(.62+.38*norm(np.clip(h-blur(h, 9), -1.5, 1.5))*1.3-.12+np.clip(h, -1.2, 0)*.16, 0, 1); rows.append(np.concatenate([n*.5+.5, cav[..., None]], -1)); print(f.__name__, 'slope', round(float(np.hypot(*n.transpose(2, 0, 1)).mean()), 3), 'depth', round(float(cav.mean()), 3))
Image.fromarray((np.concatenate(rows)*255).round().astype(np.uint8)).save(OUT, quality=86, method=6)
