"""The things on every table, as real shapes with real materials, so that the game can light them itself: arenatoys.py and treasure.py have the models,
this makes them finer, gives every point its color, its shade and the light of the fires nearby, and resculpts the ones that need it (skulls, mushrooms, the flower).
Usage: python things.py OUT_DIR ID [only]"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); A1 = sys.argv[1:]; ONLY1 = A1[2].split(',') if len(A1) > 2 else None
S0 = {'__file__': os.path.join(HERE, 'creatures.py'), '__name__': 'kit'}; sys.argv = ['creatures.py', A1[0], 'none']; src = open(S0['__file__']).read(); exec(src[:src.rindex('\n{')] if '\n{' in src[-900:] else src, S0)
Piece, ball, spun, sweep, fbm, arc, Field, less, split = (S0[k] for k in ('Piece', 'ball', 'spun', 'sweep', 'fbm', 'arc', 'Field', 'less', 'split'))
GOLD, BRASS, STEEL, IRON, BONE, SCALE, HORN, FLESH, SKIN, STONE, BARK, LEAF, GLASS, OBSID, PEARL, CLAY = range(16)
ID1 = A1[1]; VAULT = ID1 == 'vault'; path = os.path.join(HERE, 'treasure.py' if VAULT else 'arenatoys.py'); text = open(path).read(); sys.argv = [path, A1[0]] if VAULT else [path, A1[0], ID1]
cut = text.index('gold2 = metal(') if VAULT else text.index('import json, bmesh'); stop = text.index('import json\nflames') if VAULT else text.index('info = {}; keep = []')
__file__ = path; exec(text[:cut])
# ---- what everything is made of is written down as it's made
REG = {}
def noting(fn, sort):
    def g(name, *a, **k): m = fn(name, *a, **k); REG[m.name] = (sort, a, k); return m
    return g
metal, stoneb, wood, plain = noting(metal, 'metal'), noting(stoneb, 'stone'), noting(wood, 'wood'), noting(plain, 'plain')
if not VAULT: cracked = noting(cracked, 'hot')
LAMPS = []; point_ = point
def point(loc, color, power, r=.3): LAMPS.append((np.array(loc, float), np.array(rgb(color)[:3]), power)); return point_(loc, color, power, r)
exec(text[cut:stop])
import json, struct, bmesh
from mathutils import Matrix
from mathutils.bvhtree import BVHTree
from scipy.spatial import cKDTree

# ---- finer shapes
def finer(prof, soft=.028, n=4, turn_=40):
    """A profile with its curves smoothed and its corners taken off."""
    P = [np.array(p, float) for p in prof]; N = len(P); ang = [180.]*N
    for i in range(1, N-1):
        a, b = P[i]-P[i-1], P[i+1]-P[i]; c = a@b/max(np.linalg.norm(a)*np.linalg.norm(b), 1e-9); ang[i] = math.degrees(math.acos(max(-1, min(1, c))))
    sm = [a < turn_ for a in ang]; out = []
    for i in range(N):
        p = P[i]
        if 0 < i < N-1 and not sm[i] and p[0] > .03:
            a, b = P[i-1]-p, P[i+1]-p; la, lb = np.linalg.norm(a), np.linalg.norm(b); k = min(soft, la*.3, lb*.3); u, v = p+a/la*k, p+b/lb*k; out += [u, (u+v)/2*.45+p*.55, v]
        else: out.append(p)
        if i < N-1 and (sm[i] or sm[i+1]):
            q = P[i+1]; d = q-p; t0 = (q-P[i-1])/2 if sm[i] and i > 0 else d; t1 = (P[i+2]-p)/2 if sm[i+1] and i < N-2 else d; L = np.linalg.norm(d); t0 = t0/max(np.linalg.norm(t0), 1e-9)*L; t1 = t1/max(np.linalg.norm(t1), 1e-9)*L
            for j in range(1, n): t = j/n; out.append((2*t**3-3*t*t+1)*p+(t**3-2*t*t+t)*t0+(-2*t**3+3*t*t)*q+(t**3-t*t)*t1)
    return [(max(0., float(x)), float(y)) for x, y in out]
lathe_ = lathe
def lathe(name, prof, seg, material, smooth=True, close=False): return lathe_(name, prof if close else finer(prof), int(min(72, max(14, seg*1.5))), material, smooth, close)
ring_ = ring
def ring(name, prof, seg, m, close=True, sm=40, sharp=True):
    o = smooth(lathe_(name, prof if close else finer(prof), int(min(80, seg*1.6)), m, False, close), sm)
    if close: bevel(o, .016, 2)
    return o
if not VAULT:
    def turn(prof, m, loc=(0, 0, 0), seg=28, sm=50, sc=(1, 1, 1), rot=(0, 0, 0)): return fit(smooth(lathe('t', prof, seg, m, False), 50), loc, sc, rot)
    def sph(m, loc, sc, seg=20, rot=(0, 0, 0)): seg = int(min(44, seg*1.5)); return fit(smooth(prim('uv_sphere', m, radius=1, segments=seg, ring_count=max(8, seg*5//8)), 180), loc, sc if hasattr(sc, '__len__') else (sc,)*3, rot)
    curve_ = curve
    def curve(pts, r, m, res=3, taper=None, closed=False):
        if len(pts) < 26 and not closed: pts = [Vector(p) for p in arc([tuple(p) for p in pts], max(2, 18//len(pts)))] if len(pts) > 2 else pts
        return curve_(pts, r, m, res+1, taper, closed)
    def box(m, loc, sc, rot=(0, 0, 0), b=.06): o = prim('cube', m, size=1); fit(o, loc, sc, rot); return bevel(o, b, 3) if b else o

# ---- from a model to points with a material
lin = lambda h: np.array(rgb(h)[:3]); KINDS = ['#ffc45c', '#d08a48', '#cfd6e0', '#54525a', '#d9c49a', '#9a1c12', '#34231a', '#31566c', '#c98a90', '#7d8186', '#5f4024', '#558a28', '#a8d8f0', '#0a0a10', '#ece6f2', '#b8b4ae']; AL = np.array([lin(h) for h in KINDS])
NAMES = {'moss': STONE, 'leaf': LEAF, 'lf': LEAF, 'bone': BONE, 'old': BONE, 'sh': BONE, 'mo': FLESH, 'prl': PEARL, 'mn': PEARL, 'pr': PEARL, 'pet': LEAF, 'ma': PEARL, 'mb': PEARL, 'gm': GLASS, 'jw': GLASS, 'orbm': OBSID, 'ht': GLASS, 'le': SKIN, 'bk': SKIN, 'stem': SKIN, 'gl': PEARL, 'bark': BARK, 'k': CLAY}
def kind(name):
    b = name.split('.')[0]; sort, a, k = REG.get(name, ('plain', ('#808080',), {})); x = NAMES.get(b, NAMES.get(b.rstrip('0123456789'), NAMES.get(b[:2] if b[:2] in ('jw', 'le') else '')))
    if sort == 'metal':
        c = lin(a[0]); sat = (c.max()-c.min())/max(c.max(), 1e-6); ro = a[2] if len(a) > 2 else .28; return (GOLD if ro < .29 else BRASS) if sat > .45 and c[0] > c[2] else STEEL if c.max() > .42 else BRASS if c[1] > c[0]*1.2 else IRON
    return x if x is not None else {'stone': STONE, 'hot': STONE, 'wood': BARK, 'plain': CLAY}[sort]
def paint(name, v):
    """The color, the light it gives off and whether that light comes out of its cracks, for every point."""
    sort, a, k = REG.get(name, ('plain', ('#808080',), {})); n = len(v); E = np.zeros((n, 3)); g = 0.
    if sort == 'plain':
        c = np.tile(lin(a[0]), (n, 1)); em = a[3] if len(a) > 3 else k.get('emit', 0); ec = lin((a[4] if len(a) > 4 else k.get('ec')) or a[0])
        if em: E += ec*em
        w = fbm(v[:, 0]*1.7+v[:, 2]*1.3+11, v[:, 1]*1.7+v[:, 2]*.9+5, 7, 4); return c*(.86+.28*w)[:, None], E, g
    sc = {'metal': 1.4, 'stone': (a[2] if len(a) > 2 else 1), 'wood': 1.6, 'hot': 1.4}[sort]; sc = np.array(sc if hasattr(sc, '__len__') else (sc,)*3, float)*1.1; u = v*sc; f = np.clip((fbm(u[:, 0]+u[:, 2]*.8+17, u[:, 1]+u[:, 2]*.6+31, 3, 5)-.28)/.44, 0, 1)[:, None]
    lo, hi = (lin(a[1]), lin(a[0])) if sort == 'metal' else (lin(a[0]), lin(a[2] if sort == 'wood' else a[1])); c = lo*(1-f)+hi*f
    if sort == 'metal': c = c*.55+hi*.45
    if sort == 'hot': E += lin(a[2])*a[3]; g = 1.
    return c, E, g
def dense(v, t, L):
    """Cuts long edges in half until none is longer than L, so that shade can change along big flat sides."""
    v = [tuple(x) for x in v]; t = [tuple(x) for x in t]
    for _ in range(6):
        A = np.array(v); T_ = np.array(t); e = np.linalg.norm(A[T_]-A[np.roll(T_, -1, 1)], axis=2); 
        if e.max() <= L: break
        mid = {}; out = []
        def m_(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid: mid[k] = len(v); v.append(tuple((np.array(v[a])+np.array(v[b]))/2))
            return mid[k]
        for (a, b, c), q in zip(t, e > L):
            if not q.any(): out.append((a, b, c)); continue
            while not q[0]: a, b, c = b, c, a; q = np.roll(q, -1)
            x = m_(a, b)
            if q[1] and q[2]: y, z = m_(b, c), m_(c, a); out += [(a, x, z), (x, b, y), (z, y, c), (x, y, z)]
            elif q[1]: y = m_(b, c); out += [(x, b, y), (x, y, c), (a, x, c)]
            elif q[2]: z = m_(c, a); out += [(a, x, z), (x, b, c), (x, c, z)]
            else: out += [(a, x, c), (x, b, c)]
        t = out
    return np.array(v), np.array(t)
def outward(v, t):
    """Turns every connected sheet so that the side with the open air in front of it is its outside."""
    o = mesh('o', v.tolist(), t.tolist()); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); t = np.array([p.vertices for p in o.data.polygons]); bpy.data.objects.remove(o)
    lead = np.arange(len(v))
    while True: # which sheet every point belongs to
        m = lead[t].min(1); new = lead.copy(); [np.minimum.at(new, t[:, i], m) for i in range(3)]; new = new[new]
        if (new == lead).all(): break
        lead = new
    tree = BVHTree.FromPolygons(v.tolist(), t.tolist()); g = np.random.RandomState(1); own = lead[t[:, 0]]
    for k in set(own.tolist()):
        f = np.flatnonzero(own == k); pick = f[g.choice(len(f), min(24, len(f)), replace=False)]; free = [0, 0]
        for i in pick:
            a, b, c = v[t[i]]; n = np.cross(b-a, c-a); l = np.linalg.norm(n)
            if l < 1e-12: continue
            n /= l; m = (a+b+c)/3
            for j in range(10):
                d = g.normal(size=3); d /= np.linalg.norm(d); d = d if d@n > 0 else -d
                for s_, q in ((1, 0), (-1, 1)):
                    h = tree.ray_cast(Vector(m+n*s_*2e-3), Vector(d*s_), 6.)
                    if h[0] is None: free[q] += 1+.25*(n[2]*s_ > 0) # what lies flat looks up
        if free[1] > free[0]: t[f] = t[f][:, ::-1]
    return t
def pieces(o):
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); M = np.array(o.matrix_world); V_ = np.array([x.co for x in me.vertices]).reshape(-1, 3); T_ = np.array([x.vertices for x in me.loop_triangles]).reshape(-1, 3); mi = np.array([x.material_index for x in me.loop_triangles])
    col = next((c for c in me.color_attributes if c.name == 'c'), None); col = np.array([x.color[:3] for x in col.data]) if col and len(col.data) == len(V_) else None; names = [m.name if m else '' for m in me.materials]; e.to_mesh_clear(); V_ = V_@M[:3, :3].T+M[:3, 3]; out = []
    if not len(T_): return out
    for k in set(mi.tolist()):
        t = T_[mi == k]; use, inv = np.unique(t, return_inverse=True); v = V_[use]; t = inv.reshape(-1, 3); c0 = col[use] if col is not None else None
        # the same spot only once
        key = np.round(v*2e4).astype(np.int64); _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True); v = v[first]; t = back.reshape(-1)[t]; c0 = c0[first] if c0 is not None else None; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        if not len(t): continue
        t = outward(v, t)
        if c0 is None and not (VAULT and o.name.startswith('co')): v, t = dense(v, t, .3)
        name = names[k] if k < len(names) else ''; c, E, g = paint(name, v); kd = kind(name)
        if c0 is not None: c, kd = c0, SCALE
        out.append(made(v, t, kd, c, E, g)); out[-1].keep = VAULT and o.name.startswith('co') # coins are simple already
    return out
def made(v, t, kd, c, E=0, g=0., sharp=48, n=None):
    """A Piece whose color is the color you'd see, not one on top of its material."""
    v = np.asarray(v, float); t = np.asarray(t, int); m = len(v); v, t, n_, src = split(v, t, sharp) if n is None else (v, t, n, np.arange(m)); each = lambda x: np.asarray(x, float)[src] if np.ndim(x) == 2 and len(x) == m else np.broadcast_to(np.asarray(x, float), (len(v), 3)).copy()
    p = Piece(v, t, kd, each(c), 0, n_); p.E = each(E); p.E0 = p.E.copy(); p.g = g; return p
