"""The things whose old models weren't good enough, sculpted again. things.py runs this after it has read the old ones."""
AGAIN = {}; mix = lambda a, b, k: a+(b-a)*np.asarray(k)[..., None]; clip01 = lambda x: np.clip(x, 0, 1); noise = lambda v, f, seed, o=4: fbm(v[:, 0]*f+v[:, 2]*f*.73+seed, v[:, 1]*f+v[:, 2]*f*.41+seed*1.7, seed, o)
BASE = lambda p: p.E0.copy()
if not VAULT:
    part_ = part
    def part(name, pivot, make): # what's sculpted inside a part belongs to it
        n = len(MORE); part_(name, pivot, make); MORE[n:] = [(name, p) for _, p in MORE[n:]]
    def stone_(m, seed, loc, w, z=.7):
        """A broken rock: flat sides, worn edges, a rough skin."""
        big = w > .22; o = rock(m, seed, 1, 3 if big else 2)
        for v in o.data.vertices: c = v.co; v.co = c*(1+.05*math.sin(c.x*7+seed)*math.sin(c.y*6+seed*2)+.035*math.sin(c.z*13+c.x*9+seed))
        return fit(smooth(o, 42), loc, (w, w, w*z), (0, 0, seed))

# ---- skulls: the one from the crypt world, with its cracks and teeth
def grab(fn):
    got = {}; was = S0['shade'], S0['save']; S0['shade'] = lambda *a, **k: None; S0['save'] = lambda n, parts, hinge: got.update(parts=parts, hinge=hinge); S0[fn](); S0['shade'], S0['save'] = was; return got
BONES = {}
def skull_parts():
    if not BONES:
        g = grab('boneyard'); k = .38; M = np.array([[k, 0, 0, 0], [0, 0, -k, 0], [0, k, 0, .665], [0, 0, 0, 1]], float)
        for n in ('skull', 'jaw'):
            BONES[n] = []
            for p in g['parts'][n]:
                v = p.v; c = p.tint*AL[BONE]
                if n == 'skull' and len(v) > 400: # the eyes and the nose are holes: dark inside
                    d = np.minimum(np.minimum(np.linalg.norm((v-[.42, 0, .78])/[.37, .33, .42], axis=1), np.linalg.norm((v-[-.42, 0, .78])/[.37, .33, .42], axis=1)), np.linalg.norm((v-[0, -.4, .96])/[.16, .2, .16], axis=1)); c = c*(.06+.94*clip01((d-.8)/.28))[:, None]
                q = Piece(v, p.t, BONE, c, 0, p.n); q.E = np.zeros((len(v), 3)); q.E0 = q.E.copy(); q.g = 0.; q.move(M); BONES[n].append(q)
    return BONES
EYES = Vector((0, -.34, .665)); JAW = Vector((0, .07, .59))
def place(ps, M, tone=1):
    for p in ps: q = p.copy(); q.E = p.E.copy(); q.E0 = p.E0.copy(); q.g = p.g; q.tint = q.tint*np.array(tone); q.move(M); MORE.append(('', q))
def tone_of(m): return (.72, .68, .56) if m.name.startswith('old') else (1, 1, 1)
def bigskull(m, dk, tooth, c, k, tilt=0): M = Matrix.Translation(c)@Matrix.Rotation(tilt, 4, 'Z')@Matrix.Scale(k, 4); place(skull_parts()['skull'], M, tone_of(m)); return M
def jawbone(m, tooth, M): place(skull_parts()['jaw'], M, tone_of(m))
if not VAULT and ID1 == 'crypt':
    src = text[cut:stop]; a = src.index('def skulls():'); b = src.index('def cauldron():'); s_ = src[a:b].replace('M@Vector((0, .04, .42))', 'M@JAW').replace('M@Vector((0, -.5, .62))', 'M@EYES'); assert s_.count('M@JAW') == 1 and s_.count('M@EYES') == 1; exec(s_); AGAIN['skulls'] = skulls
    # the heavy book covers and the candles stay as they are; the top candle stands on the bigger head
if VAULT:
    three_ = three
    def three():
        have = set(bpy.data.objects); three_(); bpy.context.view_layer.update()
        for o in list(bpy.data.objects):
            if o not in have and o.type == 'MESH' and (Vector(o.location).xy-Vector((-1.12, -1.3))).length < .62 and o.data.materials and o.data.materials[0].name.split('.')[0] in ('bone', 'wick', 'page'): bpy.data.objects.remove(o)
        M = Matrix.Translation((-1.15, -1.1, 0))@Matrix.Rotation(-.12, 4, 'Z')@Matrix.Scale(.98, 4); place(skull_parts()['skull']+skull_parts()['jaw'], M)

# ---- the grove
def add(p, part_='', E=None): MORE.append((part_, p))
def knoll(rx, ry, rz, z, seed, tones, k=.1, seg=72, rings=30):
    v, t = ball((0, 0, 0), 1, seg, rings); d = v.copy(); h = noise(d, 2.1, seed, 4)-.5; f = noise(d, 7, seed+3, 4)-.5; v = d*(1+k*2.2*h+k*.9*f)[:, None]*[rx, ry, rz]; v[:, 2] += z; keep = (v[t][:, :, 2] > -.06).any(1); t = t[keep]; use, inv = np.unique(t, return_inverse=True); v, t = v[use], inv.reshape(-1, 3); f = f[use]; h = h[use]
    w = noise(v, 1.9, seed+9, 4); c = mix(lin(tones[0]), lin(tones[1]), clip01(.5+f*2.2)); c = mix(c, lin(tones[2]), clip01((w-.52)*6)*.75); return made(v, t, STONE, c, sharp=None or 80)
