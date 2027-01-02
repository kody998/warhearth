"""The table of every arena, seen from straight above. Same outline as the vault's table (vault.py), so the game wraps it over the same ring.
ember: basalt over live fire    tide: a mosaic of waves    crypt: slate, silver and bone    grove: one slice of a giant tree    dawn: a sun of marble and gold
Usage: python arenatables.py OUT_DIR ID [scale] [samples]"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); A0 = sys.argv[1:]; HEAD = None
if A0[1] == 'crypt': # the sculpted skull from creatures.py
    K = {'__file__': os.path.join(HERE, 'creatures.py'), '__name__': 'kit'}; sys.argv = ['creatures.py', A0[0], 'none']; exec(open(K['__file__']).read(), K); got = {}; K['shade'] = lambda *a, **k: None; K['save'] = lambda n, parts, hinge: got.update(parts); K['boneyard'](); np_ = K['np']; v, t, n = [], [], 0
    for q in got['skull']+got['jaw']: v.append(q.v@np_.array([[.38, 0, 0], [0, 0, .38], [0, -.38, 0]])+[0, 0, .665]); t.append(q.t+n); n += len(q.v)
    HEAD = np_.concatenate(v).tolist(), np_.concatenate(t).tolist()
sys.argv = [sys.argv[0], A0[0], A0[1], 'none']+A0[2:]; __name__ = 'part'
exec(open(os.path.join(HERE, 'arenas.py')).read())
from mathutils import Matrix
R.seed(11); METAL = set(); lit = {}
def asmetal(m): METAL.add(m.name.split('.')[0]); return m
def sector(r0, r1, a0, a1, z, h, m, q=10, bv=.03):
    v = [(r*math.cos(a0+(a1-a0)*j/q), r*math.sin(a0+(a1-a0)*j/q), zz) for zz in (z, z-h) for j in range(q+1) for r in (r0, r1)]; b = 2*(q+1); f = []
    for j in range(q): i = 2*j; f += [(i, i+1, i+3, i+2), (b+i, b+i+2, b+i+3, b+i+1), (i+1, b+i+1, b+i+3, i+3), (i, i+2, b+i+2, b+i)]
    f += [(0, b, b+1, 1), (2*q, 2*q+1, b+2*q+1, b+2*q)]; o = mesh('sec', v, f, m); bevel(o, bv, 2); return o
def boards(r0, r1, n, mats, gap=.012, off=0, up=.004, bv=.022):
    for i in range(n): a0 = i*T/n+off; g = gap/r0*2; o = sector(r0+gap, r1-gap, -T/n/2+g, T/n/2-g, R.uniform(-up, up), .3, mats[i % len(mats)], 6, bv); o.rotation_euler.z = a0
def line(r, w_, m): return ring('l', [(r-w_, 0), (r-w_*.5, .03), (r+w_*.5, .03), (r+w_, 0)], 160, m, False)
def tiles(r0, r1, rows, m, pick, gap=.05, wide=1.0):
    """A mosaic: small stones in rings. pick(r, a) says which material each one is made of."""
    by = {}
    for k in range(rows):
        a_, b_ = r0+(r1-r0)*k/rows, r0+(r1-r0)*(k+1)/rows; n = max(24, int(T*(a_+b_)/2/((b_-a_)*wide))); off = R.random()
        for i in range(n):
            t0, t1 = (i+off)*T/n+gap/2/a_+R.uniform(0, .02)/a_, (i+1+off)*T/n-gap/2/a_; x = pick((a_+b_)/2, (t0+t1)/2); v, f = by.setdefault(x, ([], [])); j = len(v); tl = [R.uniform(-.02, .02) for _ in range(4)]
            v += [(r*math.cos(t), r*math.sin(t), .02+z) for (r, t), z in zip(((a_+gap/2, t0), (b_-gap/2, t0), (b_-gap/2, t1), (a_+gap/2, t1)), tl)]; f.append((j, j+1, j+2, j+3))
    for x, (v, f) in by.items(): o = mesh('ti', v, f, m[x]); so = o.modifiers.new('s', 'SOLIDIFY'); so.thickness = .12; bevel(o, .018, 1)
def around(n, r, make, off=.0, spin=0):
    have = set(bpy.data.objects); make(); new = [o for o in bpy.data.objects if o not in have]; bpy.context.view_layer.update(); base = [o.matrix_basis.copy() for o in new]
    for i in range(n):
        a = (i+off)*T/n; M = Matrix.Translation(at(a, r))@Matrix.Rotation(a+spin, 4, 'Z')
        for o, m in zip(new, base): q = o.copy() if i else o; (i and bpy.context.collection.objects.link(q)); q.matrix_basis = M@m
def gem(c, e, r, x=0, y=0, z=.06, sc=(1, 1, .55), k=.16): g = prim('ico_sphere', plain('gem'+c, c, .05, 0, k, e), subdivisions=3, radius=r); g.location = (x, y, z); g.scale = sc; return smooth(g, 60)
def rune(k, h):
    q = random.Random(k*7+3); w = h*.36; st = [[(-w, -h/2), (-w, h/2)]]
    for _ in range(q.choice((2, 2, 3))): st.append([(q.choice((-w, 0, w)), q.choice((-h/2, -h*.1, h*.2, h/2))), (q.choice((-w, w)), q.choice((-h/2, 0, h/2)))])
    return [x for x in st if x[0] != x[1]]
def strokes(r, n, h, m, seed, t=.05):
    for i in range(n):
        a = i*T/n
        for (x0, y0), (x1, y1) in rune(i*5+seed, h):
            d = math.hypot(x1-x0, y1-y0); o = prim('cube', m, size=1); o.scale = (d+t, t, .05); th = math.atan2(y1-y0, x1-x0); mx, my = (x0+x1)/2, (y0+y1)/2; A = a-math.pi/2; o.location = (r*math.cos(a)+mx*math.cos(A)-my*math.sin(A), r*math.sin(a)+mx*math.sin(A)+my*math.cos(A), .012); o.rotation_euler = (0, 0, A+th); bevel(o, .012, 1)
def key(r, n, h, m, t=.07): # a Greek key, all the way round
    P = [(0, 0), (0, 1), (.8, 1), (.8, .3), (.45, .3), (.45, .62)]
    for i in range(n):
        for (x0, y0), (x1, y1) in zip(P, P[1:]):
            f = lambda x, y: at((i+x)*T/n, r+(y-.5)*h, .02); curve([f(x0+(x1-x0)*k/3, y0+(y1-y0)*k/3) for k in range(4)], t, m, 1)
    line(r-h*.5, t*.8, m)
def rail(wd, pad, gold_, studs=None, corner=None):
    ring('cove', [(17.35, 0), (17.62, .02), (17.7, .09), (17.92, .09), (18, .03)], 160, gold_, False); ring('rail', [(18, .02), (18.02, .3), (18.2, .46), (18.45, .5)], 160, wd, False, 60); ring('rail2', [(19.55, .5), (19.8, .44), (20.05, .2), (20.12, -.3), (19.8, -1.2)], 160, wd, False, 60)
    ring('pad', [(18.45, .5), (18.6, .58), (18.9, .63), (19.1, .63), (19.4, .58), (19.55, .5)], 160, pad, False, 80)
    for r in (18.47, 19.53): ring('l', [(r-.05, .49), (r-.02, .555), (r+.02, .555), (r+.05, .49)], 160, gold_, False)
    if studs: studs()
    if corner: around(12, 19, corner, .5)
def block(gold_, inner, c, e):
    o = sector(18.05, 20.0, -.052, .052, .7, .6, gold_, 6, .07); o.location.x = -19; o = sector(18.3, 19.75, -.036, .036, .76, .3, inner, 6, .04); o.location.x = -19; gem(c, e, .42, z=.8); ring('bz', [(.42, .72), (.44, .86), (.54, .88), (.6, .74)], 32, gold_, False)
def stitches(m, n=420, sc=(.028, .085, .02)):
    for r in (18.63, 19.37):
        for i in range(n): a = (i+.5)*T/n; linked('stitch', lambda: smooth(prim('uv_sphere', m, radius=1, segments=8, ring_count=5), 180), (r*math.cos(a), r*math.sin(a), .6), sc, (0, 0, a))
def rivets(m, n=96, r=.11):
    for rr in (18.66, 19.34):
        for i in range(n): a = (i+.5)*T/n; linked('riv', lambda: smooth(prim('uv_sphere', m, radius=1, segments=12, ring_count=7), 180), (rr*math.cos(a), rr*math.sin(a), .6), (r, r, r*.6))

def ember():
    bas = stoneb('bas', '#17120f', '#4a4240', 1.3); bas2 = stoneb('bas2', '#120f10', '#38322f', 1.6); cop = asmetal(metal('cop', '#f0a058', '#8a4320', .28)); ir = metal('irn', '#6a625e', '#241f1f', .4, 5); fire, N, L, p, o = nodes('fire'); N.remove(p); e = N.new('ShaderNodeEmission'); n = tex(N, L, 'Noise', .5, Scale=1, Detail=6, Distortion=1); r = ramp(N, (.3, '#7a0c02'), (.5, '#ff4a0a'), (.72, '#ffc060')); L.new(n.outputs['Fac'], r.inputs[0]); L.new(r.outputs[0], e.inputs[0]); e.inputs[1].default_value = 3.4; L.new(e.outputs[0], o.inputs[0])
    ring('base', [(0, -.22), (17.4, -.22)], 96, fire, False); ring('mid', [(0, 0), (6.3, 0), (6.3, -.3)], 96, bas2, False)
    for r0, r1, n in ((7.35, 10.1, 15), (10.1, 13, 22), (13, 15.7, 29)): # broken slabs, with fire in the joints
        a = R.random()
        for i in range(n):
            w = T/n; c = a+R.uniform(-.25, .25)*w; k = R.uniform(.3, .7); g = .05/r0; o = sector(r0+.05, r1-.05, a+g, a+w-g, R.uniform(-.01, .02), .3, R.choice((bas, bas, bas2)), 6, .06); a += w
    for r, w_ in ((7.3, .09), (15.75, .09)): line(r, w_, cop)
    for r in (3.1, 5.9): line(r, .05, cop)
    for i in range(12): # tongues of flame
        a = i*T/12; h = 2.55 if i % 2 == 0 else 1.75; q = 14; side = lambda t, d: (3.3+h*t, d*.4*math.sin(min(1, t*1.25+.12)*math.pi)**.8*(1-t*.35)+.22*math.sin(t*3.6)*t, .02); mesh('fl', [side(k/q, -1) for k in range(q+1)]+[side(k/q, 1) for k in range(q+1)]+[(3.3+h*k/q, .22*math.sin(k/q*3.6)*k/q, .1*(1-k/q)+.02) for k in range(q+1)], [f for k in range(q) for f in ((k, k+1, 2*q+3+k, 2*q+2+k), (2*q+2+k, 2*q+3+k, q+2+k, q+1+k))], cop).rotation_euler.z = a
    hotr = plain('hotr', '#ff8a30', 1, 0, 6, '#ff6a14'); ring('band', [(6.36, 0), (7.24, 0)], 128, ir, False); strokes(6.8, 40, .5, hotr, 1, .05); ring('band2', [(15.8, 0), (17.35, 0)], 160, ir, False); strokes(16.55, 72, .74, hotr, 40, .06)
    def corner(): block(ir, bas2, '#ff5a10', '#ff7a1c')
    around(12, 16.55, lambda: [bevel(prim('cylinder', cop, radius=.62, depth=.09, vertices=4), .03), gem('#ff6a10', '#ff8a20', .3, sc=(1, 1, .5), k=1.6)], .5); rail(ir, bas2, cop, lambda: rivets(cop), corner); return ('#ffd0a8', '#ff9a5a', '#6a78b0', '#3a3036', .5)
def tide():
    pal = {k: plain('t'+str(k), c, .18) for k, c in enumerate(('#0a2f45', '#0f5068', '#1b7f8c', '#429e9a', '#86c6ba', '#cfc290'))}; grout = plain('grout', '#0a1a20', .9); ver = asmetal(metal('ver', '#e8cf8c', '#5e9a80', .28)); stone = stoneb('pst', '#3c5e64', '#a3bfb8', 1.2); dk = stoneb('pdk', '#0a2430', '#1d4a56', 1.4); prl = plain('prl', '#eafcff', .1, 0, .35, '#a8e8ff')
    ring('base', [(0, -.05), (17.4, -.05)], 96, grout, False)
    def pick(r, a): # waves rolling round the table, with foam on their backs
        w = 11.5+1.6*math.sin(a*6)+.55*math.sin(a*12+1.1); d = r-w; h = math.sin(d*2.1+.6*math.sin(a*18)); f = R.random()
        if abs(d) < .3: return 4 if f < .75 else 5
        if h > .82: return 3 if f < .8 else 4
        return (0 if h < -.35 else 1 if h < .25 else 2) if f < .86 else R.choice((0, 1, 2, 3))
    tiles(7.36, 15.7, 26, pal, pick, .045, 1.35); ring('mid', [(0, 0), (6.3, 0), (6.3, -.3)], 96, dk, False)
    for r, w_ in ((7.3, .08), (15.75, .08), (3.1, .05), (5.9, .05)): line(r, w_, ver)
    for i in range(16): # a compass for sailors
        a = i*T/16; L0 = 5.75 if i % 4 == 0 else 5.1 if i % 2 == 0 else 4.4; w = .3 if i % 4 == 0 else .2; mesh('ray', [(3.2, 0, .02), (3.75, w, .035), (L0, 0, .02), (3.75, -w, .035), (3.75, 0, .09)], [(0, 3, 4), (3, 2, 4), (2, 1, 4), (1, 0, 4)], ver).rotation_euler.z = a
    ring('band', [(6.36, 0), (7.24, 0)], 128, dk, False); ring('band2', [(15.8, 0), (17.35, 0)], 160, dk, False)
    def curl(r, n, h, t): # running waves
        for i in range(n): curve([at((i+.05+.9*(k/16)*.55+.32*(1-math.cos(k/16*4.9))*.32)*T/n, r+h*(-.42+.62*math.sin(min(k/16*2.2, 1.57))-.34*max(0, k/16-.55)*2.2), .02) for k in range(17)], t, ver, 1, lambda q: 1.25-.8*q)
        line(r-h*.5, t*.9, ver)
    curl(6.8, 30, .62, .045); curl(16.55, 48, 1.0, .07)
    def corner(): block(ver, dk, '#1fa8c0', '#4fe0ff')
    around(12, 16.55, lambda: [ring('pz', [(.3, .0), (.34, .1), (.46, .1), (.52, 0)], 32, ver, False), fit(smooth(prim('uv_sphere', prl, radius=.31, segments=20, ring_count=12), 180), (0, 0, .12))], .5); rail(stone, dk, ver, lambda: [linked('pr', lambda: smooth(prim('uv_sphere', prl, radius=1, segments=14, ring_count=9), 180), (*at((i+.5)*T/132, 19)[:2], .64), .12) for i in range(132) if abs(((i+.5)*12/132) % 1-.5) > .14], corner); return ('#e0fff4', '#a8f0e0', '#5a8aff', '#2a5a66', .5)
def crypt():
    sl = [slate('sl'+str(i), *a) for i, a in enumerate((('#2b3536', '#3c4847', '#4a5755'), ('#232c2d', '#323d3c', '#404b49'), ('#2e373d', '#414b52', '#515c62')))]; sil = asmetal(metal('sil', '#d6ded6', '#66726a', .3)); bone = stoneb('bone', '#8d8468', '#ded3b2', 3); dk = plain('dk', '#060809', .9); blk = stoneb('blk', '#0a0d0e', '#1d2322', 2); g_ = plain('soul', '#6affa8', 1, 0, 2.6, '#38f08c')
    ring('base', [(0, -.18), (17.4, -.18)], 96, g_, False); ring('gr', [(0, -.1), (17.4, -.1)], 96, blk, False); ring('mid', [(0, 0), (6.3, 0), (6.3, -.3)], 96, blk, False)
    boards(7.35, 11.4, 12, sl, .03, up=.01, bv=.05); boards(11.4, 15.7, 24, sl[::-1], .03, .13, .01, .05)
    for r, w_ in ((7.3, .07), (11.4, .06), (15.75, .07), (3.1, .05), (5.9, .05)): line(r, w_, sil)
    def crack(r, a, n): # souls shining through cracks
        p = [at(a, r, .012)]; d = a+R.uniform(-1, 1)
        for _ in range(n): d += R.uniform(-.7, .7); p.append(p[-1]+at(d, R.uniform(.2, .45))); 
        curve([q for q in p if 7.5 < math.hypot(q.x, q.y) < 15.5] or p[:2], .028, g_, 1, lambda t: 1.1-t)
    for i in range(26): crack(R.uniform(8.2, 15), R.uniform(0, T), R.choice((5, 8, 11)))
    for i in range(12): # rays of bone
        a = i*T/12; l = 2.35 if i % 3 == 0 else 1.7; o = smooth(lathe('bn', [(0, -1), (.12, -.98), (.17, -.9), (.075, -.74), (.06, 0), (.075, .74), (.17, .9), (.12, .98), (0, 1)], 14, bone, False)); fit(o, at(a, 3.35+l/2, .05), (1, 1, l/2), (0, math.pi/2, a)); 
        for q in (-1, 1): [fit(smooth(prim('uv_sphere', bone, radius=.13, segments=10, ring_count=7), 180), at(a, 3.35+l/2+k*l*.47, .06)+at(a+math.pi/2, q*.09)) for k in (-1, 1)]
    ring('band', [(6.36, 0), (7.24, 0)], 128, blk, False); strokes(6.8, 48, .5, sil, 9, .04); ring('band2', [(15.8, 0), (17.35, 0)], 160, blk, False)
    for i in range(168): a = i*T/168; o = linked('tooth', lambda: smooth(prim('cone', bone, radius1=.13, radius2=.02, depth=1, vertices=8), 60), (*at(a, 16.55+(.36 if i % 2 else -.36))[:2], .05), (1, 1, R.uniform(.62, .8)), (0, math.pi/2*(-1 if i % 2 else 1), a))
    for r in (15.98, 17.18): line(r, .05, sil)
    sk = lambda: smooth(mesh('skull', [(x, y, z-.6) for x, y, z in HEAD[0]], HEAD[1], bone), 180)
    def corner():
        o = sector(18.05, 20.0, -.052, .052, .62, .6, sil, 6, .07); o.location.x = -19; o = sector(18.25, 19.8, -.04, .04, .68, .3, blk, 6, .04); o.location.x = -19; o = sk(); fit(o, (.0, 0, .80), (.92,)*3, (-1.25, 0, math.pi/2)); [gem('#2fe07c', '#4dff96', .1, -.18, y, 1.4, k=3) for y in (-.22, .22)]
    around(12, 16.55, lambda: [bevel(prim('cylinder', sil, radius=.62, depth=.09, vertices=4), .03), gem('#1fae5e', '#4dff96', .3, sc=(1, 1, .5), k=.9)], .5); rail(blk, blk, sil, lambda: rivets(bone, 72, .1), corner); return ('#d8ffe8', '#9ff0c4', '#7a90ff', '#24403c', .5)
def lab(name):
    """An empty material with short words for mixing one."""
    m, N, L, p, _ = nodes(name); c = N.new('ShaderNodeTexCoord')
    def do(op, *a): q = N.new('ShaderNodeMath'); q.operation = op; [L.new(x, q.inputs[i]) if hasattr(x, 'links') else setattr(q.inputs[i], 'default_value', x) for i, x in enumerate(a)]; return q.outputs[0]
    def noise(v, scale, detail=4, rough=.55, out='Fac'): q = N.new('ShaderNodeTexNoise'); q.inputs['Scale'].default_value = scale; q.inputs['Detail'].default_value = detail; q.inputs['Roughness'].default_value = rough; L.new(v, q.inputs['Vector']); return q.outputs[out]
    def at_(x, y): q = N.new('ShaderNodeCombineXYZ'); L.new(x, q.inputs[0]); L.new(y, q.inputs[1]); return q.outputs[0]
    def mul(a, b, k): q = N.new('ShaderNodeMix'); q.data_type = 'RGBA'; q.blend_type = 'MULTIPLY'; q.inputs[0].default_value = k; L.new(a, q.inputs[6]); L.new(b, q.inputs[7]); return q.outputs[2]
    def ink(x, *stops): r = ramp(N, *stops); L.new(x, r.inputs[0]); return r.outputs[0]
    return m, N, L, p, c, do, noise, at_, mul, ink
def own(N, L, c): # no two slabs are cut from the same spot
    i = N.new('ShaderNodeObjectInfo'); k = N.new('ShaderNodeVectorMath'); k.operation = 'SCALE'; k.inputs[0].default_value = (61, 37, 0); L.new(i.outputs['Random'], k.inputs['Scale']); a = N.new('ShaderNodeVectorMath'); a.operation = 'ADD'; L.new(c.outputs['Object'], a.inputs[0]); L.new(k.outputs[0], a.inputs[1]); return a.outputs[0]
def bent(N, L, v, n, k): q = N.new('ShaderNodeVectorMath'); q.operation = 'MULTIPLY_ADD'; L.new(n, q.inputs[0]); q.inputs[1].default_value = (k, k, 0); L.new(v, q.inputs[2]); return q.outputs[0]
def marble(name, deep, light, vein, gilt=None, scale=1., rough=.42):
    """Polished marble: clouds deep in the stone, a few bold veins and a web of hair-thin ones."""
    m, N, L, p, c, do, noise, at_, mul, ink = lab(name); v = own(N, L, c); w = bent(N, L, v, noise(v, .42*scale, 5, .6, 'Color'), 1.7); cloud = noise(w, .5*scale, 9, .62); line = lambda s_, wide, det: do('SUBTRACT', 1., do('SMOOTH_MIN', do('DIVIDE', do('ABSOLUTE', do('SUBTRACT', noise(w, s_*scale, det, .55), .5)), wide), 1., .25)); hold = noise(v, .5*scale, 2)
    big = do('MULTIPLY', line(.34, .020, 4), do('MULTIPLY', hold, 1.7)); web = do('MULTIPLY', line(1.5, .010, 6), do('MULTIPLY', hold, .5)); base = ink(cloud, (.28, deep), (.5, light), (.74, light)); k = N.new('ShaderNodeMix'); k.data_type = 'RGBA'; L.new(do('MINIMUM', do('MAXIMUM', big, web), 1.), k.inputs[0]); L.new(base, k.inputs[6]); k.inputs[7].default_value = rgb(vein); col = k.outputs[2]
    if gilt: g = N.new('ShaderNodeMix'); g.data_type = 'RGBA'; thin = do('MULTIPLY', line(.34, .006, 4), do('MULTIPLY', hold, 1.5)); L.new(do('MINIMUM', thin, 1.), g.inputs[0]); L.new(col, g.inputs[6]); g.inputs[7].default_value = rgb(gilt); col = g.outputs[2]
    i = N.new('ShaderNodeObjectInfo'); col = mul(col, ink(i.outputs['Random'], (0, '#cfcac4'), (1, '#ffffff')), .6); L.new(col, p.inputs['Base Color']); p.inputs['Roughness'].default_value = rough; return m
def slate(name, a, b, c_):
    """Split slate: thin layers broken off in steps, with fine scratches and a little rust."""
    m, N, L, p, c, do, noise, at_, mul, ink = lab(name); v = own(N, L, c); w = bent(N, L, v, noise(v, 1.1, 5, .6, 'Color'), .55); h = do('MULTIPLY', noise(w, .55, 7, .58), 11.); fl = do('FLOOR', h); fr = do('FRACT', h); step = do('ADD', fl, do('POWER', fr, 9.)); edge = do('POWER', fr, 14.); one = noise(at_(fl, N.new('ShaderNodeObjectInfo').outputs['Random']), 5.3, 0); sp = N.new('ShaderNodeSeparateXYZ'); L.new(v, sp.inputs[0]); grit = noise(v, 13, 5, .7); hair = noise(at_(do('ADD', do('MULTIPLY', sp.outputs[0], 1.1), do('MULTIPLY', sp.outputs[1], .6)), do('SUBTRACT', do('MULTIPLY', sp.outputs[1], 24.), do('MULTIPLY', sp.outputs[0], 15.))), 1., 3, .6)
    col = ink(one, (.3, a), (.5, b), (.7, c_)); col = mul(col, ink(grit, (.3, '#7a7a7a'), (.62, '#ffffff')), .8); col = mul(col, ink(hair, (.34, '#80868a'), (.6, '#ffffff')), .5); k = N.new('ShaderNodeMix'); k.data_type = 'RGBA'; k.blend_type = 'ADD'; L.new(do('MULTIPLY', edge, .22), k.inputs[0]); L.new(col, k.inputs[6]); k.inputs[7].default_value = rgb('#a8bcb8'); L.new(k.outputs[2], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .46; bump(N, L, p, do('ADD', do('MULTIPLY', step, .5), do('ADD', do('MULTIPLY', grit, .28), do('MULTIPLY', hair, .2))), .55, .05); return m
def slice_():
    """One slice of a very old tree: some sixty years in rings, each light in spring and dark in autumn, no two as wide, with fine rays running out from the heart."""
    m, N, L, p, c, do, noise, at_, mul, ink = lab('slice')
    o = c.outputs['Object']; x = N.new('ShaderNodeSeparateXYZ'); L.new(o, x.inputs[0]); r0 = do('SQRT', do('ADD', do('MULTIPLY', x.outputs[0], x.outputs[0]), do('MULTIPLY', x.outputs[1], x.outputs[1]))); an = do('ARCTAN2', x.outputs[1], x.outputs[0])
    d = do('ADD', do('ADD', r0, do('MULTIPLY', noise(o, .11, 2), 2.6)), do('MULTIPLY', noise(o, .9, 3), .16)) # the years follow the shape the tree once had
    zero = N.new('ShaderNodeValue'); zero.outputs[0].default_value = 3.; y = do('ADD', do('MULTIPLY', d, 3.3), do('MULTIPLY', noise(at_(d, zero.outputs[0]), 1.1, 3), 3.4)); t = do('FRACT', y); year = do('FLOOR', y); one = noise(at_(year, zero.outputs[0]), 3.7, 0)
    rings = ink(t, (0, '#b3824a'), (.10, '#c0905a'), (.55, '#9a6a36'), (.84, '#5c3517'), (.95, '#3a1e0b'), (1, '#8a5c30')); ray = noise(at_(do('MULTIPLY', an, 46.), do('MULTIPLY', r0, .55)), 1.5, 4, .7); hair = noise(at_(do('MULTIPLY', an, 150.), do('MULTIPLY', r0, 2.2)), 1.5, 2)
    col = mul(rings, ink(one, (.3, '#8a7666'), (.66, '#ffffff')), .75); col = mul(col, ink(ray, (.30, '#5a4432'), (.5, '#e6d8c8'), (.7, '#ffffff')), .55); col = mul(col, ink(hair, (.3, '#9a8674'), (.62, '#ffffff')), .5); col = mul(col, ink(noise(o, .16, 4), (.32, '#6a5040'), (.68, '#ffffff')), .6)
    L.new(col, p.inputs['Base Color']); ro = N.new('ShaderNodeMapRange'); L.new(t, ro.inputs[0]); ro.inputs[3].default_value = .36; ro.inputs[4].default_value = .52; L.new(ro.outputs[0], p.inputs['Roughness']); bump(N, L, p, do('ADD', do('MULTIPLY', t, -.5), do('ADD', do('MULTIPLY', ray, .5), do('MULTIPLY', hair, .35))), .35, .03); return m
def grove():
    m = slice_()
    bark = stoneb('bark', '#1a120c', '#5a4430', (2.4, 2.4, 1)); moss = stoneb('moss', '#1c2e10', '#5a7f2a', 5); br = asmetal(metal('brz', '#e0b060', '#7a5a24', .3)); dk = stoneb('dkw', '#100c08', '#2a2016', 2); glow_ = plain('shr', '#8affe4', .5, 0, 2.6, '#3fffd0'); leaf = [plain('lv'+str(i), c, .5, 0, .03, c) for i, c in enumerate(('#2d6a24', '#4a8a2a', '#1f5230'))]
    ring('sl', [(0, 0), (15.72, 0)], 128, m, False); ring('mid', [(0, .012), (6.3, .012)], 96, dk, False)
    for i in range(15): # cracks that ran out from the heart, filled with moss
        a = (i+R.uniform(-.3, .3))*T/15; r0 = R.uniform(8, 13.4); pts = [at(a+R.uniform(-.012, .012), r0+(15.75-r0)*k/9, .0) for k in range(10)]; curve(pts, .15, moss, 2, lambda t: .15+1.05*t)
        for _ in range(R.choice((1, 2, 3))): b = R.uniform(.55, 1); q = at(a+R.uniform(-.018, .018), r0+(15.6-r0)*b, .06); w_ = R.uniform(.09, .2); linked('cp', lambda: smooth(lathe('cp', [(0, .5), (.5, .42), (.9, .16), (1, 0), (0, 0)], 14, glow_, False)), q, w_)
    for r, w_ in ((7.3, .06), (15.75, .07), (3.1, .05), (5.9, .05)): line(r, w_, br)
    def leafy(x, m_): return mesh('lf', [(0, 0, .02), (.35*x, .2*x, .05), (.85*x, .16*x, .04), (1.25*x, 0, .02), (.85*x, -.16*x, .04), (.35*x, -.2*x, .05), (.6*x, 0, .09)], [(0, 6, 1), (1, 6, 2), (2, 6, 3), (3, 6, 4), (4, 6, 5), (5, 6, 0)], m_)
    for i in range(12): o = leafy(2.0 if i % 3 == 0 else 1.45, br); fit(o, at(i*T/12, 3.3, .01), (1, 1, 1), (0, 0, i*T/12))
    ring('band', [(6.36, .012), (7.24, .012)], 128, dk, False); ring('band2', [(15.8, 0), (17.35, 0)], 160, dk, False)
    def vine(r, n, h, t, k): # two vines wound round each other
        for ph in (0, math.pi): curve([at(j*T/(n*16), r+h*math.sin(j/16*T+ph), .03+.02*math.cos(j/16*T+ph)) for j in range(n*16)], t, br, 1, closed=True)
        for i in range(n*2): a = (i+.5)*T/(n*2)-.25*T/(n*2); o = leafy(k, br if i % 3 else R.choice(leaf)); fit(o, at(a, r+(h if i % 2 == 0 else -h)*.9, .03), (1, 1, 1), (0, 0, a+(.9 if i % 2 == 0 else math.pi-.9)))
    vine(6.8, 22, .2, .035, .26); vine(16.55, 30, .36, .06, .5)
    def corner():
        o = sector(18.05, 20.0, -.052, .052, .66, .6, bark, 6, .12); o.location.x = -19; [fit(leafy(.85, leaf[k % 3]), (0, 0, .72), (1, 1, 1), (0, -.15, k*T/6)) for k in range(6)]; gem('#ff9a1c', '#ffb040', .4, z=.86, k=.5); ring('bz', [(.4, .76), (.42, .9), (.5, .92), (.56, .78)], 32, br, False)
    def studs():
        for i in range(260): a = R.uniform(0, T); linked('ms', lambda: smooth(rock(moss, 3, 1, 2), 60), (*at(a, R.choice((18.25, 19.75, 18.4, 19.6))+R.uniform(-.1, .1))[:2], .47), (R.uniform(.1, .34), R.uniform(.1, .3), .09), (0, 0, a))
        for i in range(44): a = R.uniform(0, T); w_ = R.uniform(.08, .19); linked('cp', lambda: 0, (*at(a, R.uniform(18.2, 19.8))[:2], .6), w_)
    around(12, 16.55, lambda: [ring('pz', [(.3, .0), (.34, .1), (.46, .1), (.52, 0)], 32, br, False), gem('#ff9a1c', '#ffb040', .33, sc=(1, 1, .5), k=.5)], .5); rail(bark, bark, br, studs, corner); return ('#fff0c8', '#c8ffb8', '#6ab0ff', '#2c4a3a', .55)
def dawn():
    ma = marble('ma', '#b9ac98', '#efe6d6', '#7d7266', '#c99a44', 1.); mb = marble('mb', '#1a2a4c', '#3f5a8c', '#a9bde0', '#d2a552', 1.); mc = marble('mc', '#8f8272', '#c4b6a2', '#5f554b', '#b98c3e', 1.); au = asmetal(metal('au', '#ffd884', '#c08a30', .2)); lea = stoneb('lea', '#14264a', '#2a4478', 9); sun = plain('sunc', '#ffe0a0', .3, 0, .5, '#ffc060')
    ring('base', [(0, -.05), (17.4, -.05)], 96, au, False); ring('mid', [(0, 0), (6.3, 0), (6.3, -.3)], 96, mb, False); n = 24
    for i in range(n): # a sun that fills the table: long rays of white marble on blue
        a = i*T/n; big = i % 2 == 0; tip = 15.35 if big else 12.4; w0 = T/n*.5; f = lambda r, d: at(a+d, r); k = 8; L_ = [(7.4+(tip-7.4)*j/k) for j in range(k+1)]; hw = lambda r: w0*(1-(r-7.4)/(tip-7.4))**.8*.98; v = [tuple(f(r, hw(r))) for r in L_]+[tuple(f(r, -hw(r))) for r in L_[::-1][1:]]; o = mesh('ray', [(x, y, .02) for x, y, _ in v], [tuple(range(len(v)))[::-1]], ma if big else mc); so = o.modifiers.new('s', 'SOLIDIFY'); so.thickness = .2; bevel(o, .02, 1); curve([Vector((x, y, .02)) for x, y, _ in v], .035, au, 1)
    boards(7.35, 15.7, 48, [mb], .008, T/96, .002, .01); [setattr(o.location, 'z', -.02) for o in bpy.data.objects if o.name.startswith('sec')]
    for r, w_ in ((7.3, .08), (15.75, .08), (3.1, .05), (5.9, .05)): line(r, w_, au)
    for i in range(16): a = i*T/16; L0 = 5.75 if i % 2 == 0 else 4.9; mesh('ray', [(3.25, -.3, .02), (3.25, .3, .02), (L0, 0, .02), (3.8, 0, .11)], [(1, 0, 3), (0, 2, 3), (2, 1, 3)], au).rotation_euler.z = a
    ring('band', [(6.36, 0), (7.24, 0)], 128, ma, False); ring('band2', [(15.8, 0), (17.35, 0)], 160, ma, False); key(6.8, 36, .56, au, .045); key(16.55, 60, .95, au, .065)
    def corner(): block(au, mb, '#1c56c8', '#4a90ff')
    around(12, 16.55, lambda: [ring('pz', [(.34, .0), (.38, .12), (.52, .12), (.6, 0)], 32, au, False), gem('#1c56c8', '#4a90ff', .37, sc=(1, 1, .5), k=.4)], .5); rail(ma, lea, au, lambda: stitches(au), corner); return ('#ffe2b4', '#ffc98a', '#86a8ff', '#6a6a80', .42)

c0, c1, c2, wc, wk = {'ember': ember, 'tide': tide, 'crypt': crypt, 'grove': grove, 'dawn': dawn}[ID]()
for x, y, z, c, e, r in ((4, 5, 17, c0, 5200, 1.6), (-9, -6, 15, c1, 2800, 1.4), (0, 0, 26, c0, 5600, 7)): point((x, y, z), c, e, r)
for a in (.8, 2.9, 5.0): area((34*math.cos(a), 34*math.sin(a), 13), (0, 0, 0), c2, 2400, 9)
world(wc, wk); ortho(20, 20.6)
if not os.environ.get('LEAN'): cycles(3072, 3072, SPP, os.path.join(OUT, ID+'-table.exr'))
# The second picture: what is metal (red), and which way the surface leans (green to the right, blue up), so that the game can light it for real.
def lean(k):
    m, N, L, p_, out = nodes('lean%d' % k); e = N.new('ShaderNodeEmission'); g_ = N.new('ShaderNodeNewGeometry'); x = N.new('ShaderNodeSeparateXYZ'); c = N.new('ShaderNodeCombineColor'); L.new(g_.outputs['Normal'], x.inputs[0]); c.inputs[0].default_value = k
    for i in (0, 1): q = N.new('ShaderNodeMath'); q.operation = 'MULTIPLY_ADD'; q.inputs[1].default_value = .5; q.inputs[2].default_value = .5; L.new(x.outputs[i], q.inputs[0]); L.new(q.outputs[0], c.inputs[1+i])
    L.new(c.outputs[0], e.inputs[0]); L.new(e.outputs[0], out.inputs[0]); return m
glow, black = lean(1), lean(0)
for o in bpy.data.objects:
    if o.type in ('MESH', 'CURVE') and o.data.materials: o.data.materials[0] = glow if o.data.materials[0].name.split('.')[0] in METAL else (o.data.materials[0] if o.data.materials[0] in (glow, black) else black)
    elif o.type == 'LIGHT': o.data.energy = 0
s.world.node_tree.nodes['Background'].inputs[1].default_value = 0; s.view_settings.view_transform = 'Raw'; s.cycles.use_denoising = False; s.render.film_transparent = False
def plainly(w, h, spp, path): s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.render.resolution_percentage = 100; s.render.resolution_x, s.render.resolution_y = int(w*K), int(h*K); s.cycles.samples = spp; s.cycles.use_denoising = False; s.cycles.use_adaptive_sampling = False; s.render.filepath = path; bpy.ops.render.render(write_still=True); print('WROTE', path, flush=True)
plainly(3072, 3072, 12, os.path.join(OUT, ID+'-shine.exr'))