MORE = [] # what isn't a Blender object: (part, piece)
def light(parts, rays=36, far=1.5):
    """How much of the sky every point sees, and what the fires nearby throw on it."""
    V_, T_, n = [], [], 0
    for l in parts.values():
        for p in l: V_ += p.v.tolist(); T_ += (p.t+n).tolist(); n += len(p.v)
    k = len(V_); V_ += [(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)]; T_ += [(k, k+1, k+2), (k, k+2, k+3)]; tree = BVHTree.FromPolygons(V_, T_); g = (1+5**.5)/2; d = [Vector((math.cos(T*i/g)*math.sqrt(1-z*z), math.sin(T*i/g)*math.sqrt(1-z*z), z)) for i in range(rays) for z in (1-(2*i+1)/rays,)]
    for l in parts.values():
        for p in l:
            a = np.zeros(len(p.v)); E = np.zeros((len(p.v), 3))
            for i, (v, nn) in enumerate(zip(p.v, p.n)):
                N_ = Vector(nn); o = Vector(v)+N_*.015; s = w = 0
                for q in d:
                    c = q.dot(N_)
                    if c <= .05: continue
                    c *= 1.25 if q.z > 0 else .75; w += c; h = tree.ray_cast(o, q, far); s += c*(1 if h[0] is None else min(1, h[3]/far)**.8)
                a[i] = s/max(w, 1e-6)
                for L, lc, pw in LAMPS:
                    r = Vector(L)-o; dd = r.length; c = max(0., (r.dot(N_)/dd)*.8+.2); 
                    if c > 0 and tree.ray_cast(o, r/dd, max(0, dd-.12))[0] is None: E[i] += lc*(pw*c/(39.5*max(dd*dd, .12)))
            p.a = a; E = p.tint*E*1.1; p.E = p.E+.42*(1-np.exp(-E/.42)) # however close the flame, its light doesn't burn out the picture