def grass(n, rx, ry, z, seed, h=(.16, .34), tones=('#2c5a1c', '#a4cf52')):
    """Blades with a bend in them, each a folded strip."""
    q = np.random.RandomState(seed); V2, T2, C2 = [], [], []
    for _ in range(n):
        a = q.uniform(0, T); d = math.sqrt(q.uniform(.12, 1)); x, y = rx*d*math.cos(a), ry*d*math.sin(a); z0 = z*math.sqrt(max(0, 1-d*d))-.02; l = q.uniform(*h); b = q.uniform(0, T); w = q.uniform(.018, .034); dx, dy = math.cos(b), math.sin(b); k = len(V2); bend = q.uniform(.2, .8)*l; to = q.uniform(.6, 1.15)
        for j in range(4): u = j/3; ww = w*(1-u*.92); cx, cy, cz = x+dx*bend*u*u, y+dy*bend*u*u, z0+l*(u-.25*u*u); V2 += [(cx-dy*ww, cy+dx*ww, cz), (cx, cy, cz-.012*(1-u)), (cx+dy*ww, cy-dx*ww, cz)]; C2 += [lin(tones[0])*(1-u)*to+lin(tones[1])*u*to]*3
        for j in range(3):
            for i in range(2): a_, b_, c_, d_ = k+j*3+i, k+j*3+i+1, k+(j+1)*3+i+1, k+(j+1)*3+i; T2 += [(a_, b_, c_), (a_, c_, d_), (a_, c_, b_), (a_, d_, c_)]
    V2, T2 = np.array(V2), np.array(T2); half = T2.reshape(-1, 4, 3); front = half[:, :2].reshape(-1, 3); back = half[:, 2:].reshape(-1, 3); m = len(V2); v = np.concatenate([V2, V2]); t = np.concatenate([front, back+m]); up = np.tile([0., 0., 1.], (len(v), 1)); n_ = S0['normals'](v, t)*.55+up*.6; n_ /= np.linalg.norm(n_, axis=1, keepdims=True); p = made(v, t, LEAF, np.array(C2+C2), n=n_); p.keep = True; add(p)
