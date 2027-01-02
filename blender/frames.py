"""Sleeves with a body: a frame that goes round a card, back and front, in brass, oak, bone and so on. Only the front half is kept, the game mirrors it.
How thick a sleeve is gets decided in the game: every point knows how much it goes along with that (1: it sits on the front, 0: it stays in the middle).
Usage: python frames.py OUT_DIR ID       all of them: for i in brass oak ...; do python frames.py OUT $i; done"""
import sys, os, json, struct
HERE = os.path.dirname(os.path.abspath(__file__)); sys.argv = [sys.argv[0], *sys.argv[1:3]]
src = open(os.path.join(HERE, 'creatures.py')).read(); exec(src.split('# ---- what each world has in it.')[0]); exec('def gear'+src.split('def gear')[1].split('# Who drives whom')[0]); exec('def bumps'+src.split('def bumps')[1].split('def kraken')[0]) # the same tools the creatures are made with
W, H, CR, TH = 7.16, 10.0, .36, .5            # the card, its corners, and the thickness the shading is worked out for
IN, OUTER = -.17, .46                          # the frame lies a little over the card's edge, and stands out this far

# ---- going round a card: how far along, how far out from its edge
def around(o=0.):
    """Length of the way round at some distance from the card's edge."""
    r = CR+o; return 2*(W-2*CR)+2*(H-2*CR)+2*math.pi*r
STR = [(W-2*CR), (H-2*CR)]
def spot(u, o):
    """u from 0 to 1, clockwise from the top left corner's end: where it is, and which way is out."""
    u = u % 1; L0 = around(0); s = u*L0; q = math.pi/2*CR; a, b = W/2-CR, H/2-CR
    for (x0, y0, dx, dy, l, cx, cy, t0) in ((-a, H/2, 1, 0, 2*a, a, b, math.pi/2), (W/2, b, 0, -1, 2*b, a, -b, 0), (a, -H/2, -1, 0, 2*a, -a, -b, -math.pi/2), (-W/2, -b, 0, 1, 2*b, -a, b, -math.pi)):
        if s <= l: nx, ny = -dy, dx; return np.array((x0+dx*s+nx*o, y0+dy*s+ny*o)), np.array((nx, ny)), np.array((dx, dy))
        s -= l
        if s <= q: t = t0-s/CR; n = np.array((math.cos(t), math.sin(t))); return np.array((cx, cy))+n*(CR+o), n, np.array((n[1], -n[0]))
        s -= q
    return spot(0, o)
A_, B_ = W-2*CR, H-2*CR; L0 = around(0); Q_ = math.pi/2*CR
CORNERS = [(A_+Q_/2)/L0, (A_+Q_+B_+Q_/2)/L0, (2*A_+2*Q_+B_+Q_/2)/L0, (2*A_+3*Q_+2*B_+Q_/2)/L0]
SIDES = [A_/2/L0, (A_+Q_+B_/2)/L0, (A_*1.5+2*Q_+B_)/L0, (2*A_+3*Q_+1.5*B_)/L0]; LENS = [A_, B_, A_, B_]
def steps(straight, corner):
    """Places to cut the way round: few on the straights, more in the corners."""
    u, s = [], 0
    for l in LENS: n = max(1, int(round(l/straight))); u += [(s+l*i/n)/L0 for i in range(n)]; s += l; u += [(s+Q_*i/corner)/L0 for i in range(corner)]; s += Q_
    return u
parts = {'f': []}; F = parts['f']; rs = np.random.RandomState(7)
def put(p, w=1.): p.w = np.broadcast_to(np.asarray(w, float), (len(p.v),)).copy(); F.append(p); return p
def ring(prof, cell, tint=1, straight=.5, corner=5, bend=None, glow=0, k=None, sharp=30):
    """A profile pulled all the way round. prof: (how far out, how high, how much it goes along with the thickness)."""
    us = steps(straight, max(10, corner)); m = len(prof); v, w, t, uu = [], [], [], []
    for u in us:
        for j, (o, z, ww) in enumerate(prof):
            if bend: do, dz = bend(u, o, z, ww); o += do; z += dz
            p, n, d = spot(u, o); v.append((*p, z)); w.append(ww); uu.append(u)
    N = len(us)
    for i in range(N):
        for j in range(m-1): a, b, c, d = i*m+j, ((i+1) % N)*m+j, ((i+1) % N)*m+j+1, i*m+j+1; t += [(a, b, c), (a, c, d)]
    v, t, w = np.array(v), np.array(t), np.array(w); g = glow(np.array(uu), v) if callable(glow) else glow; c = tint(np.array(uu), v) if callable(tint) else tint
    fn = np.cross(v[t[:, 1]]-v[t[:, 0]], v[t[:, 2]]-v[t[:, 0]]); mid = v[t].mean(1); up = (fn*np.stack([np.zeros(len(t)), np.zeros(len(t)), np.ones(len(t))], 1)).sum()
    if up < 0: t = t[:, ::-1]
    if sharp: V2, T2, n, src = split(v, t, sharp); w = w[src]; c = np.asarray(c)[src] if np.ndim(c) == 2 else c; g = np.asarray(g)[src] if np.ndim(g) else g; p = Piece(V2, T2, cell, c, g, n)
    else: p = Piece(v, t, cell, c, g)
    return put(p, w)
