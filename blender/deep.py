"""The worlds under the glass: the ground of every 3D playmat. Each is a full scene, lit and photographed straight from above, plus how high it is at every spot,
so the game can lay the picture over a landscape with real depth. What moves is made by creatures.py and deep3.js.
Usage: python deep.py OUT_DIR ID [pixels per unit] [samples]       LOOK=1 makes a slanted picture too"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); B0 = sys.argv[1:]; sys.argv = [sys.argv[0], B0[0], 'ember', '64', '8', 'none']
import builtins; builtins.DEEP = 1
src = open(os.path.join(HERE, 'arenatoys.py')).read(); src = src[:src.index('# ---- the forge')]; exec(src)
from sculpt import *
OUT, ID = B0[0], B0[1]; PPU = float(B0[2]) if len(B0) > 2 else 40; SPP = int(B0[3]) if len(B0) > 3 else 24
W, D = 17.6, 12.2; NX, NY = 176, 122 # a little more than the biggest playmat, so the walls stand in it
reset(); s = bpy.context.scene; R = random.Random(7)
def lay(src, x, y, z, k=1, rot=(0, 0, 0)): o = bpy.data.objects.new('i', src.data); o.location = (x, y, z); o.scale = (k,)*3 if not hasattr(k, '__len__') else k; o.rotation_euler = rot; bpy.context.collection.objects.link(o); return o
def hide(o): o.location = (0, 0, -60); return o
def heaps(seed, lo, hi, f=.5, mask=None):
    def fn(x, y): h = fbm(np.asarray(x)*f*.36+5, np.asarray(y)*f*.36+5, seed, 4); h = np.clip((h-.3)/.42, 0, 1); z = lo+(hi-lo)*h; return z if mask is None else mask(x, y, z)
    return fn
class Ground:
    """A height worked out once on a fine grid, and looked up from then on."""
    def __init__(g, fn, e=.05):
        from scipy.ndimage import map_coordinates
        xs = np.arange(-W/2-1.5, W/2+1.5, e); ys = np.arange(-D/2-1.5, D/2+1.5, e); X, Y = np.meshgrid(xs, ys); Z = fn(X, Y); gy, gx = np.gradient(Z, e); x0, y0 = xs[0], ys[0]
        g.all = lambda x, y: [map_coordinates(q, [(np.asarray(y, float)-y0)/e, (np.asarray(x, float)-x0)/e], order=1, mode='nearest') for q in (Z, gx, gy)]
    def __call__(g, x, y): return g.all(np.ravel(x), np.ravel(y))[0].reshape(np.shape(x))
def slope(fn, x, y): return [float(q[0]) for q in fn.all([x], [y])]
def spill(src, n, fn, k=(1, 1), tilt=.35, up=0, where=None, seed=3):
    """Strews copies of something over the ground, lying the way the ground does."""
    q = np.random.RandomState(seed); x = q.uniform(-W/2, W/2, n*3); y = q.uniform(-D/2, D/2, n*3)
    if where is not None: x, y = q.uniform(-W/2, W/2, n*36), q.uniform(-D/2, D/2, n*36); on = q.rand(n*36) < where(x, y); x, y = x[on], y[on]
    n = min(n, len(x)); x, y = x[:n], y[:n]; z, gx, gy = fn.all(x, y); src = src if isinstance(src, list) else [src]; m = q.randint(len(src), size=n); kk = q.uniform(*k, n); a, b, c = np.arctan(gy)+q.normal(0, tilt, n), -np.arctan(gx)+q.normal(0, tilt, n), q.uniform(0, T, n)
    ca, sa, cb, sb, cc, sc = np.cos(a), np.sin(a), np.cos(b), np.sin(b), np.cos(c), np.sin(c) # all copies of one thing become one mesh: thousands of objects would take minutes
    M = np.stack([np.stack([cb*cc, sa*sb*cc-ca*sc, ca*sb*cc+sa*sc], 1), np.stack([cb*sc, sa*sb*sc+ca*cc, ca*sb*sc-sa*cc], 1), np.stack([-sb, sa*cb, ca*cb], 1)], 1)*kk[:, None, None]; P = np.stack([x, y, z+up], 1)
    for i, o in enumerate(src): copies(o, M[m == i], P[m == i])
def copies(o, M, P):
    me = o.data; nv, nl, nf = len(me.vertices), len(me.loops), len(me.polygons); n = len(P)
    if not n: return
    v = np.zeros(nv*3); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); l = np.zeros(nl, int); me.loops.foreach_get('vertex_index', l); st = np.zeros(nf, int); me.polygons.foreach_get('loop_start', st); sm = np.zeros(nf, bool); me.polygons.foreach_get('use_smooth', sm)
    out = np.einsum('nij,vj->nvi', M, v)+P[:, None]; q = bpy.data.meshes.new('many'); q.vertices.add(n*nv); q.vertices.foreach_set('co', out.ravel()); q.loops.add(n*nl); q.loops.foreach_set('vertex_index', (l[None]+np.arange(n)[:, None]*nv).ravel()); q.polygons.add(n*nf); q.polygons.foreach_set('loop_start', (st[None]+np.arange(n)[:, None]*nl).ravel()); q.polygons.foreach_set('use_smooth', np.tile(sm, n)); q.update(calc_edges=True)
    for mt in me.materials: q.materials.append(mt)
    bpy.context.collection.objects.link(bpy.data.objects.new('many', q))

def gemmy(c, e): m = mat('gem'+c, c, .04, .55); p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); p.inputs['Coat Weight'].default_value = 1; p.inputs['Emission Color'].default_value = rgb(e); p.inputs['Emission Strength'].default_value = .06; return m
def hoard():
    """A mountain of gold somebody is lying on."""
    gold = soft(metal('g1', '#ffd27a', '#c98a30', .25), .7); old = soft(metal('g2', '#d99a44', '#7a4a1c', .36), .5); sil = soft(metal('g3', '#d8dde8', '#7f8796', .3), .55); iron = soft(metal('ir', '#9a98a0', '#4a4850', .34), .5)
    def body(x, y): # a trench where the body lies
        return cKDTree(np.array(COIL)).query(np.stack([x.ravel(), y.ravel()], 1))[0].reshape(x.shape)
    def mask(x, y, z): d = body(np.asarray(x, float), np.asarray(y, float)); return z*np.clip((d-.2)/1.5, 0, 1)+(-2.5)*(1-np.clip((d-.2)/1.5, 0, 1))
    fn = Ground(heaps(3, -2.75, -1.1, .62, mask)); g, _ = grid('ground', W+2, D+2, 200, 140, fn, old)
    rimmed = [(0, .085), (.16, .075), (.2, .045), (.5, .045), (.53, .07), (.58, .07), (.61, .045), (.78, .045), (.82, .085), (.95, .085), (1, .06), (1, -.06), (.95, -.085), (.82, -.085), (.78, -.045), (0, -.045)]
    def coin(m, k): # struck: a raised edge, a ring, and a star or a crown in the middle
        o = lathe('co', rimmed, 30, m, False); q = [(math.cos(i*T/(2*k)+.3)*(.46 if i % 2 == 0 else .2), math.sin(i*T/(2*k)+.3)*(.46 if i % 2 == 0 else .2)) for i in range(2*k)]
        st = mesh('st', [(x, y, .04) for x, y in q]+[(0, 0, .13)], [(i, (i+1) % (2*k), 2*k) for i in range(2*k)], m); bpy.ops.object.select_all(action='DESELECT'); st.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.join(); return hide(smooth(o, 28))
    coins = [coin(m, k) for m, k in ((gold, 5), (gold, 4), (old, 6), (gold, 8), (sil, 5))]
    # Later ones lie on top of earlier ones. So every coin you see is a whole coin, not one stuck halfway through its neighbors.
    spill(coins, 9500, fn, (.17, .25), .12, np.linspace(0, .5, 9500), seed=3); spill(coins, 420, fn, (.25, .33), .16, np.linspace(.42, .56, 420), seed=8)
    gems = []
    for c, e in (('#c0102c', '#ff2040'), ('#0c6ad0', '#2a90ff'), ('#0f9a4a', '#20ff80'), ('#7a24c8', '#b050ff')):
        o = prim('ico_sphere', gemmy(c, e), subdivisions=1, radius=1); o.scale = (1, 1, .7); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); gems.append(hide(o))
    spill(gems, 110, fn, (.14, .28), .5, .56, seed=5)
    cup = hide(smooth(lathe('cup', [(0, 0), (.5, 0), (.5, .08), (.12, .2), (.1, .6), (.2, .72), (.55, .95), (.66, 1.5), (.6, 1.5), (.48, 1.0), (0, .86)], 24, gold, False), 40)); cup2 = hide(smooth(lathe('cup', [(0, 0), (.5, 0), (.5, .08), (.12, .2), (.1, .6), (.2, .72), (.55, .95), (.66, 1.5), (.6, 1.5), (.48, 1.0), (0, .86)], 24, sil, False), 40))
    low = fn; fn = Ground(lambda x, y: low(x, y)+.5) # the top of the pile
    for i, (x, y) in enumerate(((-1.2, 1.9), (3.6, 1.2), (1.6, -1.5), (-2.6, -2.1), (5.0, -1.7), (.4, .4), (-6.9, 4.4), (2.4, 2.9))): z, *_ = slope(fn, x, y); lay(cup if i % 3 else cup2, x, y, z+.1, .62, (1.25+.3*(i % 2), .2*i, i*1.3))
    plate = hide(smooth(lathe('pl', [(0, .0), (.7, .02), (.8, .1), (1, .14), (1, .1), (.82, .05), (.7, -.03), (0, -.04)], 36, gold, False), 40)); [lay(plate, x, y, slope(fn, x, y)[0]+.13, k, (r, r2, 0)) for x, y, k, r, r2 in ((2.9, -.3, .8, .25, .1), (-2.9, .9, .7, -.3, .2), (.6, 2.6, .62, .1, -.3), (6.6, 4.6, .8, .2, .2))]
    crown = []
    def mk(): ring('cr', [(.9, 0), (1, 0), (1, .5), (.9, .5)], 40, gold); [fit(smooth(prim('cone', gold, radius1=.24, radius2=.02, depth=.7, vertices=4), 30), at(i*T/8, .95, .8), (1, .4, 1), (0, 0, i*T/8+math.pi/2)) for i in range(8)]; [sph(gems_[i % 4], at(i*T/8+.39, 1.02, .25), .1, 10) for i in range(8)]
    gems_ = [g_.data.materials[0] for g_ in gems]
    for x, y, k, r in ((-.6, -.6, .62, (.5, .3, 0)), (4.6, 3.0, .5, (-.6, .2, 1)), (-4.9, 4.4, .5, (.3, -.4, 2))):
        have = set(bpy.data.objects); mk(); z = slope(fn, x, y)[0]; M = Matrix.Translation((x, y, z+.1))@__import__('mathutils').Euler(r).to_matrix().to_4x4()@Matrix.Scale(k, 4); [setattr(o, 'matrix_basis', M@o.matrix_basis) for o in bpy.data.objects if o not in have]
    for x, y, a, l in ((1.9, .9, .6, 3.0), (-1.9, -.6, 2.4, 2.7), (4.3, -.4, -1.0, 2.6), (-.4, 3.0, .15, 2.8)): # swords left by those who came for it
        z = slope(fn, x, y)[0]+.2; M = Matrix.Translation((x, y, z))@Matrix.Rotation(a, 4, 'Z')@Matrix.Rotation(-.12, 4, 'Y'); have = set(bpy.data.objects)
        mesh('bl', [(0, -.13, 0), (l*.72, -.1, 0), (l*.8, 0, 0), (l*.72, .1, 0), (0, .13, 0), (0, 0, .05), (l*.74, 0, .04)], [(0, 1, 6, 5), (5, 6, 3, 4), (1, 2, 6), (2, 3, 6)], iron); box(gold, (0, 0, .02), (.12, .85, .13), b=.04); curve([(0, 0, .02), (-.55, 0, .02)], .07, soft(metal('hd', '#5a2c1c', '#2a120c', .6)), 2); sph(gold, (-.62, 0, .02), .13, 12); [setattr(o, 'matrix_basis', M@o.matrix_basis) for o in bpy.data.objects if o not in have]
    bone = stoneb('bone', '#a8977a', '#efe4cc', 2)
    for i in range(7): x, y = R.uniform(-3, 5), R.uniform(-2.5, 3); z = slope(fn, x, y)[0]; a = R.uniform(0, T); curve([(x, y, z+.16), (x+.5*math.cos(a), y+.5*math.sin(a), z+.2)], .06, bone, 2); [sph(bone, (x+q*math.cos(a)+.05*math.sin(a)*w, y+q*math.sin(a)-.05*math.cos(a)*w, z+.16+.08*q), .085, 10) for q in (0, .5) for w in (1, -1)]
    area((-9, 8, 9), (0, 0, -1), '#ffdca4', 1500, 4); area((10, -5, 7), (0, 0, -1), '#7a5cff', 300, 6); area((0, -10, 5), (0, 0, -1), '#ff7a3a', 220, 8); world('#4a2f20', .32); return 'AgX - Medium High Contrast'
# Where the dragon's body runs, as the game has it in deep3.js: x to the right, y away from the player.
COIL = [tuple(p[:2]) for p in arc([(-.4, 1.0, 0), (-3.1, -.3, 0), (-5.6, -1.4, 0), (-7.1, -2.9, 0), (-6.2, -4.4, 0), (-3.2, -4.6, 0), (.8, -4.2, 0), (4.6, -4.5, 0), (7.2, -3.2, 0), (7.1, -.2, 0), (7.3, 2.7, 0), (5.3, 4.4, 0), (1.6, 4.2, 0), (-1.9, 4.6, 0), (-4.9, 3.9, 0), (-6.8, 2.7, 0), (-7.0, 1.0, 0)], 10)]

def log(pts, r, m, seed, knots=.12):
    """A root or a branch: bark with ridges, thicker where it bends."""
    q = np.random.RandomState(seed); P = arc(pts, 10); N = len(P); v, f = [], []; up = np.array([0, 0, 1.]); S = 18; ph = q.uniform(0, 6)
    for k, p in enumerate(P):
        d = P[min(k+1, N-1)]-P[max(k-1, 0)]; d /= np.linalg.norm(d); a = np.cross(d, up); a /= max(np.linalg.norm(a), .05); b = np.cross(a, d); u = k/(N-1)
        for j in range(S): w = j*T/S; rr = r(u)*(1+knots*math.sin(w*5+u*7+ph)+knots*.8*math.sin(w*3-u*16)+knots*.6*math.sin(u*40+w)); v.append(tuple(p+rr*(a*math.cos(w)+b*math.sin(w))))
    f = [(k*S+j, k*S+(j+1) % S, (k+1)*S+(j+1) % S, (k+1)*S+j) for k in range(N-1) for j in range(S)]; return mesh('log', v, f, m, True)
def drowned():
    """The bottom of the sea, where the ships end up."""
    sand = stoneb('sand', '#1d3a3c', '#7d8f78', 1.4); rockm = stoneb('rk', '#12242b', '#4c6a68', 1.1); hull = wood('hull', '#160f0b', '#3c2a1e', '#6d543c', .6, (1, 5, 5)); iron = soft(metal('ir', '#7d8c80', '#2c3a36', .5, 3), .35); gold = soft(metal('g1', '#ffd27a', '#b88a3a', .3), .55)
    fn = Ground(lambda x, y: -2.9+.95*fbm(x*.16+3, y*.16+3, 4, 4)+.05*np.sin(x*3+np.sin(y*.8)*2+y*1.5)-.9*np.exp(-((x+3.2)**2/9+(y-.1)**2/7))); grid('ground', W+2, D+2, 220, 150, fn, sand)
    for i in range(26): a = R.uniform(0, T); x, y = (R.uniform(6.4, 8.8)*R.choice((-1, 1)), R.uniform(-6, 6)) if i % 2 else (R.uniform(-8.6, 8.6), R.uniform(4.6, 6)*R.choice((-1, 1))); stone_(rockm, i, (x, y, slope(fn, x, y)[0]+.1), R.uniform(.5, 1.25), .8)
    # a broken ship on its side
    M = Matrix.Translation((3.9, .7, -2.55))@Matrix.Rotation(.42, 4, 'Z')@Matrix.Rotation(.34, 4, 'X'); have = set(bpy.data.objects); hw = lambda u: 1.55*math.sin(min(1, .12+u*1.05)*math.pi)**.55*(1 if u < .75 else 1-(u-.75)*1.6)
    for i in range(15):
        u = i/14; x = -3.6+7.2*u; w = hw(u)
        curve([(x, w*math.sin(a), .12-w*.72*math.cos(a)+.75) for a in [(-1.5+3.0*k/14) for k in range(15)][:(15 if i % 4 else 10)]], .075, hull, 1)
    for j in range(13):
        a = -1.45+2.9*j/12
        if j in (8, 9): continue
        n0, n1 = (0, 30) if j % 3 else (4, 24); mesh('pl', [q for k in range(n0, n1) for u in (k/29,) for w in (hw(u),) for a2 in (a-.11, a+.1) for q in ((-3.6+7.2*u, w*math.sin(a2)*1.04, .12-w*.75*math.cos(a2)+.75),)], [(2*k, 2*k+1, 2*k+3, 2*k+2) for k in range(n1-n0-1)], hull)
    for i in range(6): box(hull, (-2.5+i*.62, 0, 1.0), (.5, 1.9-.2*abs(i-2), .07), (0, 0, 0), .02)
    curve([(-.3, 0, .8), (-.9, 1.1, 2.0), (-1.6, 2.6, 2.1)], .14, hull, 2, lambda t: 1-.4*t); curve([(-1.2, 1.1, 1.95), (-.6, 2.2, 2.05)], .07, hull, 2)
    for o in bpy.data.objects:
        if o not in have: o.matrix_basis = M@o.matrix_basis
    # coral, weed, shells, what the crew left
    cor = [stoneb('c'+c, a, c, 2.5) for a, c in (('#7a1a2a', '#ff6a5a'), ('#7a3a10', '#ffb04a'), ('#3a1a6a', '#b070ff'), ('#0f5a5a', '#4af0d0'), ('#7a2a5a', '#ff8ac8'))]
    def br(c, d, l, r, m, n): e_ = c+d*l; curve([c, e_], r, m, 1, lambda t: 1-.3*t); [br(e_, (d+Vector((R.uniform(-.9, .9), R.uniform(-.9, .9), .25))).normalized(), l*.78, r*.74, m, n-1) for _ in range(3 if n > 1 else 2 if n else 0)]
    for i in range(30): x, y = (R.uniform(5.2, 8.2)*R.choice((-1, 1)), R.uniform(-5.4, 5.4)) if i % 3 else (R.uniform(-7, 7), R.uniform(3.9, 5.5)*R.choice((-1, 1))); br(Vector((x, y, slope(fn, x, y)[0])), UP, R.uniform(.34, .55), R.uniform(.07, .12), cor[i % 5], 3)
    for i in range(13): # starfish
        x, y = R.uniform(-8, 8), R.uniform(-5.5, 5.5); z = slope(fn, x, y)[0]; k = R.uniform(.3, .6); a = R.uniform(0, T); [curve([(x, y, z+.1), (x+k*.6*math.cos(a+q*T/5), y+k*.6*math.sin(a+q*T/5), z+.1), (x+k*math.cos(a+q*T/5+.2), y+k*math.sin(a+q*T/5+.2), z+.05)], k*.17, cor[(i*3) % 5], 2, lambda t: 1-.75*t) for q in range(5)]
    spill([hide(smooth(lathe('co', COIN, 14, gold, False), 40))], 420, fn, (.13, .2), .3, .03, lambda x, y: np.exp(-((x-1.2)**2+(y+1.9)**2)/1.6), 4); box(hull, (1.3, -2.2, slope(fn, 1.3, -2.2)[0]+.35), (1.3, .8, .6), (.15, .1, .5), .05); box(iron, (1.3, -2.2, slope(fn, 1.3, -2.2)[0]+.35), (.14, .86, .66), (.15, .1, .5), .03)
    z = slope(fn, -1.2, -3.6)[0]+.25; ring_ = curve([(-1.2+.3*math.cos(a), -3.6+.3*math.sin(a), z) for a in [k*T/16 for k in range(17)]], .07, iron, 2); curve([(-.9, -3.6, z), (1.4, -3.3, z+.1)], .11, iron, 2); curve([(.7, -4.3, z+.25), (1.25, -3.9, z+.1), (1.45, -3.3, z+.1), (1.4, -2.7, z+.1), (.95, -2.2, z+.3)], .12, iron, 2)
    bone = stoneb('bone', '#8a937c', '#dfe4cc', 2)
    for i in range(7): x, y = R.uniform(-1, 6), R.uniform(-3.4, 3.4); z = slope(fn, x, y)[0]; sph(bone, (x, y, z+.15), (.24, .2, .2), 14); sph(plain('dk', '#04090a'), (x+.13, y-.08, z+.24), .06, 8); sph(plain('dk', '#04090a'), (x+.13, y+.08, z+.24), .06, 8)
    spill([hide(stone_(rockm, 90+i, (0, 0, 0), 1, .7)) for i in range(4)], 700, fn, (.04, .13), .5, .02, seed=9)
    area((-6, 8, 10), (0, 0, -2), '#b8fff0', 2600, 5); area((8, -4, 7), (0, 0, -2), '#3a7aff', 700, 7); area((-3, 0, 3), (-3, 0, -3), '#2affc0', 60, 2); world('#14505c', .8); return 'AgX - Medium High Contrast'
def gears_(x, y, z, teeth, m, mod=.17, thick=.22, hub=True, a0=0, spokes=5):
    """A cog lying flat, with its teeth cut."""
    rp = teeth*mod/2; ro, ri = rp+mod*.55, rp-mod*.62; pts = []
    for i in range(teeth): pts += [at(a0+(i+q)*T/teeth, r_) for q, r_ in ((-.28, ri), (-.15, ro), (.15, ro), (.28, ri))]
    n = len(pts); v = [(p.x, p.y, h) for h in (0, thick) for p in pts]; inn = ri*.78; v += [(inn*math.cos(i*T/n+a0), inn*math.sin(i*T/n+a0), h) for h in (0, thick) for i in range(n)]
    f = [(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)]+[(2*n+(i+1) % n, 2*n+i, 3*n+i, 3*n+(i+1) % n) for i in range(n)]+[(n+i, n+(i+1) % n, 3*n+(i+1) % n, 3*n+i) for i in range(n)]+[(i+1 if i+1 < n else 0, i, 2*n+i, 2*n+(i+1) % n) for i in range(n)]
    o = mesh('gear', v, f, m); o.location = (x, y, z); bevel(o, .018, 1)
    for i in range(spokes): a = a0+i*T/spokes; box(m, (x+inn*.5*math.cos(a), y+inn*.5*math.sin(a), z+thick/2), (inn*1.04, max(.1, rp*.16), thick*.7), (0, 0, a), .02)
    if hub: turn([(0, thick*1.5), (rp*.16, thick*1.5), (rp*.22, thick*1.25), (rp*.26, 0)], m, (x, y, z), 24)
    return rp
def clockwork():
    """The inside of a clock as big as a table."""
    plate = soft(metal('pl', '#6a4a2c', '#2c1d14', .42, 1.2), .5); brass = soft(metal('br', '#e0a850', '#8a5a26', .28, 2), .6); cop = soft(metal('cp', '#d8814a', '#7a3a20', .3, 2), .55); steel = soft(metal('st', '#a8b0bc', '#4c525c', .3, 2), .5); dark = soft(metal('dk', '#3c3a40', '#17161a', .4, 2), .5); ruby = gemmy('#c0102c', '#ff2040')
    N_, L_ = plate.node_tree.nodes, plate.node_tree.links; p_ = next(n for n in N_ if n.type == 'BSDF_PRINCIPLED'); gc = N_.new('ShaderNodeTexCoord'); wv = N_.new('ShaderNodeTexWave'); wv.wave_type = 'RINGS'; wv.rings_direction = 'Z'; wv.inputs['Scale'].default_value = 2.1; wv.inputs['Distortion'].default_value = 0; L_.new(gc.outputs['Object'], wv.inputs['Vector']); bu = N_.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .55; bu.inputs['Distance'].default_value = .04; L_.new(wv.outputs['Fac'], bu.inputs['Height']); L_.new(bu.outputs[0], p_.inputs['Normal'])
    grid('plate', W+2, D+2, 2, 2, lambda x, y: x*0-2.95, plate)
    for x in np.arange(-8.4, 8.5, 1.4): [turn([(0, .1), (.09, .1), (.13, .03), (.13, 0)], brass, (x, y, -2.95), 12) for y in (-5.7, 5.7)]
    for i, (x, y, r_) in enumerate(((-5.0, 0, 3.3), (4.4, .6, 3.0), (0, -3.4, 1.9), (.2, 3.4, 1.9), (7.5, -3.9, 1.5), (7.4, 4.2, 1.5))):
        ring('rim', [(r_-.22, -.02), (r_, -.02), (r_, .14), (r_-.06, .2), (r_-.18, .2), (r_-.22, .12)], 72, brass if i % 2 else cop).location.z = -2.95; bpy.context.scene.collection.objects; o = bpy.data.objects[-1]
        for ob in list(bpy.data.objects):
            if ob.name.startswith('rim') and not ob.get('set'): ob.location = (x, y, -2.95); ob['set'] = 1
        for k in range(24): a = k*T/24; box(steel, (x+(r_-.42)*math.cos(a), y+(r_-.42)*math.sin(a), -2.92), (.26 if k % 6 == 0 else .14, .05, .05), (0, 0, a), .01)
    for x, y, n, m, z in ((-7.7, 4.6, 16, dark, -2.9), (-6.0, 5.4, 11, steel, -2.9), (-7.9, -4.4, 18, dark, -2.9), (-2.1, 5.2, 14, dark, -2.9), (2.4, 5.6, 12, steel, -2.9), (-2.3, -5.1, 15, dark, -2.9), (3.2, -5.3, 17, dark, -2.9), (5.4, -5.6, 10, cop, -2.9), (8.4, .3, 14, dark, -2.9), (-8.5, .6, 11, cop, -2.9), (1.6, .2, 13, dark, -2.9), (-1.4, .5, 10, steel, -2.9)): gears_(x, y, z, n, m, a0=R.random())
    # bridges that hold the works, with their jewels
    for pts in ([(-8.6, 3.0), (-6.9, 2.1), (-5, 0)], [(-8.6, -3.2), (-6.9, -2.2), (-5, 0)], [(8.6, 2.4), (6.6, 1.6), (4.4, .6)], [(8.6, -1.6), (6.4, -.9), (4.4, .6)]):
        P = arc([(x, y, 0) for x, y in pts], 10)
        L2, R2 = [], []
        for k, q in enumerate(P): d = P[min(k+1, len(P)-1)]-P[max(k-1, 0)]; d /= np.linalg.norm(d); w_ = .3-.1*math.sin(k/(len(P)-1)*math.pi); L2.append((q[0]-d[1]*w_, q[1]+d[0]*w_)); R2.append((q[0]+d[1]*w_, q[1]-d[0]*w_))
        out = L2+R2[::-1]; n = len(out); bevel(mesh('bridge', [(*q, -2.78) for q in out]+[(*q, -2.64) for q in out], [tuple(range(n, 2*n))]+[(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)], brass), .03, 2)
        for q in (P[3], P[9]): turn([(0, .16), (.12, .16), (.17, .1), (.17, 0)], ruby, (q[0], q[1], -2.64), 16); ring('j', [(.16, 0), (.22, 0), (.22, .08), (.16, .08)], 20, steel).location = (q[0], q[1], -2.64)
    for y in (-5.15, 5.15): curve([(-8.8, y, -2.6), (-4, y+.1, -2.55), (0, y-.1, -2.6), (5, y+.06, -2.55), (8.8, y, -2.6)], .12, cop, 3); [ring('cl', [(.12, -.07), (.2, -.07), (.2, .07), (.12, .07)], 18, steel) for _ in ()]
    for i in range(14): x = R.uniform(-8, 8); y = R.choice((-1, 1))*R.uniform(2.2, 4.8); turn([(0, .14), (.07, .14), (.16, .1), (.16, 0)], steel, (x, y, -2.93), 6); box(dark, (x, y, -2.79), (.26, .045, .03), (0, 0, R.uniform(0, 3)), 0)
    for i in range(5): x0 = -3+i*1.6; curve([(x0+.55*(k/60)*math.cos(k*.52), R.choice((0,))+2.05*(1 if i % 2 else -1)+.55*(k/60)*math.sin(k*.52), -2.8) for k in range(61)], .018, steel, 1)
    area((-8, 8, 9), (0, 0, -3), '#ffe2b0', 2600, 3.5); area((9, -6, 6), (0, 0, -3), '#4a90ff', 700, 6); area((0, 0, 7), (0, 0, -3), '#ffb060', 160, 9); world('#33261c', .5); return 'AgX - Medium High Contrast'
def grove():
    """The hollow under the oldest tree."""
    earth = stoneb('earth', '#0f1408', '#3a3a1c', 1.6); moss = stoneb('moss', '#16280c', '#5a7a26', 2.2); bark = wood('bk', '#150c07', '#3c2414', '#6e4a2a', .9, (4, 4, 4)); st = stoneb('st', '#262c2a', '#77807a', 1.5); pool = plain('pool', '#052c30', .03, 0, .09, '#20ffd0')
    def g0(x, y): z = -2.75+.9*fbm(x*.2+9, y*.2+9, 12, 4); d = np.hypot((x-3.6)/1.9, (y+.5)/1.35); return np.where(d < 1.35, z*0-2.95+np.clip(d-.75, 0, 1)*.8, z)-.5*np.exp(-((x+3.4)**2/6+(y-.3)**2/7))
    fn = Ground(g0); grid('ground', W+2, D+2, 260, 180, fn, earth); o = prim('cylinder', pool, radius=1, depth=.02, vertices=60, location=(3.6, -.5, -2.62)); o.scale = (2.35, 1.7, 1)
    for i in range(22): a = i*T/22+R.uniform(-.1, .1); x, y = 3.6+2.25*math.cos(a), -.5+1.62*math.sin(a); stone_(st if i % 3 else moss, i, (x, y, -2.5), R.uniform(.22, .42), .75)
    # roots from all sides, and one great ring of them
    for i, p in enumerate(([(-9.5, 4.4), (-6.8, 3.6), (-4.2, 4.3), (-1.2, 3.4)], [(-9.5, -4.0), (-6.6, -3.5), (-4.0, -4.3), (-.6, -3.5), (1.0, -4.2)], [(9.5, 4.9), (6.6, 4.1), (3.9, 4.6), (1.2, 3.7)], [(9.5, -4.7), (6.5, -3.9), (3.6, -4.6)], [(-9.5, 1.0), (-7.6, 1.6), (-6.6, .4)], [(9.5, 1.2), (7.6, 1.5), (6.4, 2.6)], [(2.5, 6.8), (2.0, 5.2), (-.4, 5.0), (-2.9, 5.6)], [(-2.6, -6.8), (-2.2, -5.4), (.6, -5.3), (3.0, -5.8)], [(9.5, -1.6), (7.8, -2.1), (6.3, -1.9)])):
        pts = [(x, y, slope(fn, x, y)[0]+(.55 if k == 0 else .28-.1*k)) for k, (x, y) in enumerate(p)]; k = R.uniform(.5, .78); log(pts, lambda u, k=k: k*(1-u)**.7+.07, bark, i)
        for q in range(5): u = (q+1)/6; b = arc(pts, 10)[int(u*(len(pts)-1)*10)]; a = R.uniform(0, T); e = (b[0]+1.5*math.cos(a), b[1]+1.3*math.sin(a)); m_ = ((b[0]+e[0])/2+.3, (b[1]+e[1])/2-.2); log([tuple(b), (*m_, slope(fn, *m_)[0]+.12), (*e, slope(fn, *e)[0]+.02)], lambda u, k=k: k*.34*(1-u)+.03, bark, i*7+q)
    # leaves, moss, ferns, mushrooms
    def leaf_(m, l=1, w=.36): return hide(mesh('leaf', [(0, 0, 0), (.3*l, w*.8, .07), (.65*l, w*.7, .09), (l, 0, 0), (.65*l, -w*.7, .09), (.3*l, -w*.8, .07), (.5*l, 0, .0)], [(0, 6, 1), (1, 6, 2), (2, 6, 3), (3, 6, 4), (4, 6, 5), (5, 6, 0)], m))
    lv = [leaf_(plain('lf'+c, c, .6)) for c in ('#3c5a14', '#6a7a1c', '#8a5a1a', '#a8701c', '#284a14', '#7a3a14')]; away = lambda x, y: (np.hypot((x-3.6)/2.5, (y+.5)/1.8) > 1).astype(float); spill(lv, 6500, fn, (.16, .36), .35, .05, away, 3)
    blade = hide(mesh('bl', [(-.05, 0, 0), (.05, 0, 0), (.1, .1, .8), (.03, .03, .5)], [(0, 1, 2), (0, 2, 3)], plain('gr', '#5a8a24', .6))); spill(blade, 5200, fn, (.3, .75), .5, 0, lambda x, y: away(x, y)*np.clip(fbm(x*.5+2, y*.5+2, 5, 3)*3-1.1, 0, 1), 5)
    cap = plain('cap', '#1a8a90', .3, 0, .3, '#30ffe0'); cap2 = plain('cap2', '#b03020', .35); stem = plain('stem', '#d8d0b0', .6)
    for i in range(44):
        x, y = R.uniform(-8.2, 8.2), R.uniform(-5.6, 5.6)
        if math.hypot((x-3.6)/2.6, (y+.5)/1.9) < 1 or math.hypot(x+3.4, y-.3) < 2.6: continue
        z = slope(fn, x, y)[0]; k = R.uniform(.14, .34); h_ = k*R.uniform(1.2, 2); curve([(x, y, z-.05), (x+.04, y, z+h_)], k*.2, stem, 2); turn([(0, .55), (.5, .48), (.9, .2), (1, -.02), (.9, -.05), (0, .05)], cap if i % 3 else cap2, (x+.04, y, z+h_), 18, sc=(k, k, k))
    for i in range(16): x, y = R.uniform(-8.4, 8.4), R.choice((-1, 1))*R.uniform(3.6, 5.6); z = slope(fn, x, y)[0]; [curve([(x+.0, y, z), (x+.5*math.cos(a), y+.5*math.sin(a), z+.55), (x+1.0*math.cos(a), y+1.0*math.sin(a), z+.3)], .05, moss, 1, lambda t: 1-.8*t) for a in [q*T/7+i for q in range(7)]]
    for i in range(26): x, y = R.uniform(-8.6, 8.6), R.uniform(-5.8, 5.8); stone_(moss if i % 2 else st, 50+i, (x, y, slope(fn, x, y)[0]), R.uniform(.2, .5), .7) if math.hypot(x+3.4, y-.3) > 2.4 and math.hypot((x-3.6)/2.6, (y+.5)/1.9) > 1 else 0
    area((-5, 7, 9), (0, 0, -3), '#e8ffb0', 1500, 4); area((8, -6, 7), (0, 0, -3), '#3a8aff', 480, 7); L_ = point((3.6, -.5, -1.6), '#30ffd8', 120, .5); L_.visible_camera = L_.visible_glossy = False; world('#1c2a18', .6); return 'AgX - Medium High Contrast'
def boneyard():
    """Consecrated ground that didn't hold."""
    earth = stoneb('earth', '#0c0d0b', '#332e24', 1.8); st = stoneb('st', '#2a2d30', '#868a86', 1.3); bone = stoneb('bone', '#8f8468', '#e6dcbc', 2.2); wd = wood('wd', '#140d08', '#352417', '#5c432c', .7, (1, 6, 6)); iron = soft(metal('ir', '#6a6a70', '#26262c', .5, 3), .35); grass = plain('dg', '#4a5a2a', .8); soul = plain('soul', '#20ff8a', .3, 0, 2.2, '#20ff90')
    graves = ((-.6, 2.9, .1), (3.2, 3.3, -.12), (6.8, 2.6, .2), (.6, -2.8, -.08), (4.2, -2.9, .14), (7.2, -2.5, -.2), (-7.0, 3.6, .3), (-7.1, -3.6, -.25)); 
    def g0(x, y):
        z = -2.35+.7*fbm(x*.25+4, y*.25+4, 21, 4)
        for gx, gy, a in graves: u = (x-gx)*math.cos(a)+(y-gy)*math.sin(a); v = -(x-gx)*math.sin(a)+(y-gy)*math.cos(a); q = np.maximum(np.abs(u)/.8, np.abs(v)/1.45); z = np.where(q < 1, -3.3+.1*fbm(x, y, 2, 2), z+.45*np.exp(-((q-1.25)/.22)**2))
        return z-.6*np.exp(-((x+3.3)**2/5+(y)**2/6))
    fn = Ground(g0, .04); grid('ground', W+2, D+2, 340, 236, fn, earth)
    def slab(x, y, z, a, tip, k=1, kind=0):
        have = set(bpy.data.objects); w = .62; pts = [(-w, 0), (w, 0), (w, 1.3)]+([(w*math.cos(t), 1.3+.55*math.sin(t)) for t in [q*math.pi/10 for q in range(1, 10)]] if kind != 1 else [(.3, 1.55), (.3, 1.9), (-.3, 1.9), (-.3, 1.55)])+[(-w, 1.3)]; n = len(pts); v = [(p[0], h, p[1]) for h in (-.14, .14) for p in pts]; bevel(mesh('sl', v, [tuple(range(n)), tuple(range(2*n-1, n-1, -1))]+[(i, n+i, n+(i+1) % n, (i+1) % n) for i in range(n)], st), .04, 2)
        if kind == 2: curve([(0, -.16, .6), (0, -.16, 1.5)], .05, iron, 1); curve([(-.27, -.16, 1.2), (.27, -.16, 1.2)], .05, iron, 1)
        else: sph(st, (0, -.14, 1.25), (.2, .1, .22), 14); [sph(earth, (q*.08, -.22, 1.28), (.05, .05, .06), 8) for q in (1, -1)]; [box(earth, (0, -.145, .8-.18*q), (.7-.1*q, .03, .05), b=0) for q in range(3)]
        M = Matrix.Translation((x, y, z))@Matrix.Rotation(a, 4, 'Z')@Matrix.Rotation(tip, 4, 'X')@Matrix.Scale(k, 4); [setattr(o, 'matrix_basis', M@o.matrix_basis) for o in bpy.data.objects if o not in have]
    for i, (x, y, a) in enumerate(graves): slab(x-1.75*math.sin(-a)*(1 if y > 0 else 1), y+1.8*math.cos(a), -1.95, a, -.95+.25*math.sin(i*2.3), .95, i % 3)
    for i, (x, y, a) in enumerate(graves): # what's in them: a coffin, open
        if i % 2: box(wd, (x, y, -3.05), (1.05, 2.3, .3), (0, 0, a), .03); box(wd, (x+.9, y-.3, -2.1), (1.0, 2.2, .09), (.25, .5, a+.6), .03)
        else: [curve([(x+.34*math.cos(a)*q, y+.5-k*.19, -3.02), (x+.2*q, y+.52-k*.19, -2.8), (x, y+.53-k*.19, -2.84)], .035, bone, 1) for k in range(7) for q in (1, -1)]; curve([(x, y+.7, -2.95), (x, y-1.1, -2.95)], .06, bone, 2); sph(bone, (x, y+1.0, -2.85), (.25, .28, .24), 16); [sph(earth, (x+q*.1, y+.98, -2.66), .07, 8) for q in (1, -1)]
    for i in range(70):
        x, y = R.uniform(-8.5, 8.5), R.uniform(-5.8, 5.8); z = slope(fn, x, y)[0]; a = R.uniform(0, T); l = R.uniform(.4, .8)
        if math.hypot(x+3.3, y) < 2.3: continue
        if i % 4 == 0: sph(bone, (x, y, z+.14), (.25, .2, .2), 16); [sph(earth, (x+.16*math.cos(a+q*.45), y+.16*math.sin(a+q*.45), z+.24), .065, 8) for q in (1, -1)]; sph(earth, (x+.24*math.cos(a), y+.24*math.sin(a), z+.13), .04, 8)
        else: curve([(x, y, z+.06), (x+l*math.cos(a), y+l*math.sin(a), z+.09)], .05, bone, 2); [sph(bone, (x+q*l*math.cos(a)+.05*w*math.sin(a), y+q*l*math.sin(a)-.05*w*math.cos(a), z+.06+.03*q), .075, 8) for q in (0, 1) for w in (1, -1)]
    blade = hide(mesh('bl', [(-.05, 0, 0), (.05, 0, 0), (.14, .12, .75), (.03, .03, .5)], [(0, 1, 2), (0, 2, 3)], grass)); spill(blade, 6500, fn, (.25, .7), .55, 0, lambda x, y: np.clip(fbm(x*.6+2, y*.6+2, 8, 3)*3-1.0, 0, 1)*(g0(x, y) > -2.9), 5); spill([hide(stone_(st, 90+i, (0, 0, 0), 1, .7)) for i in range(4)], 900, fn, (.04, .15), .5, .02, seed=9)
    for i, p in enumerate(([(-9.5, 2.0), (-7.4, 1.4), (-6.0, 2.0)], [(9.5, .4), (7.6, .1), (5.9, .6), (4.4, .1)], [(-4.2, 6.9), (-3.9, 5.2), (-4.6, 4.0)], [(2.0, -6.9), (2.3, -5.4), (1.5, -4.6)])): log([(x, y, slope(fn, x, y)[0]+.2) for x, y in p], lambda u: .34*(1-u)+.04, wd, i, .16)
    for x, y in ((1.5, 1.0), (2.1, -.5), (5.8, .9), (-.4, -4.8), (-6.2, .2), (5.4, 4.9), (-2.6, 4.9), (7.9, -4.9)):
        z = slope(fn, x, y)[0]; box(iron, (x, y, z+.1), (.46, .46, .1), b=.03); [box(iron, (x+.18*a, y+.18*b_, z+.38), (.05, .05, .5), b=0) for a in (1, -1) for b_ in (1, -1)]; sph(soul, (x, y, z+.34), .13, 12); fit(smooth(prim('cone', iron, radius1=.34, radius2=.03, depth=.26, vertices=4), 30), (x, y, z+.74), (1, 1, 1), (0, 0, .78)); point((x+.5, y-.3, z+.6), '#30ff98', 16, .12)
    area((-6, 7, 9), (0, 0, -2), '#b4c8ff', 2600, 3); area((7, -6, 6), (0, 0, -2), '#1aff9a', 340, 7); world('#22302e', .9); return 'AgX - Medium High Contrast'