def toadstool(name, e, c, w, i, lo, hi, pale='#efe8d0'):
    q = np.random.RandomState(i+40); lo, hi, pale = lin(lo), lin(hi), lin(pale); e, c = np.array(e, float), np.array(c, float); seg = 56 if w > .7 else 44; A = np.arange(seg)*T/seg
    edge = lambda a: 1+.035*np.sin(a*3+i)+.025*np.sin(a*7+i*2)+.012*np.sin(a*13+i*5); sag = lambda a: .05*np.sin(a*2+i*1.3)+.03*np.sin(a*5+i)
    # the top: a dome that curls in at the rim
    prof = finer([(0, .66), (.16, .655), (.34, .615), (.54, .52), (.72, .385), (.87, .21), (.965, .03), (.985, -.06), (.965, -.12), (.915, -.135)], n=3, turn_=60); rows = len(prof); v, col, E = [], [], []
    for j, (r, z) in enumerate(prof):
        k = edge(A)*1 if r > .01 else np.ones(seg); rr = r*(1+(k-1)*r**2); v.append(np.stack([rr*np.cos(A), rr*np.sin(A), np.full(seg, z)+sag(A)*r**3], 1))
    v = np.concatenate(v)*w; f = [(j*seg+a, (j+1)*seg+a, (j+1)*seg+(a+1) % seg, j*seg+(a+1) % seg) for j in range(rows-1) for a in range(seg)]; t = np.array([x for a, b, c_, d in f for x in ((a, b, c_), (a, c_, d))]); r = np.linalg.norm(v[:, :2], axis=1)/w; ang = np.arctan2(v[:, 1], v[:, 0]); fib = .5+.5*np.sin(ang*41+4*noise(v/w, 2.4, i+2)); w1 = noise(v/w, 2.2, i+5); rim = clip01((r-.62)/.36)
    col = mix(lo*1.5, hi*.62, clip01(.12+.55*rim**1.4+.35*(w1-.42)))*(.86+.22*fib*clip01(r*1.4))[:, None]; E = hi*(.03+.30*rim**3)[:, None]; add(made(v+e, t, SKIN, col, E, sharp=90), name)
    # gills: every other line hangs lower
    g = int(seg*1.3)//2*2; A = np.arange(g)*T/g; rs = np.array([.93, .8, .6, .38, .18]); zs = np.array([-.115, -.02, .035, .05, .03]); dp = np.array([.0, .05, .075, .065, .02]); v = np.concatenate([np.stack([R_*edge(A)*np.cos(A), R_*edge(A)*np.sin(A), z+sag(A)*R_**3-d*(np.arange(g) % 2)], 1) for R_, z, d in zip(rs, zs, dp)])*w; t = np.array([x for j in range(4) for a in range(g) for a_, b_, c_, d_ in ((j*g+a, j*g+(a+1) % g, (j+1)*g+(a+1) % g, (j+1)*g+a),) for x in ((a_, c_, b_), (a_, d_, c_))]); low = np.tile(np.arange(g) % 2, 5)
    p = made(v+e, t, PEARL, mix(pale*.35, pale, low), mix(hi, pale, .25*np.ones(len(v)))*(.55*(.35+.65*low))[:, None], sharp=70); add(p, name)
    # warts, each a little different
    for k in range(11 if w > .6 else 8):
        b = k*2.399+i; d = .2+.62*((k*.37) % 1); z = np.interp(d, [x for x, _ in prof[:rows-6]], [y for _, y in prof[:rows-6]])+float(sag(np.array(b)))*d**3; s = w*q.uniform(.045, .085)*(1.15-.5*d); v, t = ball((0, 0, 0), 1, 12, 8); v = v*(1+.16*np.sin(v[:, 0]*4+k)*np.sin(v[:, 1]*5+k))[:, None]*[s, s, s*.55]; tl = math.atan2(.9*d, 1)*1.05; M = np.array(Matrix.Translation(Vector(e)+Vector((d*w*math.cos(b), d*w*math.sin(b), z*w)))@Matrix.Rotation(b, 4, 'Z')@Matrix.Rotation(tl, 4, 'Y')); add(made(v@M[:3, :3].T+M[:3, 3], t, PEARL, mix(pale, hi, .35*np.ones(len(v))), hi*1.15, sharp=180), name)
    # the stem, thick at the foot, with lines along it
    mid = c+(e-c)*.45+np.array([.07, .02, 0]); rad = lambda u: w*.17*(1.5-.62*u+.35*max(0, .22-u)*4); v, t = sweep([c-[0, 0, .1], c+(e-c)*.12, mid, c+(e-c)*.8, e+[0, 0, .03*w]], rad, 28, n=7); ax = np.repeat(np.array([c+(e-c)*u for u in np.linspace(0, 1, len(v)//28)]), 28, 0); d = v-ax; n_ = d/np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6); a = np.arctan2(d[:, 1], d[:, 0]); rib = np.sin(a*11+3*noise(v, 2, i)); v = v+n_*(.012*rib*w)[:, None]; u = clip01((v[:, 2]-c[2])/(e[2]-c[2])); col = mix(pale*[.42, .44, .36], pale*.9, clip01(.25+.8*u))*(.9+.1*rib)[:, None]; add(made(v, t, SKIN, col, hi*(.10*u**3)[:, None], sharp=180))
    if w > .45: # a torn skirt
        h = c+(e-c)*.72; g = 40; A = np.arange(g)*T/g; r0 = w*.17*1.02; rr = np.array([r0, r0*1.5, r0*2.05]); zz = np.array([.0, -.02, -.10])*w*1.4; fr = .5+.5*np.sin(A*9+i)*np.sin(A*4+i*2); v = np.concatenate([np.stack([R_*np.cos(A), R_*np.sin(A), z-fr*(.07*w if k == 2 else 0)], 1) for k, (R_, z) in enumerate(zip(rr, zz))])+h; t0 = np.array([x for j in range(2) for a in range(g) for a_, b_, c_, d_ in ((j*g+a, j*g+(a+1) % g, (j+1)*g+(a+1) % g, (j+1)*g+a),) for x in ((a_, c_, b_), (a_, d_, c_))]); n = len(v); v2 = np.concatenate([v, v-[0, 0, .012]]); add(made(v2, np.concatenate([t0, t0[:, ::-1]+n]), SKIN, pale*.8, hi*.05, sharp=90))
CAPS_ = [('#0f5f58', '#3affdc'), ('#3c2272', '#9a6aff'), ('#7d4312', '#ffb050'), ('#1a4a7c', '#6ab8ff'), ('#6e2440', '#ff8ab0')]
def mushrooms():
    bark = stoneb('bark', '#1e150e', '#5c4632', (2.4, 2.4, 1)); moss = stoneb('moss', '#1c2e12', '#5f8a30', 5); add(knoll(2.05, 1.7, .5, -.1, 3, ('#141f0c', '#4c7226', '#86a83e')))
    for a in (.3, 2.0, 3.6, 5.0): v, t = sweep([at(a, .35, .2), at(a+.1, .95, .36), at(a+.16, 1.5, .28), at(a+.24, 2.15, .0)], lambda u: .15*(1.1-.8*u), 14, n=8); w = noise(v, 3, 7); v = v+S0['normals'](v, t)*((w-.5)*.07)[:, None]; add(made(v, t, BARK, mix(lin('#1e150e'), lin('#6a5238'), w), sharp=180))
    grass(150, 1.9, 1.55, .42, 4)
    for i, (x, y, h, w) in enumerate(((-.15, .35, 1.75, 1.0), (1.05, -.05, 1.1, .74), (-1.15, -.25, 1.2, .78), (.3, -.95, .62, .52), (-.55, -1.05, .42, .38))):
        c = Vector((x, y, .22)); e = c+Vector((.08*(i % 3-1), -.05, h)); HINGE['c'+str(i)] = tuple(e); toadstool('c'+str(i), e, c, w, i, *CAPS_[i]); point(tuple(e+Vector((0, -.6*w, -.1))), CAPS_[i][1], 5*w, .2)
    for x, y, h, w, i in ((.78, -1.12, .2, .15, 0), (.95, -.95, .14, .11, 2), (-1.45, -.85, .2, .15, 1), (-.1, -1.35, .16, .12, 3)): toadstool('', (x, y, .2+h), (x, y, .1), w, 7+i, *CAPS_[i]) # the young ones
    for i in range(11): a = R.uniform(0, T); stone_(moss if i % 2 else stoneb('rk', '#2a2a24', '#7c7a68', 2), i, at(a, R.uniform(1.6, 2.05), .08), R.uniform(.12, .28))
AGAIN['mushrooms'] = mushrooms

def petal_(r, w, rise, curl, color, E, kd, M, name='', n=16, k=10, thick=.022, ruffle=.03, seed=0, vein=7):
    """One petal or leaf with a front and a back: it lies along -y, its middle line lowest, its edges up."""
    u, tt = np.meshgrid(np.linspace(-1, 1, k+1), np.linspace(0, 1, n+1)); u, tt = u.ravel(), tt.ravel(); ww = w*np.sin(np.clip(tt*.95+.05, 0, 1)*math.pi)**.62*(1-.22*tt); tip = np.exp(-((tt-1)/.12)**2); z = rise*tt**2-curl*clip01(tt-.72)**2*4+.24*w*u*u*(1-tt*.35)+ruffle*np.sin(tt*9+u*3+seed)*np.abs(u)**2*tt+.012*np.cos(u*vein*math.pi)*np.sin(tt*math.pi)
    v = np.stack([u*ww, -(r*tt)-.06*r*tip*(1-np.abs(u)), z], 1); t = np.array([x for j in range(n) for i in range(k) for a, b, c, d in ((j*(k+1)+i, j*(k+1)+i+1, (j+1)*(k+1)+i+1, (j+1)*(k+1)+i),) for x in ((a, c, b), (a, d, c))]); nn = S0['normals'](v, t); 
    if nn[:, 2].mean() < 0: t = t[:, ::-1]; nn = -nn
    th = (thick*(1-.75*np.maximum(np.abs(u)**4, tt**6)))[:, None]; line = .5+.5*np.cos(u*vein*math.pi); c = color(tt, u, line); e = E(tt, u, line); m = len(v); v = np.concatenate([v+nn*th*.5, v-nn*th*.5]); nn = np.concatenate([nn, -nn]); t = np.concatenate([t, t[:, ::-1]+m]); M = np.array(M); p = made(v@M[:3, :3].T+M[:3, 3], t, kd, np.concatenate([c, c*.62]), np.concatenate([e, e*.8]), n=nn@M[:3, :3].T); p.keep = True; add(p, name)
def bloom():
    C = Vector((0, 0, .75)); add(knoll(1.75, 1.62, .42, -.12, 6, ('#141f0c', '#4c7226', '#86a83e'), seg=64, rings=26)); grass(120, 1.6, 1.5, .32, 8)
    cup = spun(finer([(0, 0), (.42, .02), (.38, .3), (.5, .55), (.44, .68), (.3, .72), (0, .72)], n=3, turn_=70), 40); v, t = cup; a = np.arctan2(v[:, 1], v[:, 0]); v = v*np.stack([1+.06*np.cos(a*5), 1+.06*np.cos(a*5), np.ones(len(v))], 1)+[0, 0, .1]; add(made(v, t, LEAF, mix(lin('#1c4a20'), lin('#6aa83e'), clip01((v[:, 2]-.1)/.7)), sharp=70))
    green = lambda tt, u, l: mix(mix(lin('#173f1a'), lin('#5f9c38'), clip01(.15+.75*tt+.1*l)), lin('#b4dc72'), clip01((np.abs(u)-.82)*4)*.45+np.exp(-(u/.07)**2)*.5); none = lambda tt, u, l: np.zeros((len(tt), 3))
    for i in range(7): petal_(1.95, .46, -.34, .3, green, none, LEAF, Matrix.Translation((0, 0, .3))@Matrix.Rotation(i*T/7+.2, 4, 'Z')@Matrix.Rotation(-.12, 4, 'X'), n=18, k=10, seed=i, vein=9)
    deep, mid, pale = lin('#4a1f92'), lin('#9a72e6'), lin('#f6efff'); hue = lambda s: (lambda tt, u, l: mix(mix(deep, mid, clip01(tt*2.1)), pale, clip01((tt-.38)*1.7)**1.2)*(.80+.20*(1-l*(1-tt*.6)))[:, None]*s); give = lambda tt, u, l: mix(lin('#7a3aff'), lin('#d8b8ff'), tt)*(.10+.16*np.exp(-(tt/.3)**2)+.07*clip01((np.abs(u)-.7)*3))[:, None]
    for j, (n, r_, w, tilt, off) in enumerate(((7, 1.62, .5, .62, 0), (6, 1.25, .42, .98, .3))):
        for i in range(n): name = ('p' if j == 0 else 'q')+str(i); HINGE[name] = tuple(C); petal_(r_, w, .3, .34, hue(1-.05*(i % 3)), give, SKIN, Matrix.Translation(C)@Matrix.Rotation(i*T/n+off, 4, 'Z')@Matrix.Rotation(-tilt, 4, 'X')@Matrix.Translation((0, -.14, 0)), name, n=18, k=12, seed=i+j*9, vein=8)
    v, t = ball(tuple(C+UP*.04), (.3, .3, .2), 26, 16); add(made(v, t, LEAF, mix(lin('#4c7a24'), lin('#c8d85a'), noise(v, 9, 3)), sharp=180)); HINGE['heart'] = tuple(C+UP*.5); point(tuple(C+UP*1.1), '#ffe0a0', 9, .2)
    for i in range(14):
        a = i*2.399; r = .1+.16*((i*.37) % 1); top = .46+.16*((i*.61) % 1); v, t = sweep([C+Vector((.5*r*math.cos(a), .5*r*math.sin(a), .1)), C+Vector((r*math.cos(a), r*math.sin(a), .32)), C+Vector((1.35*r*math.cos(a), 1.35*r*math.sin(a), top))], lambda u: .016, 6, n=5); add(made(v, t, SKIN, lin('#f4e2a0'), lin('#ffd060')*.25, sharp=180)); v, t = ball(tuple(C+Vector((1.35*r*math.cos(a), 1.35*r*math.sin(a), top+.03))), (.05, .05, .07), 10, 8); add(made(v, t, GOLD, lin('#ffd678'), lin('#ffb430')*1.3, sharp=180))
AGAIN['bloom'] = bloom

# ---- the sea
def grid(f, nu, nv, closed=False):
    """A sheet from a function of (u, v), each 0..1 and an array."""
    m = nu if closed else nu+1; u, v = np.meshgrid(np.arange(m)/nu, np.linspace(0, 1, nv+1)); p = f(u.ravel(), v.ravel()); t = np.array([x for j in range(nv) for i in range(nu) for a, b, c, d in ((j*m+i, j*m+(i+1) % m, (j+1)*m+(i+1) % m, (j+1)*m+i),) for x in ((a, b, c), (a, c, d))]); return p, t, u.ravel(), v.ravel()
LIP = .74; fold = lambda u: np.cos((u-.5)*5*T); fold3 = lambda u: np.sign(fold(u))*np.abs(fold(u))**.8
def shell_at(u, v, sg, inner=0.):
    """A giant clam's shell: five deep folds running out from the hinge, so that its two lips fit into each other."""
    ph = -math.pi/2+(u-.5)*4.55; lx, ly = 1.78*np.cos(ph), .22+1.24*np.sin(ph); s = np.clip(v, 0, 1)**.7; bulge = np.sin(math.pi*np.clip(v, 0, 1)**.62*.93+.05)**.7; f = fold3(u); k = 1+.055*f*v; x = (lx*k)*s; y = 1.24+(ly*k-1.24)*s; edge = np.clip(1-np.abs(2*u-1)**6, 0, 1)
    z = LIP+sg*(.56*bulge*(1-.25*v))*(.35+.65*edge)+.15*f*v**1.6*edge+.055*f*sg*bulge*v; c = np.stack([np.zeros_like(x), np.full_like(x, .25), np.full_like(x, LIP)], 1); p = np.stack([x, y, z], 1)
    if np.any(inner): d = c-p; d /= np.linalg.norm(d, axis=1, keepdims=True); p = p+d*(inner*(.35+.65*(1-v**8)))[:, None]
    return p
def shell(sg, name='', M=None, nu=96, nv=26):
    step = lambda u, v: (1-((v*8+.25*noise(np.stack([u*6, v*0, v*0], 1), 1, 4)) % 1)) # every year a new rim, standing out like a roof tile, most on the folds
    def out(u, v): p = shell_at(u, v, sg); c = np.array([0, .25, LIP]); d = p-c; d /= np.linalg.norm(d, axis=1, keepdims=True); return p+d*((.055*clip01(fold(u)*.7+.45)*(1-step(u, v))**2+.015*(1-step(u, v)))*np.clip(v*4, 0, 1)*(1-v**30))[:, None]
    p, t, u, v = grid(out, nu, nv); q, _, _, _ = grid(lambda u, v: shell_at(u, v, sg, .085), nu, nv); flip = (lambda a: a[:, ::-1]) if sg > 0 else (lambda a: a); m = nu+1; w = noise(p, 2.3, 5); st = step(u, v)
    c = mix(mix(lin('#8c9a8e'), lin('#efe2c6'), clip01(.15+1.1*v+.5*(w-.5))), lin('#b98f6a'), clip01((w-.5)*3)*.5)*(.58+.42*(1-st)**.7)[:, None]; c = mix(c, lin('#3f5c4c'), clip01((.35-v)*2.4)*.7)
    pearl = mix(mix(lin('#f2c6cf'), lin('#f8efe6'), clip01(v*1.5-.2)), lin('#8fb4e8'), clip01((v-.86)*7)*.75); rim = [(m*nv+i, m*nv+i+1) for i in range(nu)]; A = len(p)
    parts = [made(p, flip(t), BONE, c, sharp=70), made(q, flip(t)[:, ::-1], PEARL, pearl, sharp=180)]; e = np.concatenate([p[m*nv:], q[m*nv:]]); et = np.array([x for i in range(nu) for x in ((i, i+1, m+i+1), (i, m+i+1, m+i))]); parts.append(made(e, flip(et)[:, ::-1] if sg < 0 else et[:, ::-1], BONE, lin('#f6ead2'), sharp=60))
    for x in parts: M is None or x.move(M); add(x, name)
def frill(sg, name='', M=None):
    """The soft edge of the animal, in waves along the lip."""
    def f(u, v): u_ = .05+.9*u; b = shell_at(u_, .965-.34*v, sg, .10+.05*np.sin(v*math.pi)); wave = .075*np.sin(u*64+2*np.sin(u*9))*(1-v)**1.2+.05*np.sin(u*23+1)*(1-v); return b+np.stack([0*u, 0*u, -sg*(.05+.16*np.sin(np.clip(1-v, 0, 1)*2.2)+wave)], 1)
    p, t, u, v = grid(f, 150, 9); n = S0['normals'](p, t); up = -sg*n[:, 2].mean() > 0; t = t if up else t[:, ::-1]; w = noise(np.stack([u*26, v*3, 0*u], 1), 1, 8); dots = clip01((np.sin(u*150)*np.sin(v*10+1)-.55)*4); c = mix(mix(lin('#1c5fa8'), lin('#48d2c6'), clip01(w*1.8-.45)), lin('#5a2c9a'), clip01(v*1.4-.3)); c = mix(c, lin('#e6fff4'), dots*.7); E = lin('#2fd8ff')*((1-v)**2*.16+.25*dots*(1-v))[:, None]; m = len(p); nn = S0['normals'](p, t)
    a = made(np.concatenate([p, p-nn*.02]), np.concatenate([t, t[:, ::-1]+m]), FLESH, np.concatenate([c, c*.6]), np.concatenate([E, E*.4]), n=np.concatenate([nn, -nn])); a.keep = True; M is None or a.move(M); add(a, name)
def coral(at0, seed, lo, hi, l=.46, r=.092, tall=4):
    q = np.random.RandomState(seed)
    def br(c, d, l, r, n):
        e_ = c+d*l; mid = c+d*l*.5+np.append(q.uniform(-.05, .05, 2), 0); v, t = sweep([c-d*.03, mid, e_], lambda u: r*(1.12-.34*u), 9, n=4); w = noise(v, 11, seed, 3); v = v+S0['normals'](v, t)*((w-.5)*r*.55)[:, None]; k = clip01((v[:, 2]-at0[2])/1.15); add(made(v, t, SKIN, mix(lin(lo), lin(hi), clip01(k*.9+.5*(w-.45))), lin(hi)*(.10*k**2)[:, None], sharp=180))
        if n == 0: v, t = ball(tuple(e_), (r*.86,)*3, 8, 6); add(made(v, t, SKIN, mix(lin(hi), lin('#fff4e0'), .55*np.ones(len(v))), lin(hi)*.14, sharp=180)); return
        for s in (-1, 1): a = q.uniform(0, T); d2 = d+np.array([math.cos(a), math.sin(a), 0])*.55*s+[q.uniform(-.2, .2), q.uniform(-.2, .2), .25]; br(e_-d*.01, d2/np.linalg.norm(d2), l*q.uniform(.62, .82), r*.78, n-1)
    br(np.array(at0, float), np.array([0, 0, 1.]), l, r, tall-1)
def starfish(c, size, turn_, lo, hi):
    def f(u, v): a = u*T; arm = .36+.64*np.abs(np.cos(a*2.5))**1.25; r = v*arm; h = .17*np.sqrt(np.clip(1-v*v, 0, 1))*(1-.35*r)+.03*np.exp(-(np.sin(a*2.5)/.12)**2)*np.sqrt(np.clip(1-v, 0, 1))*np.clip(v*3, 0, 1); return np.stack([r*np.cos(a+turn_)*size, r*np.sin(a+turn_)*size, h*size], 1)
    p, t, u, v = grid(f, 80, 8, True); a = u*T; ridge = np.exp(-(np.sin(a*2.5)/.16)**2); nub = clip01((np.sin(v*34)*np.sin(a*25)-.3)*2.5); p[:, 2] += .016*nub*size*(v < .97); add(made(p+np.array(c), t[:, ::-1] if S0['normals'](p, t)[:, 2].mean() < 0 else t, SKIN, mix(mix(lin(lo), lin(hi), clip01(ridge*.8+.15)), lin('#ffe8c4'), nub*.55), sharp=180)); MORE[-1][1].keep = True
def dune(rx, ry, h, seed, tones):
    def f(u, v): a = u*T; e = 1+.05*np.sin(a*3+seed)+.035*np.sin(a*7+seed*2); x, y = rx*v*e*np.cos(a), ry*v*e*np.sin(a); rip = np.sin(y*9+2.2*np.sin(x*1.9+seed)+x*1.3); return np.stack([x, y, h*np.clip(1-v**2.6, 0, 1)**.8+.018*rip*(1-v**5)-.03*(v > .999)], 1)
    p, t, u, v = grid(f, 84, 17, True); w = noise(p, 6, seed); rip = np.sin(p[:, 1]*9+2.2*np.sin(p[:, 0]*1.9+seed)+p[:, 0]*1.3); q = made(p, t if S0['normals'](p, t)[:, 2].mean() > 0 else t[:, ::-1], STONE, mix(lin(tones[0]), lin(tones[1]), clip01(.5+.28*rip+(w-.5)*.9)), sharp=180); q.keep = True; add(q)
def clam():
    dune(2.3, 2.05, .24, 2, ('#8a7048', '#e8d3a2')); shell(-1); frill(-1); HINGE['lid'] = (0, 1.24, LIP); M = np.array(Matrix.Translation((0, 1.24, LIP))@Matrix.Rotation(-.98, 4, 'X')@Matrix.Translation((0, -1.24, -LIP))); shell(1, 'lid', M); frill(1, 'lid', M)
    v, t = ball((0, .1, .50), (1.32, .92, .24), 60, 26); w = noise(v, 3.2, 6); v[:, 2] += (w-.5)*.16; line = .5+.5*np.sin(v[:, 0]*17+4*w); add(made(v, t, FLESH, mix(mix(lin('#8a3a5c'), lin('#f0a8b4'), clip01(w*1.7-.3)), lin('#ffdfe0'), line*.25), lin('#ff8aa8')*.02, sharp=180))
    v, t = ball((0, -.28, 1.02), (.5,)*3, 44, 28); add(made(v, t, PEARL, mix(lin('#dfe9f4'), lin('#fff6ee'), noise(v, 2, 3))*.5, lin('#cfe8ff')*.05, sharp=180)); HINGE['pearl'] = (0, -.28, 1.02); point((0, -.45, 1.75), '#c8f0ff', 2.6, .3)
    coral((1.78, .62, .12), 3, '#8c1f34', '#ff6a72'); coral((-1.86, .5, .12), 8, '#4a2392', '#b98aff', .46); coral((1.62, -.98, .1), 5, '#a8501a', '#ffb45c', .3, .085, 3); starfish((-1.42, -1.3, .1), .56, .4, '#b8481c', '#ffa050')
    for i, (x, y, s, c) in enumerate(((-.55, -1.62, .15, '#f2d8c4'), (.5, -1.72, .11, '#d8b4c8'), (-1.95, -.5, .13, '#e8e0cc'))): # small spiral shells
        v, t = sweep([Vector((x+s*(1-u*.9)*math.cos(u*13)*.9, y+s*(1-u*.9)*math.sin(u*13)*.9, .17+s*1.5*u)) for u in np.linspace(0, 1, 22)], lambda u: s*(.52*(1-u)+.03), 9, n=2); add(made(v, t, BONE, mix(lin(c)*.6, lin(c), noise(v, 14, i)), sharp=180))
    for i in range(9): a = R.uniform(0, T); stone_(stoneb('rk', '#2c3a3c', '#8ea39c', 2), i+20, at(a, R.uniform(1.75, 2.15), .06), R.uniform(.08, .2))
AGAIN['clam'] = clam
def chart(c, turn_, w=1.5, d=1.05):
    """A sea chart, its ends curling up, with coasts and a course drawn on it."""
    def f(u, v): x = (u-.5)*w; lift = .16*np.clip(np.abs(u-.5)*2-.62, 0, 1)**1.5*3.2; return np.stack([x-np.sign(u-.5)*lift*.35, (v-.5)*d*(1+.01*np.sin(u*40)), .035+lift+.012*np.sin(v*7+u*3)], 1)
    p, t, u, v = grid(f, 60, 42); h = fbm(u*3.1+3, v*2.3+9, 12, 5); land = clip01((h-.53)*26); coast = np.exp(-((h-.53)/.012)**2); frame = clip01((np.maximum(np.abs(u-.5), np.abs(v-.5))-.455)*60)*clip01((.475-np.maximum(np.abs(u-.5), np.abs(v-.5)))*60); net = np.maximum(np.exp(-((u*8 % 1-.5)/.045)**2), np.exp(-((v*6 % 1-.5)/.045)**2))*.35; go = np.exp(-((v-.32-.28*np.sin(u*3.4))/.011)**2)*(np.sin(u*90) > -.2)
    c_ = mix(lin('#c9b284'), lin('#efe0b8'), noise(p, 2.2, 4)); c_ = mix(c_, lin('#a98a52'), land*.55); c_ = mix(c_, lin('#4a3018'), clip01(coast*.9+frame*.8+net)); c_ = mix(c_, lin('#a01c14'), go*.9); M = np.array(Matrix.Translation(c)@Matrix.Rotation(turn_, 4, 'Z')); put_ = lambda x: x@M[:3, :3].T+M[:3, 3]
    nn = S0['normals'](p, t); t = t if nn[:, 2].mean() > 0 else t[:, ::-1]; nn = S0['normals'](p, t); q = made(put_(p), t, SKIN, c_, n=nn@M[:3, :3].T); q.keep = True; add(q); b, t2, _, _ = grid(f, 16, 2); t2 = t2 if S0['normals'](b, t2)[:, 2].mean() < 0 else t2[:, ::-1]; q = made(put_(b-[0, 0, .012]), t2, SKIN, lin('#a98f62'), sharp=180); q.keep = True; add(q)
def spyglass(br, le, c, turn_): have = set(bpy.data.objects); turn([(0, 0), (.10, 0), (.115, .03), (.10, .07), (.10, .48), (.125, .5), (.125, .56), (.11, .58)], br, seg=24); turn([(.118, .56), (.122, .6), (.122, 1.0), (.118, 1.04)], le, seg=24); turn([(.13, 1.02), (.145, 1.05), (.14, 1.1), (.14, 1.5), (.165, 1.53), (.17, 1.6), (.15, 1.62), (.135, 1.6), (0, 1.585)], br, seg=24); M = Matrix.Translation(c)@Matrix.Rotation(turn_, 4, 'Z')@Matrix.Rotation(math.pi/2, 4, 'X'); [setattr(o, 'matrix_basis', M@o.matrix_basis) for o in bpy.data.objects if o not in have]
if not VAULT and ID1 == 'tide':
    src = text[cut:stop]; a = src.index('def sphere_():'); b = src.index('def basin():'); s_ = src[a:b]; i = s_.index("    box(plain('chart'"); exec(s_[:i]+"    chart((-1.98, -1.34, 0), .62); spyglass(br, stoneb('le1', '#2a1410', '#5c3424', 6), (2.25, -.15, .17), 2.45+math.pi); mcoin(1.35, -1.62, .05, r=.3); mcoin(1.62, -1.42, .09, r=.3)\n")
    AGAIN['sphere'] = sphere_

# ---- the forge
def loft(secs, kd, c, sharp=40, p_=7., seg=56, name=''):
    """A solid from rounded rectangles laid on each other: (z, half width, half depth, x)."""
    A = (np.arange(seg)+.5)*T/seg; C_, S_ = np.cos(A), np.sin(A); k = (np.abs(C_)**p_+np.abs(S_)**p_)**(-1/p_); v = np.concatenate([np.stack([C_*k*a+x, S_*k*b, np.full(seg, z)], 1) for z, a, b, x in secs]); n = len(secs); t = [x for j in range(n-1) for i in range(seg) for q in (j*seg+i,) for w in (j*seg+(i+1) % seg,) for x in ((q, w, w+seg), (q, w+seg, q+seg))]; top = len(v); z, a, b, x = secs[-1]; v = np.concatenate([v, [[x, 0, z]]]); t += [((n-1)*seg+i, (n-1)*seg+(i+1) % seg, top) for i in range(seg)]; add(made(v, np.array(t), kd, c(v) if callable(c) else c, sharp=sharp), name)
def worn(a, b, rust='#5a3520', f=2.6, k=.5): return lambda v: mix(mix(lin(a), lin(b), noise(v, f, 3)), lin(rust), clip01((noise(v, 1.7, 9)-.56)*5)*k)
def swordblade(p0, p1, z, w=.15, n=44):
    """A blade with a groove down its middle, white-hot where the hammer meets it and dull at the ends."""
    p0, p1 = np.array(p0, float), np.array(p1, float); L = np.linalg.norm(p1-p0); d = (p1-p0)/L; side = np.array([-d[1], d[0]]); pr = np.array([-1, -.82, -.34, -.2, 0, .2, .34, .82, 1]); hz = np.array([.0, .034, .062, .040, .036, .040, .062, .034, .0])
    u = np.linspace(0, 1, n+1); wide = np.where(u < .16, .55, 1-.28*(u-.16))*np.clip((1-u)/.075, 0, 1)**.75; wide = np.where(u < .15, .42, wide); v = np.concatenate([np.stack([p0[0]+d[0]*L*s+side[0]*pr*w*k, p0[1]+d[1]*L*s+side[1]*pr*w*k, z+.02+hz*(k if k < .5 else 1)], 1) for s, k in zip(u, wide)]); m = len(pr); t = np.array([x for j in range(n) for i in range(m-1) for a, b, c, e in ((j*m+i, j*m+i+1, (j+1)*m+i+1, (j+1)*m+i),) for x in ((a, c, b), (a, e, c))]); t = t if S0['normals'](v, t)[:, 2].mean() > 0 else t[:, ::-1]
    s = np.repeat(u, m); q = np.tile(pr, n+1); heat = np.exp(-((s-.56)/.26)**2)*(1-.25*np.abs(q)); heat = heat*(.86+.28*noise(v, 5, 2)); E = mix(lin('#ff1c04')*.55*np.ones((len(v), 3)), lin('#ff7a1c')*1.5, clip01(heat*1.6)); E = mix(E, lin('#ffd27a')*2.3, clip01((heat-.62)*2.6)); E = E*clip01((s-.12)*9)[:, None]; c = mix(lin('#241c1c'), lin('#5a2a1c'), clip01(heat))
    a = made(v, t, STEEL, c, E, sharp=60); a.keep = True; add(a); b = v.copy(); b[:, 2] = z; a = made(b, t[:, ::-1], STEEL, c, E*.8, sharp=180); a.keep = True; add(a)
def stump(r, h):
    rad = lambda a, z: r*(1+.16*np.exp(-z*3.2)*(1+.9*np.sin(a*5+.6))+.03*np.sin(a*5)+.018*np.sin(a*11+2)); 
    def f(u, v): a = u*T; z = v*h; p = np.stack([np.cos(a), np.sin(a), z], 1); ridge = np.abs(np.sin(a*19+2.2*noise(p*[2, 2, .8], 1.4, 5)*3)); return np.stack([np.cos(a)*(rad(a, z)+.05*ridge*(1-.6*v**8)), np.sin(a)*(rad(a, z)+.05*ridge*(1-.6*v**8)), z], 1)
    p, t, u, v = grid(f, 120, 12, True); a = u*T; ridge = np.linalg.norm(p[:, :2], axis=1)-rad(a, p[:, 2]); w = noise(p*[1, 1, .35], 5, 7); add(made(p, t, BARK, mix(lin('#1c110a'), lin('#6a4a2e'), clip01(ridge*17*.75+(w-.35)*.7)), sharp=180)); MORE[-1][1].keep = True
    def g(u, v): a = u*T; q = rad(a, np.full_like(a, h))*.985+.02; return np.stack([np.cos(a)*q*v, np.sin(a)*q*v, h+.05*(1-v**14)+.008*np.sin(v*60)], 1)
    p, t, u, v = grid(g, 72, 16, True); t = t if S0['normals'](p, t)[:, 2].mean() > 0 else t[:, ::-1]; ring_ = (v*11+.5*noise(p, 1.3, 4)) % 1; add(made(p, t, BARK, mix(lin('#8a5c34'), lin('#3f2312'), ring_**2.2)*(.8+.3*noise(p, 6, 6))[:, None], sharp=180)); MORE[-1][1].keep = True; return rad
def anvil():
    ir = soft(metal('ir', '#8d8c94', '#3c3b42', .34, 4), .35); band = soft(metal('bd', '#77706e', '#2e2928', .45, 6)); hand = wood('hand', '#2a1409', '#6b3f1e', '#a06a38', .5, (.6, 6, 6)); rad = stump(1.22, 1.0); iron_ = worn('#3c3b42', '#85848c')
    for z in (.3, .74): # iron hoops that follow the trunk
        def f(u, v): a = u*T; k = np.interp(v, [0, .12, .88, 1], [.03, .085, .085, .03]); q = rad(a, np.full_like(a, z))+k; return np.stack([np.cos(a)*q, np.sin(a)*q, z+.15*v], 1)
        p, t, _, _ = grid(f, 84, 5, True); add(made(p, t, IRON, worn('#2e2928', '#77706e')(p), sharp=50)); MORE[-1][1].keep = True
        for i in range(6): a = i*T/6+.3; sph(band, at(a, float(rad(np.array([a]), np.array([z]))[0])+.085, z+.075), .05, 8)
    # the anvil: feet, waist, a hard face, a horn and a heel
    loft([(1.03, .98, .60, 0), (1.08, 1.0, .62, 0), (1.20, .97, .59, 0), (1.27, .74, .44, 0), (1.38, .53, .32, 0), (1.50, .50, .29, 0), (1.60, .60, .32, .02), (1.70, .88, .38, .04), (1.78, 1.02, .41, .05), (2.03, 1.03, .42, .05), (2.065, 1.0, .39, .05)], STEEL, iron_)
    v, t = sweep([(-.92, 0, 1.86), (-1.2, 0, 1.87), (-1.5, 0, 1.905), (-1.78, 0, 1.96), (-2.0, 0, 2.02)], lambda u: .40*(1-u)**.62+.02, 26, n=7); v[:, 2] = np.where(v[:, 2] > 1.9, 1.9+(v[:, 2]-1.9)*.42, v[:, 2]*1); add(made(v, t, STEEL, iron_(v), sharp=60)); MORE[-1][1].keep = True
    loft([(1.82, .16, .24, 1.1), (1.90, .24, .30, 1.16), (2.0, .30, .33, 1.2), (2.035, .28, .31, 1.2)], STEEL, iron_, seg=36)
    swordblade((-1.72, -.50), (1.52, .10), 2.07); point((0, -.3, 2.5), '#ff7a24', 20, .3)
    def ham():
        curve([(.42, -.2, 2.62), (1.5, -.26, 2.66), (2.35, -.3, 2.62)], .085, hand, 2); loft([(2.225, .17, .17, .36), (2.245, .21, .21, .36), (2.38, .215, .215, .36), (2.45, .17, .17, .36), (2.50, .2, .2, .36), (2.74, .2, .2, .36), (2.80, .16, .16, .36), (2.94, .12, .2, .36), (3.02, .05, .2, .36)], STEEL, iron_, seg=36, name='hammer', p_=5.); [setattr(p, 'v', p.v+[0, -.2, 0]) for _, p in MORE[-1:]]
        ring('hb', [(.20, 2.52), (.235, 2.54), (.235, 2.70), (.20, 2.72)], 28, gold2).location = (.36, -.2, 0); turn([(0, 0), (.1, .01), (.135, .08), (.13, .15), (.09, .2)], gold2, (2.48, -.3, 2.6), 18, rot=(0, -math.pi/2, 0))
    part('hammer', (2.35, -.3, 2.62), ham); mcoin(1.7, -1.15, .05); mcoin(1.5, 1.3, .05); mcoin(1.95, -.95, .1, (.1, .12, 0))
    c = np.array([-1.75, -1.25, .1]) # the smith's tongs
    for s in (-1, 1): v, t = sweep([c+[-.95, s*.20, 0], c+[-.35, s*.10, .01*s], c+[.35, -s*.03, .03*s], c+[.62, -s*.15, 0], c+[.9, -s*.045, 0]], lambda u: .062*(1-.25*u), 10, n=6); M = np.array(Matrix.Rotation(-.5, 4, 'Z'))[:3, :3]; v = (v-c)@M.T+c; add(made(v, t, IRON, worn('#2e2a2c', '#6e686a')(v), sharp=180)); MORE[-1][1].keep = True
AGAIN['anvil'] = anvil

def egg_at(a, t):
    ph = np.clip(t, .001, .999)*math.pi; rr = .93*np.sin(ph)**.9*(1+.17*np.cos(ph)); return np.stack([rr*np.cos(a), rr*np.sin(a), .34+1.42-1.42*np.cos(ph)], 1)
def scales_():
    """An egg of real scales laid over each other like roof tiles, each with a keel and a gilded edge, and fire deep between them."""
    q = np.random.RandomState(4); rows = 13; V2, T2, C2, E2, n0 = [], [], [], [], 0; aa, bb = np.meshgrid(np.linspace(-1, 1, 7), np.linspace(0, 1, 7)); aa, bb = aa.ravel(), bb.ravel(); tri = np.array([x for j in range(6) for i in range(6) for a, b, c, d in ((j*7+i, j*7+i+1, (j+1)*7+i+1, (j+1)*7+i),) for x in ((a, b, c), (a, c, d))])
    for k in range(rows):
        t0 = .985-k*.073; n = max(4, int(round(T*np.linalg.norm(egg_at(np.array([0.]), np.array([t0-.07]))[0, :2])/.40)))
        for i in range(n):
            a0 = (i+.5*(k % 2))*T/n+q.uniform(-.02, .02); tone = q.uniform(.82, 1.12); half = T/n*.62; w = np.clip(1-bb**2.6, 0, 1)**.62*(.80+.28*bb); a = a0+aa*w*half; t = t0-bb*.145+.0*aa; p = egg_at(a, t); e1 = egg_at(a+.01, t)-p; e2 = egg_at(a, np.clip(t+.005, 0, .998))-p; nn = np.cross(e1, e2); nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9); nn *= np.sign((nn*(p-[0, 0, 1.6])).sum(1))[:, None]
            p = p+nn*(.012+.085*bb**1.2+.040*(1-np.abs(aa))*np.sin(np.clip(bb*1.1, 0, 1)*math.pi)**.6-.035*np.abs(aa)**3)[:, None]; edge = clip01(np.maximum((np.abs(aa)-.72)*4.5, (bb-.80)*7)); keel = np.exp(-(aa/.16)**2); h = clip01((p[:, 2]-.3)/2.8); c = mix(mix(lin('#3c0608'), lin('#b0221a'), clip01(bb*1.15)*(.5+.5*h)), lin('#e0562a'), keel*.35*bb)*tone; c = mix(c, lin('#ffb44a')*.9, edge*.85)
            V2.append(p); T2.append(tri+n0); C2.append(c); E2.append(lin('#ff4a0c')*(1.5*(1-bb)**3+.02)[:, None]); n0 += len(p)
    v = np.concatenate(V2); t = np.concatenate(T2); nn = S0['normals'](v, t); flip = (nn*(v-[0, 0, 1.6])).sum(1).mean() < 0; t = t[:, ::-1] if flip else t; g = made(v, t, SCALE, np.concatenate(C2), np.concatenate(E2), sharp=180); g.keep = True; add(g, 'egg')
    v, t, _, _ = grid(lambda u, w: egg_at(u*T, 1-w), 36, 18, True); t = t if (S0['normals'](v, t)*(v-[0, 0, 1.6])).sum(1).mean() > 0 else t[:, ::-1]; add(made(v, t, OBSID, lin('#140303'), lin('#ff3a08')*.9, sharp=180), 'egg')
if not VAULT and ID1 == 'ember':
    src = text[cut:stop]; a = src.index('def egg():'); b = src.index('# ---- the drowned observatory'); s_ = src[a:b]; i = s_.index('    # the egg: rows of scales'); exec(s_[:i]+"    part('egg', (0, 0, .42), scales_); point((0, -1.5, .8), '#ff6a20', 14, .3)\n"); AGAIN['egg'] = egg
if VAULT: # coins that stay round
    FLAT = [(0, .045), (.72, .045), (.82, .10), (.96, .09), (1, 0), (.96, -.09), (.7, -.09)]
    def mcoin(x, y, z, rot, r=.42): o = smooth(lathe_('co', FLAT, 16, gold2, False), 40); o.scale = (r,)*3; o.location = (x, y, z); o.rotation_euler = rot; return o

# ---- the scales: a ruby heart, cut like a jewel
def ruby(c, k=.33):
    def f(u, v): t = u*T; r = np.sin(np.clip(v, 0, 1)*math.pi)**.8; return np.stack([16*np.sin(t)**3/17*r*k, -.56*k*np.sign(np.cos(v*math.pi))*np.abs(np.cos(v*math.pi))**.8, (13*np.cos(t)-5*np.cos(2*t)-2*np.cos(3*t)-np.cos(4*t))/17*r*k], 1)
    p, t, _, _ = grid(f, 22, 8, True); t = t if (S0['normals'](p, t)*p).sum(1).mean() > 0 else t[:, ::-1]; add(made(p+np.array(c, float), t, GLASS, lin('#8c0616')*.62, lin('#ff2038')*.07, sharp=6)); MORE[-1][1].keep = True
if not VAULT and ID1 == 'dawn':
    src = text[cut:stop]; a = src.index('def scales():'); b = src.index("    part('r', (1.62, 0, P-.1)"); e = src.index('\n', b); s_ = src[a:e]; i = s_.index('    def heart(x, z):'); j = s_.index('\n', i); rest = src[e:]; more = rest[:rest.index('\ndef ')] if '\ndef ' in rest else rest; exec(s_[:i]+"    def heart(x, z): ruby((x, 0, z+.36))"+s_[j:]+(more if more.startswith('\n    ') else '')); AGAIN['scales'] = scales