def less2(p, k):
    v, t = thin(np.concatenate([p.v[:, :2], (p.v[:, 2]+p.w*4)[:, None]], 1), p.t, k); i = cKDTree(np.concatenate([p.v[:, :2], (p.v[:, 2]+p.w*4)[:, None]], 1)).query(v)[1]; w = p.w[i]; v[:, 2] -= w*4; q = Piece(v, t, p.cell, p.tint[i], p.glow[i]); q.w = w; F[F.index(p)] = q; return q
def along(u, pts, o=0., z=0.):
    """Something modelled with x along the edge, y outward, z up, put down at u."""
    p, n, d = spot(u, o); pts = np.asarray(pts, float); return np.stack([p[0]+d[0]*pts[:, 0]+n[0]*pts[:, 1], p[1]+d[1]*pts[:, 0]+n[1]*pts[:, 1], z+pts[:, 2]], 1)
def set_(u, p, o=0., z=0., w=1.):
    """Puts a piece down somewhere on the way round."""
    a, n, d = spot(u, o); M = Matrix(((d[0], n[0], 0, a[0]), (d[1], n[1], 0, a[1]), (0, 0, 1, z), (0, 0, 0, 1))); return put(p.move(M), w)
def rivet(u, o, z, r=.07, cell=STEEL, tint=1, h=.6, slot=False, seg=10):
    v, t = spun([(r, -.02), (r, r*h*.35), (r*.8, r*h*.8), (r*.4, r*h), (0, r*h*1.02)], seg); set_(u, Piece(v, t, cell, tint), o, z)
    if slot: a = rs.uniform(0, 3.1); q = [(x*math.cos(a)-y*math.sin(a), x*math.sin(a)+y*math.cos(a), r*h*1.06) for x, y in ((-r*.8, -r*.13), (r*.8, -r*.13), (r*.8, r*.13), (-r*.8, r*.13))]; set_(u, Piece(q, [(0, 1, 2), (0, 2, 3)], IRON, .25), o, z)
def strand(fn, cell, tint=1, n=220, seg=6, glow=0, w=1., closed=True):
    """A line that runs round the card: fn(u) gives (how far out, how high, how thick)."""
    v, t = [], []; P = []
    for i in range(n): u = i/n; o, z, r = fn(u); p, nn, d = spot(u, o); P.append((np.array((*p, z)), r))
    for i, (p, r) in enumerate(P):
        d = P[(i+1) % n][0]-P[i-1][0]; d /= max(np.linalg.norm(d), 1e-9); a = np.cross(d, (0, 0, 1.)); a /= max(np.linalg.norm(a), 1e-9); b = np.cross(a, d); v += [p+r*(a*math.cos(j*T/seg)+b*math.sin(j*T/seg)) for j in range(seg)]
    for i in range(n):
        for j in range(seg): a0, b0, c0, d0 = i*seg+j, i*seg+(j+1) % seg, ((i+1) % n)*seg+(j+1) % seg, ((i+1) % n)*seg+j; t += [(a0, c0, b0), (a0, d0, c0)]
    v = np.array(v); t = np.array(t); p = Piece(v, t, cell, tint, glow); c = v.reshape(n, seg, 3).mean(1).repeat(seg, 0)
    if ((p.n*(v-c)).sum(1)).mean() < 0: p.flip(); p.n *= -1
    return put(p, w)
def body(cell, tint=1, side=None, lip=.05, high=.11, straight=1.2, corner=7, edge=.07, out=OUTER):
    """The plain frame everything else sits on: over the card's edge, up, over, and down the outside."""
    return ring([(IN, -.10, 1), (IN, lip*.4, 1), (IN+.05, lip, 1), (.02, high, 1), (out-.16, high, 1), (out-edge, high-.03, 1), (out, high-.03-edge, 1), (out, 0, 0)], cell, tint, straight, corner)

