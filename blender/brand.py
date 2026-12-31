"""Everything that carries the game's mark: the app icon, the default playmat and the printed sleeve, from the drawing menuparts.py makes.
Usage: python brand.py mark.png"""
import sys, os, numpy as np
from PIL import Image, ImageDraw, ImageFilter
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/assets/'); mark = Image.open(sys.argv[1]).convert('RGBA'); rng = np.random.default_rng(5)
def noise(w, h, s): n = Image.fromarray((rng.random((max(2, h//s), max(2, w//s)))*255).astype('u1')).resize((w, h), Image.BICUBIC); return np.asarray(n, 'f4')/255-.5
def cloth(w, h, mid, edge, k=1.0):      # dark felt, lighter in the middle, with a weave you only see up close
    y, x = np.mgrid[0:h, 0:w].astype('f4'); r = np.clip(np.hypot((x/w-.5)*w/h, y/h-.5)/(.62*k), 0, 1)[..., None]; a = np.array(mid)*(1-r)+np.array(edge)*r
    a = a*(1+(noise(w, h, 90)*.34+noise(w, h, 22)*.16+(rng.random((h, w))-.5)*.16)[..., None]+(((x.astype(int)+y.astype(int)) % 4 < 2)*.05-.025)[..., None]); return Image.fromarray(a.clip(0, 255).astype('u1')).convert('RGBA')
def lay(im, size, cx, cy, soft=.05, dark=.85, dim=1.0):
    m = mark.resize((size, size), Image.LANCZOS); s = Image.new('RGBA', im.size); s.paste((0, 0, 0, round(255*dark)), (cx-size//2, cy-size//2+round(size*.03)), m.getchannel('A')); im = Image.alpha_composite(im, s.filter(ImageFilter.GaussianBlur(size*soft)))
    if dim < 1: a = np.asarray(m).astype('f4'); a[..., :3] *= dim; m = Image.fromarray(a.astype('u1'))
    t = Image.new('RGBA', im.size); t.paste(m, (cx-size//2, cy-size//2)); return Image.alpha_composite(im, t)
K = 3
def lines(im, draw):                    # thin bronze lines, drawn big and brought down so they're smooth
    w, h = im.size; l = Image.new('RGBA', (w*K, h*K)); draw(ImageDraw.Draw(l), K); return Image.alpha_composite(im, l.resize((w, h), Image.LANCZOS))
BR = (150, 111, 58, 255)
# the playmat
w, h = 1200, 700; im = cloth(w, h, (47, 55, 66), (15, 18, 23), 1.05); cx, cy = w//2, h//2
def deco(d, k):
    d.rounded_rectangle((22*k, 22*k, (w-22)*k, (h-22)*k), 14*k, outline=BR, width=3*k); d.rounded_rectangle((31*k, 31*k, (w-31)*k, (h-31)*k), 9*k, outline=(110, 82, 44, 190), width=k)
    for r, q, b in ((292, 200, 2), (300, 120, 1)): d.ellipse(((cx-r)*k, (cy-r)*k, (cx+r)*k, (cy+r)*k), outline=(*BR[:3], q), width=b*k)
    for i in range(120):
        a = i*np.pi/60; r0, r1 = 304, (322 if i % 10 == 0 else 311); d.line([((cx+r*np.cos(a))*k, (cy+r*np.sin(a))*k) for r in (r0, r1)], fill=(*BR[:3], 150), width=round(1.6*k))
    for s in (-1, 1): d.line([((cx+s*330)*k, cy*k), ((cx+s*(w/2-60))*k, cy*k)], fill=(*BR[:3], 150), width=round(1.6*k)); x = cx+s*(w/2-60); d.polygon([(x*k, (cy-9)*k), ((x+7)*k, cy*k), (x*k, (cy+9)*k), ((x-7)*k, cy*k)], fill=BR)
im = lay(lines(im, deco), 500, cx, cy, dim=.94).convert('RGB'); im.save(A+'mats/gang.jpg', quality=88); small = Image.open(A+'mats/s/payday.jpg').size; im.resize(small, Image.LANCZOS).save(A+'mats/s/gang.jpg', quality=84)
# the sleeve
w, h = 488, 680; im = cloth(w, h, (58, 24, 20), (20, 7, 7), 1.15)
def deco(d, k):
    d.rounded_rectangle((0, 0, w*k-1, h*k-1), 20*k, outline=(10, 7, 6, 255), width=13*k); d.rounded_rectangle((21*k, 21*k, (w-21)*k, (h-21)*k), 14*k, outline=BR, width=4*k); d.rounded_rectangle((32*k, 32*k, (w-32)*k, (h-32)*k), 9*k, outline=(*BR[:3], 170), width=round(1.5*k))
    for sy in (-1, 1):
        y = h/2+sy*238; d.line([((w/2-118)*k, y*k), ((w/2-20)*k, y*k)], fill=BR, width=2*k); d.line([((w/2+20)*k, y*k), ((w/2+118)*k, y*k)], fill=BR, width=2*k); d.polygon([(w/2*k, (y-15)*k), ((w/2+11)*k, y*k), (w/2*k, (y+15)*k), ((w/2-11)*k, y*k)], fill=BR)
    for sx in (-1, 1):
        for sy in (-1, 1): d.arc([((w/2+sx*(w/2-32))-46)*k, ((h/2+sy*(h/2-32))-46)*k, ((w/2+sx*(w/2-32))+46)*k, ((h/2+sy*(h/2-32))+46)*k], *{(-1, -1): (0, 90), (1, -1): (90, 180), (1, 1): (180, 270), (-1, 1): (270, 360)}[sx, sy], fill=BR, width=2*k)
lay(lines(im, deco), 400, w//2, h//2, dim=.96).convert('RGB').save(A+'gang/back.jpg', quality=90)
# the app icon: phones round its corners themselves
from PIL import ImageEnhance
im = cloth(512, 512, (62, 70, 82), (14, 16, 20), 1.1); mark = ImageEnhance.Brightness(ImageEnhance.Color(mark).enhance(1.12)).enhance(1.32); lay(im, 502, 256, 256, .035).convert('RGB').save(A+'icon.png', optimize=True)
