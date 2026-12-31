"""The prizes: paintings that move. For each one a small map says what drifts and where to, what glows, ripples, flashes, throws sparks or gleams,
and the page does the rest (public/js/living.js). A card back is a piece of the same painting in our own frame, with the seal on it.
Usage: python living.py ASSETS_DIR [name[,name]]
A map is three pictures side by side: drift x, drift y, glow | ripple, flash, sparks | gleam, -, -"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
from scipy.ndimage import gaussian_filter as blur
A = sys.argv[1]; OUT = os.path.join(A, 'living'); W, H = 960, 560; os.makedirs(OUT, exist_ok=True)
Y, X = np.mgrid[0:H, 0:W]; X = (X+.5)/W; Y = (Y+.5)/H
def poly(pts, soft=.012):
    m = Image.new('L', (W, H)); ImageDraw.Draw(m).polygon([(x*W, y*H) for x, y in pts], fill=255); return blur(np.asarray(m, float)/255, soft*W)
def dot(x, y, r, soft=.35): d = np.hypot(X-x, (Y-y)*H/W)/r; return np.clip((1+soft-d)/(2*soft), 0, 1)
def line(pts, w, soft=.008):
    m = Image.new('L', (W, H)); ImageDraw.Draw(m).line([(x*W, y*H) for x, y in pts], fill=255, width=int(w*W), joint='curve'); return blur(np.asarray(m, float)/255, soft*W)
def box(a, b, c, d, soft=.012): return poly([(a, b), (c, b), (c, d), (a, d)], soft)
def swirl(x, y, r, k=1): dx, dy = X-x, (Y-y)*H/W; d = np.hypot(dx, dy)+1e-6; f = np.exp(-(d/r)**2*1.2)*np.clip(d/(r*.35), 0, 1)*k; return np.stack([-dy/d*f, dx/d*f])
class Map:
    def __init__(s, name):
        s.im = Image.open(f'{A}/mats/{name}.jpg').convert('RGB'); a = np.asarray(s.im.resize((W, H), 3), float)/255; s.r, s.g, s.b = a[..., 0], a[..., 1], a[..., 2]; s.lum = a.mean(2)
        s.flow = np.zeros((2, H, W)); s.glow = np.zeros((H, W)); s.ripple = s.glow.copy(); s.flash = s.glow.copy(); s.spark = s.glow.copy(); s.gleam = s.glow.copy()
    hot = property(lambda s: blur(np.clip((s.r-s.b-.22)*3.2, 0, 1)*np.clip((s.r-.32)*3, 0, 1), 1.6))
    def drift(s, m, x, y): s.flow = s.flow*(1-m)+np.stack([np.full((H, W), float(x)), np.full((H, W), float(y))])*m
    def still(s, m): s.flow *= 1-np.clip(m, 0, 1)
# ---- what moves in each one, in tenths of the painting from the top left corner
def vesuvius(p):
    sky = poly([(0, 0), (1, 0), (1, .38), (.93, .4), (.8, .42), (.77, .5), (.8, .62), (.79, .74), (.6, .675), (.38, .585), (.35, .5), (.32, .425), (.29, .425), (.2, .53), (.12, .41), (.03, .35), (0, .38)])
    p.drift(sky, .75, -.18); p.drift(poly([(.42, .0), (.62, 0), (.62, .5), (.36, .57), (.35, .45), (.42, .33)], .03)*sky, .35, -.75); p.drift(poly([(.19, 0), (.38, 0), (.37, .2), (.345, .42), (.29, .42), (.23, .22)], .014), .05, -1.25)
    p.still(dot(.847, .145, .035)); p.glow = p.hot*np.clip(poly([(.18, 0), (.4, 0), (.38, .3), (.34, .43), (.28, .43)], .02)*1+line([(.33, .45), (.38, .6), (.5, .65), (.6, .7), (.72, .74), (.85, .79)], .05, .02)*1.1+.35, 0, 1)
    p.spark = poly([(.12, 0), (.46, 0), (.4, .3), (.335, .44), (.285, .44), (.2, .3)], .03); p.flash = sky*.3
def lava(p):
    smoke = poly([(.08, 0), (.64, 0), (.7, .14), (.68, .28), (.64, .4), (.6, .52), (.56, .62), (.3, .67), (.14, .57), (.05, .605), (.035, .56), (.14, .37), (.05, .14), (.06, .06)])
    p.drift(box(.66, 0, 1, .27, .04), .35, 0); p.drift(smoke, .28, -1.05); f = blur(np.random.default_rng(4).normal(size=(H, W)), 46); f /= abs(f).max(); p.flow[0] += smoke*f*1.0
    p.glow = p.hot*np.clip(poly([(.02, .08), (.1, .08), (.18, .34), (.3, .46), (.52, .3), (.62, .62), (.68, .68), (.4, .74), (.1, .64), (.08, .55)], .03)*1.2, 0, 1); p.spark = poly([(.1, .2), (.55, .1), (.6, .66), (.3, .7), (.1, .6)], .05)
def shipwreck(p):
    mast = np.clip(line([(.33, .21), (.5, .37), (.66, .56), (.8, .68)], .045)+line([(.47, .33), (.56, .33), (.65, .4)], .03)+line([(.51, .52), (.63, .47), (.7, .5)], .06)+poly([(.42, .3), (.7, .45), (.7, .62), (.5, .55)], .02)*.75+poly([(.83, .48), (.93, .47), (.93, .63), (.83, .63)], .01), 0, 1)
    sky = poly([(.21, 0), (1, 0), (1, .61), (.48, .61), (.42, .38), (.2, .33), (.23, .2)]); p.drift(sky, .95, .06); p.still(mast)
    sea = poly([(.27, .635), (1, .635), (1, .7), (.94, .71), (.86, .77), (.72, .74), (.69, .81), (.63, .87), (.3, .83), (.27, .74)]); sea *= 1-mast*.7; p.drift(sea, .55, .12); p.ripple = sea*.9*(1-np.clip(line([(.575, .63), (.545, .7), (.52, .84)], .055)+box(.53, .78, .61, .9)+box(.27, .75, .34, .87)+box(.35, .8, .49, .87), 0, 1))
    p.drift(poly([(.07, .7), (.08, .57), (.1, .45), (.14, .37), (.22, .4), (.225, .52), (.14, .57), (.11, .72)], .014), .16, -.85); p.flash = np.clip(sky*.42+poly([(.7, .28), (1, .26), (1, .6), (.7, .58)], .04)*.9, 0, 1)*(1-mast*.5); p.glow = p.hot*poly([(.72, .28), (.95, .28), (.95, .6), (.72, .56)], .04)*.55
def moonlight(p):
    ship = np.clip(poly([(.79, .18), (.83, .2), (.87, .42), (.93, .58), (.88, .8), (.74, .8), (.72, .57), (.76, .3)], .014)+box(.57, .58, .68, .78, .01)+box(.9, .63, .95, .78, .01), 0, 1)
    sky = poly([(0, 0), (1, 0), (1, .72), (.3, .72), (.26, .55), (.28, .32), (.2, .18), (.09, .16), (.06, .27), (0, .28)]); p.drift(sky, .85, -.05); p.still(ship); p.still(dot(.54, .55, .024)); p.flow *= 1-.75*box(.2, .6, 1, .75, .03)
    sea = poly([(.24, .79), (.9, .79), (1, .78), (1, .85), (.86, .87), (.72, .86), (.68, .9), (.55, .93), (.45, .95), (.36, .92), (.2, .86)]); p.ripple = sea*(1-ship*.8)*(1-np.clip(line([(.445, .815), (.35, .95)], .06)+box(.89, .79, .96, .9)+line([(.7, .83), (.74, .87)], .04), 0, 1)); p.drift(sea, .18, 0)
    fire = poly([(.03, .68), (.17, .68), (.16, .85), (.135, .93), (.1, .93)], .02); p.drift(fire, .2, -.8); p.glow = np.clip(p.hot*poly([(0, .68), (.18, .68), (.18, .98), (0, .98)], .03)*1.3+dot(.54, .55, .1, .9)*.22, 0, 1); p.spark = poly([(.07, .6), (.17, .6), (.14, .94), (.09, .94)], .02)
def twilight(p):
    tree = np.clip(poly([(.78, .18), (.84, .2), (1, .2), (1, 1), (.7, .64), (.72, .55), (.79, .5), (.72, .42)], .02), 0, 1)
    sky = poly([(0, 0), (1, 0), (1, .6), (.7, .63), (.5, .62), (.2, .62), (.1, .62), (.02, .52), (0, .5)]); p.drift(sky, .95, -.55); p.flow *= 1-.65*box(-.1, .5, 1.1, .64, .04); p.still(tree); p.glow = p.hot*sky*(1-tree)*.62
    sea = poly([(.18, 1), (.24, .91), (.4, .875), (.46, .85), (.53, .85), (.52, .93), (.56, 1)], .008); p.ripple = sea*(1-box(.26, .92, .31, 1, .006)); p.drift(sea, .2, 0); p.glow += sea*.22
def stormdragon(p):
    body = np.clip(line([(0, .44), (.05, .35), (.1, .335), (.16, .37), (.2, .46)], .075)+line([(.5, .0), (.44, .1), (.42, .28), (.42, .38), (.5, .33), (.53, .42), (.5, .55)], .11)+line([(.42, .22), (.52, .12), (.55, .13), (.5, .25)], .06)+line([(.36, .2), (.33, .3), (.3, .42), (.36, .45), (.28, .47)], .05)+line([(.52, .23), (.62, .21), (.6, .3), (.55, .32)], .045)+line([(1, .45), (.94, .52), (1, .62)], .08)+line([(.95, .28), (.82, .27), (.84, .33)], .09)+poly([(.68, .5), (.74, .45), (.84, .43), (.94, .24), (.96, .26), (.9, .5), (.86, .6), (.72, .56), (.69, .55)], .012)+line([(.68, .72), (.74, .8), (.79, .73)], .05)+line([(.68, .86), (.75, .78), (.88, .68)], .05), 0, 1)
    whisker = np.clip(line([(.66, .3), (.71, .33), (.67, .4), (.7, .47)], .018)+line([(.58, .54), (.61, .6), (.6, .66), (.69, .62), (.74, .55)], .018), 0, 1)
    f = np.stack([np.full((H, W), .5), np.zeros((H, W))])*np.clip((Y-.62)*4, .25, 1)+swirl(.125, .55, .11, 1.5)+swirl(.31, .58, .13, -1.7)+swirl(.86, .1, .1, -1.5)+swirl(.44, .68, .12, 1)+swirl(.6, .42, .08, 1); p.flow = f
    p.still(np.clip(body*1.2, 0, 1)); p.still(whisker); p.still(sum(line([(x, 0), (x, 1)], .02, .006) for x in (.191, .435, .677, .918))); p.glow = np.clip(dot(.803, .502, .013, .5)+dot(.7735, .489, .0085, .5), 0, 1); p.gleam = np.clip(body-dot(.8, .5, .02), 0, 1)*np.clip((p.lum-.35)*3, 0, 1); p.spark = np.clip(1-body, 0, 1)*.7
def stormplains(p):
    trees = np.clip(poly([(.09, .17), (.14, .17), (.19, .4), (.17, .5), (.2, .8), (0, .8), (0, .3), (.09, .3)], .012)+poly([(.2, .3), (.29, .23), (.33, .33), (.3, .38), (.41, .37), (.46, .4), (.5, .5), (.45, .7), (.2, .75)], .012), 0, 1)
    sky = poly([(0, 0), (1, 0), (1, .74), (.9, .7), (.52, .7), (.47, .66), (.48, .52), (.44, .4), (.3, .4), (.3, .22), (.2, .3), (.13, .15), (0, .27)]); p.drift(sky, .85, -.06); p.still(trees)
    p.flash = poly([(.48, .4), (.62, .3), (.75, .32), (1, .28), (1, .74), (.5, .7)], .04); bison = np.clip(box(.47, .84, .56, .93, .008)+box(.575, .82, .66, .89, .008), 0, 1); p.ripple = poly([(.42, .88), (.47, .83), (.56, .81), (.7, .84), (.68, .9), (.62, .94), (.6, 1), (.5, 1), (.42, .95)], .01)*(1-bison)
def islandofthedead(p):
    isle = np.clip(poly([(.06, .84), (.08, .6), (.12, .3), (.2, .24), (.33, .3), (.35, .15), (.42, .1), (.47, .0), (.52, 0), (.52, .08), (.58, .02), (.62, .12), (.64, .5), (.76, .4), (.84, .45), (.9, .6), (.93, .84)], .01), 0, 1)
    p.drift(np.clip(1-isle, 0, 1)*np.clip((.84-Y)*30, 0, 1), .55, -.02); sea = np.clip((Y-.845)*40, 0, 1); boat = poly([(.38, .92), (.4, .87), (.415, .78), (.44, .78), (.47, .86), (.465, .9), (.43, .925)], .006); p.ripple = sea*(1-boat); p.drift(p.ripple, .35, 0)
    p.glow = np.clip(boat*np.clip((p.lum-.3)*3, 0, 1)*.6+p.hot*np.clip((p.lum-.5)*5, 0, 1)*.35, 0, 1); p.spark = blur(np.clip((Y-.15)*2, 0, 1), 20)*.9
# name: (map, the piece on the card back: left edge, width in tenths of the height, a little light)
ALL = {'vesuvius': (vesuvius, .135, 1.12), 'lava': (lava, .13, 1.0), 'shipwreck': (shipwreck, .6, 1.12), 'moonlight': (moonlight, .345, 1.15), 'twilight': (twilight, .17, 1.08), 'stormdragon': (stormdragon, .6, 1.0), 'stormplains': (stormplains, .5, 1.05), 'islandofthedead': (islandofthedead, .055, 1.3)}
def pack(l, size):                                           # nothing moves is exactly 128
    im = [Image.fromarray(np.clip(np.dstack(c)*255+.5, 0, 255).astype('uint8')).resize(size, Image.BOX) for c in l]; o = Image.new('RGB', (size[0]*3, size[1]))
    for i, m in enumerate(im): o.paste(m, (i*size[0], 0))
    return o
def panes(p): z = np.zeros((H, W)); f = np.clip(p.flow/2, -.5, .496)+128/255; return [(f[0], f[1], np.clip(p.glow, 0, 1)), (np.clip(p.ripple, 0, 1), np.clip(p.flash, 0, 1), np.clip(p.spark, 0, 1)), (np.clip(p.gleam, 0, 1), z, z)]
def slice9(im, w, h, k, e):                                  # a square frame round any shape. k: size of its corners here, e: there
    o = Image.new('RGBA', (w, h)); s = im.width; X0 = [(0, e), (e, s-e), (s-e, s)]; at = lambda n: [(0, k), (k, n-k), (n-k, n)]
    for i, (a, b) in enumerate(X0):
        for j, (c, d) in enumerate(X0):
            if i == j == 1: continue
            (x, x2), (y, y2) = at(w)[i], at(h)[j]; o.alpha_composite(im.crop((a, c, b, d)).resize((x2-x, y2-y), 3), (x, y))
    return o
BW, BH = 549, 765
def back(name, p, left, light):
    w = round(p.im.height*BW/BH); x = round(left*p.im.width); x = min(x, p.im.width-w); art = ImageEnhance.Brightness(p.im.crop((x, 0, x+w, p.im.height)).resize((BW, BH), 3)).enhance(light); edge = Image.new('L', (BW, BH)); ImageDraw.Draw(edge).rounded_rectangle((34, 34, BW-35, BH-35), 20, fill=255)
    vig = np.asarray(edge.filter(ImageFilter.GaussianBlur(26)), float)[..., None]/255; art = Image.fromarray((np.asarray(art, float)*(.28+.72*vig)).astype('uint8')).convert('RGBA'); card = Image.new('RGBA', (BW, BH), (12, 9, 8, 255)); card.alpha_composite(Image.composite(art, card, edge))
    frame = slice9(Image.open(f'{A}/ui/frame.webp').convert('RGBA'), BW-20, BH-20, 118, 112); seal = Image.open(f'{A}/gang/mark.webp').convert('RGBA').resize((168, 168), 1); top = Image.new('RGBA', (BW, BH)); top.alpha_composite(frame, (10, 10)); sh = Image.new('RGBA', (BW, BH)); sh.paste((0, 0, 0, 200), (BW//2-84, BH-176), seal.split()[3]); sh.paste((0, 0, 0, 160), (10, 14), frame.split()[3]); sh = sh.filter(ImageFilter.GaussianBlur(7)); top.alpha_composite(seal, (BW//2-84, BH-182))
    card.alpha_composite(sh); card.alpha_composite(top); card = card.convert('RGB'); card.save(f'{OUT}/{name}-back.webp', quality=86, method=6)
    cut = lambda m: np.asarray(Image.fromarray((np.clip(m, 0, 1)*255).astype('uint8')).resize((p.im.width//2, p.im.height//2), 2).crop((x//2, 0, (x+w)//2, p.im.height//2)).resize((BW, BH), 2), float)/255
    solid = np.asarray(top.split()[3], float)/255; inside = np.asarray(edge, float)/255; free = np.clip(blur(inside, 3)-blur(np.asarray(Image.fromarray((solid*255).astype('uint8')).filter(ImageFilter.MaxFilter(9)), float)/255, 5), 0, 1); f, r, g = panes(p)
    keep = [tuple((cut(c)-128/255)*free+128/255 if i < 2 else cut(c)*free for i, c in enumerate(f)), tuple(cut(c)*free for c in r), (np.clip(cut(g[0])*free+solid*.9, 0, 1), solid*0, solid*0)]; pack(keep, (183, 255)).save(f'{OUT}/{name}-back.png', optimize=True)
for n in (sys.argv[2].split(',') if len(sys.argv) > 2 else ALL):
    f, left, light = ALL[n]; p = Map(n); f(p); pack(panes(p), (240, 140)).save(f'{OUT}/{n}.png', optimize=True); back(n, p, left, light); print(n)