def brass():
    body(BRASS, 1.15, high=.10)
    # its edge is a cogwheel, from corner to corner
    n = 92
    for i in range(n):
        u = (i+.5)/n; q = [(-.085, OUTER-.05, 1), (-.055, OUTER+.085, 1), (.055, OUTER+.085, 1), (.085, OUTER-.05, 1)]; hi = [(x, y-(.0 if k in (0, 3) else .0), -.05) for k, (x, y, _) in enumerate(q)]; lo = [(x, y, 0.) for x, y, _ in q]; v = np.array(hi+lo); t = [(0, 2, 1), (0, 3, 2), (0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6)]; v[:, 1] += 0
        p = Piece(v, t, BRASS, 1.0, sharp=20); w = np.where(np.abs(p.v[:, 2]) > .01, 1., 0.); 
        if p.n[:, 2].max() < .5: p.flip(); p.n *= -1
        set_(u, p, 0, 0, w)
    strand(lambda u: (IN+.09, .075, .042), GOLD, 1.1, 120, 6); strand(lambda u: (OUTER-.12, .10, .034), GOLD, 1.0, 120, 6)
    for c in CORNERS: # a small works in every corner: three wheels that could turn
        for i_, (a, o, r, k, cell) in enumerate(((0, .13, .44, 16, GOLD), (-.052, .17, .25, 10, STEEL), (.052, .17, .25, 10, IRON))):
            for p in gear(k, r*2/k, .075, 5 if k > 12 else 4, cell, 1.1, .72): set_(c+a, p, o, .10).hub = (*spot(c+a, o)[0], 1 if i_ == 0 else -1.6)
        rivet(c, .13, .20, .07, STEEL, 1, .7, True, 12)
    for s, l in zip(SIDES, LENS):
        for k in range(-3, 4):
            if abs(k) == 0: continue
            rivet(s+k*l/8.6/L0, .14, .10, .062, GOLD if k % 2 else STEEL, 1.05, .7, True)
        v, t = ball((0, 0, 0), (.30, .13, .09), 16, 8); set_(s, Piece(v, t, GLASS, (1.5, .1, .12), .16), .14, .11); v, t = sweep([(math.cos(a)*.34, math.sin(a)*.165, 0) for a in np.linspace(0, T, 21)], lambda u: .035, 6, n=2); set_(s, Piece(v, t, GOLD, 1.1), .14, .12)
def noise(u, o, z, f, seed): a = u*T; return fbm(np.array([[math.cos(a)*f+20+o*f*.9]]), np.array([[math.sin(a)*f*1.5+20+z*3]]), seed, 4)[0, 0]
def oak():
    bark = lambda u, o, z, w: ((lambda q: (((q-.5)*.16 if o > IN+.08 else 0), (q-.45)*.17*(w > .5)*(o > IN+.03)))(noise(u, o, z*w, 9, 3)))
    def tint(u, v): q = np.array([noise(a, math.hypot(*b[:2])*.3, 0, 14, 8) for a, b in zip(u, v)]); return np.array([1.45, 1.28, 1.05])*(.45+1.0*q)[:, None]
    p = ring([(IN, -.10, 1), (IN, .03, 1), (-.06, .09, 1), (.08, .135, 1), (.2, .13, 1), (.33, .10, 1), (.43, .02, 1), (.46, -.07, 1), (.45, 0, 0)], BARK, tint, .2, 6, bark, sharp=0); less2(p, .62)
    for i, (f, ph, h) in enumerate(((7, 0, .16), (7, math.pi, .16), (5, 1.3, .12))): strand(lambda u: (.13+.19*math.sin(u*T*f+ph), h+.05*math.cos(u*T*f*1.0+ph+.5)+.02*math.sin(u*T*23+i), .052+.018*math.sin(u*T*11+ph)), BARK, (1.25-.2*i, 1.05-.15*i, .8), 190, 6)
    def leaf(a, l, c): d = np.array((math.cos(a), math.sin(a), .25)); s = np.array((-d[1], d[0], 0)); q = [d*l*x+s*l*y+np.array((0, 0, l*z)) for x, y, z in ((0, 0, 0), (.3, .26, .08), (.68, .22, .1), (1, 0, 0), (.68, -.22, .1), (.3, -.26, .08), (.5, 0, 0))]; return Piece(q, [(0, 6, 1), (1, 6, 2), (2, 6, 3), (3, 6, 4), (4, 6, 5), (5, 6, 0)], LEAF, c)
    for i, c in enumerate(CORNERS):
        for j in range(13): a = j*2.399; u = c+rs.uniform(-.028, .028); p = leaf(a, rs.uniform(.26, .46), np.array([1.0, 1.05, .65])*rs.uniform(.7, 1.6)); p = p if p.n[:, 2].mean() > 0 else Piece(p.v, p.t[:, ::-1], LEAF, p.tint); set_(u, p, rs.uniform(.02, .3), .17+.05*rs.rand())
        for j in range(3): v, t = ball((0, 0, 0), .075, 10, 7); set_(c+(j-1)*.009, Piece(v, t, SKIN, (1.9, .25, .2), .1), .1+.09*(j % 2), .26)
    for k in range(26):
        u = rs.rand()
        if min(abs((u-c+.5) % 1-.5) for c in CORNERS) < .035: continue
        p = leaf(rs.uniform(0, T), rs.uniform(.2, .34), np.array([1.0, 1.05, .6])*rs.uniform(.6, 1.5)); p = p if p.n[:, 2].mean() > 0 else Piece(p.v, p.t[:, ::-1], LEAF, p.tint); set_(u, p, rs.uniform(0, .3), .17)
    for k in range(9): # mushrooms that glow
        u = SIDES[k % 4]+rs.uniform(-.07, .07); r = rs.uniform(.07, .115); v, t = spun([(r*.28, -.05), (r*.24, r*.9), (r*1.0, r*.9), (r*.92, r*1.25), (r*.5, r*1.55), (0, r*1.62)], 10); set_(u, Piece(v, t, PEARL, (.5, 1.5, 1.25), .8), rs.uniform(.14, .34), .12)
