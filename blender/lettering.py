"""The game's name, in letters drawn for it: flared strokes and sharp spurs, in the manner of old card game logos, cut like chiselled gold.
Usage: python lettering.py OUT.webp [height]"""
import sys, math, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as blur
PX = 460                                               # how many dots a letter's height is drawn with
class Pen:
    """Draws one letter on its own sheet. y goes up, 0 is the line it stands on and 1 the top of a capital."""
    def __init__(s, w): s.w = w; s.im = Image.new('L', (int((w+1)*PX), int(2.2*PX)), 0); s.d = ImageDraw.Draw(s.im)
    def at(s, p): return ((p[0]+.5)*PX, (1.6-p[1])*PX)
    def poly(s, P, v=255): s.d.polygon([s.at(p) for p in P], fill=v)
    def stroke(s, a, b, wa, wm, wb, ca=.05, cb=.05, reach=.42):      # half widths at the start, the waist and the end; ca and cb: how deep the ends are cupped
        n = 60; ax, ay = a; L = math.hypot(b[0]-ax, b[1]-ay); u = ((b[0]-ax)/L, (b[1]-ay)/L); v = (-u[1], u[0]); w = lambda t: wm+(wa-wm)*max(0, 1-t/reach)**2.6+(wb-wm)*max(0, 1-(1-t)/reach)**2.6
        q = lambda t, k: (ax+u[0]*L*t+v[0]*k, ay+u[1]*L*t+v[1]*k); one = [q(i/n, w(i/n)) for i in range(n+1)]; two = [q(i/n, -w(i/n)) for i in range(n, -1, -1)]
        cup = lambda t, k, c, d: [q(t+d*c/L*(1-(2*i/12-1)**2), k*(1-2*i/12)) for i in range(1, 12)]; s.poly(one+cup(1, wb, cb, -1)+two+cup(0, -wa, ca, 1))
    def curve(s, f, n=90): s.poly([f(i/n) for i in range(n+1)])
def egg(cx, cy, rx, ry, tilt=0, p=.12):                # an oval that comes to a slight point at the top and the bottom
    def f(t): a = 2*math.pi*t; x, y = rx*math.sin(a)*(1-p*abs(math.cos(a))**3), ry*math.cos(a)*(1+p*.55*abs(math.cos(a))**9); c, d = math.cos(tilt), math.sin(tilt); return (cx+x*c-y*d, cy+x*d+y*c)
    return f
def M():
    p = Pen(1.16); p.stroke((.2, 0), (.21, .98), .185, .085, .12, .055, 0); p.stroke((.97, 0), (.95, .98), .2, .108, .12, .055, 0); p.poly([(-.06, 1.13), (.1, .98), (.13, .8), (.36, .9), (.33, 1.0), (.2, 1.02)]); p.poly([(1.24, 1.13), (1.06, .98), (1.03, .8), (.8, .9), (.83, 1.0), (.96, 1.02)])
    p.poly([(.12, 1.03), (.35, 1.0), (.66, .3), (.585, -.2), (.5, .16)]); p.poly([(1.04, 1.03), (.84, .97), (.585, .36), (.585, -.2), (.67, .2)]); return p, 1.16
def A():
    p = Pen(.86); p.stroke((.12, 0), (.40, 1.0), .145, .048, .05, .045, 0); p.stroke((.76, 0), (.43, 1.0), .175, .1, .075, .05, 0); p.poly([(.24, 1.1), (.4, 1.03), (.53, .98), (.5, .8), (.34, .86)]); p.poly([(.14, .3), (.22, .37), (.62, .35), (.72, .42), (.66, .27), (.24, .28)]); return p, .88
def N():
    p = Pen(.94); p.stroke((.16, 0), (.17, .97), .15, .055, .1, .045, 0); p.stroke((.84, .02), (.82, 1.0), .05, .055, .155, 0, .045); p.poly([(-.05, 1.1), (.13, .97), (.32, 1.0), (.62, .52), (.87, .2), (.89, -.16), (.72, .08), (.38, .52), (.12, .86)]); return p, .98
def O():
    p = Pen(.9); p.curve(egg(.45, .5, .47, .53)); p.s = p.d; p.d.polygon([p.at(egg(.455, .5, .265, .41, -.17, .2)(i/90)) for i in range(91)], fill=0); return p, .9
