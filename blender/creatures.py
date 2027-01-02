"""Everything that moves in the 3D skins: creatures, gears, bones, planets. Each part keeps its own hinge, its shade is worked out once and kept in its points, and its shine comes from finishes.py.
Usage: python creatures.py OUT_DIR ID       LOOK=1 makes a picture"""
import sys, os, json, struct
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); exec(open(os.path.join(HERE, 'common.py')).read())
from sculpt import *
from mathutils import Matrix
from mathutils.bvhtree import BVHTree
OUT, ID = sys.argv[1], sys.argv[2]; reset(); T = 2*math.pi; R = np.random.RandomState(5)
GOLD, BRASS, STEEL, IRON, BONE, SCALE, HORN, FLESH, SKIN, STONE, BARK, LEAF, GLASS, OBSID, PEARL, CLAY = range(16); EYE = 200 # an eye is painted by the game, so it can look around
class Piece:
    """One kind of surface in one part: its points, its finish, a tint for every point and how much it glows."""
    def __init__(p, v, t, cell, tint=(1, 1, 1), glow=0, n=None, sharp=None):
        v = np.asarray(v, float); t = np.asarray(t, int)
        if sharp is not None: v, t, n, src = split(v, t, sharp); tint = np.asarray(tint, float)[src] if np.ndim(tint) == 2 else tint; glow = np.asarray(glow, float)[src] if np.ndim(glow) else glow
        p.v, p.t, p.cell = v, t, cell; p.n = normals(v, t) if n is None else n; p.tint = np.broadcast_to(np.asarray(tint, float), (len(v), 3)).copy(); p.glow = np.broadcast_to(np.asarray(glow, float), (len(v),)).copy()
    def move(p, M): M = np.array(M); p.v = p.v@M[:3, :3].T+M[:3, 3]; p.n = p.n@np.linalg.inv(M[:3, :3]); p.n /= np.maximum(np.linalg.norm(p.n, axis=1, keepdims=True), 1e-9); return p if np.linalg.det(M[:3, :3]) > 0 else p.flip()
    def flip(p): p.t = p.t[:, ::-1]; return p
    def copy(p): q = Piece.__new__(Piece); q.v, q.t, q.cell, q.n, q.tint, q.glow = p.v.copy(), p.t.copy(), p.cell, p.n.copy(), p.tint.copy(), p.glow.copy(); return q
def split(v, t, angle):
    """Gives hard edges their own points, so flat sides stay flat."""
    fn = np.cross(v[t[:, 1]]-v[t[:, 0]], v[t[:, 2]]-v[t[:, 0]]); fl = np.linalg.norm(fn, axis=1, keepdims=True); fu = fn/np.maximum(fl, 1e-12); c = math.cos(math.radians(angle)); by = [[] for _ in v]
    for i, f in enumerate(t):
        for k in range(3): by[f[k]].append((i, k))
    V2, N2, S, T2 = [], [], [], t.copy()
    for a, l in enumerate(by):
        left = l[:]
        while left:
            g = [left.pop(0)]; j = 0
            while j < len(g): near = [x for x in left if fu[x[0]]@fu[g[j][0]] > c]; left = [x for x in left if x not in near]; g += near; j += 1
            n = sum(fn[i] for i, _ in g); V2.append(v[a]); N2.append(n/max(np.linalg.norm(n), 1e-12)); S.append(a)
            for i, k in g: T2[i, k] = len(V2)-1
    return np.array(V2), T2, np.array(N2), np.array(S)
def blend(o):
    """A Blender object as plain points and triangles."""
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); M = np.array(o.matrix_world); v = np.array([x.co for x in me.vertices]); t = np.array([x.vertices for x in me.loop_triangles]); e.to_mesh_clear(); return v@M[:3, :3].T+M[:3, 3], t
def thin(v, t, k):
    o = mesh('t', v.tolist(), t.tolist()); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = k; r = blend(o); bpy.data.objects.remove(o); return r
def less(p, k):
    """Fewer points, each with the tint of the nearest old one."""
    v, t = thin(p.v, p.t, k); i = cKDTree(p.v).query(v)[1]; return Piece(v, t, p.cell, p.tint[i], p.glow[i])
def sweep(pts, r, seg=10, rings=0, deep=.09, n=8, up=(0, 0, 1), cap=False):
    P = arc(pts, n); N = len(P); v, t = [], []; up = np.array(up, float); a = None
    for k, p in enumerate(P):
        d = P[min(k+1, N-1)]-P[max(k-1, 0)]; d /= np.linalg.norm(d); a = np.cross(d, up) if a is None else a-d*(a@d); a /= max(np.linalg.norm(a), 1e-9); b = np.cross(a, d); q = k/(N-1); rr = r(q)*(1+(deep*math.sin(q*rings*T) if rings else 0)); v += [p+rr*(a*math.cos(j*T/seg)+b*math.sin(j*T/seg)) for j in range(seg)]
    for k in range(N-1):
        for j in range(seg): a0, b0, c0, d0 = k*seg+j, k*seg+(j+1) % seg, (k+1)*seg+(j+1) % seg, (k+1)*seg+j; t += [(a0, c0, b0), (a0, d0, c0)]
    if cap:
        for k, o in ((0, 1), (N-1, -1)): v.append(P[k]); t += [(len(v)-1, k*seg+j, k*seg+(j+1) % seg)[::o] for j in range(seg)]
    return np.array(v), np.array(t)