def tide():
    body(BRASS, lambda u, v: np.array([.42, .95, .78])*(.75+.5*np.array([noise(a, 0, 0, 16, 5) for a in u]))[:, None], high=.05, out=.38)
    for k in range(3): p = strand(lambda u: (.18+.105*math.cos(u*T*30+k*T/3), .10+.08*math.sin(u*T*30+k*T/3), .1), CLAY, (1.25, .92, .55), 300, 6); p.tint *= (.75+.45*rs.rand(len(p.v)))[:, None]
    for c, q in zip(CORNERS, (1, -1, 1, -1)): # an arm round every corner
        pts = [(-.95*q, -.02, .12), (-.66*q, .30, .30), (-.28*q, .24, .44), (.06*q, -.10, .42), (.42*q, .06, .36), (.70*q, .36, .30), (.98*q, .32, .30), (1.06*q, .10, .32), (.90*q, .02, .33)]; r = lambda u: (.145*(1-u)**.75+.022)*min(1, .03+u/.07)**.5; v, t = sweep(pts, r, 12, 0, 0, 6); set_(c, Piece(v, t, FLESH, (1.9, .72, .85)), .13, 0); P = arc(pts, 6)
        for i in range(3, len(P)-6, 2): a = np.array(P[i]); d = np.array(P[i+1])-np.array(P[i-1]); d /= np.linalg.norm(d); s = np.cross(d, (0, 0, 1)); s /= np.linalg.norm(s); rr = r(i/(len(P)-1)); v, t = ball(a+s*rr*.72*q+np.array((0, 0, rr*.66)), rr*.36, 7, 5); set_(c, Piece(v, t, SKIN, (1.5, 1.0, .9)), .13, 0)
    for k in range(34): # barnacles
        u = rs.rand(); r = rs.uniform(.05, .10)
        if min(abs((u-c+.5) % 1-.5) for c in CORNERS) < .035: continue
        v, t = spun([(r, -.05), (r*.72, r*.9), (r*.5, r*.98), (r*.36, r*.55), (0, r*.45)], 8); set_(u, Piece(v, t, BONE, np.array((.85, .9, .82))*rs.uniform(.6, 1.1), sharp=40), rs.uniform(-.06, .36), .13)
    for s in SIDES: v, t = ball((0, 0, 0), .15, 16, 12); set_(s, Piece(v, t, PEARL, 1.25, .12), .14, .2); v, t = spun([(.16, 0), (.25, .02), (.27, .10), (.20, .14), (.15, .08)], 16); set_(s, Piece(v, t, BRASS, (.5, 1.15, .95), sharp=40), .14, .11)
def skull(k=1.):
    f = Field((-.62, -.95, -.35), (.62, .72, .72), .045); f.add(f.ball((0, .12, .05), (.48, .5, .46)), 0); f.add(f.bone((0, -.25, .16), (0, -.55, .18), .28, .22), .1); f.add(f.bone((-.34, .0, .32), (.34, .0, .32), .09), .06)
    for q in (1, -1): f.cut(f.ball((.19*q, -.1, .5), (.15, .14, .2)), .03)
    f.cut(f.bone((0, -.27, .5), (0, -.36, .5), .05, .07), .02); v, t = f.mesh(); L = [less(Piece(v, t, BONE, 1.15), .28)]
    for i in range(5): v, t = ball(((i-2)*.085, -.70, .30-.015*abs(i-2)), (.036, .09, .05), 6, 5); L.append(Piece(v, t, BONE, 1.05))
    for q in (1, -1): v, t = ball((.19*q, -.1, .34), .085, 8, 6); L.append(Piece(v, t, PEARL, (.35, 1.9, 1.1), 1))
    for p in L: p.v *= k
    return L
def bone():
    body(STONE, (.34, .40, .36), high=.03, out=.34)
    def long(u0, u1, r):
        n = 12; pts = []
        for i in range(n+1): p, nn, d = spot(u0+(u1-u0)*i/n, .15); pts.append((*p, .115+.02*math.sin(i*1.9)))
        v, t = sweep(pts, lambda q: r*(1.28-.55*math.sin(q*math.pi)**.5), 9, n=2); put(Piece(v, t, BONE, 1.0)); L = []
        for u, s in ((u0, 1), (u1, -1)):
            for o in (-.085, .1): v, t = ball((0, 0, 0), (r*1.15, r*1.15, r*1.05), 9, 7); set_(u, Piece(v, t, BONE, 1.05), .15+o, .12)
    for s, l, n in zip(SIDES, LENS, (2, 3, 2, 3)):
        seg = (l-.95)/n
        for i in range(n): c = s+((i+.5)-n/2)*seg/L0; long(c-seg*.45/L0, c+seg*.45/L0, .125)
        for i in range(1, n):
            c = s+(i-n/2)*seg/L0
            for j in range(4): v, t = sweep([(math.cos(a)*.03+(j-1.5)*.055, math.cos(a)*.30, math.sin(a)*.185) for a in np.linspace(-.25, math.pi+.25, 9)], lambda u: .034, 5, n=2); set_(c, Piece(v, t, HORN, (1.5, 1.15, .9)), .15, .06)
    for i, c in enumerate(CORNERS):
        p, n, d = spot(c, .06)
        for q in skull(.62): up = 1 if p[1] > 0 else -1; a = math.atan2(-p[0]*.0, 1); q.v = q.v+np.array((p[0], p[1]+.07, .12)); put(q)
    for k in range(40): u = rs.rand(); v, t = ball((0, 0, 0), rs.uniform(.025, .05), 6, 5); set_(u, Piece(v, t, STONE, rs.uniform(.5, 1.1)), rs.uniform(-.08, .3), .04)