def trim(p):
    """Nobody can see the inside of a heap."""
    keep = (p.a[p.t] > .045).any(1); t = p.t[keep]; use, inv = np.unique(t, return_inverse=True); p.t = inv.reshape(-1, 3); p.v, p.n, p.tint, p.a, p.E = p.v[use], p.n[use], p.tint[use], p.a[use], p.E[use]; p.E0 = p.E0[use]; return p
def thinner(p, k, few):
    k = max(k, min(1, (380 if few and p.cell in (GOLD, BRASS, STEEL, IRON) else 50)/max(len(p.t), 1))) # rings and bars stay round, a heap of coins needn't
    if k >= .98 or len(p.t) < 60 or getattr(p, 'keep', 0): return p
    o = mesh('t', p.v.tolist(), p.t.tolist()); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(o.data); bm.free(); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = k; v, t = S0['blend'](o); bpy.data.objects.remove(o)
    i = cKDTree(p.v).query(v)[1]; c, E, g = p.tint[i], p.E0[i], p.g; return made(v, t, p.cell, c, E, g)
def pack(out, toys):
    """x right, y up, z toward the player. Every part has its own points and turns around its own hinge."""
    sw = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); pos, nor, col, emi, idx = [], [], [], [], []; n = i = 0; head = {}
    for name, (parts, hinge, flames) in toys.items():
        H = head[name] = {'flames': [[round(float(x), 3) for x in (f[0], f[2], -f[1], f[3])] for f in flames], 'hinge': {k: [round(float(h[0]), 3), round(float(h[2]), 3), round(float(-h[1]), 3)] for k, h in hinge.items()}, 'parts': {}}
        for k, l in parts.items():
            l = [p for p in l if len(p.t)]; 
            if not l: continue
            n0, i0, b = n, i, 0; pv = np.array(hinge.get(k, (0, 0, 0)), float)
            for p in l:
                q = len(p.v); pos.append(sw(p.v-pv)); nor.append(sw(p.n)); col.append(np.concatenate([np.sqrt(np.clip(p.tint, 0, 1)), p.a[:, None]], 1)); emi.append(np.concatenate([np.sqrt(np.clip(p.E/4, 0, 1)), np.full((q, 1), (p.cell+(64 if p.g else 0))/255)], 1)); idx.append(p.t+b); b += q
            n += b; i += sum(len(p.t) for p in l)*3; assert b < 65536, (name, k, b); H['parts'][k] = [n0, b, i0, i-i0]
        print(name, {k: (x[1], x[3]//3) for k, x in H['parts'].items()}, 'triangles', sum(x[3] for x in H['parts'].values())//3, flush=True)
    pos = np.concatenate(pos).astype('<f4'); nor = np.concatenate([np.concatenate(nor), np.zeros((n, 1))], 1); h = json.dumps({'n': n, 'i': i, 'kinds': head}, separators=(',', ':')).encode(); h += b' '*(-len(h) % 4)
    b = struct.pack('<I', len(h))+h+pos.tobytes()+np.round(nor*127).astype('i1').tobytes()+np.round(np.clip(np.concatenate(col), 0, 1)*255).astype('u1').tobytes()+np.round(np.concatenate(emi)*255).astype('u1').tobytes()+np.concatenate(idx).ravel().astype('<u2').tobytes(); open(out, 'wb').write(b); print(out, 'points', n, 'triangles', i//3, 'KB', len(b)//1024, flush=True)
exec(open(os.path.join(HERE, 'resculpt.py')).read())

LIST = [('candles', one), ('hoard', two), ('orb', three)] if VAULT else [(n, f) for n, f, _ in SETS[ID1]]; STAR = {'egg': lambda a, p: a == 'egg', 'skulls': lambda a, p: p.cell == BONE, 'clam': lambda a, p: p.cell in (BONE, FLESH, PEARL), 'cauldron': lambda a, p: p.cell == IRON, 'anvil': lambda a, p: p.cell == STEEL} # what you look at first gets more than half
BUDGET = int(os.environ.get('BUDGET', 13000)); toys = {}
for name, fn in LIST:
    if ONLY1 and name not in ONLY1: continue
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(); FL.clear(); LAMPS.clear(); MORE.clear(); _c.clear(); R.seed(5); hinge = HINGE if not VAULT else {}; hinge.clear(); AGAIN.get(name, fn)(); bpy.context.view_layer.update(); parts = {'': []}; [parts.setdefault(k, []) for k in hinge]
    for o in list(bpy.context.scene.objects):
        if o.type in ('MESH', 'CURVE'): parts[o.get('part', '')] += pieces(o)
    for k, p in MORE: parts.setdefault(k, []).append(p)
    [light({a: l}, 12, 1.5) for a, l in parts.items()]; [[trim(p) for p in l] for l in parts.values()]; total = sum(len(p.t) for l in parts.values() for p in l); star = STAR.get(name, lambda a, p: False); main = sum(len(p.t) for a, l in parts.items() for p in l if star(a, p)); ks = min(1, .6*BUDGET/max(main, 1)); k = min(1, max(.05, (BUDGET-main*ks)/max(total-main, 1)))
    parts = {a: [thinner(p, ks if star(a, p) else k, sum(len(x) for x in parts.values()) < 60) for p in l if len(p.t)] for a, l in parts.items()}; [setattr(p, 'E', BASE(p)) for l in parts.values() for p in l]; light(parts); print(name, 'was', total, flush=True); toys[name] = (parts, dict(hinge), list(FL))
pack(os.path.join(A1[0], ID1+'-things.bin'), toys)
