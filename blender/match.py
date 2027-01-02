"""Gives the big doors exactly the colours and the light of the first ones, and cuts them to size. What is broad comes from the old picture, what is fine from the new one.
Usage: python match.py OLD.webp NEW_DIR DOTS OUT_DIR"""
import sys, os, glob, numpy as np, bpy
from PIL import Image
from scipy.ndimage import gaussian_filter as blur
OLD, DIR, DOTS, OUT = sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4]; W, H = 10, 12; w, h = round(W*DOTS), round(H*DOTS)
lin = lambda x: np.where(x <= .04045, x/12.92, ((x+.055)/1.055)**2.4); enc = lambda x: np.where(x <= .0031308, x*12.92, 1.055*np.power(np.maximum(x, 1e-6), 1/2.4)-.055)
new = np.zeros((h, w, 3), 'f4')
for f in glob.glob(DIR+'/*_*_*_*.png'):
    x0, x1, y0, y1 = map(float, os.path.basename(f)[:-4].split('_')); i = bpy.data.images.load(f); a = np.empty(i.size[0]*i.size[1]*4, 'f4'); i.pixels.foreach_get(a); a = a.reshape(i.size[1], i.size[0], 4)[::-1, :, :3]; r, c = round((6-y1)*DOTS), round((x0+5)*DOTS); k = new[r:r+a.shape[0], c:c+a.shape[1]]; k[:] = a[:k.shape[0], :k.shape[1]]; bpy.data.images.remove(i)
old = Image.open(OLD).convert('RGB'); K = old.width/W; small = np.stack([np.asarray(Image.fromarray(new[..., c]).resize(old.size, Image.BOX)) for c in range(3)], -1); o = lin(np.asarray(old, 'f4')/255); gain = np.empty_like(o)
X, Y = np.meshgrid((np.arange(old.width)+.5)/K-5, 6-(np.arange(old.height)+.5)/K); away = np.full(X.shape, 9.)                 # a stone's colour must not run into the metal round it
for i in range(5): t = np.pi/2-i*2*np.pi/5; away = np.minimum(away, np.hypot(X-2.325*np.cos(t), Y-.02-2.325*np.sin(t)))
gem = away < .335; metal, glass = (away > .43).astype('f4'), (away < .29).astype('f4')                                                            # the setting round each stone takes its colour from the metal further out
def broad(was, now, r):                                                                                                                            # how much brighter the old one is round each spot, colour by colour
    out = np.empty_like(was)
    for c in range(3): parts = [(blur(was[..., c]*m, r*K)/(blur(m, r*K)+1e-4)+.002)/(blur(now[..., c]*m, r*K)/(blur(m, r*K)+1e-4)+.002) for m in (metal, glass)]; out[..., c] = np.where(gem, parts[1], parts[0])
    return np.stack([np.asarray(Image.fromarray(np.clip(out[..., c], .35, 2.8).astype('f4')).resize((w, h), Image.BICUBIC)) for c in range(3)], -1)
down = lambda a: np.stack([np.asarray(Image.fromarray(a[..., c].astype('f4')).resize(old.size, Image.BOX)) for c in range(3)], -1)
a = new*broad(o, small, .17); a = np.clip(enc(np.clip(a, 0, None)), 0, None)                                                                      # first as light ...
for r in (.17, .1): a = a*broad(np.asarray(old, 'f4')/255, down(a), r)                                                                            # ... then as the eye sees it: fine glints mustn't be paid for with a duller surface
a = np.where(a > .88, .88+.12*np.tanh((a-.88)/.12), a); i = Image.fromarray((np.clip(a, 0, 1)*255+.5).astype('u1')); print('master', i.size)
for name, x, y0, y1, height, q in (('gates', 5, -3.36, 3.36, 2352, 87), ('gates-m', 5, -6, 6, 2640, 84), ('gates-p', 3.4, -6, 6, 2868, 86)):
    c = i.crop((round((5-x)*DOTS), round((6-y1)*DOTS), round((5+x)*DOTS), round((6-y0)*DOTS))); s = min(1, height/c.height); c = c.resize((round(c.width*s), round(c.height*s)), Image.LANCZOS) if s < 1 else c; c.save(f'{OUT}/{name}.webp', quality=q, method=6); print(name, c.size, os.path.getsize(f'{OUT}/{name}.webp')//1024, 'KB')
c = i.resize((500, 600), Image.LANCZOS); c.save(OUT+'/gates-s.webp', quality=60, method=6); print('gates-s', os.path.getsize(OUT+'/gates-s.webp')//1024, 'KB')