def stars():
    """Nothing but distance: clouds of light, painted, with a little depth."""
    px, py = 1760, 1220; x, y = np.meshgrid(np.linspace(-W/2, W/2, px), np.linspace(D/2, -D/2, py)); f = lambda k, s_, o=6: fbm(x*k+40, y*k+40, s_, o); w1, w2 = f(.18, 1, 4), f(.18, 2, 4)
    n = fbm(x*.34+w1*3.2+20, y*.34+w2*3.2+20, 3, 7); m = fbm(x*.55+w2*4+9, y*.55+w1*4+30, 4, 7); r = np.hypot(x+3.4, y-.2); arm = .5+.5*np.sin(np.arctan2(y-.2, x+3.4)*2-np.log(r+.6)*4.2+n*3); glow = np.exp(-r*r/5.5)
    s_ = lambda a, b, v: np.clip((v-a)/(b-a), 0, 1)**1.6; c = np.zeros((py, px, 3)); dust = s_(.42, .72, n); col = lambda h: np.array(rgb(h)[:3])
    c += (s_(.38, .78, n)*(.35+.65*arm))[..., None]*col('#5a2ad8')*1.5; c += (s_(.5, .82, m)*(.3+.7*arm))[..., None]*col('#e0408a')*1.3; c += (s_(.46, .8, 1-n)*s_(.4, .7, m))[..., None]*col('#1a9ac8')*1.5; c += (glow*(.5+.8*arm))[..., None]*col('#ffcf8a')*1.9; c *= (1-.75*s_(.55, .75, fbm(x*.7+60, y*.7+60, 9, 6))[..., None]); c += col('#05030f')*.9
    q = np.random.RandomState(4); from scipy.ndimage import gaussian_filter
    for cnt, sig, k in ((5200, .55, 1.6), (700, 1.0, 7), (90, 2.0, 46)):
        l = np.zeros((py, px, 3)); i, j = q.randint(0, py, cnt), q.randint(0, px, cnt); t_ = q.rand(cnt); l[i, j] = (np.stack([.75+.5*t_, .85+.1*t_, 1.3-.6*t_], 1)*q.uniform(.25, 1, cnt)[:, None]**2); c += np.stack([gaussian_filter(l[..., k_], sig) for k_ in range(3)], -1)*k*(sig*sig*6)
    c = 1-np.exp(-c*1.5); im = (np.where(c < .0031308, c*12.92, 1.055*np.maximum(c, 0)**(1/2.4)-.055)*255).clip(0, 255).astype(np.uint8); from PIL import Image; Image.fromarray(im).resize((round(W*PPU), round(D*PPU)), Image.LANCZOS).save(f'{OUT}/{ID}.png')
    gx, gy = np.meshgrid(np.linspace(-W/2, W/2, NX), np.linspace(D/2, -D/2, NY)); H = -3.4+1.0*fbm(gx*.34+20, gy*.34+20, 3, 2); np.clip(np.round(-H*1000), 0, 65535).astype('<u2').tofile(f'{OUT}/{ID}.bin'); print('painted'); sys.exit(0)

