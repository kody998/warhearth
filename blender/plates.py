"""The backs the unbound sleeves come out of: carved, cracked or cast, worked out as a height for every dot and turned into pictures the game can light.
  <id>-skin.webp: the colors.   <id>-form.webp, two side by side: which way it leans, and how much light gets there (above half: how much it glows) | metal, roughness, height.
Usage: python plates.py OUT_DIR ID..."""
import sys, math
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur, map_coordinates
from scipy.spatial import cKDTree
W, H = 7.16, 10.0; N = 1536; M = int(round(N*H/W)); T = 2*math.pi
X, Y = np.meshgrid((np.arange(N)+.5)/N*W-W/2, H/2-(np.arange(M)+.5)/M*H) # x right, y up, in card units
def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i+2], 16)/255 for i in (0, 2, 4)])
def mix(a, b, k): k = np.clip(k, 0, 1)[..., None]; return a*(1-k)+b*k
def step(a, b, x): q = np.clip((x-a)/(b-a), 0, 1); return q*q*(3-2*q)
def noise(x, y, f, seed=0, octaves=5, ridged=False):
    r = np.random.RandomState(seed); h = np.zeros_like(x); amp, tot = 1., 0
    for o in range(octaves):
        t = r.rand(96, 96); a = (x*f+37.1*o+50) % 96; b = (y*f+11.7*o+50) % 96; i = a.astype(int) % 96; j = b.astype(int) % 96; u = a-np.floor(a); v = b-np.floor(b); u = u*u*u*(u*(u*6-15)+10); v = v*v*v*(v*(v*6-15)+10); i1 = (i+1) % 96; j1 = (j+1) % 96
        q = (t[i, j]*(1-u)+t[i1, j]*u)*(1-v)+(t[i, j1]*(1-u)+t[i1, j1]*u)*v; q = 1-abs(2*q-1) if ridged else q; h += q*amp; tot += amp; amp *= .5; f *= 2.03
    return h/tot
def cells(x, y, pts):
    """Distance to the nearest point and to the border with the next, and whose it is."""
    d, i = cKDTree(pts).query(np.stack([x.ravel(), y.ravel()], 1), k=3); p = np.asarray(pts); a, b = p[i[:, 0]], p[i[:, 1]]; q = np.stack([x.ravel(), y.ravel()], 1); e = ((q-(a+b)/2)*(a-b)).sum(1)/np.maximum(np.linalg.norm(a-b, axis=1), 1e-6); c = p[i[:, 2]]; e2 = ((q-(a+c)/2)*(a-c)).sum(1)/np.maximum(np.linalg.norm(a-c, axis=1), 1e-6); return d[:, 0].reshape(x.shape), np.minimum(e, e2).reshape(x.shape), i[:, 0].reshape(x.shape)
def box(x, y, w, h, r=0): a = abs(x)-w+r; b = abs(y)-h+r; return np.hypot(np.maximum(a, 0), np.maximum(b, 0))+np.minimum(np.maximum(a, b), 0)-r
def line(x, y, a, b): a = np.array(a, float); b = np.array(b, float); d = b-a; t = np.clip(((x-a[0])*d[0]+(y-a[1])*d[1])/(d@d), 0, 1); return np.hypot(x-a[0]-t*d[0], y-a[1]-t*d[1]), t
def light(h, far=(3, 9, 26, 70), much=(1.5, 1.2, .9, .7)):
    """What lies lower than its surroundings gets less light."""
    o = np.ones_like(h); px = N/W
    for s, k in zip(far, much): d = blur(h, s)-h; o *= np.clip(1-np.maximum(d, 0)*px/s*k*.55, .06, 1)
    return np.clip(o, 0, 1)