def star(r, k=8, h=.1, inner=.42):
    v = [(0, 0, h)]+[((r if i % 2 == 0 else r*inner)*(1 if i % 4 == 0 else .74 if i % 2 == 0 else 1)*math.cos(i*math.pi/k), (r if i % 2 == 0 else r*inner)*(1 if i % 4 == 0 else .74 if i % 2 == 0 else 1)*math.sin(i*math.pi/k), 0) for i in range(2*k)]; return Piece(v, [(0, 1+i, 1+(i+1) % (2*k)) for i in range(2*k)], STEEL, 1.15, sharp=5)
def night():
    facet = lambda u, o, z, w: ((.018 if int(round(u*300)) % 2 else -.012) if .3 < o else 0, 0)
    ring([(IN, -.10, 1), (IN, .03, 1), (-.02, .12, 1), (.27, .12, 1), (.46, -.02, 1), (.46, 0, 0)], OBSID, (1.3, 1.25, 1.6), .42, 5, facet, sharp=12)
    strand(lambda u: (IN+.085, .085, .034), STEEL, 1.15, 120, 6); strand(lambda u: (.285, .125, .026), STEEL, 1.1, 120, 6)
    for c in CORNERS: p = star(.42, 8, .11); p.glow[:] = np.clip(p.v[:, 2]/.11, 0, 1)*.35; set_(c, p, .12, .13); v, t = ball((0, 0, 0), .075, 10, 8); set_(c, Piece(v, t, PEARL, (1.2, 1.4, 1.9), 1), .12, .25)
    for s, l in zip(SIDES, LENS): # the moon, from new to full and back
        n = 7
        for i in range(n):
            ph = (i-(n-1)/2)/((n-1)/2); u = s+(i-(n-1)/2)*l*.118/L0; r = .115; v, t = ball((0, 0, 0), (r, r, r*.7), 16, 10); a = math.pi*(1-abs(ph)); sgn = -1 if ph < 0 else 1; lit = np.clip((v[:, 0]*sgn*-1/r+math.cos(a)*-1+.0)*6, 0, 1) if abs(ph) > .01 else np.ones(len(v)); p = Piece(v, t, PEARL, np.array([.12, .13, .2])+(np.array([1.5, 1.5, 1.6])-np.array([.12, .13, .2]))*lit[:, None], lit*.45); set_(u, p, .125, .13)
        for i in range(n-1): u = s+(i-(n-2)/2)*l*.118/L0; p = star(.06, 4, .03); p.glow[:] = .6; set_(u, p, .125, .125)
def hoard():
    body(GOLD, 1.0, high=.09); strand(lambda u: (IN+.085, .085, .046+.012*math.sin(u*T*170)), GOLD, 1.15, 680, 5)
    n = 84 # a row of scales that lie over each other like tiles
    for row, (o, h, k) in enumerate(((.40, .03, 1.0), (.24, .085, .92))):
        for i in range(n):
            u = (i+.5*(row % 2))/n; w_ = .205*k; prof = [(-.5, 0), (-.46, .34), (-.28, .72), (0, 1), (.28, .72), (.46, .34), (.5, 0)]; v = [(x*w_*2, y*.27-.13, .035+.025*y+.03*(1-4*x*x)) for x, y in prof]+[(0, -.02, .1)]; p = Piece(v, [(7, a+1, a) for a in range(6)]+[(7, 0, 6)], SCALE, np.array([1.25, 1.0, .9])*(.85+.35*((i*7) % 5)/4)); p = p if p.n[:, 2].mean() > 0 else Piece(p.v, p.t[:, ::-1], SCALE, p.tint); set_(u, p, o-.05, h)
    for c in CORNERS: # claws that hold the card
        v, t = ball((0, 0, 0), (.42, .30, .18), 14, 9); v, h = bumps(v, normals(v, t), .1, .03, 4, .5); set_(c, Piece(v, t, SCALE, (1.2, .95, .9)), .22, .08)
        for j in (-1, 0, 1): v, t = sweep([(j*.17, .18, .16), (j*.24, -.02, .33), (j*.30, -.26, .30), (j*.31, -.44, .12)], lambda u: .085*(1-u)**.7+.008, 8, 0, 0, 5); set_(c, Piece(v, t, HORN, 1.5), .22, .02)
    for s, l, cs in zip(SIDES, LENS, (((.2, 1.2, .5), (.3, .6, 2.0)), ((1.9, .2, .25), (.25, .6, 2.0), (1.9, .2, .25)), ((.2, 1.2, .5), (.3, .6, 2.0)), ((1.9, .2, .25), (.2, 1.3, .5), (1.9, .2, .25)))):
        for i, col in enumerate(cs):
            u = s+(i-(len(cs)-1)/2)*l*.3/L0; g_ = [(math.cos(a)*.19, math.sin(a)*.13) for a in np.linspace(0, T, 9)[:-1]]; v = [(0, 0, .15)]+[(x*.55, y*.55, .15) for x, y in g_]+[(x, y, .05) for x, y in g_]+[(x*.9, y*.9, -.04) for x, y in g_]; t = [(0, 1+a, 1+(a+1) % 8) for a in range(8)]
            for b in (0, 1): t += [q for a in range(8) for q in ((1+b*8+a, 9+b*8+a, 9+b*8+(a+1) % 8), (1+b*8+a, 9+b*8+(a+1) % 8, 1+b*8+(a+1) % 8))]
            set_(u, Piece(v, t, GLASS, np.array(col)*.9, .22, sharp=12), .14, .13); v, t = sweep([(math.cos(a)*.215, math.sin(a)*.155, 0) for a in np.linspace(0, T, 17)], lambda u: .036, 6, n=2); set_(u, Piece(v, t, GOLD, 1.15), .14, .13)