def ball(c, r, seg=18, rings=12):
    r = r if hasattr(r, '__len__') else (r,)*3; v = [(0, 0, 1)]+[(math.sin(i*math.pi/rings)*math.cos(j*T/seg), math.sin(i*math.pi/rings)*math.sin(j*T/seg), math.cos(i*math.pi/rings)) for i in range(1, rings) for j in range(seg)]+[(0, 0, -1)]; t = [(0, 1+j, 1+(j+1) % seg) for j in range(seg)]+[(len(v)-1, 1+(rings-2)*seg+(j+1) % seg, 1+(rings-2)*seg+j) for j in range(seg)]
    for i in range(rings-2):
        for j in range(seg): a, b, c_, d = 1+i*seg+j, 1+i*seg+(j+1) % seg, 1+(i+1)*seg+(j+1) % seg, 1+(i+1)*seg+j; t += [(a, d, c_), (a, c_, b)]
    return np.array(v)*np.array(r)+np.array(c), np.array(t)
def spun(prof, seg=32, close=False):
    """Turned on a lathe: (radius, height) points round the upright."""
    v = [(r*math.cos(i*T/seg), r*math.sin(i*T/seg), z) for i in range(seg) for r, z in prof]; n = len(prof); t = []
    for i in range(seg):
        for k in range(n if close else n-1): a, b, c, d = i*n+k, ((i+1) % seg)*n+k, ((i+1) % seg)*n+(k+1) % n, i*n+(k+1) % n; t += [(a, b, c), (a, c, d)]
    v = np.array(v, float); t = np.array(t); keep = np.array([len({tuple(np.round(v[j], 6)) for j in f}) == 3 for f in t]); return v, t[keep]
def shade(parts, rays=40, far=1.6, power=.9, ground=None):
    """How much light finds its way into every corner, with all parts where they rest."""
    V_ = []; T_ = []; n = 0
    for l in parts.values():
        for p in l: V_ += p.v.tolist(); T_ += (p.t+n).tolist(); n += len(p.v)
    tree = BVHTree.FromPolygons(V_, T_); g = (1+5**.5)/2; d = [Vector((math.cos(T*i/g)*math.sqrt(1-z*z), math.sin(T*i/g)*math.sqrt(1-z*z), z)) for i in range(rays) for z in (1-(2*i+1)/rays,)]
    for l in parts.values():
        for p in l:
            a = np.zeros(len(p.v))
            for i, (v, nn) in enumerate(zip(p.v, p.n)):
                N_ = Vector(nn); o = Vector(v)+N_*.02; s = w = 0
                for q in d:
                    c = q.dot(N_)
                    if c <= .05: continue
                    w += c; h = tree.ray_cast(o, q, far); s += c*(1 if h[0] is None else min(1, h[3]/far)**.7)
                a[i] = s/max(w, 1e-6)
            p.tint *= (a**power)[:, None]
