"""Develops a rendered EXR like a photograph: lens blur, glow around flames, film curve, colour grade.
Usage: python develop.py in.exr out.(png|webp|jpg) exposure blur glow width quality [wrap]"""
import sys, numpy as np, bpy
from PIL import Image, ImageFilter
src, out, ev, blur, glow, width, q = sys.argv[1], sys.argv[2], *map(float, sys.argv[3:8]); wrap = len(sys.argv) > 8
im = bpy.data.images.load(src); W, H = im.size; a = np.empty(W*H*4, np.float32); im.pixels.foreach_get(a); a = a.reshape(H, W, 4)[::-1, :, :3].copy()
def conv(x, k):
    p = k.shape[0]//2; X = np.pad(x, ((p, p), (p, p), (0, 0)), 'edge')
    if wrap: X = np.pad(np.pad(x, ((0, 0), (p, p), (0, 0)), 'wrap'), ((p, p), (0, 0), (0, 0)), 'edge')
    h, w = X.shape[:2]; F = np.fft.rfft2(k, (h, w)); o = np.empty_like(x)
    for c in range(3): o[..., c] = np.fft.irfft2(np.fft.rfft2(X[..., c]) * F, (h, w))[2*p:2*p+x.shape[0], 2*p:2*p+x.shape[1]]
    return np.maximum(o, 0)
def disc(r): n = int(np.ceil(r)); y, x = np.mgrid[-n:n+1, -n:n+1]; k = np.clip(r+.5-np.hypot(x, y), 0, 1)*(1+.5*(np.hypot(x, y)/max(r, 1))**4); return k/k.sum()
def soft(r): n = int(r*3); y, x = np.mgrid[-n:n+1, -n:n+1]; k = np.exp(-(x*x+y*y)/(2*(r*.45)**2))*.7+np.exp(-np.hypot(x, y)/r*1.6)*.12; return k/k.sum()
if blur > .3: a = conv(np.minimum(a, 60), disc(blur*W/6144))
if glow > 0: b = np.maximum(a-1.1, 0); a = a + conv(np.minimum(b, 20), soft(max(3, 60*W/6144)))*glow
a *= 2**ev; L = a @ np.array([.2126, .7152, .0722], np.float32); a = L[..., None]+(a-L[..., None])*1.06
a = np.clip((a*(2.51*a+.03))/(a*(2.43*a+.59)+.14), 0, 1); a = np.where(a <= .0031308, a*12.92, 1.055*np.power(np.maximum(a, 1e-6), 1/2.4)-.055)
i = Image.fromarray((np.clip(a, 0, 1)*255+.5).astype('uint8'))
if width and width != W: i = i.resize((int(width), round(H*width/W)), Image.LANCZOS)
i.save(out, quality=int(q), **({'method': 6} if out.endswith('webp') else {})); print(out, i.size)