def gilt():
    ring([(IN, -.10, 1), (IN, .02, 1), (IN+.05, .045, 1), (-.06, .04, 1), (-.02, .075, 1), (.04, .075, 1), (.08, .05, 1), (.20, .085, 1), (.30, .165, 1), (.38, .17, 1), (.44, .11, 1), (.46, .02, 1), (.43, -.05, 1), (.46, -.09, 1), (.46, 0, 0)], GOLD, lambda u, v: (.82+.3*np.array([noise(a, 0, 0, 12, 2) for a in u]))[:, None]*np.array([1.05, .96, .82]), 1.4, 6, sharp=26)
    n = 120 # a string of beads along the picture
    for i in range(n): v, t = ball((0, 0, 0), (.088, .05, .045), 6, 4); set_(i/n, Piece(v, t, GOLD, 1.15), -.045, .06)
    def curl(q, k, turns=1.35): # a leaf that rolls up at its end
        pts = [(q*k*(.05+.62*u), k*(.02+.10*math.sin(u*2.4)), .02+.05*math.sin(u*3)) for u in np.linspace(0, 1, 5)]; c = np.array((q*k*.70, k*-.02, .05)); pts += [tuple(c+np.array((q*math.sin(a)*k*.13*(1-a/(turns*T)*.75), math.cos(a)*k*.13*(1-a/(turns*T)*.75), .03+.02*a/T))) for a in np.linspace(.2, turns*T, 9)]; return sweep(pts, lambda u: k*(.075*(1-u)**.6+.016), 5, 0, 0, 2)
    def palm(k, w): # an acanthus: seven fingers out of one cup
        L = []
        for j in range(-3, 4): a = j*.40; l = k*(1-.09*abs(j)); v, t = sweep([(0, -.06*k, .03), (math.sin(a)*l*.5, math.cos(a)*l*.45-.05*k, .13*k+.03), (math.sin(a)*l, math.cos(a)*l*.82-.05*k, .05)], lambda u: k*.105*math.sin(min(1, u*1.15+.16)*math.pi)**.7+.008, 5, n=3); L.append(Piece(v, t, GOLD, 1.12))
        v, t = ball((0, -.05*k, .05), (.15*k, .12*k, .11*k), 10, 7); L.append(Piece(v, t, GOLD, 1.25)); return L
    for c in CORNERS:
        for p in palm(.60, 1): set_(c, p, .03, .09)
        for q in (1, -1):
            v, t = curl(q, 1.05); set_(c+q*.008, Piece(v, t, GOLD, 1.1), .2, .12); v, t = curl(q, .72); set_(c+q*.034, Piece(v, t, GOLD, 1.05), .12, .11)
    for s, l in zip(SIDES, LENS):
        for p in palm(.46, 1): set_(s, p, .06, .10)
        for q in (1, -1):
            for k, z in ((.0062, .78), (.030, .60)): v, t = curl(q, z); set_(s+q*k, Piece(v, t, GOLD, 1.08), .17, .12)
def iron():
    dent = lambda u, o, z, w: ((noise(u, o, 0, 15, 9)-.5)*.05, (noise(u, o, 1, 26, 6)-.5)*.085*(w > .5)*(IN+.03 < o < .42))
    p = ring([(IN, -.10, 1), (IN, .03, 1), (-.06, .095, 1), (.06, .115, 1), (.18, .115, 1), (.30, .11, 1), (.41, .07, 1), (.46, -.02, 1), (.46, 0, 0)], IRON, lambda u, v: (.85+.6*np.array([noise(a, 0, 0, 30, 4) for a in u]))[:, None]*np.array([1.15, 1.1, 1.1]), .16, 5, dent, sharp=0); less2(p, .55)
    for c in CORNERS: # plates over the corners
        m = 9; v, t = [], []; r_ = [(-.10, .12), (-.05, .165), (.40, .165), (.50, .08), (.50, -.12)]
        for i in range(m):
            q = (i/(m-1)-.5)*2; u = c+q*.030; cut = .13*max(0, abs(q)-.72)/.28
            for o, z in r_: p_, n_, d_ = spot(u, min(o+cut*(1 if o < .2 else 0), .5)); v.append((*p_, z))
        for i in range(m-1):
            for j in range(len(r_)-1): a, b, c_, d = i*5+j, (i+1)*5+j, (i+1)*5+j+1, i*5+j+1; t += [(a, b, c_), (a, c_, d)]
        p = Piece(np.array(v), np.array(t), STEEL, (.72, .74, .8), sharp=25); p = p if p.n[:, 2].mean() > 0 else Piece(np.array(v), np.array(t)[:, ::-1], STEEL, (.72, .74, .8), sharp=25); put(p)
        for q in (-1, 0, 1): rivet(c+q*.021, .17, .16, .085, STEEL, 1.05, .8, False, 10)
    for s, l in zip(SIDES, LENS):
        n = 5 if l > 7 else 3
        for i in range(n): rivet(s+(i-(n-1)/2)*l*.155/L0, .16, .10, .088, IRON, 1.7, .85, False, 10)