if __name__ == '__main__' or True:
    import time; t0 = time.time(); tone = globals()[ID](); print('made', round(time.time()-t0, 1)); s.cycles.max_bounces = 4; s.cycles.use_denoising = True; s.cycles.denoiser = 'OPENIMAGEDENOISE'; s.cycles.samples = SPP; s.view_settings.view_transform = 'AgX'; s.view_settings.look = tone or 'None'
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = W; co = bpy.data.objects.new('c', cam); co.location = (0, 0, 30); cam.clip_end = 100; bpy.context.collection.objects.link(co); s.camera = co
    s.render.resolution_x = round(W*PPU); s.render.resolution_y = round(D*PPU); s.render.image_settings.file_format = 'PNG'; s.render.filepath = f'{OUT}/{ID}.png'; bpy.ops.render.render(write_still=True); print('shot', round(time.time()-t0, 1))
    dg = bpy.context.evaluated_depsgraph_get(); H = np.zeros((NY, NX), np.float32)
    for j in range(NY):
        for i in range(NX): ok, p, *_ = s.ray_cast(dg, Vector(((i/(NX-1)-.5)*W, (.5-j/(NY-1))*D, 20)), Vector((0, 0, -1))); H[j, i] = p.z if ok else -3
    from scipy.ndimage import gaussian_filter; H = gaussian_filter(H, .75); q = np.clip(np.round(-H*1000), 0, 65535).astype('<u2'); open(f'{OUT}/{ID}.bin', 'wb').write(q.tobytes()); print('height', H.min(), H.max())
    if os.environ.get('LOOK'):
        cam.type = 'PERSP'; cam.lens = 40; co.location = (0, -13, 15); co.rotation_euler = (Vector((0, 0, -1))-co.location).to_track_quat('-Z', 'Y').to_euler(); s.render.resolution_x = 1000; s.render.resolution_y = 680; s.cycles.samples = 12; s.render.filepath = f'{OUT}/{ID}-look.png'; bpy.ops.render.render(write_still=True)