def save(name, parts, hinge, extra=None):
    """x right, y up, z toward the player: the way the game has it."""
    names = list(parts); pos, nor, col, kind, idx, n = [], [], [], [], [], 0
    for i, k in enumerate(names):
        for p in parts[k]: pos.append(p.v); nor.append(p.n); col.append(np.concatenate([np.sqrt(np.clip(p.tint/2, 0, 1)), np.clip(p.glow, 0, 1)[:, None]], 1)); kind.append(np.tile([p.cell, i, 0, 0], (len(p.v), 1))); idx.append(p.t+n); n += len(p.v)
    sw = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); pos = sw(np.concatenate(pos)); nor = sw(np.concatenate(nor)); m = float(np.abs(pos).max()); idx = np.concatenate(idx).ravel(); assert n < 65536, n
    pad = lambda a: np.concatenate([a, np.zeros((len(a), 1))], 1); head = json.dumps({'parts': {k: [round(float(q), 4) for q in (hinge.get(k, (0, 0, 0))[0], hinge.get(k, (0, 0, 0))[2], -hinge.get(k, (0, 0, 0))[1])] for k in names}, 'n': n, 'i': len(idx), 'm': m, **(extra or {})}, separators=(',', ':')).encode(); head += b' '*(-len(head) % 4)
    b = struct.pack('<I', len(head))+head+pad(np.round(pos/m*32767)).astype('<i2').tobytes()+pad(np.round(nor*127)).astype('i1').tobytes()+np.round(np.concatenate(col)*255).astype('u1').tobytes()+np.concatenate(kind).astype('u1').tobytes()+idx.astype('<u2').tobytes(); open(f'{OUT}/{name}-cast.bin', 'wb').write(b); print(name, 'points', n, 'triangles', len(idx)//3, 'KB', len(b)//1024)

# ---- what each world has in it. A part is a list of pieces; `hinge` says what it turns around.
def dragon():
    parts, hinge = {}, {}; f = Field((-2.3, -1.35, -1.0), (2.45, 1.35, 1.5), .05)
    f.add(f.ball((-.35, 0, .12), (.95, .78, .58)), 0); f.add(f.bone((-.1, 0, .12), (1.75, 0, -.02), .56, .32, (1, 1, .8)), .25); f.add(f.bone((.2, 0, .5), (1.6, 0, .24), .16, .12), .2); f.add(f.ball((1.82, 0, .08), (.38, .44, .28)), .18); f.add(f.bone((-.3, 0, 0), (-2.4, 0, -.12), .74, .86), .3)
    def side(q):
        f.add(f.bone((.78, .36*q, .44), (-.5, .68*q, .62), .15, .21), .12); f.add(f.ball((-.25, .66*q, -.05), (.62, .34, .4)), .2); f.add(f.bone((.3, .5*q, -.1), (1.75, .36*q, -.1), .18, .13), .12); f.add(f.ball((1.93, .2*q, .24), (.17, .13, .12)), .08)
        f.cut(f.ball((2.03, .22*q, .32), (.13, .08, .1)), .04); f.cut(f.ball((.32, .7*q, .36), (.42, .3, .25)), .08)
    both(side); f.cut(f.bone((.1, 0, -.62), (2.3, 0, -.5), .42, .3, (1, 1.2, .8)), .05)
    v, t = f.mesh(); n = normals(v, t); size = .17+.17*np.clip((-v[:, 0]+1.2)/2.4, 0, 1); back = np.zeros_like(v); back[:, 0] = -1; back -= n*(back*n).sum(1, keepdims=True); back /= np.maximum(np.linalg.norm(back, axis=1, keepdims=True), .2); v2, e, _ = scales(v, n, size, .06, back, 1); top = np.clip((v[:, 2]+.2)/.9, 0, 1)
    tint = (np.array([1.15, 1.15, 1.15])*(1-top[:, None]*.5))*(.35+.75*np.clip(e*1.7, 0, 1))[:, None]; tint[:, 1:] += (.35*(1-top)*np.clip(e, 0, 1))[:, None]*np.array([1, .3]); o = Piece(v2, t, SCALE, tint); parts['head'] = [less(o, .42)]; L = parts['head']
    horn = lambda p, r, seg=8, rings=0: L.append(Piece(*sweep(p, r, seg, rings), HORN, 1.5))
    def spikes(q):
        horn([(-.55, .5*q, .55), (-1.2, .9*q, .95), (-2.0, 1.25*q, 1.05), (-2.8, 1.1*q, .95), (-3.3, .7*q, 1.05)], lambda u: .26*(1-u)**.8+.01, 12, 11); horn([(-.6, .85*q, .1), (-1.0, 1.2*q, .18), (-1.55, 1.4*q, .14)], lambda u: .15*(1-u)+.005, 8, 5); horn([(-.15, .92*q, -.1), (-.5, 1.22*q, -.1), (-.95, 1.36*q, -.12)], lambda u: .12*(1-u)+.005, 7, 4)
        for k, x in enumerate((.6, .2, -.2)): horn([(x, (.42+.1*k)*q, .56), (x-.2, (.5+.11*k)*q, .74), (x-.5, (.55+.12*k)*q, .82)], lambda u: .085*(1-u)+.005, 7)
        for k in range(6): x = 1.75-k*.27; L.append(Piece(*sweep([(x, (.4+.015*k)*q, -.16), (x+.02, (.47+.015*k)*q, -.34), (x-.03, (.45+.015*k)*q, -.5-.1*(k % 3 == 0))], lambda u: .06*(1-u)+.004, 6), BONE, 1.3))
    both(spikes)
    for k in range(6): x = .85-k*.5; z = .46+.16*min(k, 2); horn([(x, 0, z), (x-.2, 0, z+.28+.05*min(k, 3)), (x-.55, 0, z+.36+.07*min(k, 3))], lambda u: .11*(1-u)+.005, 7)
    for q, k in ((1, 'eyeL'), (-1, 'eyeR')): c = (.34, .56*q, .33); parts[k] = [Piece(*ball(c, .23, 20, 14), EYE, 1, 1)]; hinge[k] = c
    for q, k in ((1, 'lidL'), (-1, 'lidR')): # half a shell that turns over the eye
        v, t = ball((0, 0, 0), .255, 20, 14); keep = (v[t][:, :, 2].mean(1) > -.02); parts[k] = [Piece(v+np.array((.34, .56*q, .33)), t[keep], SCALE, .55)]; hinge[k] = (.34, .56*q, .33)
    g = Field((-.6, -.8, -1.1), (2.3, .8, .1), .05); g.add(g.bone((-.3, 0, -.4), (1.7, 0, -.4), .4, .22, (1, 1.25, .7)), 0); both(lambda q: g.add(g.bone((-.35, .5*q, -.3), (1.6, .26*q, -.36), .16, .1), .1)); g.cut(g.bone((.1, 0, -.18), (2.3, 0, -.2), .32, .2, (1, 1.2, .8)), .05); v, t = g.mesh(); n = normals(v, t); v2, e, _ = scales(v, n, np.full(len(v), .2), .05, np.tile([-1., 0, 0], (len(v), 1)), 2); parts['jaw'] = [less(Piece(v2, t, SCALE, (.6+.6*e)[:, None]*np.array([1, 1.1, 1])), .35)]; hinge['jaw'] = (-.3, 0, -.25)
    for q in (1, -1):
        for k in range(6): x = 1.6-k*.26; parts['jaw'].append(Piece(*sweep([(x, (.27+.03*k)*q, -.3), (x, (.3+.03*k)*q, -.16), (x-.03, (.29+.03*k)*q, -.04)], lambda u: .05*(1-u)+.004, 6), BONE, 1.2))
    parts['tongue'] = [Piece(*sweep([(-.1, 0, -.3), (.7, 0, -.24), (1.3, 0, -.26), (1.75, 0, -.2)], lambda u: .13*(1-u*.7), 8), SKIN, (1.2, .6, .6))]; hinge['tongue'] = (-.1, 0, -.3); shade(parts); save('dragon', parts, hinge)
def jit(k, seed): return np.random.RandomState(seed).uniform(-k, k)
def bumps(v, n, size, lift, seed, rough=.5):
    """Warts and folds: every point belongs to the nearest of many, and they stand out more or less."""
    c = scatter(v, np.full(len(v), size), seed); d, i = cKDTree(v[c]).query(v); h = np.random.RandomState(seed).uniform(1-rough, 1, len(c))[i]; q = np.clip(1-d/size*1.5, 0, 1); q = q*q*(3-2*q); return v+n*(q*h*lift)[:, None], q*h
def kraken():
    """What the ships met."""
    parts, hinge = {}, {}; f = Field((-1.0, -1.7, -1.3), (1.9, 1.7, 1.4), .045)
    f.add(f.ball((.25, 0, -.05), (1.0, 1.02, .68)), 0); f.add(f.ball((1.0, 0, -.35), (.75, 1.1, .5)), .3); f.add(f.bone((-.3, 0, .1), (-1, 0, .1), .8, .7), .3)
    def side(q): f.add(f.ball((.25, .62*q, .45), (.5, .42, .42)), .16); f.cut(f.ball((.36, .82*q, .72), (.3, .24, .26)), .07); f.add(f.bone((-.25, .5*q, .78), (.72, .62*q, .8), .12, .1), .1); f.add(f.bone((.55, .9*q, .5), (1.05, .85*q, .1), .12, .1), .12)
    both(side); v, t = f.mesh(); n = normals(v, t); v, h = bumps(v, n, .17, .05, 2, .8); tint = np.array([1, 1, 1])*(.7+.55*h)[:, None]; tint[:, 0] += .5*np.clip((v[:, 2]-.3), 0, 1)*h; parts['head'] = [less(Piece(v, t, FLESH, tint*np.array([1.75, .78, .88])), .55)]
    g = Field((-3.6, -1.6, -1.2), (.45, 1.6, 1.4), .055); g.add(g.ball((-1.55, 0, .1), (1.55, 1.12, .85)), 0); g.add(g.bone((-.4, 0, .1), (-1.2, 0, .1), .8, .9), .3); g.add(g.ball((-2.7, 0, .1), (.7, .65, .55)), .3)
    for q in (1, -1): g.add(g.ball((-2.7, .85*q, .05), (.55, .55, .12)), .2)
    v, t = g.mesh(); n = normals(v, t); fold = np.sin(v[:, 1]*9+np.sin(v[:, 0]*3)*.8); b0 = v.copy(); v = v+n*(.035*fold)[:, None]; v, h = bumps(v, normals(v, t), .22, .07, 5, .9); q_ = np.clip((v[:, 0]+1.0)/.75, 0, 1); q_ = (q_*q_*(3-2*q_))[:, None]; v = v*(1-q_)+(b0+n*.05)*q_; tint = np.array([1, 1, 1])*(.6+.5*h+.18*fold)[:, None]; tint[:, 0] += .4*h; parts['mantle'] = [less(Piece(v, t, FLESH, tint*np.array([1.75, .78, .88])), .6)]; hinge['mantle'] = (-.4, 0, .1)
    for q, k in ((1, 'eyeL'), (-1, 'eyeR')): c = (.34, .74*q, .6); parts[k] = [Piece(*ball(c, .27, 22, 14), EYE, 1, 1)]; hinge[k] = c; v, t = ball((0, 0, 0), .3, 22, 14); parts['lid'+k[-1]] = [Piece(v+np.array(c), t[v[t][:, :, 2].mean(1) > -.02], FLESH, (1.4, .6, .68))]; hinge['lid'+k[-1]] = c
    # a few of those who live down there: fish, flat and quick
    def fish(): v = [(.5, 0, 0), (.2, .0, .2), (-.3, 0, .12), (.2, 0, -.16), (-.3, 0, -.1), (.15, .1, .02), (.15, -.1, .02), (-.35, 0, 0), (-.65, 0, .2), (-.65, 0, -.2)]; t = [(0, 1, 5), (1, 2, 5), (2, 7, 5), (0, 5, 3), (3, 5, 4), (4, 5, 7), (0, 6, 1), (1, 6, 2), (2, 6, 7), (0, 3, 6), (3, 4, 6), (4, 7, 6), (7, 8, 9), (7, 9, 8)]; return np.array(v, float), np.array(t)
    for i in range(7): v, t = fish(); parts[f'fish{i}'] = [Piece(v*(.5+.14*(i % 3)), t, STEEL if i % 2 else GOLD, 1.2, 0, sharp=50)]
    shade(parts); save('kraken', parts, hinge)
def boneyard():
    """A skull that won't stay buried, and two hands that help it."""
    parts, hinge = {}, {}; f = Field((-1.5, -1.5, -1.6), (1.5, 2.0, 1.3), .05)
    f.add(f.ball((0, .55, -.35), (1.12, 1.2, 1.12)), 0); f.add(f.bone((0, .1, .4), (0, -.75, .45), .6, .5), .2); f.add(f.bone((-.62, .32, .66), (.62, .32, .66), .19), .12); f.add(f.ball((0, -.8, .45), (.54, .36, .42)), .12)
    def side(q): f.add(f.bone((.52*q, -.27, .62), (1.02*q, -.02, .12), .19, .13), .1); f.add(f.bone((1.02*q, -.02, .12), (1.05*q, .1, -.35), .13, .13), .1)
    both(side); both(lambda q: f.cut(f.ball((.42*q, .0, .86), (.35, .31, .5)), .07)); both(lambda q: f.cut(f.ball((1.28*q, .35, .35), (.36, .5, .5)), .1)); both(lambda q: f.cut(f.bone((.05*q, -.3, 1.0), (.1*q, -.5, 1.0), .07, .1, (1, 1, 2)), .03)); both(lambda q: f.cut(f.ball((.62*q, -.72, .8), (.18, .28, .3)), .1))
    v, t = f.mesh(); n = normals(v, t); w = fbm(v[:, 0]*2.2+9+v[:, 2], v[:, 1]*2.2+9, 3, 5); cr = fbm(v[:, 0]*1.3+30, v[:, 1]*1.3+v[:, 2]*.8+30, 8, 4, True); crack = np.clip((cr-.80)/.05, 0, 1); v = v-n*(crack*.05)[:, None]+n*((w-.5)*.05)[:, None]; tint = np.array([1.0, .97, .86])*(.62+.75*w)[:, None]*(1-.75*crack)[:, None]; moss = np.clip((fbm(v[:, 0]*1.7+60, v[:, 1]*1.7+60, 11, 4)-.55)*5, 0, 1)*np.clip(.3+n[:, 1], 0, 1); tint = tint*(1-moss[:, None]*.6)+moss[:, None]*.6*np.array([.25, .5, .2]); parts['skull'] = [less(Piece(v, t, BONE, tint), .5)]
    tooth = lambda a, y, up, k: (np.array((.5*math.sin(a), y, .52+.36*math.cos(a)))); S_ = parts['skull']
    for i in range(10): a = -1.15+2.3*i/9; c = tooth(a, -1.08, 1, 1); S_.append(Piece(*ball(c, (.066, .15, .075), 8, 7), BONE, (1.05, .98, .8)))
    g = Field((-1.4, -1.9, -.9), (1.4, .2, 1.2), .05); pts = [(.96, -.1, -.2), (.86, -.72, -.12), (.66, -1.22, .2), (.34, -1.47, .62), (0, -1.53, .74), (-.34, -1.47, .62), (-.66, -1.22, .2), (-.86, -.72, -.12), (-.96, -.1, -.2)]; g.path(arc(pts, 4), lambda u: .15+.09*math.sin(u*math.pi), .05); g.add(g.ball((0, -1.55, .74), (.34, .2, .2)), .1); v, t = g.mesh(); n = normals(v, t); w = fbm(v[:, 0]*2.4+5+v[:, 2], v[:, 1]*2.4+5, 4, 5); parts['jaw'] = [less(Piece(v+n*((w-.5)*.05)[:, None], t, BONE, np.array([.95, .9, .78])*(.6+.75*w)[:, None]), .5)]; hinge['jaw'] = (0, -.1, -.2)
    for i in range(9): a = -1.05+2.1*i/8; c = np.array((.5*math.sin(a), -1.17, .5+.4*math.cos(a))); parts['jaw'].append(Piece(*ball(c, (.062, .15, .075), 8, 7), BONE, (1.0, .92, .74)))
    # hands: a wrist, a palm and five fingers with two joints each
    def stick(a, b, r, k=1): a, b = np.array(a, float), np.array(b, float); d = b-a; l = np.linalg.norm(d); return [Piece(*sweep([a, a+d*.25, a+d*.75, b], lambda u: r*(1.25-.75*math.sin(u*math.pi)), 8, n=3), BONE, k), Piece(*ball(a, r*1.35, 8, 6), BONE, k), Piece(*ball(b, r*1.3, 8, 6), BONE, k)]
    for h in ('L', 'R'):
        s_ = 1 if h == 'L' else -1; P = parts['palm'+h] = []; P += stick((-.9, .09*s_, 0), (0, .07*s_, 0), .085)+stick((-.9, -.09*s_, -.02), (0, -.08*s_, 0), .07)
        for i in range(6): P.append(Piece(*ball((.08+.07*(i % 2), (-.18+.07*i)*s_, .02), .075, 8, 6), BONE, .9))
        for i in range(4):
            y = (-.24+.16*i)*s_; x1 = .78-.05*abs(i-1.6); P += stick((.16, y*.6, .03), (x1, y*1.25, .06), .052); l = (.42, .5, .48, .36)[i]; a = (x1, y*1.25, .06); b = (x1+l, y*1.45, .06); e_ = (x1+l*1.75, y*1.5, .05); parts[f'f{h}{i}a'] = stick(a, b, .045); hinge[f'f{h}{i}a'] = a; parts[f'f{h}{i}b'] = stick(b, e_, .036)+[Piece(*sweep([e_, (e_[0]+.14, e_[1], .03)], lambda u: .035*(1-u)+.004, 6, n=3), BONE, .8)]; hinge[f'f{h}{i}b'] = b
    shade(parts, 30); save('boneyard', parts, hinge)
def grove():
    """The face in the oldest trunk."""
    parts, hinge = {}, {}; f = Field((-2.1, -2.0, -1.4), (2.1, 2.5, 1.5), .06); f.add(f.ball((0, .2, -.55), (1.62, 2.0, 1.05)), 0); f.add(f.bone((0, .5, .42), (0, -.3, .72), .17, .3), .16); f.add(f.ball((0, 1.35, .2), (1.0, .7, .55)), .3)
    def side(q): f.add(f.bone((.2*q, .58, .58), (1.22*q, .86, .3), .27, .17), .14); f.add(f.ball((.78*q, -.25, .38), (.44, .36, .34)), .18); f.add(f.ball((.2*q, -.36, .66), (.17, .15, .15)), .08); f.add(f.bone((.15*q, -.58, .58), (1.0*q, -.78, .3), .16, .07), .1)
    both(side); both(lambda q: f.cut(f.ball((.62*q, .26, .62), (.38, .2, .34)), .07)); f.cut(f.bone((-.5, -.92, .62), (.5, -.92, .62), .16), .06); f.cut(f.ball((0, -1.6, .3), (.9, .55, .6)), .1)
    v, t = f.mesh(); n = normals(v, t); rd = fbm(v[:, 0]*3.1+20+.6*np.sin(v[:, 1]*1.7), v[:, 1]*.75+20, 6, 5, True); hh = np.clip((rd-.45)/.4, 0, 1); calm = np.clip(1.25-np.hypot(v[:, 0]*.6, v[:, 1]+.1)*.5, .35, 1); v = v+n*((hh-.5)*.17*(1.3-.6*calm))[:, None]; moss = np.clip((fbm(v[:, 0]*1.4+60, v[:, 1]*1.4+60, 11, 4)-.5)*4, 0, 1)*np.clip(n[:, 2]*.6+n[:, 1]*.8, 0, 1); tint = np.array([1.5, 1.35, 1.2])*(.35+.85*hh)[:, None]; tint = tint*(1-moss[:, None]*.85)+moss[:, None]*.85*np.array([.75, 1.5, .4]); parts['face'] = [less(Piece(v, t, BARK, tint), .5)]
    g = Field((-1.1, -2.2, -.8), (1.1, -.7, 1.0), .06); g.add(g.ball((0, -1.42, .22), (.72, .46, .42)), 0); g.add(g.bone((-.5, -1.08, .46), (.5, -1.08, .46), .13), .1); v, t = g.mesh(); n = normals(v, t); rd = np.clip((fbm(v[:, 0]*3.1+20, v[:, 1]*.9+20, 6, 5, True)-.45)/.4, 0, 1); parts['jaw'] = [less(Piece(v+n*((rd-.5)*.13)[:, None], t, BARK, np.array([1.45, 1.3, 1.15])*(.35+.85*rd)[:, None]), .6)]; hinge['jaw'] = (0, -.7, -.1)
    for i in range(9): x = -.62+.155*i; k = 1-abs(i-4)*.13; parts['jaw'].append(Piece(*sweep([(x, -1.5, .3), (x*1.2+jit(.08, i), -1.95, .2), (x*1.3+jit(.2, i+9), -2.2-.55*k, .05), (x*1.2+jit(.3, i+19), -2.4-.9*k, -.15)], lambda u: .1*(1-u)+.012, 7, 5, .12), BARK, (1.3, 1.25, 1.0)))
    for q, k in ((1, 'eyeL'), (-1, 'eyeR')): c = (.6*q, .24, .5); parts[k] = [Piece(*ball(c, .25, 20, 14), EYE, 1, 1)]; hinge[k] = c; v, t = ball((0, 0, 0), .285, 20, 14); parts['lid'+k[-1]] = [Piece(v+np.array(c), t[v[t][:, :, 1].mean(1) > -.02], BARK, 1.1)]; hinge['lid'+k[-1]] = c
    def leaf(c, d, l, tint):
        d = np.array(d, float); d /= np.linalg.norm(d); a = np.cross(d, (0, 0, 1)); a /= max(np.linalg.norm(a), .01); b = np.cross(a, d); p = [np.array(c)+d*l*x+a*l*y+b*l*z for x, y, z in ((0, 0, 0), (.3, .24, .05), (.68, .2, .06), (1, 0, 0), (.68, -.2, .06), (.3, -.24, .05), (.5, 0, 0))]; return Piece(p, [(0, 1, 6), (1, 2, 6), (2, 3, 6), (3, 4, 6), (4, 5, 6), (5, 0, 6)], LEAF, tint)
    for q, k in ((1, 'crownL'), (-1, 'crownR')): # antlers, or branches: nobody has asked
        P = parts[k] = []; root = np.array((.75*q, 1.25, .25)); hinge[k] = tuple(root); main = [(0, 0, 0), (.55*q, .55, .35), (1.3*q, .75, .45), (2.0*q, 1.25, .35), (2.5*q, 1.2, .3)]; P.append(Piece(*sweep([root+np.array(p) for p in main], lambda u: .2*(1-u)**.8+.02, 9, 9, .12), BARK, (1.4, 1.25, 1.05)))
        tw = [((.55*q, .55, .35), (.45*q, 1.2, .5), (.8*q, 1.75, .4)), ((1.3*q, .75, .45), (1.35*q, 1.35, .6), (1.75*q, 1.8, .5)), ((1.3*q, .75, .45), (1.75*q, .35, .5), (2.35*q, .35, .35)), ((2.0*q, 1.25, .35), (2.3*q, 1.75, .4), (2.3*q, 2.1, .3))]; [P.append(Piece(*sweep([root+np.array(p) for p in w], lambda u: .09*(1-u)+.012, 7, 5, .1), BARK, (1.35, 1.2, 1.0))) for w in tw]; rs = np.random.RandomState(3+q)
        for w in tw+[main]:
            line = arc([root+np.array(p) for p in w], 8)
            for c in line[5::2]: [P.append(leaf(c, (rs.uniform(-1, 1), rs.uniform(-.4, 1), rs.uniform(-.1, .6)), rs.uniform(.26, .46), np.array([1.0, 1.05, .7])*rs.uniform(.7, 1.5))) for _ in range(2)]
    P = parts['bloom'] = []; hinge['bloom'] = (0, .8, .2); rs = np.random.RandomState(8) # blossoms, closed until something good happens
    for i in range(15):
        a = math.pi*(.02+.96*i/14); c = np.array((1.55*math.cos(a), .85+1.05*math.sin(a), .42+.25*math.sin(a*3)*.5)); k = rs.uniform(.16, .26); P.append(Piece(*ball(c+(0, 0, .04), k*.3, 8, 6), GOLD, 1.3, .5))
        for j in range(6): b = j*T/6+i; d = np.array((math.cos(b), math.sin(b), .35)); q_ = leaf(c, d, k*1.5, (1.5, 1.1, 1.4)); q_.cell = PEARL if i % 2 else SKIN; q_.glow[:] = .22; P.append(q_)
    shade(parts, 30); save('grove', parts, hinge)
def gear(teeth, mod=.17, thick=.24, spokes=5, cell=BRASS, tint=1, hole=.78, hub=.26):
    rp = teeth*mod/2; ro, ri = rp+mod*.55, rp-mod*.62; out = [((i+q)*T/teeth, r_) for i in range(teeth) for q, r_ in ((-.28, ri), (-.15, ro), (.15, ro), (.28, ri))]; n = len(out); inn = ri*hole; B = .02; L = []
    def loop(pts, z): return [(r_*math.cos(a), r_*math.sin(a), z) for a, r_ in pts]
    ring_ = [(i*T/n, inn) for i in range(n)]; v = np.array(loop([(a, r_-B) for a, r_ in out], thick)+loop(out, thick-B)+loop(out, 0)+loop([(a, r_+B) for a, r_ in ring_], thick)+loop(ring_, thick-B)+loop(ring_, 0)); t = []
    def band(a, b, f=1):
        for i in range(n): j = (i+1) % n; t.extend([(a*n+i, b*n+i, b*n+j)[::f], (a*n+i, b*n+j, a*n+j)[::f]])
    band(1, 0, -1); band(2, 1, -1); band(0, 3, -1); band(3, 4, -1); band(4, 5, -1); L.append(Piece(v, t, cell, tint, sharp=35)); L[-1].flip() if L[-1].n[:n][:, 2].mean() < 0 else 0
    for i in range(spokes):
        a = i*T/spokes; d = np.array((math.cos(a), math.sin(a), 0)); s_ = np.array((-d[1], d[0], 0)); w0, w1 = max(.09, rp*.13), max(.06, rp*.09); z0, z1 = thick*.15, thick*.8; q = [d*rp*.12+s_*w0, d*rp*.12-s_*w0, d*inn*1.02-s_*w1, d*inn*1.02+s_*w1]; v = [(*p[:2], z) for z in (z0, z1) for p in q]; L.append(Piece(v, [(4, 5, 6), (4, 6, 7), (0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7)], cell, tint, sharp=35)); L[-1].flip() if L[-1].n[:, 2].max() < .9 else 0
    v, t = spun([(rp*hub, 0), (rp*hub, thick*1.1), (rp*hub*.8, thick*1.35), (rp*.07, thick*1.4), (0, thick*1.4)], 20); L.append(Piece(v, t, cell, tint, sharp=35)); v, t = spun([(rp*.1, thick*1.3), (rp*.1, thick*1.62), (rp*.05, thick*1.75), (0, thick*1.75)], 12); L.append(Piece(v, t, STEEL, 1, sharp=35)); return L
# Who drives whom. Every cog: teeth, where, how high, metal, what it's driven by.
TRAIN = [(40, (-5.0, 0.0), -2.45, BRASS, None), (18, None, -2.45, STEEL, (0, .62)), (30, None, -2.45, GOLD, (1, -.55)), (16, None, -2.45, IRON, (2, .95)), (36, None, -2.45, BRASS, (3, -.35)), (14, None, -2.45, STEEL, (0, -.9)), (26, None, -2.45, BRASS, (5, .25)), (15, None, -2.45, GOLD, (4, .95)), (22, None, -2.45, IRON, (4, -1.35)), (12, None, -2.45, GOLD, (0, 2.45)), (13, None, -2.45, STEEL, (0, -2.5))]
def clockwork():
    parts, hinge, info = {}, {}, []; mod = .145; pos = []
    for i, (n, p, z, cell, by) in enumerate(TRAIN):
        if by: j, a = by; d = (TRAIN[j][0]+n)*mod/2; p = (pos[j][0]+d*math.cos(a), pos[j][1]+d*math.sin(a))
        pos.append(p); g_ = gear(n, mod, .26, 6 if n > 30 else 5 if n > 20 else 4, cell); M = Matrix.Translation((*p, z)); parts[f'g{i}'] = [x.move(M) for x in g_]; hinge[f'g{i}'] = (*p, z); info.append([n, by[0] if by else -1, round(by[1], 3) if by else 0, round(p[0], 3), round(p[1], 3)])
    # the hands over the big wheel, a balance that swings, a hammer and its bell, and pistons along the sides
    c = (*pos[0], -1.72)
    def hand(l, w, z): a = np.array((*pos[0], z)); q = [(-.5, -w*.6), (-.5, w*.6), (l*.7, w), (l*.74, w*2.1), (l, 0), (l*.74, -w*2.1), (l*.7, -w)]; n = len(q); v = [a+np.array((x, y, h)) for h in (0, .07) for x, y in q]; p = Piece(v, [(n, n+i+1, n+i+2) for i in range(n-2)]+[x for i in range(n) for x in ((i, (i+1) % n, n+(i+1) % n), (i, n+(i+1) % n, n+i))], IRON, 1.3, sharp=30); return p if p.n[n:][:, 2].max() > .9 and p.n[:, 2].mean() > 0 else p.flip() and Piece(p.v, p.t, IRON, 1.3, sharp=30)
    parts['hour'] = [hand(1.7, .13, -1.85)]; hinge['hour'] = c; parts['minute'] = [hand(2.6, .09, -1.74)]; hinge['minute'] = c; v, t = spun([(.34, 0), (.34, .3), (.22, .36), (.0, .36)], 24); parts['hour'].append(Piece(v+np.array((*pos[0], -1.95)), t, GOLD, 1, sharp=35))
    b = (4.4, .6); v, t = spun([(1.02, -.05), (1.12, -.05), (1.12, .05), (1.02, .05)], 48, True); P = parts['balance'] = [Piece(v+np.array((*b, -1.7)), t, GOLD, 1, sharp=35)]; hinge['balance'] = (*b, -1.7); [P.append(Piece(*sweep([(b[0]+1.05*math.cos(a), b[1]+1.05*math.sin(a), -1.7), (*b, -1.68), (b[0]-1.05*math.cos(a), b[1]-1.05*math.sin(a), -1.7)], lambda u: .05, 8, cap=True), GOLD, 1)) for a in (.3, 1.87)]; [P.append(Piece(*ball((b[0]+1.15*math.cos(a), b[1]+1.15*math.sin(a), -1.7), .09, 10, 8), STEEL, 1.1)) for a in [k*T/8 for k in range(8)]]; v, t = spun([(.16, -.1), (.16, .12), (.1, .2), (0, .2)], 16); P.append(Piece(v+np.array((*b, -1.7)), t, SKIN, (2.0, .2, .25), .6, sharp=35))
    h = (-.9, 3.5); v, t = spun([(0, .7), (.3, .68), (.62, .5), (.78, .2), (.95, -.02), (1.02, -.1), (.94, -.1), (.7, .12)], 32); parts['bell'] = [Piece(v*(1.05, 1.05, 1.0)+np.array((*h, -2.0)), t, GOLD, 1.05, sharp=50)]; hinge['bell'] = (*h, -1.3); parts['hammer'] = [Piece(*sweep([(h[0]+2.9, h[1]+.3, -1.55), (h[0]+1.7, h[1]+.1, -1.5), (h[0]+.95, h[1], -1.5)], lambda u: .07, 8, cap=True), STEEL, 1), Piece(*sweep([(h[0]+.95, h[1]-.3, -1.5), (h[0]+.95, h[1]+.3, -1.5)], lambda u: .2, 12, n=4, cap=True), IRON, 1.4)]; hinge['hammer'] = (h[0]+2.9, h[1]+.3, -1.55); v, t = spun([(.22, -.8), (.22, .1), (.14, .18), (0, .18)], 14); parts['post'] = [Piece(v+np.array((h[0]+2.9, h[1]+.3, -1.55)), t, BRASS, 1, sharp=35)]
    for i, (x, y) in enumerate(((-7.3, -4.7), (-5.9, -4.7), (-4.5, -4.7), (4.0, -4.6), (5.4, -4.6), (6.8, -4.6))): v, t = spun([(.5, -.8), (.5, .0), (.42, .08), (.34, .08), (.34, -.4)], 28); parts.setdefault('tubes', []).append(Piece(v+np.array((x, y, -2.1)), t, BRASS, 1, sharp=35)); v, t = spun([(.31, -.6), (.31, .5), (.25, .58), (.12, .58), (.12, .66), (0, .66)], 24); parts[f'rod{i}'] = [Piece(v+np.array((x, y, -2.3)), t, STEEL, 1.05, sharp=35)]; hinge[f'rod{i}'] = (x, y, -2.3)
    shade(parts, 30); save('clockwork', parts, hinge, {'train': info})
def stars():
    parts, hinge = {}, {}; rs = np.random.RandomState(4)
    def planet(k, r, cols, band, seed, cell=CLAY, spots=0, seg=44):
        v, t = ball((0, 0, 0), 1, seg, seg*2//3); u = np.arctan2(v[:, 1], v[:, 0]); w = fbm(v[:, 0]*1.7+v[:, 2]+20, v[:, 1]*1.7+20, seed, 5); q = .5+.5*np.sin(v[:, 2]*band+(w-.5)*6) if band else np.clip((w-.3)/.4, 0, 1); C = np.array([rgb(c)[:3] for c in cols]); x = np.clip(q, 0, .999)*(len(C)-1); i = x.astype(int); c = C[i]+(C[i+1]-C[i])*(x-i)[:, None]
        if spots: n_ = v.copy(); v2, h = bumps(v, n_, .42, -.07, seed, .7); v = v2; c = c*(1-.45*h)[:, None]
        parts[k] = [Piece(v*r, t, cell, c*1.9+.02)]
    v, t = ball((0, 0, 0), 1.0, 40, 28); parts['sun'] = [Piece(v, t, 201, 1, 1)]; planet('p0', .2, ('#3a2a24', '#a08a78'), 0, 3, spots=1, seg=26); planet('p1', .32, ('#e8b060', '#fff0c0', '#c87a30'), 5, 5, seg=32); planet('p2', .36, ('#0a2a6a', '#1a6ab0', '#2a7a3a', '#c8b070', '#ffffff'), 0, 7, seg=36); planet('p3', .28, ('#5a1a0c', '#c8502a', '#f0a070'), 0, 8, spots=1, seg=30); planet('p4', .78, ('#b06a3a', '#f0d0a0', '#8a4a2a', '#ffe8c8', '#c88a5a'), 13, 9, seg=52); planet('p5', .6, ('#c8b070', '#f4e4b0', '#a8884a'), 10, 12, seg=44); planet('p6', .42, ('#1a5a8a', '#60c8e8', '#b0f0ff'), 5, 13, seg=34); planet('moon', .12, ('#50505a', '#d0d0d8'), 0, 15, spots=1, seg=20)
    for r0, r1, k in ((.78, .98, 1.3), (1.0, 1.24, .9), (1.27, 1.36, .5)): v, t = spun([(r0, .0), (r1, .0), (r1, .012), (r0, .012)], 72, True); parts['p5'].append(Piece(v, t, PEARL, np.array([1.1, .95, .7])*k, sharp=30))
    def hoop(r, w, h, cell, marks=0):
        v, t = spun([(r-w, -h), (r+w, -h), (r, h)], 90, True) if not marks else spun([(r-w, -h), (r+w, -h), (r+w, h), (r-w, h)], 72, True); L = [Piece(v, t, cell, 1, sharp=35 if marks else None)]
        for i in range(marks): a = i*T/marks; L.append(Piece(*ball((r*math.cos(a), r*math.sin(a), 0), (.05, .05, .05), 7, 6), STEEL if i % 3 else GOLD, 1.1))
        return L
    for i, r_ in enumerate((1.75, 2.45, 3.25, 4.1, 5.5, 7.1, 8.4)): parts.setdefault('orbits', []).extend(hoop(r_, .022, .012, BRASS, 0))
    parts['arm0'] = hoop(1.34, .05, .09, GOLD, 24); parts['arm1'] = hoop(1.5, .035, .06, BRASS, 12)
    def rock_(c, r, seed): v, t = ball((0, 0, 0), 1, 9, 7); q = np.random.RandomState(seed); v = v*(1+q.uniform(-.25, .25, len(v)))[:, None]*r; return Piece(v+np.array(c), t, STONE, q.uniform(.7, 1.3), sharp=40)
    parts['belt'] = [rock_((4.8*math.cos(a)+rs.uniform(-.16, .16), 4.8*math.sin(a)+rs.uniform(-.16, .16), rs.uniform(-.08, .08)), rs.uniform(.04, .12), i) for i, a in enumerate(np.linspace(0, T, 110, endpoint=False)+rs.uniform(-.02, .02, 110))]; parts['rock'] = [rock_((0, 0, 0), .34, 500)]; shade({k: v for k, v in parts.items() if k in ('rock', 'belt')}, 12); save('stars', parts, hinge)
if __name__ == '__main__': globals()[ID]()