RUNES = [((0, 0, 0, 1), (0, 1, .5, .7), (0, .6, .5, .3)), ((0, 0, 0, 1), (.5, 0, .5, 1), (0, 1, .5, .5)), ((.25, 0, .25, 1), (0, .7, .25, 1), (.5, .7, .25, 1)), ((0, 0, .5, 1), (.5, 0, 0, 1)), ((0, 0, 0, 1), (0, .5, .5, 1), (0, .5, .5, 0)), ((.25, 0, .25, 1), (0, .3, .5, .7)), ((0, 0, 0, 1), (0, .9, .5, .6), (.5, .6, .5, 0)), ((0, 0, .25, .5), (.25, .5, 0, 1), (.5, 0, .25, .5), (.25, .5, .5, 1))]
def stone():
    def chip(u, o, z, w): q = noise(u, o, 0, 13, 3); e = max(0, noise(u, 3, 0, 24, 12)-.58)*1.1; return ((q-.5)*.05-(e if o > .3 else 0), ((noise(u, o, 2, 34, 7)-.5)*.05-(e*.6 if o > .25 else 0))*(w > .5)*(o > IN+.03))
    def tint(u, v): q = np.array([noise(a, math.hypot(*b[:2])*.5, 0, 20, 21) for a, b in zip(u, v)]); m = np.clip((np.array([noise(a, 7, 0, 7, 31) for a in u])-.56)*7, 0, 1)*.75; return (np.array([1.15, 1.15, 1.2])*(.6+.75*q)[:, None])*(1-m[:, None])+m[:, None]*np.array([.42, .72, .25])
    p = ring([(IN, -.10, 1), (IN, .05, 1), (-.10, .12, 1), (0, .125, 1), (.09, .125, 1), (.19, .125, 1), (.30, .12, 1), (.40, .09, 1), (.46, .0, 1), (.47, 0, 0)], STONE, tint, .17, 5, chip, sharp=0); less2(p, .6)
    for s, l in zip(SIDES, LENS):
        n = 7 if l > 7 else 5
        for i in range(n):
            u = s+(i-(n-1)/2)*l*.122/L0; g_ = RUNES[rs.randint(len(RUNES))]
            for (x0, y0, x1, y1) in g_: v, t = sweep([((x0-.25)*.42, (y0-.5)*.34, .0), ((x1-.25)*.42, (y1-.5)*.34, .0)], lambda u: .026, 5, n=2, cap=True); set_(u, Piece(v, t, PEARL, (.45, 1.15, 1.9), 1), .13, .125)
    for c in CORNERS: # a knot in the corners
        v, t = spun([(.34, -.1), (.34, .07), (.29, .12), (.22, .12), (.19, .08), (.15, .08), (.11, .13), (0, .15)], 20); set_(c, Piece(v, t, STONE, (1.25, 1.25, 1.3), sharp=30), .09, .10); v, t = sweep([(math.cos(a)*.245, math.sin(a)*.245, .125) for a in np.linspace(0, T, 21)], lambda u: .022, 5, n=2); set_(c, Piece(v, t, PEARL, (.45, 1.15, 1.9), 1), .09, .10)