def B():
    p = Pen(.8); half = lambda cx, cy, rx, ry, q: [(cx+rx*math.cos(a)*(1-q*abs(math.sin(a))**6), cy+ry*math.sin(a)) for a in np.linspace(-math.pi/2, math.pi/2, 60)]
    p.poly([(.1, .5)]+half(.3, .255, .5, .275, .0)+[(.1, .53)]); p.poly([(.1, .47)]+half(.3, .76, .42, .25, .0)+[(.1, 1.01)]); p.poly([(.1, -.02), (.3, -.02), (.3, 1.01), (.1, 1.01)])
    p.poly(half(.3, .265, .29, .195, .0), 0); p.poly(half(.3, .755, .235, .165, .0), 0); p.poly([(.24, .46), (.44, .475), (.7, .54), (.44, .585), (.24, .58)]); p.stroke((.2, 0), (.2, 1.0), .165, .1, .165, .02, .02); p.poly([(-.09, 1.1), (.08, .97), (.2, .86), (.34, 1.01), (.12, 1.02)]); p.poly([(-.09, -.1), (.08, .03), (.2, .14), (.34, -.02), (.12, -.03)]); return p, .82
WORD = [(M, 1.34, -.2), (A, 1, 0), (N, 1, 0), (A, 1, 0), None, (M, 1.34, -.2), (O, 1, 0), (B, 1, 0)]; KERN = {('M', 'A'): -.06, ('A', 'N'): .0, ('N', 'A'): -.02, ('M', 'O'): .02, ('O', 'B'): .1}
def word():
    W = int(9.4*PX); H = int(2.1*PX); sheet = np.zeros((H, W), 'u1'); x = .35; last = None
    for g in WORD:
        if g is None: x += .34; last = None; continue
        f, k, dy = g; p, w = f(); x += KERN.get((last, f.__name__), .04) if last else 0; im = p.im.resize((round(p.im.width*k), round(p.im.height*k)), Image.LANCZOS); ox = round((x-.5*k)*PX); oy = round((1.62-dy-1.6*k)*PX); a = np.asarray(im); y0, x0 = max(0, oy), max(0, ox); part = a[y0-oy:y0-oy+H-y0, x0-ox:x0-ox+W-x0]; sheet[y0:y0+part.shape[0], x0:x0+part.shape[1]] = np.maximum(sheet[y0:y0+part.shape[0], x0:x0+part.shape[1]], part); x += w*k; last = f.__name__
    ys, xs = np.nonzero(sheet > 127); m = 46; return np.pad(sheet[ys.min():ys.max()+1, xs.min():xs.max()+1], m)
def metal(mask):
    a = blur(mask.astype('f4')/255, 1.2); inn = a > .5; d = edt(inn); h, w = a.shape; top = 30.0                          # the letter rises from its edge to a ridge down the middle
    z = np.minimum(d, top)+np.maximum(0, np.minimum(d-top, 40))*.28; z = blur(z, 1.6); gy, gx = np.gradient(z); nz = 1/np.sqrt(gx*gx+gy*gy+1); nx, ny = -gx*nz, -gy*nz
    lit = lambda x, y, q: np.clip((nx*x+ny*y+nz*q)/math.sqrt(x*x+y*y+q*q), 0, 1); key, fill, rim = lit(-.55, -.8, .62), lit(.7, .1, .5), lit(.35, .9, .35); t = np.linspace(0, 1, h)[:, None]
    rng = np.random.default_rng(3); g = lambda s: blur(rng.random((h, w)).astype('f4')-.5, s)*s*3.2; grain = g(2.2)*.05+g(14)*.09+g(50)*.10; base = np.array([.86, .69, .42])*(1-t[..., None])+np.array([.63, .43, .20])*t[..., None]
    v = .34+1.2*key**1.25+.28*fill+.12*rim+grain; c = base*v[..., None]+np.array([1, .93, .74])*(key**14*.62)[..., None]+np.array([.9, .5, .2])*(rim**9*.22)[..., None]; c *= (1-.5*np.exp(-d/5))[..., None]
    out = edt(~inn); line = np.clip((15-out)/2, 0, 1); al = np.clip(a*1.0, 0, 1); al = np.clip((al-.35)/.3, 0, 1)[..., None]; rgb = np.array([.055, .04, .03])*(1-al)+np.clip(c, 0, 1)*al; return Image.fromarray((np.dstack([np.clip(rgb, 0, 1), np.maximum(line, al[..., 0])])*255+.5).astype('u1'))
if __name__ == '__main__':
    im = metal(word()); H = int(sys.argv[2]) if len(sys.argv) > 2 else 260; im = im.resize((round(im.width*H/im.height), H), Image.LANCZOS); im.save(sys.argv[1], **({'quality': 92, 'method': 6} if sys.argv[1].endswith('webp') else {})); print(im.size)