def save(out, name, h, color, metal, rough, glow=None, ao=None):
    """h: height in card units."""
    px = N/W; gy, gx = np.gradient(h); nx = -gx*px; ny = gy*px; k = 1/np.sqrt(nx*nx+ny*ny+1); nx *= k; ny *= k; ao = light(h) if ao is None else ao; glow = np.zeros_like(h) if glow is None else np.clip(glow, 0, 1); hh = (h-h.min())/max(h.max()-h.min(), 1e-6)
    b = np.where(glow > .02, .5+.5*glow, np.clip(ao, 0, 1)*.48); form = np.concatenate([np.stack([nx*.5/1.15*1.15+.5, ny*.5+.5, b], -1), np.stack([np.broadcast_to(metal, h.shape), np.broadcast_to(rough, h.shape), hh], -1)], 1); im = lambda a: Image.fromarray((np.clip(a, 0, 1)*255+.5).astype(np.uint8)); S, F = im(color), im(form); tot = 0
    for tail, w, q in (('', 1152, 90), ('-m', 768, 88), ('-s', 384, 84)):
        z = (w, int(round(w*H/W))); import os
        S.resize(z, Image.LANCZOS).save(f'{out}/{name}-skin{tail}.webp', quality=q, method=6); F.resize((w*2, z[1]), Image.LANCZOS).save(f'{out}/{name}-form{tail}.webp', quality=q+2, method=6); tot = os.path.getsize(f'{out}/{name}-skin{tail}.webp')+os.path.getsize(f'{out}/{name}-form{tail}.webp'); print(name+tail, tot//1024, 'KB', flush=True)

def wyrm(out):
    """Black volcanic rock, burst open from below. Lava stands in the cracks."""
    cx, cy = 0, .9; r = np.random.RandomState(8); w1 = noise(X, Y, .8, 1)-.5; w2 = noise(X, Y, .8, 9)-.5; x = X+w1*.9; y = Y+w2*.9; P = [(cx, cy)]
    for ring, (rad, n) in enumerate(((1.5, 7), (2.5, 11), (3.7, 15), (5.0, 20), (6.4, 26), (7.9, 30))):
        for i in range(n): a = (i+.5*(ring % 2)+r.uniform(-.28, .28))/n*T; q = rad*r.uniform(.9, 1.1); P.append((cx+math.cos(a)*q, cy+math.sin(a)*q))
    d, e, who = cells(x, y, P); R = np.hypot(X-cx, Y-cy); far = np.clip((R-1.0)/5.2, 0, 1); gap = (.085*(1-far)**1.6+.006)*(.35+1.3*noise(X, Y, 1.5, 5)); edge = e-gap; tilt = r.uniform(-1, 1, (len(P), 2))*.16; lift = r.uniform(0, 1, len(P)); q = np.array(P); slab = .16*(1-far)*lift[who]+((x-q[who, 0])*tilt[who, 0]+(y-q[who, 1])*tilt[who, 1])*(.25+.75*(1-far))
    rock = noise(X, Y, 1.5, 21, 7)*.16+noise(X, Y, 5.5, 22, 5, True)*.05+noise(X, Y, 17, 23, 4)*.014; fine = e*9; h = (slab+rock)*step(0, .16, edge)+.02; h -= .34*(1-step(-.06, .10, edge)); h += .05*step(.0, .05, edge)*np.exp(-np.maximum(edge, 0)*9)
    _, e3, w3 = cells(X+(noise(X, Y, 3, 31)-.5)*.3, Y+(noise(X, Y, 3, 32)-.5)*.3, r.uniform(-1, 1, (520, 2))*np.array([W/2+.2, H/2+.2])); h -= .035*(1-step(.0, .045, e3))*step(.05, .2, edge) # smaller cracks
    hole = step(1.62, 1.18, R+.35*w1); h = h*(1-hole)-.5*hole
    # a carved band runs round the edge: two lines with runes of fire between them
    bd = -box(X, Y, W/2, H/2, .36); band = step(.16, .20, bd)*step(.62, .58, bd); carve = np.exp(-((bd-.18)/.022)**2)+np.exp(-((bd-.60)/.022)**2); h = h*(1-band*.82)+band*.12; h -= carve*.07; side = np.where(W/2-abs(X) < H/2-abs(Y), 1, 0); al = np.where(side, Y, X); cr = bd-.39; u = al*1.72; n = np.floor(u+.5); u = (u-n); rs = np.random.RandomState(4).randint(0, 8, 64); z = rs[(n.astype(int)*7+side*13+np.sign(np.where(side, X, Y)).astype(int)*29) % 64]; rune = np.full_like(h, 9.); G = [[((-.18, -.12), (0, .14)), ((0, .14), (.18, -.12))], [((-.15, .14), (-.15, -.14)), ((-.15, .02), (.15, .14))], [((0, -.14), (0, .14)), ((-.16, .02), (.16, .02))], [((-.16, -.14), (.16, .14)), ((.16, -.14), (-.16, .14))], [((-.16, -.14), (.0, .0)), ((.0, .0), (-.16, .14)), ((.14, -.14), (.14, .14))], [((-.14, -.14), (-.14, .14)), ((-.14, .14), (.14, 0)), ((.14, 0), (-.14, -.14))], [((0, -.14), (.16, 0)), ((.16, 0), (0, .14)), ((0, .14), (-.16, 0)), ((-.16, 0), (0, -.14))], [((-.18, .12), (0, -.14)), ((0, -.14), (.18, .12)), ((0, -.14), (0, .14))]]
    for i, g in enumerate(G):
        m = z == i
        for a, b in g: rune = np.where(m, np.minimum(rune, line(u/1.72, cr, (a[0]*.62, a[1]*.82), (b[0]*.62, b[1]*.82))[0]), rune)
    corner = (abs(X) > W/2-.75)&(abs(Y) > H/2-.75); rune = np.where(corner, 9, rune); rn = np.exp(-(rune/.026)**2)*band; h -= rn*.05
    out_ = step(.15, .17, bd); lava = np.clip(1-step(-.05, .045, edge), 0, 1)*(1-band)*out_; heat = lava*np.clip((1.05-.62*far)*(.35+1.1*noise(X, Y, 1.3, 41)), 0, 1); heat = np.maximum(heat, hole*(.55+.45*noise(X, Y, 1.6, 42, 5, True))); spill = np.exp(-np.maximum(edge, 0)*(9+16*far))*(1-far*.7)*.13*(1-band)*out_; ao = light(h)
    c = mix(hexc('#1c1614'), hexc('#3a302b'), noise(X, Y, 1.1, 51)); c = mix(c, hexc('#57493f'), step(.02, .12, h-blur(h, 14))*.75); c = mix(c, hexc('#7a2c10'), np.exp(-np.maximum(edge, 0)*7)*(1-far*.6)*.55); c = mix(c, hexc('#4a2f1c'), band*.6); c = mix(c, hexc('#3a0d04'), np.clip(heat*2, 0, 1)); c = mix(c, hexc('#5a1c08'), rn*.8)
    save(out, 'wyrm', h, c, band*.15, np.clip(.52+.25*(noise(X, Y, 8, 61)-.5)-.18*step(.5, .7, noise(X, Y, 1.3, 62)), .2, .9), np.maximum(np.maximum(heat, spill), rn*.55), ao)
def lurker(out):
    """A ship's side, boards and iron, with something behind it that wasn't stopped by either."""
    r = np.random.RandomState(3); bd = -box(X, Y, W/2, H/2, .36); R = np.hypot(X, Y-.0); w = .98; j = np.floor((Y+.49)/w); v = (Y+.49)/w-j-.5; sh = r.uniform(-1, 1, 40)[(j.astype(int)+20) % 40]; seam = step(.5, .472, abs(v)); gx = X*.55+sh*9; grain = noise(gx*.7, Y*5.5, 1.3, 7, 6); fine = noise(gx*1.3, Y*26, 1.5, 8, 4); kn = np.zeros_like(X)
    for k in range(9): kx, ky = r.uniform(-3, 3), r.uniform(-4.4, 4.4); d = np.hypot((X-kx)*.55, Y-ky); kn += np.exp(-(d/.13)**2); grain += .10*np.sin(d*46)*np.exp(-d*5)
    ends = np.minimum(abs(X-sh*2.3-.4), 9); ends = np.where(j % 2 == 0, ends, 9); board = seam*step(.0, .028, ends); h = board*(.10+.03*sh)+(grain*.10+fine*.030)*board-kn*.03; h -= .10*(1-board); nail = np.full_like(X, 9.)
    for jj in range(-6, 7):
        y0 = jj*w
        for x0 in (-3.05, 3.05, r.uniform(-.4, .4)+1.6*(-1)**jj): nail = np.minimum(nail, np.hypot(X-x0-.0, Y-y0-.24)); nail = np.minimum(nail, np.hypot(X-x0, Y-y0+.24))
    nm = step(.085, .07, nail); h = np.where(nail < .10, h*(1-nm)+nm*(.16+np.sqrt(np.maximum(.008-nail**2*.9, 0))*.6), h)
    cr = noise(X, Y, .9, 12, 5, True); split = step(.955, .985, cr)*step(3.6, 1.6, R); h -= split*.10; gap = 2.05+.34*(noise(np.cos(np.arctan2(Y, X))*2+4, np.sin(np.arctan2(Y, X))*2+4, 2.6, 15, 4)-.5)*2+.18*np.sin(j*9.1); hole = step(gap+.05, gap-.06, R); h = h*(1-hole)-.55*hole
    band = step(.06, .09, bd)*step(.56, .53, bd); ham = noise(X, Y, 3.2, 16, 4); iron = .19+.045*ham; h = np.where(bd < .58, h*(1-band)+iron*band, h); h -= .05*np.exp(-((bd-.13)/.02)**2)*band+.05*np.exp(-((bd-.49)/.02)**2)*band; riv = np.full_like(X, 9.)
    for s_ in (1, -1):
        for a in np.arange(-4.4, 4.41, .8): riv = np.minimum(riv, np.hypot(X-s_*(W/2-.31), Y-a))
        for a in np.arange(-2.6, 2.61, .8667): riv = np.minimum(riv, np.hypot(X-a, Y-s_*(H/2-.31)))
    rm = step(.115, .10, riv); h += np.sqrt(np.maximum(.0135-riv**2, 0))*1.0; rust = step(.50, .68, noise(X, Y, 1.4, 18)); bar = r.uniform(-1, 1, (26, 2))*np.array([2.7, 4.2]); bar = bar[np.hypot(bar[:, 0], bar[:, 1]) > 2.9]; bc = np.zeros_like(X)
    for (x0, y0), s_ in zip(bar, r.uniform(.09, .19, len(bar))): d = np.hypot(X-x0, Y-y0); q = np.clip(1-d/s_, 0, 1); ring = np.exp(-((d/s_-.38)/.16)**2); h += (q*.5*s_+ring*.10*s_/.12*.6)*(d < s_)-.10*step(.26, .18, d/s_)*(s_/.15); bc = np.maximum(bc, step(1, .8, d/s_))
    ao = light(h); wood = mix(hexc('#2a1a10'), hexc('#6e4a2c'), grain*1.5-.25); wood = mix(wood, hexc('#8f6a44'), np.clip(sh*.3+.1, 0, .4)); wood = mix(wood, hexc('#1f3a34'), step(.45, .75, noise(X, Y, .7, 20))*.55); wood *= (.45+.55*board)[..., None]; c = mix(wood, hexc('#45454c'), nm); c = mix(c, hexc('#d8ccb4'), bc*.8); c = mix(c, mix(hexc('#3a3d44'), hexc('#7a4a2c'), rust*.85), np.clip(band+rm*(bd < .6), 0, 1)); c = mix(c, hexc('#031a22'), hole); sw = noise(X+np.cos(R*3)*.4, Y+np.sin(R*3)*.4, 1.4, 22, 5, True); glow = hole*(.18+.75*step(.45, .95, sw))+split*.35+np.exp(-np.maximum(R-gap, 0)*3.2)*(1-hole)*.16
    save(out, 'lurker', h, c, np.clip(band*.85*(1-rust*.7)+nm*.8, 0, 1), np.clip(.62-.2*band+.25*rust*band-.25*step(.45, .75, noise(X, Y, .7, 20))*(1-band)+.2*(1-board)-hole*.5, .12, .95), np.clip(glow, 0, 1), ao)
def lich(out):
    """A tombstone with a pointed arch, a moon and some old words, broken from the wrong side."""
    cx, cy = 0, -.35; r = np.random.RandomState(5); w1 = noise(X, Y, 1.1, 1)-.5; w2 = noise(X, Y, 1.1, 2)-.5; bd = -box(X, Y, W/2, H/2, .36); R = np.hypot(X-cx, Y-cy); grain = noise(X, Y, 2.2, 3, 7); pits = step(.66, .8, noise(X, Y, 9, 4, 3)); h = grain*.07+noise(X, Y, 13, 5, 3)*.018-pits*.022
    frame = step(.66, .60, bd); h += frame*.16; h -= .09*np.exp(-((bd-.33)/.045)**2)+.05*np.exp(-((bd-.12)/.03)**2); ay = 1.15; arch = np.maximum(np.hypot(X-1.15, Y-ay)-3.55, np.hypot(X+1.15, Y-ay)-3.55); arch = np.where(Y > ay, arch, abs(X)-2.40); arch = np.maximum(arch, -Y-3.75); ring = np.exp(-(np.maximum(abs(arch+.02)-.10, 0)/.035)**2); h += ring*.13; h -= .07*np.exp(-((arch+.24)/.03)**2)+.07*np.exp(-((arch-.20)/.03)**2); h -= step(.02, -.05, arch+.24)*.05
    for k in range(-9, 10): # leaves along the arch
        a = k*.135; q = np.array((1.15*(-1 if a > 0 else 1)+math.sin(a)*0, 0)); px = (1 if k >= 0 else -1)*(-1.15+3.75*math.cos(abs(k)*.118+.05)) if 0 else 0
    mx, my = 0, 3.05; moon = np.maximum(np.hypot(X-mx, Y-my)-.52, -(np.hypot(X-mx-.24, Y-my-.10)-.44)); h += step(.02, -.03, moon)*.09; rays = np.zeros_like(X)
    for k in range(12): a = k/12*T; d, t = line(X, Y, (mx+.70*math.cos(a), my+.70*math.sin(a)), (mx+(1.0 if k % 2 else .86)*math.cos(a), my+(1.0 if k % 2 else .86)*math.sin(a))); rays = np.maximum(rays, step(.045, .015, d))
    h -= rays*.05; txt = np.zeros_like(X); rs = np.random.RandomState(9)
    for row_, (yy, wd) in enumerate(((-3.02, 1.75), (-3.36, 1.45))): # letters nobody can read any more
        x0 = -wd
        while x0 < wd:
            for s_ in range(rs.randint(2, 4)): a = (x0+rs.uniform(0, .14), yy+rs.choice([-.1, 0, .1])); b = (x0+rs.uniform(0, .16), yy+rs.choice([-.1, 0, .1])); txt = np.maximum(txt, step(.030, .010, line(X, Y, a, (b[0]+.001, b[1]+.002))[0]))
            x0 += .255
    h -= txt*.05; n_ = 15; a = np.arctan2(Y-cy, X-cx); crack = np.zeros_like(X); cut = np.full_like(X, 9.)
    for k in range(n_):
        a0 = (k+r.uniform(-.3, .3))/n_*T; ln = r.uniform(1.7, 4.8); p0 = np.array((cx+1.2*math.cos(a0), cy+1.2*math.sin(a0))); d0 = a0
        for s_ in range(6): d0 += r.uniform(-.42, .42); p1 = p0+np.array((math.cos(d0), math.sin(d0)))*ln/6; d, t = line(X+w1*.16, Y+w2*.16, p0, p1); w = .070*(1-(s_+t)/6)+.006; cut = np.minimum(cut, d-w); p0 = p1
    crack = step(.022, -.012, cut); h -= crack*.22; h -= .05*np.exp(-np.maximum(cut, 0)*16); gap = 1.66+.9*w1+.12*np.sin(a*7); hole = step(gap+.05, gap-.05, R); h = h*(1-hole)-.5*hole; chip = step(.62, .72, noise(X, Y, 1.9, 12))*step(.22, .0, abs(bd-.03)); h -= chip*.12; ao = light(h)
    moss = step(.50, .72, noise(X, Y, .95, 13)*.75+noise(X, Y, 6, 14)*.25+.10*(1-ao)+.08*step(-2, -5, Y)); c = mix(hexc('#474a50'), hexc('#8b8f92'), noise(X, Y, 1.3, 15)*.9); c = mix(c, hexc('#a9aca8'), step(.0, .09, h-blur(h, 12))*.5); c = mix(c, hexc('#2c2b33'), step(.5, .75, noise(X, Y, .8, 16))*.5); c = mix(c, hexc('#3f5a2e'), moss*(1-hole)*.8); h2 = h+moss*(noise(X, Y, 16, 17, 3)*.05)*(1-hole); c = mix(c, hexc('#0c120e'), np.clip(crack+hole, 0, 1)*.9); c = mix(c, hexc('#1f2a22'), (txt+rays)*.7)
    gl = np.maximum(hole*(.25+.6*noise(X, Y, 1.5, 18, 5, True)), crack*np.clip(1.15-(R-1.2)/3.2, 0, 1)*.8); gl = np.maximum(gl, np.exp(-np.maximum(R-gap, 0)*3)*(1-hole)*.10); save(out, 'lich', h2, c, 0, np.clip(.72+.12*moss-.25*step(.55, .7, noise(X, Y, 1.7, 19))*(1-moss), .3, .95), gl, ao)
def hydra(out):
    """Paving stones in a jungle, a pool nobody should look into, and roots that have woven themselves round the edge."""
    cx, cy = 0, -.25; r = np.random.RandomState(11); bd = -box(X, Y, W/2, H/2, .36); R = np.hypot(X-cx, Y-cy); w1 = noise(X, Y, .9, 1)-.5; w2 = noise(X, Y, .9, 2)-.5; P = []
    for yy in np.arange(-5.5, 5.6, 1.12):
        for xx in np.arange(-4.5, 4.6, 1.25): P.append((xx+(.62 if int(round((yy+5.5)/1.12)) % 2 else 0)+r.uniform(-.24, .24), yy+r.uniform(-.2, .2)))
    d, e, who = cells(X+w1*.5, Y+w2*.5, P); lift = r.uniform(0, 1, len(P)); tilt = r.uniform(-1, 1, (len(P), 2))*.05; q = np.array(P); st = lift[who]*.10+(X-q[who, 0])*tilt[who, 0]+(Y-q[who, 1])*tilt[who, 1]; grain = noise(X, Y, 1.7, 3, 7); h = (st+grain*.09+noise(X, Y, 14, 4, 3)*.016)*step(.02, .17, e)+.0; h -= .10*(1-step(.02, .12, e)); gap = 1.72+.8*w1+.10*np.sin(np.arctan2(Y-cy, X-cx)*5); hole = step(gap+.06, gap-.05, R); lip = np.exp(-((R-gap-.14)/.13)**2)*(1-hole); h += lip*.11; h = h*(1-hole)-.30*hole
    moss = step(.46, .66, noise(X, Y, .8, 13)*.62+noise(X, Y, 5, 14)*.22+.22*step(.16, .02, e)+.10*step(2.6, 1.8, R)); mh = moss*(1-hole)*(.045+.075*noise(X, Y, 15, 17, 3)); h += mh
    roots = np.full_like(X, 9.); rr = np.zeros_like(X) # roots come in from the edge and lean over the water
    for k in range(13):
        a = k/13*T+r.uniform(-.2, .2); p0 = np.array((cx+math.cos(a)*5.6, cy+math.sin(a)*6.4)); d0 = a+math.pi
        for s_ in range(9): d0 += r.uniform(-.5, .5)*.8+.25*math.sin(math.atan2(cy-p0[1], cx-p0[0])-d0); p1 = p0+np.array((math.cos(d0), math.sin(d0)))*.55; dd, t = line(X+w2*.3, Y+w1*.3, p0, p1); wr = .155*(1-(s_+t)/9)+.022; z = dd/wr; roots = np.where(z < roots, z, roots); rr = np.where(z <= roots, wr, rr); p0 = p1
    rh = np.sqrt(np.clip(1-roots**2, 0, 1))*rr*1.15*(bd > .6); bark = noise(X*1.0, Y*1.0, 7, 21, 4, True); on = (roots < 1)&(bd > .6); h = np.where(on, np.maximum(h, h*.4+rh+.02+bark*.02), h)
    side = W/2-abs(X) < H/2-abs(Y); al = np.where(side, Y, X); cr = bd-.36; ku = al*T/1.25*.5*1.0; band = step(.68, .62, bd); braid = np.zeros_like(X); cb = np.zeros_like(X); base = -.10
    for s_, ph in ((1, 0), (-1, 0), (0, 1)):
        y_ = (s_*.17*np.sin(ku*2)) if s_ else .0*X+.0; dd = abs(cr-y_); wr = .115 if s_ else .05; lay = (.035*np.cos(ku*2)*s_) if s_ else -.02; hh = np.where(dd < wr, np.sqrt(np.clip(wr**2-dd**2, 0, 1))*1.25+lay, -1); up = hh > np.where(braid > 0, braid, base); braid = np.where(up&(hh > -1), np.maximum(hh, .004), braid); cb = np.where(up&(hh > -1), (1 if s_ else 2), cb)
    twist = .012*np.sin((al*9+cr*26)); corner = np.hypot(abs(X)-W/2+.42, abs(Y)-H/2+.42); leafy = step(.47, .44, corner); knob = np.sqrt(np.clip(.47**2-corner**2, 0, 1))*.45; a4 = np.arctan2(abs(Y)-H/2+.42, abs(X)-W/2+.42); knob += .03*np.cos(a4*9+corner*9); h = np.where(bd < .66, np.where(braid > 0, braid+.05+twist, base), h); h = np.where(leafy > .5, knob+.05, h); edge_ = step(.10, .06, bd); h = h*(1-edge_)+.02*edge_
    lf = np.zeros_like(X); lc = np.zeros_like(X) # leaves on the roots
    for k in range(46):
        x0, y0 = r.uniform(-3.0, 3.0), r.uniform(-4.4, 4.4)
        if np.hypot(x0-cx, y0-cy) < 2.0: continue
        a = r.uniform(0, T); ln = r.uniform(.20, .38); u = ((X-x0)*math.cos(a)+(Y-y0)*math.sin(a))/ln; v = (-(X-x0)*math.sin(a)+(Y-y0)*math.cos(a))/ln; wd = .42*np.sin(np.clip((u+1)/2, 0, 1)**.8*math.pi); m = (abs(u) < 1)&(abs(v) < wd); hh = .10+.07*(1-abs(u))-.10*abs(v)+.018*np.cos((abs(v)*2.2+u)*22)-.03*np.exp(-(v/.05)**2); h = np.where(m, np.maximum(h+.02, h*.3+hh), h); lf = np.where(m, 1, lf); lc = np.where(m, r.uniform(0, 1), lc)
    ao = light(h); c = mix(hexc('#3f443c'), hexc('#85897a'), noise(X, Y, 1.2, 15)*.9); c = mix(c, hexc('#a8a890'), step(.0, .08, h-blur(h, 10))*.4); c = mix(c, hexc('#26301f'), (1-step(.0, .12, e))*.8); c = mix(c, mix(hexc('#2f4a12'), hexc('#7ea42a'), noise(X, Y, 9, 22, 3)), moss*.9*(1-hole)); wood = mix(hexc('#2e1f12'), hexc('#7d5d38'), bark*1.2-.1); c = np.where(on[..., None], mix(wood, hexc('#5f7a22'), step(.52, .66, noise(X, Y, 2.2, 23))*.6), c); bw = mix(hexc('#33210f'), hexc('#8a6a3c'), .35+.5*bark+twist*14); bw = mix(bw, hexc('#4f7a1c'), (cb == 2)*.9); bw = mix(hexc('#10180a'), bw, np.clip(braid*12, 0, 1)); c = np.where((bd < .66)[..., None], bw, c); c = np.where((leafy > .5)[..., None], mix(hexc('#3a2a14'), hexc('#a8803c'), np.clip(knob*3.2, 0, 1)), c); c = np.where((lf > 0)[..., None], mix(hexc('#1f5a18'), hexc('#a8c832'), lc), c); c = mix(c, hexc('#041a10'), hole)
    gl = hole*(.25+.6*noise(X, Y, 1.5, 18, 5, True)); gl = np.maximum(gl, np.exp(-np.maximum(R-gap, 0)*3.4)*(1-hole)*.10); wet = step(2.9, 1.8, R); save(out, 'hydra', h, c, 0, np.clip(.78-.38*wet*(1-moss)-.25*lf, .2, .95), gl, ao)
def seraph(out):
    """White marble with a window of gold in it: a sun, a wheel of light, and wings cut into the stone."""
    cx, cy = 0, .9; bd = -box(X, Y, W/2, H/2, .36); R = np.hypot(X-cx, Y-cy); a = np.arctan2(Y-cy, X-cx); v1 = noise(X+noise(X, Y, .8, 5)*2.2, Y*1.2+noise(X, Y, .8, 6)*2.2, .75, 1, 6, True); vein = step(.90, .985, v1); v2 = step(.93, .99, noise(X*1.1+noise(X, Y, 1.5, 7), Y, 1.6, 2, 5, True)); h = noise(X, Y, 3, 3, 4)*.012; gold = np.zeros_like(X); line_ = lambda d, w: step(w+.012, w-.012, abs(d))
    for r_, w in ((1.42, .045), (2.06, .03), (2.75, .07), (2.98, .022)): gold = np.maximum(gold, line_(R-r_, w))
    k = 24; u = (a/T*k) % 1-.5; ray = abs(u)*T/k*R; gold = np.maximum(gold, step(.035, .012, ray-.06*np.clip((2.06-R)/.64, 0, 1))*(R > 1.42)*(R < 2.06)); k2 = 12; u = (a/T*k2+.5) % 1-.5; pet = np.hypot(R-2.40, u*T/k2*2.40); gold = np.maximum(gold, line_(pet-.25, .026)); gold = np.maximum(gold, step(.10, .08, pet)*.9)
    k3 = 48; u = (a/T*k3) % 1-.5; ln = np.where((np.floor(a/T*k3).astype(int) % 2) == 0, 5.6, 4.1); gold = np.maximum(gold, step(.02, -.004, abs(u)*T/k3*R-.040*np.clip((ln-R)/(ln-2.98), 0, 1)*(R > 2.98))*(R > 2.98)*(R < ln)*(bd > .78))
    for d, w in ((.16, .035), (.62, .045), (.74, .016)): gold = np.maximum(gold, line_(bd-d, w))
    side = W/2-abs(X) < H/2-abs(Y); al = np.where(side, Y, X); n_ = np.where(side, 10, 7); per = np.where(side, 8.7/10, 5.9/7); u = ((al/per+.5) % 1-.5)*per; cr = bd-.39; leaf = np.maximum(np.hypot(abs(u)-.12, cr)-.22, 0*u); dia = abs(u)*.62+abs(cr)*1.0; on = (bd > .2)&(bd < .58); gold = np.maximum(gold, on*(step(.135, .115, dia)*1.0)); gold = np.maximum(gold, on*line_(dia-.20, .016)); gold = np.maximum(gold, on*step(.05, .035, np.hypot(abs(u)-per/2, cr)))
    wing = np.zeros_like(X) # feathers carved low into the marble, all over the lower half
    fy = (Y+5.2)/.62; rowi = np.floor(fy); fu = (X/.62+.5*(rowi % 2)); ci = np.floor(fu+.5); lx = (fu-ci)*.62; ly = (fy-rowi)*.62; sc = np.hypot(lx, ly-.36)-.33; carve = np.exp(-(np.maximum(sc, -sc*.4)/.05)**2)*.03; quill = np.exp(-(lx/.016)**2)*step(-.3, 0, -ly+.45)*.012; area = 0*R; h += (-carve+.05*np.clip(1-np.hypot(lx, ly-.36)/.33, 0, 1)-quill)*area*(1-gold)
    h -= .05*(1-gold)*np.exp(-np.maximum(abs(bd-.62)-.05, 0)/.03)*0; h += gold*.055; disc = step(1.40, 1.34, R); h -= disc*.05; ao = light(h)
    c = mix(hexc('#efe9df'), hexc('#d3c9ba'), noise(X, Y, .7, 11)); c = mix(c, hexc('#7d7268'), vein*.62+v2*.35); c = mix(c, hexc('#b9ad9c'), area*(1-gold)*np.clip(carve*26, 0, 1)*.7); c = mix(c, hexc('#1b3a6a'), disc*(1-gold)*.96); stars = np.zeros_like(X); r = np.random.RandomState(3)
    for _ in range(60): x0, y0 = r.uniform(-1.3, 1.3, 2); stars = np.maximum(stars, step(r.uniform(.016, .04), .0, np.hypot(X-cx-x0, Y-cy-y0)))
    gold = np.maximum(gold, stars*disc); blue = on*(1-gold); c = mix(c, hexc('#23467e'), blue*.9); g2 = mix(hexc('#b0761c'), hexc('#ffd980'), .35+.6*noise(X, Y, 5, 12)); c = mix(c, g2, gold)
    save(out, 'seraph', h, c, gold, np.clip(np.where(gold > .5, .24+.15*noise(X, Y, 6, 13), .30+.16*noise(X, Y, 3, 14)), .1, .9), np.clip((R > 1.4)*(R < 1.46)*.0+gold*np.exp(-R*.55)*.12*(R > .2), 0, 1), ao)
def mimic(out):
    """The lid of a chest. The keyhole is looking at you."""
    r = np.random.RandomState(6); bd = -box(X, Y, W/2, H/2, .36); w = .86; j = np.floor((X+.43)/w); v = (X+.43)/w-j-.5; sh = r.uniform(-1, 1, 40)[(j.astype(int)+20) % 40]; seam = step(.5, .468, abs(v)); gy = Y*.5+sh*7; grain = noise(X*5.5, gy*.7, 1.3, 7, 6); fine = noise(X*26, gy*1.3, 1.5, 8, 4); h = seam*(.10+.03*sh)+grain*.11*seam+fine*.03; h -= .10*(1-seam); dent = np.zeros_like(X)
    for _ in range(16): # somebody tried to get it open
        x0, y0, a = r.uniform(-2.8, 2.8), r.uniform(-4.2, 4.2), r.uniform(-.9, .9); d, t = line(X, Y, (x0, y0), (x0+.7*math.cos(a), y0+.7*math.sin(a))); dent = np.maximum(dent, step(.045, .0, d)*np.sin(t*math.pi)*r.uniform(.4, 1))
    h -= dent*.06; strap = np.minimum(abs(abs(X)-1.95), 9); st = step(.36, .33, strap); ham = noise(X, Y, 3.4, 16, 4); iron = .20+.045*ham; h = h*(1-st)+iron*st; h -= st*.05*np.exp(-((strap-.27)/.02)**2); band = step(.05, .08, bd)*step(.60, .57, bd); h = h*(1-band)+(iron+.03)*band; h -= band*(.05*np.exp(-((bd-.13)/.02)**2)+.05*np.exp(-((bd-.51)/.02)**2)); sm = abs(Y+.30); lip = step(.44, .41, sm)*(bd > .3); h = h*(1-lip)+(iron+.05)*lip; h -= lip*.06*np.exp(-((sm-.34)/.018)**2); riv = np.full_like(X, 9.)
    for x0 in (-1.95, 1.95):
        for y0 in np.arange(-4.0, 4.2, .74): riv = np.minimum(riv, np.hypot(X-x0, Y-y0))
    for s_ in (1, -1):
        for y0 in np.arange(-4.4, 4.5, .8): riv = np.minimum(riv, np.hypot(X-s_*(W/2-.32), Y-y0))
        for x0 in np.arange(-2.6, 2.7, .8667): riv = np.minimum(riv, np.hypot(X-x0, Y-s_*(H/2-.32)))
    rm = step(.125, .11, riv); h += np.sqrt(np.maximum(.0155-riv**2, 0))*1.05
    R = np.hypot(X, Y-2.25); a = np.arctan2(Y-2.25, X); edge_ = 1.02+.10*np.cos(a*8)+.05*np.cos(a*16); plate_ = step(edge_+.02, edge_-.02, R); h = np.where(plate_ > .5, .30+.05*np.exp(-((R-edge_+.10)/.05)**2)-.05*np.exp(-((R-.62)/.03)**2)+.05*step(.60, .56, R)+.022*np.cos(a*24)*step(.62, .70, R)*step(edge_-.16, edge_-.24, R), h); key = np.minimum(np.hypot(X, Y-2.38)-.17, np.maximum(abs(X)-.075-(2.38-Y)*.16, np.maximum(Y-2.38, 1.88-Y))); kh = step(.015, -.015, key); h -= kh*.3; h += .04*np.exp(-((key-.05)/.03)**2)
    cor = np.maximum(W/2-abs(X), H/2-abs(Y)); cg = (np.hypot(abs(X)-W/2, abs(Y)-H/2) < 1.35)&(bd > .05); ch = np.hypot(abs(X)-W/2, abs(Y)-H/2); h = np.where(cg, .30+.05*np.exp(-((ch-1.24)/.05)**2)+.02*np.cos(ch*26), h); r3 = np.hypot(abs(X)-W/2+.42, abs(Y)-H/2+.42); h = np.where(cg, h+np.sqrt(np.maximum(.03-r3**2, 0))*.8, h)
    metal = np.clip(st+band+lip, 0, 1); metal = np.maximum(metal, rm); gold = np.clip(plate_+cg+rm*(1-plate_)*.0+lip*1.0, 0, 1); rust = step(.50, .70, noise(X, Y, 1.5, 18)); ao = light(h); wood = mix(hexc('#2a1509'), hexc('#8a5226'), grain*1.5-.25); wood = mix(wood, hexc('#b87a3c'), np.clip(sh*.3+.05, 0, .4)); wood *= (.42+.58*seam)[..., None]; wood = mix(wood, hexc('#c08a50'), dent*.5); c = mix(wood, mix(hexc('#3c3f46'), hexc('#7a4a2a'), rust*.7), metal); c = mix(c, mix(hexc('#8f5a14'), hexc('#ffce62'), .3+.6*noise(X, Y, 4, 19)), np.clip(gold+rm, 0, 1)); c = mix(c, hexc('#0c0502'), kh)
    save(out, 'mimic', h, c, np.clip(metal*(1-rust*.5)+gold+rm, 0, 1), np.clip(np.where(metal+gold > .5, .30+.14*noise(X, Y, 5, 20)+.25*rust*(1-gold), .50+.2*(grain-.5)), .12, .9), np.maximum(kh*.9, np.exp(-np.maximum(key, 0)*5)*(1-kh)*.10), ao)
def tome(out):
    """Old leather, tooled in gold, and something has worn it smooth from the inside."""
    bd = -box(X, Y, W/2, H/2, .36); r = np.random.RandomState(4); _, e, who = cells(X+(noise(X, Y, 3, 1)-.5)*.1, Y+(noise(X, Y, 3, 2)-.5)*.1, r.uniform(-1, 1, (3600, 2))*np.array([W/2+.1, H/2+.1])); grain = step(.0, .035, e); big = noise(X, Y, .9, 3, 5); h = .05+grain*.016+big*.05+.03*noise(X, Y, 7, 4, 4); wr = step(.93, .99, noise(X*1.3, Y*.8, 1.5, 5, 5, True)); h -= wr*.035; gold = np.zeros_like(X); L = lambda d, w: step(w+.010, w-.010, abs(d)); R = np.hypot(X/1.18, Y)
    sp = step(-2.78, -2.84, X); h += sp*.05*np.sin(np.clip((X+3.58)/.74, 0, 1)*math.pi)-.05*np.exp(-((X+2.78)/.05)**2)
    ix = box(X-.40, Y, 2.86, 4.58, .22); gold = np.maximum(gold, np.maximum(L(ix, .035), L(ix+.16, .014))); iy = box(X-.40, Y, 2.34, 4.02, .8); gold = np.maximum(gold, np.maximum(L(iy, .020), L(iy+.10, .010)))
    for sx in (1, -1): # vines in the corners
        for sy in (1, -1):
            ux, uy = (X-.40)*sx, Y*sy; cx, cy = 2.05, 3.72
            for k in range(3): a0 = np.arctan2(uy-cy+.15*k, ux-cx+.1*k); q = np.hypot(ux-cx+.1*k, uy-cy+.15*k); gold = np.maximum(gold, step(.032, .012, abs(q-(.10+.085*(a0+math.pi)+.16*k)))*(q < .68))
            for a in np.linspace(.1, 1.45, 5): px, py = 1.15+1.15*math.cos(a), 2.85+1.1*math.sin(a); d = np.hypot((ux-px)*math.cos(a)+(uy-py)*math.sin(a), ((uy-py)*math.cos(a)-(ux-px)*math.sin(a))*2.2); gold = np.maximum(gold, step(.155, .135, d))
    for rr, w in ((2.02, .035), (2.18, .014), (2.70, .030)): gold = np.maximum(gold, L(R-rr, w))
    a = np.arctan2(Y, X/1.18); n_ = 16; u = (a/T*n_+.5) % 1-.5; i_ = np.floor(a/T*n_+.5).astype(int) % n_; lx, ly = u*T/n_*2.44, R-2.44; rs = np.random.RandomState(12) # a ring of signs
    for k in range(n_):
        m = i_ == k
        for _ in range(3): p0 = (rs.choice([-.13, 0, .13]), rs.choice([-.14, 0, .14])); p1 = (rs.choice([-.13, 0, .13]), rs.choice([-.14, 0, .14])+.001); gold = np.where(m, np.maximum(gold, step(.030, .010, line(lx, ly, p0, p1)[0])), gold)
        if k % 2 == 0: gold = np.where(m, np.maximum(gold, L(np.hypot(lx, ly)-.17, .012)), gold)
    for sy in (1, -1): d = np.hypot(X-.0, (Y-3.45*sy)); st = d-(.30+.13*np.cos(5*np.arctan2(X, (Y-3.45*sy)*sy))); gold = np.maximum(gold, np.maximum(step(.01, -.01, st), L(d-.55, .016)))
    gold *= (X > -2.72)*(1-step(.60, .78, noise(X, Y, 1.6, 8))*.85); h -= gold*.045; dome = np.clip(1-(np.hypot(X/2.1, Y/1.8))**2, 0, 1); h += dome*.05; edge_ = step(.16, .0, bd); ao = light(h); c = mix(hexc('#2a1020'), hexc('#5e2a3c'), noise(X, Y, 1.0, 9)*1.1); c = mix(c, hexc('#8a4a48'), np.clip(step(.45, .8, noise(X, Y, 2.1, 10))*.35+edge_*.55, 0, 1)); c *= (.72+.28*grain)[..., None]; c = mix(c, hexc('#16070f'), wr*.6+step(-2.84, -2.78, X)*np.exp(-((X+2.78)/.05)**2)*.6); c = mix(c, mix(hexc('#a8701c'), hexc('#ffd77c'), noise(X, Y, 5, 12)), gold)
    sign = gold*np.exp(-np.maximum(abs(R-2.44)-.22, 0)*6); save(out, 'tome', h, c, gold, np.clip(np.where(gold > .5, .28, .52-.16*big+.10*(1-grain)), .15, .9), sign*.6, ao)
def tide(out):
    """Blue enamel round a porthole: a star chart above, and below it a sea like the ones in old theatres, one painted board behind the other, each with an edge of brass."""
    cy = .35; r = np.random.RandomState(6); bd = -box(X, Y, W/2, H/2, .36); R = np.hypot(X, Y-cy); a = np.arctan2(Y-cy, X); L = lambda d, w: step(w+.011, w-.011, abs(d)); gold = np.zeros_like(X); pearl = np.zeros_like(X); big = noise(X, Y, .8, 1, 5); h = big*.035+noise(X, Y, 9, 2, 4)*.006; c = mix(hexc('#0d2738'), hexc('#1b4a60'), step(-4.6, 4.9, -Y)*.55+big*.45); inside = bd-.44
    for r_, w in ((3.42, .010), (3.98, .020), (4.62, .009), (5.34, .009)): gold = np.maximum(gold, L(R-r_, w)*(Y > -1.2))
    tk = (a/T*120) % 1-.5; ln = np.where((np.floor(a/T*120+.5).astype(int) % 10) == 0, .20, .09); gold = np.maximum(gold, step(.018, .004, abs((a/T*120+.5) % 1-.5)*T/120*R)*(R > 3.98)*(R < 3.98+ln)) # marks of a dial
    for k in range(6): b = math.radians(18+k*28.8); gold = np.maximum(gold, step(.016, .003, abs((X)*math.sin(b)-(Y-cy)*math.cos(b)))*(R > 3.42)*((X)*math.cos(b)+(Y-cy)*math.sin(b) > 0)*.75)
    P = [(x, y) for x, y in zip(r.uniform(-3.1, 3.1, 400), r.uniform(.2, 4.5, 400)) if math.hypot(x, y-cy) > 3.35]; S_ = []
    for p in P:
        if all(math.hypot(p[0]-q[0], p[1]-q[1]) > .42 for q in S_): S_.append(p)
    for i, (x0, y0) in enumerate(S_): # stars with four points, and who belongs together
        s_ = r.choice([.05, .07, .11, .15], p=[.35, .33, .22, .10]); dx, dy = abs(X-x0), abs(Y-y0); st = (dx/s_)**.62+(dy/(s_*1.35))**.62; pearl = np.maximum(pearl, step(1.0, .80, st)); near = sorted(S_, key=lambda q: math.hypot(q[0]-x0, q[1]-y0))[1:3]
        for q in near[:1 if i % 3 else 2]: d, t_ = line(X, Y, (x0, y0), q); gold = np.maximum(gold, step(.014, .003, d)*step(.10, .16, t_)*step(.90, .84, t_)*.8*(math.hypot(q[0]-x0, q[1]-y0) < 1.25))
    top_ = np.zeros_like(X)-9; n_ = 6
    for k in range(n_): # the boards of the sea, from the far one to the near one
        base = -.55-k*.80; wl = 1.18+.10*k; ph = .5*k+.13*k*k; u = (X/wl+ph) % 1; cr_ = base+(.20+.035*k)*(1-np.abs(2*((u+.10*np.sin(u*T))%1)-1))**1.7*1.9+.05*np.sin(X*1.3+k*2); d = cr_-Y; on = step(-.008, .012, d); ih = -.10+.052*k; sh_ = np.exp(-np.maximum(-d, 0)/.11)*(1-on); h = h*(1-on)+(ih+.05*np.exp(-np.maximum(d, 0)*2.4)+.012*noise(X, Y, 5, 30+k, 4))*on-.02*sh_; base_c = mix(hexc('#0f3a4c'), hexc('#2b9097'), (k+.5)/n_*np.ones_like(X)); gr = np.clip(d/.9, 0, 1); cc = mix(base_c*1.10, base_c*.50, gr); rip = .5+.5*np.sin((d*15+.9*np.sin(X*3+k))); cc = cc*(.88+.16*rip*np.exp(-d*1.1))[..., None]; c = mix(c, cc, on); c = c*(1-.45*sh_)[..., None]; gold = gold*(1-on); pearl = pearl*(1-on); edge = step(.050, .030, abs(d-.042)); gold = np.maximum(gold, edge*on); foam = step(.035, .012, abs(d-.145-.03*np.sin(X*9+k)))*step(.35, .75, noise(X, Y, 2.4, 50+k, 3))*on; pearl = np.maximum(pearl, foam*.8)
    for d, w in ((.16, .034), (.36, .012)): f = L(bd-d, w); gold = np.maximum(gold*(bd > .36), f) if d > .3 else np.maximum(gold, f)
    frame = (bd < .36)&(bd > .16); c = np.where(frame[..., None], mix(hexc('#0a2230'), hexc('#123a4a'), big), c); h = np.where(frame, .02+.01*big, h); pearl = pearl*(bd > .38); wv = (np.where(W/2-abs(X) < H/2-abs(Y), Y, X)/.36) % 1-.5; q = bd-.262; gold = np.maximum(gold, frame*step(.016, .004, abs(q-.040*np.sin(wv*T)))) # a small wave runs round the edge
    for sx in (1, -1): # a shell in every corner
        for sy in (1, -1): ux, uy = W/2-.16-X*sx, H/2-.16-Y*sy; rr = np.hypot(ux, uy); an = np.arctan2(uy, ux); on = step(.80, .77, rr+.03*np.cos(an*4*7))*(ux > -.02)*(uy > -.02)*(rr > .0); ribs = .5+.5*np.cos(an*4*7); h = h*(1-on)+on*(.05+.07*ribs*np.clip(rr/.8, 0, 1)+.05*np.sin(np.clip(rr/.8, 0, 1)*math.pi)); c = mix(c, mix(hexc('#a9835c'), hexc('#ffeac5'), ribs*.8+.2*np.clip(rr, 0, 1)), on); gold = gold*(1-on)+on*step(.03, .012, abs(rr-.74)); pearl = np.maximum(pearl*(1-on), on*.55)
    hole = step(2.56, 2.50, R); h = h*(1-hole); wear = step(.60, .80, noise(X, Y, 1.5, 70)); h += gold*.030+pearl*.018*(1-hole); ao = light(h)*(1-.55*np.exp(-np.maximum(R-3.16, 0)/.14)*(R > 3.0)); green = step(.9, .55, ao)*gold*.5+gold*step(.6, .75, noise(X, Y, 1.7, 71))*.45; g2 = mix(hexc('#8a5a22'), hexc('#f0bb72'), .30+.65*noise(X, Y, 4.5, 72)); g2 = mix(g2, hexc('#4f8f7c'), green); c = mix(c, hexc('#ffeac5'), pearl*.92); c = mix(c, g2, gold*(1-wear*.45)); c = mix(c, hexc('#02080c'), hole)
    save(out, 'tide', h, c, gold*.92*(1-green*.6)*(1-wear*.35), np.clip(np.where(gold > .5, .30+.14*noise(X, Y, 6, 73), .22+.20*noise(X, Y, 3, 74)+.10*wear), .1, .9), pearl*(Y > -.5)*.5, ao)
if __name__ == '__main__':
    for k in sys.argv[2:]: globals()[k](sys.argv[1])
