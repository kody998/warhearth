"""The coins on the table: a five-pointed star with five stones on one side, a sword in a laurel on the other. Used both by Blender
(menuparts.py) and by the coins you can play with on the main menu. Usage: python coinface.py OUT.webp [size]"""
import sys, os, math, numpy as np
from PIL import Image, ImageDraw, ImageFilter
K = 4; N = int(sys.argv[2]) if len(sys.argv) > 2 else 256; S = N*K; T = 2*math.pi
def lift(draw, soft):     # a flat shape, rounded off like something pressed by a die
    d = Image.new('L', (S, S), 0); draw(ImageDraw.Draw(d)); a = np.asarray(d, np.float32)/255; b = np.asarray(d.filter(ImageFilter.GaussianBlur(S*soft)), np.float32)/255; return np.clip(a*(.35+.75*b), 0, 1)
def pol(r, a): return (S/2+S/2*r*math.cos(a), S/2+S/2*r*math.sin(a))
def face(parts, beads):
    y, x = np.mgrid[0:S, 0:S]; r = np.hypot(x-S/2+.5, y-S/2+.5)/(S/2); h = np.full((S, S), .28, np.float32); h += .44*np.clip((r-.84)/.03, 0, 1)-.10*np.clip((r-.96)/.04, 0, 1)
    h += .24*lift(lambda q: [q.ellipse((cx-S*.0125, cy-S*.0125, cx+S*.0125, cy+S*.0125), fill=255) for cx, cy in (pol(.76, i*T/beads) for i in range(beads))], .004)
    for d, up, soft in parts: h = np.maximum(h, .28+up*lift(d, soft)*(lift(d, soft) > .02))
    return Image.fromarray((np.clip(h, 0, 1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(S*.0022)).resize((N, N), Image.LANCZOS)
def star(q):
    P = [pol(.56, -T/4+i*T/5) for i in range(5)]; w = int(S*.026)
    for i in range(5): q.line([P[i], P[(i+2) % 5]], fill=255, width=w)
def ring(q): b = S*.29; q.ellipse((S/2-b, S/2-b, S/2+b, S/2+b), outline=255, width=int(S*.014))
def stones(q):
    for i in range(5): x, y = pol(.58, -T/4+i*T/5); b = S*.055; q.ellipse((x-b, y-b, x+b, y+b), fill=255)
def core(q): q.polygon([pol(.13 if i % 2 else .2, -T/4+i*T/16) for i in range(16)], fill=255)
def blade(q):
    c = S/2; w = S*.032; q.polygon([(c, S*.17), (c+w, S*.25), (c+w*.8, S*.62), (c-w*.8, S*.62), (c-w, S*.25)], fill=255)
def hilt(q):
    c = S/2; q.rounded_rectangle((c-S*.115, S*.615, c+S*.115, S*.65), S*.016, fill=255); q.rounded_rectangle((c-S*.018, S*.65, c+S*.018, S*.77), S*.012, fill=255); q.ellipse((c-S*.032, S*.755, c+S*.032, S*.819), fill=255)
def laurel(q):
    for d in (-1, 1):
        for i in range(8):
            a = T/4+d*(.42+i*.29); x, y = pol(.52, a); t = a+d*T/4
            for s in (-1, 1): b = t+s*.62; L, W = S*.075, S*.02; ex, ey = x+L*math.cos(b), y+L*math.sin(b); nx, ny = -math.sin(b)*W, math.cos(b)*W; mx, my = (x+ex)/2, (y+ey)/2; q.polygon([(x, y), (mx+nx, my+ny), (ex, ey), (mx-nx, my-ny)], fill=255)
        q.line([pol(.52, T/4+d*(.3+i*.06)) for i in range(38)], fill=255, width=int(S*.01))
o = Image.new('L', (2*N, N)); o.paste(face([(ring, .22, .01), (star, .38, .012), (stones, .62, .02), (core, .55, .02)], 40), (0, 0)); o.paste(face([(laurel, .4, .01), (blade, .6, .012), (hilt, .6, .012)], 0), (N, 0)); o.convert('RGB').save(sys.argv[1], quality=88, method=6); print(sys.argv[1], o.size, os.path.getsize(sys.argv[1]))
