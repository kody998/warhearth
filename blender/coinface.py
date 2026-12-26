"""The two faces of the gang's gold coin, as one height picture: the wizard on the left, the skull on the right.
Used both by Blender (menuparts.py) and by the coins you can play with on the main menu. Usage: python coinface.py OUT.webp [size]"""
import sys, os, math, numpy as np
from PIL import Image, ImageDraw, ImageFilter
G = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets', 'gang'); K = 3; N = int(sys.argv[2]) if len(sys.argv) > 2 else 256; S = N*K
def face(name, w, dy, beads):
    y, x = np.mgrid[0:S, 0:S]; r = np.hypot(x-S/2+.5, y-S/2+.5)/(S/2); h = np.full((S, S), .30, np.float32)
    h += .42*np.clip((r-.84)/.03, 0, 1)-.10*np.clip((r-.96)/.04, 0, 1)                      # the raised rim
    d = Image.new('L', (S, S), 0); q = ImageDraw.Draw(d)
    for i in range(beads): a = i*2*math.pi/beads; cx, cy, b = S/2+S/2*.755*math.cos(a), S/2+S/2*.755*math.sin(a), S*.0125; q.ellipse((cx-b, cy-b, cx+b, cy+b), fill=255)
    h += .26*np.asarray(d.filter(ImageFilter.GaussianBlur(S*.003)), np.float32)/255
    i = Image.open(os.path.join(G, name)).convert('RGBA'); i = i.crop(i.getchannel('A').getbbox()); k = w*S/max(i.size); i = i.resize((round(i.width*k), round(i.height*k)), Image.LANCZOS); a = np.asarray(i.filter(ImageFilter.GaussianBlur(S*.004)), np.float32)/255; L = (a[..., :3]@[.3, .59, .11]); al = a[..., 3]; lo, hi = np.percentile(L[al > .5], (4, 97)); L = np.clip((L-lo)/(hi-lo), 0, 1)
    X, Y = (S-i.width)//2, (S-i.height)//2+round(dy*S); p = h[Y:Y+i.height, X:X+i.width]; h[Y:Y+i.height, X:X+i.width] = p*(1-al)+(.16+.72*L**.8)*al
    im = Image.fromarray((np.clip(h, 0, 1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(S*.0025)).resize((N, N), Image.LANCZOS); return im
o = Image.new('L', (2*N, N)); o.paste(face('purple.webp', .6, -.01, 40), (0, 0)); o.paste(face('orb.webp', .72, 0, 0), (N, 0)); o.convert('RGB').save(sys.argv[1], quality=88, method=6); print(sys.argv[1], o.size, os.path.getsize(sys.argv[1]))