def hide():
    pad = lambda u, o, z, w: (0, (noise(u, o, 0, 18, 14)-.5)*.045*(w > .5)*(IN+.02 < o < .44))
    p = ring([(IN, -.10, 1), (IN, .01, 1), (-.13, .055, 1), (-.02, .11, 1), (.13, .135, 1), (.27, .11, 1), (.38, .05, 1), (.44, -.03, 1), (.46, -.10, 1), (.46, 0, 0)], HORN, lambda u, v: (1.35+1.1*np.array([noise(a, math.hypot(*b[:2])*.6, 0, 30, 16) for a, b in zip(u, v)]))[:, None]*np.array([1.5, .95, .62]), .22, 6, pad, sharp=0); less2(p, .6)
    n = 118 # two rows of stitches
    for i in range(n):
        for o, z in ((-.085, .088), (.335, .088)): v, t = sweep([(-.075, 0, -.02), (-.04, 0, .018), (.04, 0, .018), (.075, 0, -.02)], lambda u: .019, 5, n=1); set_(i/n, Piece(v, t, BONE, (1.25, 1.0, .68)), o, z)
    for c in CORNERS: # brass on the corners, with a knot of leaves cut into it
        m = 11; r_ = [(-.20, .10), (-.16, .155), (.38, .155), (.50, .06), (.50, -.14)]; v, t = [], []
        for i in range(m):
            q = (i/(m-1)-.5)*2; u = c+q*.034; cut = .36*max(0, abs(q)-.35)/.65
            for o, z in r_: p_, n_, d_ = spot(u, o+cut*(.5 if o < .2 else 0)); v.append((*p_, z))
        for i in range(m-1):
            for j in range(4): a, b, c_, d = i*5+j, (i+1)*5+j, (i+1)*5+j+1, i*5+j+1; t += [(a, b, c_), (a, c_, d)]
        p = Piece(np.array(v), np.array(t), BRASS, 1.15, sharp=25); put(p if p.n[:, 2].mean() > 0 else Piece(np.array(v), np.array(t)[:, ::-1], BRASS, 1.15, sharp=25))
        p = star(.2, 4, .05, .5); p.cell = GOLD; set_(c, p, .14, .155); rivet(c-.023, .22, .15, .055, GOLD, 1.1, .8); rivet(c+.023, .22, .15, .055, GOLD, 1.1, .8)
    for s, l in zip(SIDES, LENS):
        for i in (-1, 0, 1): rivet(s+i*l*.2/L0, .125, .125, .10, BRASS, 1.25, .8, False, 12)
def glass():
    ring([(IN, -.10, 1), (IN, 0, 1), (IN+.03, .035, 1), (IN+.07, .05, 1), (.24, .05, 1), (.30, .04, 1), (.40, -.02, 1), (.44, -.06, 1), (.46, -.12, 1), (.46, 0, 0)], GLASS, 1, 3, 14, sharp=24); strand(lambda u: (.325, .028, .014), GLASS, 1, 320, 5) # a clear case, held together by four screws
    for c in CORNERS: rivet(c, .09, .04, .105, STEEL, 1.1, .55, True, 14); v, t = spun([(.12, .0), (.155, .03), (.155, .05), (.12, .055)], 18); set_(c, Piece(v, t, GOLD, 1.0, sharp=30), .09, .03)

globals()[ID]()
# ---- how much light gets everywhere, with the card in place, and a word about the size
floor = Piece([(-W/2, -H/2, TH/2-.07), (W/2, -H/2, TH/2-.07), (W/2, H/2, TH/2-.07), (-W/2, H/2, TH/2-.07)], [(0, 1, 2), (0, 2, 3)], 0); floor.w = np.zeros(4)
for p in F: p.v = p.v.copy(); p.v[:, 2] += p.w*TH/2
shade({'f': F, 'c': [floor]}, 36, 1.2, .8)
for p in F: p.v[:, 2] -= p.w*TH/2
pos = np.concatenate([p.v for p in F]); nor = np.concatenate([p.n for p in F]); col = np.concatenate([np.concatenate([np.sqrt(np.clip(p.tint/2, 0, 1)), np.clip(p.glow, 0, 1)[:, None]], 1) for p in F]); hubs = []
for p in F:
    h = getattr(p, 'hub', None); p.turn = 0
    if h: h = (round(h[0], 4), round(-h[1], 4), h[2]); hubs.append(h) if h not in hubs else None; p.turn = hubs.index(h)+1
kind = np.concatenate([np.stack([np.full(len(p.v), p.cell), np.round(np.clip(p.w, 0, 1)*255), np.zeros(len(p.v)), np.full(len(p.v), p.turn)], 1) for p in F]); idx, n = [], 0
for p in F: idx.append(p.t+n); n += len(p.v)
idx = np.concatenate(idx).ravel(); assert n < 65536, n
key = np.concatenate([np.round(pos*2000), np.round(nor*60), np.round(col*120), kind], 1); _, one, back = np.unique(key, axis=0, return_index=True, return_inverse=True); pos, nor, col, kind, idx, n = pos[one], nor[one], col[one], kind[one], np.asarray(back).ravel()[idx], len(one); t_ = idx.reshape(-1, 3); idx = t_[(t_[:, 0] != t_[:, 1]) & (t_[:, 1] != t_[:, 2]) & (t_[:, 0] != t_[:, 2])].ravel()
sw = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); pos, nor = sw(pos), sw(nor); m = float(np.abs(pos).max()); pad = lambda a: np.concatenate([a, np.zeros((len(a), 1))], 1)
head = json.dumps({'n': n, 'i': len(idx), 'm': round(m, 5), **({'hubs': hubs} if hubs else {})}, separators=(',', ':')).encode(); head += b' '*(-len(head) % 4)
b = struct.pack('<I', len(head))+head+pad(np.round(pos/m*32767)).astype('<i2').tobytes()+pad(np.round(nor*127)).astype('i1').tobytes()+np.round(col*255).astype('u1').tobytes()+kind.astype('u1').tobytes()+idx.astype('<u2').tobytes()
open(f'{OUT}/{ID}.bin', 'wb').write(b); print(ID, 'points', n, 'triangles', len(idx)//3, 'KB', len(b)//1024)
