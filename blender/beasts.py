"""What lives on the unbound sleeves and climbs out of them. Sculpted with formulas (sculpt.py), nothing downloaded.
Every point keeps its own color, how much light reaches it, and up to two hinges it hangs on.
Usage: python beasts.py OUT_DIR ID"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from creatures import *
from scipy.ndimage import gaussian_filter
SEED = np.random.RandomState; HIDE, PLUME, WET, PAPER, LEATHER, WOOD = range(16, 22)
def hexc(h): h = h.lstrip('#'); c = np.array([int(h[i:i+2], 16)/255 for i in (0, 2, 4)]); return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
def mixc(a, b, k): a = np.asarray(a, float); b = np.asarray(b, float); k = np.clip(np.asarray(k, float), 0, 1)[..., None]; return a*(1-k)+b*k
def step(a, b, x): q = np.clip((x-a)/(b-a), 0, 1); return q*q*(3-2*q)
def noise3(v, f, seed=0, octaves=4):
    """Soft noise anywhere in space, from three flat ones."""
    v = np.asarray(v, float)*f+50; return (fbm(v[:, 0]+v[:, 2]*.37, v[:, 1]-v[:, 2]*.61, seed, octaves)+fbm(v[:, 1]+v[:, 0]*.29, v[:, 2]+v[:, 0]*.53, seed+1, octaves)+fbm(v[:, 2]-v[:, 1]*.41, v[:, 0]+v[:, 1]*.23, seed+2, octaves))/3
class Bit:
    """One piece: points, triangles, what it's made of, its color (the real one), glow, how thin it is, and a second hinge with how much it pulls."""
    def __init__(b, v, t, kind, color='#ffffff', glow=0, thin=0, n=None, sharp=None, to=None, pull=0):
        v = np.asarray(v, float); t = np.asarray(t, int); c = hexc(color) if isinstance(color, str) else np.asarray(color, float); full = lambda a: np.broadcast_to(np.asarray(a, float), (len(v),)).copy(); c = np.broadcast_to(c, (len(v), 3)).copy(); g, h, p = full(glow), full(thin), full(pull)
        if sharp is not None: v, t, n, s = split(v, t, sharp); c, g, h, p = c[s], g[s], h[s], p[s]
        b.v, b.t, b.kind, b.c, b.glow, b.thin, b.to, b.pull = v, t, kind, c, g, h, to, p; b.row = None; b.at = None; b.n = normals(v, t) if n is None else np.asarray(n, float); b.ao = np.ones(len(v))
    def copy(b): q = Bit.__new__(Bit); q.__dict__ = {k: a.copy() if isinstance(a, np.ndarray) else a for k, a in b.__dict__.items()}; return q
    def move(b, M): M = np.array(M); b.v = b.v@M[:3, :3].T+M[:3, 3]; b.n = b.n@np.linalg.inv(M[:3, :3]); b.n /= np.maximum(np.linalg.norm(b.n, axis=1, keepdims=True), 1e-9); b.t = b.t if np.linalg.det(M[:3, :3]) > 0 else b.t[:, ::-1]; return b
    def less(b, k):
        """Fewer triangles that still shine as if they were all there: each point takes over what the nearest old ones had."""
        if len(b.t)*k < 24: return b
        v, t = thin(b.v, b.t, k); d, i = cKDTree(b.v).query(v, k=min(4, len(b.v))); w = 1/(d+1e-4); w /= w.sum(1, keepdims=True); f = lambda a: (a[i]*(w if a.ndim == 1 else w[..., None])).sum(1); n = f(b.n); own = normals(v, t); n = np.where((n*own).sum(1, keepdims=True) > .1, n, own); q = b.copy(); q.v, q.t, q.n, q.c, q.glow, q.thin, q.pull, q.ao = v, t, n/np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9), f(b.c), f(b.glow), f(b.thin), f(b.pull), f(b.ao); q.at = None if b.at is None else f(b.at); return q
def bend(v, t, n, k=2):
    """Where a surface is a ridge (above 0) or a fold (below 0)."""
    m = len(v); s = np.zeros((m, 3)); c = np.zeros(m)
    for a, b in ((0, 1), (1, 2), (2, 0)): np.add.at(s, t[:, a], v[t[:, b]]); np.add.at(s, t[:, b], v[t[:, a]]); np.add.at(c, t[:, a], 1); np.add.at(c, t[:, b], 1)
    h = ((v-s/np.maximum(c, 1)[:, None])*n).sum(1)
    for _ in range(k):
        q = np.zeros(m)
        for a, b in ((0, 1), (1, 2), (2, 0)): np.add.at(q, t[:, a], h[t[:, b]]); np.add.at(q, t[:, b], h[t[:, a]])
        h = q/np.maximum(c, 1)
    return h/max(np.percentile(abs(h), 92), 1e-6)
def occlude(parts, rays=48, far=1.5, power=.85, own=()):
    """How much light finds its way into every corner. Parts named in `own` only darken themselves."""
    g = (1+5**.5)/2; d = [Vector((math.cos(T*i/g)*math.sqrt(1-z*z), math.sin(T*i/g)*math.sqrt(1-z*z), z)) for i in range(rays) for z in (1-(2*i+1)/rays,)]
    def tree(names):
        V_, T_, n = [], [], 0
        for k in names:
            for p in parts[k]: V_ += p.v.tolist(); T_ += (p.t+n).tolist(); n += len(p.v)
        return BVHTree.FromPolygons(V_, T_) if n else None
    rest = [k for k in parts if k not in own]; big = tree(rest)
    for k, l in parts.items():
        tr = big if k not in own else tree([k])
        for p in l:
            for i, (v, nn) in enumerate(zip(p.v, p.n)):
                N_ = Vector(nn); o = Vector(v)+N_*.025; s = w = 0
                for q in d:
                    c = q.dot(N_)
                    if c <= .05: continue
                    w += c; h = tr.ray_cast(o, q, far); s += c*(1 if h[0] is None else min(1, h[3]/far)**.7)
                p.ao[i] = (s/max(w, 1e-6))**power
def keep(name, parts, hinge, lods=None, extra=None, most=(42000, 14000)):
    """Written three times: for a big screen, for a phone, and for a weak one. most: how many triangles those last two may have. x right, y out of the card, z down the card: the way the game has it."""
    names = list(parts); sw = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    if not lods: all_ = sum(len(p.t) for q in parts.values() for p in q); lods = ((1, ''), (min(.5, most[0]/all_), '-m'), (min(.2, most[1]/all_), '-s'))
    for k, tail in lods:
        pos, nor, col, kind, idx, n = [], [], [], [], [], 0
        for i, name_ in enumerate(names):
            for p in parts[name_]:
                p = p if k == 1 else p.less(k**.5 if len(p.t) < 260 else k); m = len(p.v); pos.append(np.concatenate([sw(p.v), p.thin[:, None]], 1)); nor.append(np.concatenate([sw(p.n), p.pull[:, None]], 1)); col.append(np.concatenate([np.sqrt(np.clip(p.c, 0, 1)), np.clip(p.glow, 0, 1)[:, None]], 1)); a, b_, w = np.full(m, i), np.full(m, names.index(p.to) if p.to else i), p.pull
                if p.row: lo = np.clip(np.floor(p.at).astype(int), 0, len(p.row)-2); ids = np.array([names.index(q) for q in p.row]); a, b_, w = ids[lo], ids[lo+1], np.clip(p.at-lo, 0, 1); nor[-1][:, 3] = w
                kind.append(np.stack([np.full(m, p.kind), a, np.clip(p.ao, 0, 1)*255, b_], 1)); idx.append(p.t+n); n += m
        pos, nor, idx = np.concatenate(pos), np.concatenate(nor), np.concatenate(idx).ravel(); m = float(np.abs(pos[:, :3]).max()); wide = n > 65535; pos[:, :3] /= m
        head = json.dumps({'parts': {q: [round(float(a), 4) for a in (hinge.get(q, (0, 0, 0))[0], hinge.get(q, (0, 0, 0))[2], -hinge.get(q, (0, 0, 0))[1])] for q in names}, 'n': n, 'i': len(idx), 'm': m, **({'wide': 1} if wide else {}), **(extra or {})}, separators=(',', ':')).encode(); head += b' '*(-len(head) % 4)
        b = struct.pack('<I', len(head))+head+np.round(pos*32767).astype('<i2').tobytes()+np.round(np.clip(nor, -1, 1)*127).astype('i1').tobytes()+np.round(np.concatenate(col)*255).astype('u1').tobytes()+np.concatenate(kind).astype('u1').tobytes()+idx.astype('<u4' if wide else '<u2').tobytes(); open(f'{OUT}/{name}-cast{tail}.bin', 'wb').write(b); (k == 1 and print(sorted(((sum(len(p.t) for p in parts[q]), q) for q in names), reverse=True)[:14])); print(name+tail, 'points', n, 'triangles', len(idx)//3, 'KB', len(b)//1024, flush=True)
def spine(pts, r, seg=12, n=8, rings=0, deep=.07, up=(0, 0, 1), cap=True): return sweep(pts, r, seg, rings, deep, n, up, cap)
def point(pts, r, kind, base, tip, seg=12, rings=0, n=8, deep=.07, pow_=1.2, flat=None):
    """A horn, a claw, a tooth: dark or pale toward its tip."""
    v, t = sweep(pts, r, seg, rings, deep, n); q = np.repeat(np.linspace(0, 1, len(v)//seg), seg)**pow_; c = mixc(hexc(base), hexc(tip), q)
    if rings: c *= (.86+.14*np.cos(np.repeat(np.linspace(0, 1, len(v)//seg), seg)*rings*T))[:, None]
    return Bit(v, t, kind, c)

# ---- a dragon that got out
def plates(v, t, n, size, lift, back, seed):
    """Scales that lie over each other like roof tiles: flat on top, a sharp lip at the tip, dark where the next one begins."""
    c = scatter(v, size, seed); tr = cKDTree(v[c]-back[c]*size[c, None]*.42); d, i = tr.query(v, k=3); a, b = d[:, 0], d[:, 1]; w = i[:, 0]; rim = np.clip((b-a)/size*1.9, 0, 1); al = np.clip(((v-v[c[w]])*back[c[w]]).sum(1)/size+.55, 0, 1.15); side = np.cross(n[c[w]], back[c[w]]); ac = ((v-v[c[w]])*side).sum(1)/size; keel = np.exp(-(ac/.13)**2)*al
    h = step(0, .30, rim)*(.22+.78*al)+.16*keel; return v+n*(h*lift)[:, None], rim, al, w, keel
def wyrm_head():
    """Nose along x, up along z. About four long."""
    parts, hinge = {}, {}; f = Field((-1.95, -1.45, -1.05), (2.75, 1.45, 1.45), .031)
    f.add(f.ball((-.30, 0, .24), (1.0, .76, .58)), 0); f.add(f.bone((.2, 0, .18), (1.95, 0, .02), .52, .40, (1, 1.05, .80)), .22); f.add(f.ball((2.10, 0, .0), (.40, .46, .30)), .16); f.add(f.bone((.55, 0, .55), (1.85, 0, .33), .15, .12), .16); f.add(f.bone((-.4, 0, .05), (-1.95, 0, -.25), .72, .84), .3)
    def side(q):
        f.path([(1.30, .22*q, .42), (.95, .40*q, .52), (.48, .66*q, .70), (-.02, .88*q, .90), (-.45, .98*q, 1.02)], lambda u: .11+.13*math.sin(min(1, u*1.25)*2.5), .08) # the brow hangs over the eye, lower toward the nose: that's what makes it angry
        f.path([(1.45, .46*q, .06), (.85, .70*q, .04), (.15, .93*q, .12), (-.60, 1.0*q, .05)], lambda u: .13+.12*u, .11); f.add(f.ball((-.50, .78*q, -.30), (.58, .32, .44)), .16)
        f.path([(.0, .68*q, -.22), (.6, .63*q, -.09), (1.15, .54*q, -.19), (1.7, .44*q, -.09), (2.15, .30*q, -.17), (2.38, .12*q, -.13)], lambda u: .145-.02*u, .07); f.add(f.ball((2.10, .27*q, .24), (.24, .17, .16)), .07); f.path([(1.85, .33*q, .30), (1.5, .36*q, .40), (1.15, .34*q, .40)], lambda u: .11-.05*u, .07)
        for a in (1.72, 1.50, 1.28): f.add(f.bone((a, .38*q, .30), (a-.16, .50*q, .02), .035, .045), .07) # it's snarling, and the skin folds
        f.cut(f.ball((2.30, .30*q, .27), (.13, .085, .085)), .03); f.cut(f.bone((2.2, .34*q, .30), (1.98, .44*q, .22), .05, .02), .03); f.cut(f.ball((.66, .70*q, .34), (.34, .22, .19)), .06); f.cut(f.bone((1.35, .56*q, .18), (.9, .72*q, .24), .05, .1), .08)
    both(side); f.cut(f.bone((-.05, 0, -.60), (2.8, 0, -.50), .40, .36, (1, 1.25, .8)), .05); f.d = gaussian_filter(f.d, .6)
    v, t = f.mesh(); n = normals(v, t); x, y, z = v.T; size = (.13+.17*np.clip((1.7-x)/2.4, 0, 1))*np.clip(.62+z*.55, .5, 1.05); back = np.tile([-1., 0, .15], (len(v), 1)); back[:, 1] += np.sign(y)*.35*step(.2, .7, abs(y)); back -= n*(back*n).sum(1, keepdims=True); back /= np.maximum(np.linalg.norm(back, axis=1, keepdims=True), .2)
    lips = step(-.02, -.16, z)*step(.0, .5, x)+step(1.9, 2.3, x)*.6; v2, e, al, who, keel = plates(v, t, n, size, .062*(1-.72*np.clip(lips, 0, 1)), back, 1); n2 = normals(v2, t); k = bend(v2, t, n2, 1); each = SEED(3).uniform(0, 1, who.max()+1)[who]; top = step(-.25, .85, z+.35*noise3(v, 1.4, 3)-.18)
    c = mixc(hexc('#b4430f'), hexc('#8f110b'), step(.0, .45, top)); c = mixc(c, hexc('#33060a'), step(.55, 1.05, top)*.9); c = mixc(c, hexc('#d98a3a'), (1-step(-.42, -.1, z))*.7); c *= (.62+.62*each)[:, None]; c = mixc(c, hexc('#f2a860'), np.clip(al-.55, 0, 1)*.55*(1-.5*top)); c *= (.16+.84*step(.0, .30, e))[:, None]
    socket = np.exp(-(((x-.64)/.36)**2+((abs(y)-.72)/.22)**2+((z-.34)/.22)**2)*1.1); c = mixc(c, hexc('#120304'), socket*.92); c = mixc(c, hexc('#0c0203'), step(.2, .6, np.exp(-(((x-2.28)/.17)**2+((abs(y)-.30)/.12)**2+((z-.27)/.12)**2)))); inner = (z < -.16)&(abs(y) < .50)&(n[:, 2] < -.2)&(x > .0); c[inner] = hexc('#4a0e0e'); hot = np.zeros(len(v)); hot[inner] = .10
    parts['head'] = L = [Bit(v2, t, HIDE, c, hot).less(.30)]
    horn = lambda p, r, seg=12, rings=0, base='#150b08', tip='#c9a06a', pw=2.2: L.append(point(p, r, HORN, base, tip, seg, rings, pow_=pw, deep=.10))
    def spikes(q):
        horn([(-.30, .62*q, .80), (-.72, .98*q, 1.18), (-1.05, 1.52*q, 1.62), (-1.05, 2.06*q, 2.12), (-.70, 2.34*q, 2.66), (-.15, 2.30*q, 3.10), (.28, 2.12*q, 3.34)], lambda u: .33*(1-u)**.78+.010, 22, 17)
        horn([(-.62, .95*q, .50), (-1.00, 1.48*q, .72), (-1.15, 2.02*q, 1.05), (-.95, 2.42*q, 1.45)], lambda u: .20*(1-u)**.8+.007, 14, 9); horn([(-.72, 1.0*q, .08), (-1.05, 1.52*q, .12), (-1.10, 1.98*q, .32)], lambda u: .15*(1-u)**.82+.006, 12, 7); horn([(-.66, .98*q, -.32), (-.98, 1.38*q, -.42), (-1.02, 1.74*q, -.34)], lambda u: .12*(1-u)**.85+.006, 10, 5)
        for a, b_, h, w in ((.92, .44, .62, .085), (.56, .64, .80, .11), (.18, .84, .96, .135)): horn([(a, b_*q, h-.02), (a-.06, (b_+.08)*q, h+.18), (a-.20, (b_+.13)*q, h+.34)], lambda u: w*(1-u)**.85+.005, 10)
        for i in range(8): a = 2.22-i*.245; s = (.17, .34, .24, .20, .27, .19, .16, .13)[i]; w = .075 if s > .25 else .055; yy = (.20, .33, .42, .48, .53, .575, .61, .63)[i]; L.append(point([(a, yy*q, -.16), (a+.03, (yy+.03)*q, -.16-s*.55), (a-.05, (yy+.005)*q, -.16-s*1.15)], lambda u: w*(1-u)**.72+.004, BONE, '#a87c44', '#fff0cf', 9, pow_=.6))
        for a in (1.55, 1.15, .78): horn([(a, .10*q, .50+.10*(1.55-a)), (a-.10, .13*q, .66+.10*(1.55-a)), (a-.26, .13*q, .72+.10*(1.55-a))], lambda u: .055*(1-u)+.004, 8)
    both(spikes)
    for i in range(6): a = .20-i*.40; h = .76-.02*i-.09*max(0, i-3); horn([(a, 0, h-.08), (a-.10, 0, h+.30+.05*min(i, 3)), (a-.38, 0, h+.52+.08*min(i, 3))], lambda u: .13*(1-u)**.8+.005, 10)
    at = (.64, .575, .335)
    for q, k in ((1, 'eyeL'), (-1, 'eyeR')): c_ = (at[0], at[1]*q, at[2]); parts[k] = [Bit(*ball(c_, .19, 26, 18), EYE, '#ffffff', 1)]; hinge[k] = c_
    for q, k in ((1, 'lidL'), (-1, 'lidR')): w, t_ = ball((0, 0, 0), .215, 24, 16); parts[k] = [Bit(w+np.array((at[0], at[1]*q, at[2])), t_[w[t_][:, :, 2].mean(1) > -.02], HIDE, '#2a0606')]; hinge[k] = (at[0], at[1]*q, at[2])
    g = Field((-1.05, -.95, -1.2), (2.55, .95, .2), .031); g.add(g.bone((-.5, 0, -.44), (2.0, 0, -.44), .44, .28, (1, 1.2, .62)), 0); both(lambda q: (g.path([(-.75, .68*q, -.12), (-.35, .70*q, -.36), (.5, .62*q, -.42), (1.3, .48*q, -.35), (1.95, .29*q, -.31), (2.22, 0, -.31)], lambda u: .18-.07*u, .08), g.add(g.ball((-.62, .68*q, -.2), (.34, .2, .34)), .12))); g.add(g.ball((2.02, 0, -.50), (.28, .27, .2)), .1); g.cut(g.bone((-.1, 0, -.14), (2.35, 0, -.14), .40, .25, (1, 1.15, .75)), .05); g.d = gaussian_filter(g.d, .6)
    v, t = g.mesh(); n = normals(v, t); x, y, z = v.T; mouth = (n[:, 2] > .25)&(abs(y) < .50-.1*np.clip(x, 0, 2))&(z > -.60)&(x > -.3); v2, e, al, who, _ = plates(v, t, n, np.full(len(v), .17), .05*(1-.8*mouth), np.tile([-1., 0, 0], (len(v), 1)), 2); each = SEED(4).uniform(0, 1, who.max()+1)[who]; c = mixc(hexc('#cf8a3c'), hexc('#8c1d0c'), step(-.58, -.20, z)); c *= (.62+.55*each)[:, None]; c = mixc(c, hexc('#ffd08a'), np.clip(al-.6, 0, 1)*.5)*(.16+.84*step(.0, .30, e))[:, None]; c[mouth] = hexc('#5a1212'); hot = np.where(mouth, .16*step(1.6, -.4, x), 0); parts['jaw'] = J = [Bit(v2, t, HIDE, c, hot).less(.20)]; hinge['jaw'] = (-.55, 0, -.16)
    for q in (1, -1):
        for i in range(8): a = 2.10-i*.235; s = (.19, .30, .19, .22, .17, .17, .14, .1)[i]; yy = (.17, .28, .36, .42, .47, .51, .54, .56)[i]; J.append(point([(a, yy*q, -.31), (a+.02, (yy+.035)*q, -.31+s*.6), (a-.05, (yy+.02)*q, -.31+s*1.2)], lambda u: .055*(1-u)**.72+.004, BONE, '#a87c44', '#fff0cf', 9, pow_=.6))
        for a, w in ((1.55, .08), (1.05, .10), (.5, .115), (-.05, .125)): J.append(point([(a, (.44+.12*(1.55-a))*q, -.50), (a-.10, (.56+.15*(1.55-a))*q, -.68), (a-.30, (.62+.18*(1.55-a))*q, -.84)], lambda u: w*(1-u)**.85+.005, HORN, '#150b08', '#c9a06a', 9, pow_=2))
    J.append(point([(1.98, 0, -.60), (2.02, 0, -.90), (1.84, 0, -1.18)], lambda u: .13*(1-u)**.85+.005, HORN, '#150b08', '#c9a06a', 10, pow_=2)); both(lambda q: J.append(point([(1.72, .18*q, -.62), (1.72, .22*q, -.84), (1.56, .22*q, -1.02)], lambda u: .09*(1-u)**.85+.005, HORN, '#150b08', '#c9a06a', 9, pow_=2)))
    s = [(-.45, 0, -.34), (.3, 0, -.24), (1.0, 0, -.20), (1.6, 0, -.24), (2.0, 0, -.14)]; v, t = sweep(s, lambda u: .24*(1-u*.5)*(1 if u < .97 else .5), 16, n=9, cap=True); v[:, 2] = (v[:, 2]+.24)*.55-.24-.10*np.exp(-(v[:, 1]/.05)**2)*.4; parts['tongue'] = [Bit(v, t, WET, '#9c1f2c')]; hinge['tongue'] = (-.45, 0, -.34); return parts, hinge
def row(parts, hinge, name, xs, bits):
    """A neck or a tail: lies along x, and hangs on a row of hinges at xs."""
    names = [f'{name}{i}' for i in range(len(xs))]
    for k, a in zip(names, xs): parts[k] = []; hinge[k] = (a, 0, 0)
    for b in bits: b.row = names; b.at = np.interp(b.v[:, 0], xs, range(len(xs))); parts[names[0]].append(b)
def skin(v, t, size, lift, seed, top=('#33060a', '#8f110b', '#b4430f'), belly='#d08a42', plate=.34, low=-.45):
    """Dragon hide on something that lies along x: small scales all round, broad plates below."""
    n = normals(v, t); x, y, z = v.T; r = np.hypot(y, z); a = np.arctan2(abs(y), -z); bel = step(1.05, .80, a); back = np.tile([-1., 0, .1], (len(v), 1)); back -= n*(back*n).sum(1, keepdims=True); back /= np.maximum(np.linalg.norm(back, axis=1, keepdims=True), .2); u = plates(v, t, n, size*np.clip(r/r.max()*.7+.45, .4, 1.1), lift*(1-bel)*np.clip(r/r.max()+.25, .3, 1), back, seed); v2, e, al, who, _ = u; each = SEED(seed).uniform(0, 1, who.max()+1)[who]
    f = (-x/plate) % 1; rib = np.clip(f*1.25, 0, 1)**1.5*step(1, .88, f); v2 = v2+n*(bel*rib*lift*1.9*np.clip(r/r.max()+.2, .3, 1))[:, None]; h = np.clip(a/math.pi, 0, 1)+.12*(noise3(v, 1.3, seed)-.5); c = mixc(hexc(top[2]), hexc(top[1]), step(.38, .58, h)); c = mixc(c, hexc(top[0]), step(.66, .95, h)*.95); c *= (.62+.62*each)[:, None]; c = mixc(c, hexc('#f2a860'), np.clip(al-.55, 0, 1)*.5); c *= (.16+.84*step(0, .30, e))[:, None]; cb = mixc(hexc(belly)*.25, hexc(belly), np.clip(rib*1.6, 0, 1)); c = mixc(c, cb, bel); return v2, c
def hide(pts, r, seg, n, size, lift, seed, squash=.92, **k):
    v, t = sweep(pts, r, seg, 0, 0, n, (0, 0, 1), True); v = v.copy(); v[:, 1] *= squash; v2, c = skin(v, t, size, lift, seed, **k); return Bit(v2, t, HIDE, c)
def rocks(at, rad, count, size, seed, height=.5, spread=.25, glow=.5, cols=('#2a211d', '#5b4a3e', '#8a2c0c')):
    """Broken slabs that stand up round a hole."""
    r = SEED(seed); L = []
    for i in range(count):
        a = (i+r.uniform(-.3, .3))/count*T; s = size*r.uniform(.7, 1.35); m = 6; q = [(s*.62*math.cos(j/m*T+r.uniform(-.2, .2))*r.uniform(.75, 1.15), s*.42*math.sin(j/m*T+r.uniform(-.2, .2))*r.uniform(.8, 1.15)) for j in range(m)]; hh = height*r.uniform(.6, 1.3); v = [(x_, y_, -.25) for x_, y_ in q]+[(x_*.72+r.uniform(-.05, .05), y_*.7, hh*.72+r.uniform(-.08, .12)) for x_, y_ in q]+[(r.uniform(-.1, .1)*s, 0, hh*1.1)]; t = []
        for j in range(m): k = (j+1) % m; t += [(j, k, m+k), (j, m+k, m+j), (m+j, m+k, 2*m)]
        v = np.array(v); t = np.array(t); o = mesh('r', v.tolist(), t.tolist()); mm = o.modifiers.new('b', 'BEVEL'); mm.width = .035*size/.5; mm.segments = 2; mm = o.modifiers.new('s', 'SUBSURF'); mm.subdivision_type = 'SIMPLE'; mm.levels = mm.render_levels = 2; v, t = blend(o); bpy.data.objects.remove(o); v = v+normals(v, t)*((noise3(v+i*3, 2.4/size*.5, seed)-.5)*.22*size)[:, None]
        lean = Matrix.Rotation(-r.uniform(.25, .75), 4, 'Y'); M_ = Matrix.Translation((at[0]+math.cos(a)*(rad+r.uniform(0, spread)), at[1]+math.sin(a)*(rad+r.uniform(0, spread)), 0))@Matrix.Rotation(a, 4, 'Z')@lean.inverted()@Matrix.Rotation(math.pi/2+r.uniform(-.3, .3), 4, 'Z'); b = Bit(v, t, STONE, cols[0], sharp=38).move(M_); z = b.v[:, 2]; inn = step(rad*1.15, rad*.55, np.hypot(b.v[:, 0]-at[0], b.v[:, 1]-at[1])); k = bend(b.v, b.t, b.n, 0); b.c = mixc(b.c, hexc(cols[1]), np.clip(k, 0, 1)*.5); b.c = mixc(b.c, hexc(cols[2]), step(.45, 0, z)*.5); b.glow = np.clip(step(.38, -.05, z)*glow*.55+inn*glow*.35, 0, 1); L.append(b.less(.16))
    return L
def claw(parts, hinge, q, n, at, color=('#33060a', '#8f110b', '#b4430f')):
    """A forearm that broke through, and the hand that holds on to the edge. q: 1 right, -1 left."""
    k = 'R' if q > 0 else 'L'; x0, y0 = at; f = Field((x0-.9, y0-1.3, -.6), (4.35, y0+1.3, 1.75), .034); f.path([(x0, y0, -.5), (x0+.08, y0, .45), (x0+.55, y0-.02, .92), (2.55, y0, .76)], lambda u: .47-.11*math.sin(u*2.6), .12); f.add(f.ball((2.62, y0, .66), (.50, .58, .28)), .14)
    for i, d in enumerate((-.56, -.19, .20, .58)): f.add(f.bone((2.35, y0+d*.55, .80), (2.95, y0+d*.95, .68), .14, .19), .06)
    v, t = f.mesh(); n_ = normals(v, t); u = np.clip((v[:, 0]-x0)/(3.3-x0), 0, 1); back = np.tile([-.8, 0, .5], (len(v), 1)); back -= n_*(back*n_).sum(1, keepdims=True); back /= np.maximum(np.linalg.norm(back, axis=1, keepdims=True), .2); v2, e, al, who, _ = plates(v, t, n_, .10+.05*(1-u), .034, back, 7+n); each = SEED(9).uniform(0, 1, who.max()+1)[who]; c = mixc(hexc(color[2]), hexc(color[1]), step(-.2, .5, n_[:, 2])); c = mixc(c, hexc(color[0]), step(.3, 1.0, n_[:, 2])*.7); c *= (.62+.6*each)[:, None]; c = mixc(c, hexc('#f2a860'), np.clip(al-.55, 0, 1)*.5)*(.16+.84*step(0, .3, e))[:, None]; L = [Bit(v2, t, HIDE, c).less(.13)]
    for a, b_, w in ((.30, .95, .11), (.62, 1.06, .10)): L.append(point([(x0+a, y0, b_-.06), (x0+a-.10, y0, b_+.20), (x0+a-.30, y0, b_+.34)], lambda u: w*(1-u)**.85+.005, HORN, '#150b08', '#c9a06a', 9, pow_=2))
    parts['arm'+k] = L; hinge['arm'+k] = (x0, y0, 0)
    for i, (d, s, out_) in enumerate(((-.56, .84, -.04), (-.19, 1.0, .10), (.20, 1.0, .08), (.58, .88, -.08))):
        y = y0+d*1.35; P = [(2.95, y0+d*.95, .66), (3.34+out_, y0+d*1.18, .66+.42*s), (3.72+out_, y, .66+.16*s)]; g = Field((2.6, min(y, y0+d)-.45, .1), (4.3, max(y, y0+d)+.45, 1.5), .028); g.path(P, lambda u: .185-.055*u, .07); g.add(g.ball(P[1], .195), .06); g.add(g.ball(P[2], .155), .06); v, t = g.mesh(); n_ = normals(v, t); back = np.tile([-.7, 0, .5], (len(v), 1)); back -= n_*(back*n_).sum(1, keepdims=True); back /= np.maximum(np.linalg.norm(back, axis=1, keepdims=True), .2); v2, e, al, who, _ = plates(v, t, n_, np.full(len(v), .10), .028, back, 20+i); each = SEED(i).uniform(0, 1, who.max()+1)[who]; c = mixc(hexc(color[2]), hexc(color[1]), step(-.3, .3, n_[:, 2])); c = mixc(c, hexc(color[0]), step(.3, 1.0, n_[:, 2])*.75); c *= (.62+.6*each)[:, None]; c = mixc(c, hexc('#f2a860'), np.clip(al-.55, 0, 1)*.5)*(.16+.84*step(0, .3, e))[:, None]
        z = P[2][2]; x_ = P[2][0]; nail = point([(x_-.06, y, z+.02), (x_+.30, y+d*.10, z+.02), (x_+.56, y+d*.16, z-.42), (x_+.46, y+d*.16, -.10), (x_+.08, y+d*.12, -.46)], lambda u: .165*(1-u)**.72+.006, HORN, '#0c0605', '#c49a62', 14, pow_=1.8); parts[f'f{k}{i}'] = [Bit(v2, t, HIDE, c).less(.16), nail]; hinge[f'f{k}{i}'] = (2.95, y0+d*.95, .66)
    if q < 0:
        for m in ['arm'+k]+[f'f{k}{i}' for i in range(4)]:
            for b in parts[m]: b.move(Matrix.Scale(-1, 4, (1, 0, 0)))
            hinge[m] = (-hinge[m][0], *hinge[m][1:])
def wing(parts, hinge, q, sh=(1.35, 2.55, .15), wr=(3.35, 4.55, .95), fan=((118, 6.3), (78, 7.0), (36, 6.3), (-8, 4.9)), colors=('#22050a', '#5c0c0a', '#a8330e')):
    """An arm, four long fingers and the skin between them. Modelled open; the game folds it."""
    k = 'R' if q > 0 else 'L'; S_, W_ = np.array(sh, float), np.array(wr, float); el = (S_+W_)/2+np.array((-.55, .55, .35)); A_ = f'w{k}'; L = []
    v, t = sweep([S_-np.array((.25, .5, .5)), S_, el, W_], lambda u: .30-.13*u+.05*math.sin(u*9), 14, n=10, cap=True); n_ = normals(v, t); v2, e, al, who, _ = plates(v, t, n_, np.full(len(v), .13), .03, np.tile([-.5, -.5, 0], (len(v), 1)), 3); c = mixc(hexc(colors[1]), hexc(colors[0]), step(-.3, .8, n_[:, 2]))*(.3+.7*step(0, .3, e))[:, None]; L.append(Bit(v2, t, HIDE, c)); L.append(point([W_, W_+np.array((.05, .45, .25)), W_+np.array((.25, .80, .1))], lambda u: .13*(1-u)**.8+.006, HORN, '#150b08', '#c9a06a', 10, pow_=2)); parts[A_] = L; hinge[A_] = tuple(S_); tips = []
    for i, (deg, ln) in enumerate(fan):
        a = math.radians(deg); d = np.array((math.cos(a), math.sin(a), 0)); side = np.array((-math.sin(a), math.cos(a), 0)); P = [W_, W_+d*ln*.30+side*.10*ln*.3+np.array((0, 0, .30)), W_+d*ln*.62+side*.05*ln*.3+np.array((0, 0, .22)), W_+d*ln+np.array((0, 0, -.15))]; line_ = arc(P, 12); tips.append(np.array(line_)); v, t = sweep(P, lambda u: .135*(1-u)**.6+.018+.035*math.exp(-((u-.33)/.03)**2)+.03*math.exp(-((u-.66)/.03)**2), 9, n=12, cap=True); n_ = normals(v, t); uu = np.linalg.norm(v-W_, axis=1)/ln; c = mixc(hexc(colors[0]), hexc('#b98a55'), step(.5, 1.0, uu)); parts[f'{A_}{i}'] = [Bit(v, t, HIDE, c)]; hinge[f'{A_}{i}'] = tuple(W_)
    low = S_+np.array((.25, -1.1, -.1)); tips.append(np.array(arc([W_, W_*.6+low*.4+np.array((.25, 0, .05)), W_*.3+low*.7+np.array((.15, 0, 0)), low], 12)))
    for i in range(len(tips)-1):
        a, b_ = tips[i], tips[i+1]; nu, nv = len(a), 11; G = []; pull = []; thin_ = []; C = []
        for j in range(nu):
            u = j/(nu-1)
            for m in range(nv):
                z = m/(nv-1); cut = 1-.24*math.sin(math.pi*z)*u; uu = u*cut; f = uu*(nu-1); lo = min(int(f), nu-2); fr = f-lo; pa = a[lo]*(1-fr)+a[lo+1]*fr; pb = b_[lo]*(1-fr)+b_[lo+1]*fr; G.append(pa*(1-z)+pb*z+np.array((0, 0, -.42*math.sin(math.pi*z)*math.sin(min(1, uu*1.1)*math.pi*.62)))); pull.append(z); thin_.append(.85); C.append((uu, z))
        t = [];
        for j in range(nu-1):
            for m in range(nv-1): w = j*nv+m; t += [(w, w+1, w+nv+1), (w, w+nv+1, w+nv)]
        G = np.array(G); C = np.array(C); t = np.array(t); n_ = normals(G, t); t = t if n_[:, 2].mean() > 0 else t[:, ::-1]; vein = np.clip(1.15-abs(np.sin((C[:, 1]+.22*noise3(G, .9, i)*C[:, 0])*math.pi*3))*1.6, 0, 1); c = mixc(hexc(colors[1]), hexc(colors[2]), C[:, 0]*.8+.2*noise3(G, .8, 5+i)); c = mixc(c, hexc(colors[0]), np.clip(vein*.75+step(.75, 1.0, C[:, 0])*.5+.5*step(.18, 0, np.minimum(C[:, 1], 1-C[:, 1])), 0, 1)); nxt = f'{A_}{i+1}' if i+1 < len(fan) else A_; parts[f'{A_}{i}'].append(Bit(G, t, LEATHER, c, thin=thin_, to=nxt, pull=pull))
    if q < 0:
        for m in [A_]+[f'{A_}{i}' for i in range(len(fan))]:
            for b in parts[m]: b.move(Matrix.Scale(-1, 4, (1, 0, 0)))
            hinge[m] = (-hinge[m][0], *hinge[m][1:])
def wyrm():
    parts, hinge = wyrm_head(); occlude(parts, 40, 1.3)
    more, pin = {}, {}; neck = hide([(x, 0, 0) for x in (-.2, 1, 2, 3, 4, 5.2)], lambda u: 1.06-.14*math.sin(u*math.pi)*.9+.02*u, 64, 22, .235, .075, 11); L = [neck.less(.32)]
    for i in range(11): x = .15+i*.46; L.append(point([(x, 0, .86), (x-.10, 0, 1.28), (x-.38, 0, 1.58)], lambda u: .15*(1-u)**.8+.006, HORN, '#150b08', '#c9a06a', 10, pow_=2)); both(lambda q: L.append(point([(x+.2, .34*q, .82), (x+.1, .44*q, 1.06), (x-.1, .50*q, 1.18)], lambda u: .085*(1-u)**.8+.005, HORN, '#150b08', '#c9a06a', 8, pow_=2)))
    row(more, pin, 'neck', [0, .8, 1.6, 2.4, 3.2, 4.0, 4.9], L)
    tail = hide([(x, 0, 0) for x in np.linspace(-.2, 9, 12)], lambda u: .52*(1-u)**.72+.05, 30, 12, .17, .05, 12, plate=.3); L = [tail.less(.36)]
    for i in range(17): x = .3+i*.5; r = .52*(1-(x+.2)/9.2)**.72+.05; L.append(point([(x, 0, r*.8), (x-.05, 0, r+.24*r/.5+.06), (x-.28, 0, r+.42*r/.5+.06)], lambda u: (.16*r+.03)*(1-u)**.8+.005, HORN, '#150b08', '#c9a06a', 8, pow_=2))
    f = Field((8.5, -1.0, -.3), (11.0, 1.0, .4), .03); f.add(f.bone((8.7, 0, 0), (10.9, 0, 0), .12, .02), 0); x_, y_, z_ = np.moveaxis(f.p, -1, 0); w = np.where(x_ < 9.55, np.interp(x_, [8.9, 9.1, 9.55], [0, .30, .78]), np.interp(x_, [9.55, 10.85], [.78, 0])); blade = np.maximum(abs(y_)-w, abs(z_)-.10*np.clip(1-abs(y_)/np.maximum(w, .02), 0, 1)-.008)*.7; f.add(np.where((x_ > 8.9)&(x_ < 10.9), blade, 9), .06); v, t = f.mesh(); L.append(Bit(v, t, HORN, mixc(hexc('#2a0808'), hexc('#c49a62'), step(.45, 1.0, abs(v[:, 1])/np.maximum(np.interp(v[:, 0], [8.9, 9.1, 9.55, 10.85], [.05, .30, .78, .05]), .05)))).less(.3)); row(more, pin, 'tail', list(np.linspace(0, 9.3, 10)), L)
    for q in (1, -1): claw(more, pin, q, 0, (1.72, -2.35)); wing(more, pin, q)
    more['rock'] = rocks((0, .9), 1.40, 13, .66, 3, .62, .25, .3)+rocks((1.72, -2.35), .60, 8, .30, 5, .30, .1)+rocks((-1.72, -2.35), .60, 8, .30, 6, .30, .1)+rocks((-1.15, -3.75), .62, 8, .30, 7, .28, .1)+sum([rocks((1.35*q, 2.55), .42, 6, .24, 8+q, .24, .1) for q in (1, -1)], [])
    r = SEED(12)
    for i in range(10): b = rocks((0, 0), 0, 1, r.uniform(.22, .42), 40+i, .3, 0, .12)[0]; b.v -= b.v.mean(0); more[f'chip{i}'] = [b]; pin[f'chip{i}'] = (0, 0, 0)
    occlude(more, 32, 1.1, own=[k for k in more if k.startswith('chip')]+['neck0', 'tail0']); parts.update(more); hinge.update(pin); keep('wyrm', parts, hinge)
# ---- something in the deep that looks back
def lurker():
    parts, hinge = {}, {}; f = Field((-2.5, -2.6, -.4), (2.5, 2.6, 2.1), .034); f.add(f.ball((0, 0, .05), (1.72, 1.72, .85)), 0); f.add(f.ball((0, 0, .60), (1.60, 1.50, 1.05)), .3)
    for i in range(9): a = i/9*T+.3; f.add(f.bone((math.cos(a)*1.25, math.sin(a)*1.25, .75), (math.cos(a+.25)*1.75, math.sin(a+.25)*1.8, .10), .24, .28), .22)
    for s_, h in ((1, 1.0), (-1, .8)): f.path([(-1.55, .12*s_, .95), (-.95, .92*s_, 1.30*h+.05), (0, 1.18*s_, 1.44*h), (.95, .92*s_, 1.30*h+.05), (1.55, .12*s_, .95)], lambda u: .20+.10*math.sin(u*math.pi), .13)
    f.cut(f.ball((0, 0, .62), (1.30, 1.16, 1.2)), .08); v, t = f.mesh(); n = normals(v, t); v, h = bumps(v, n, .24, .07, 3, .9); v, h2 = bumps(v, normals(v, t), .09, .022, 4, .9); n = normals(v, t); fold = np.sin(np.hypot(v[:, 0], v[:, 1])*13+2.2*noise3(v, 1.1, 5)*3); v = v+n*(.022*fold*step(1.9, 1.3, np.hypot(v[:, 0], v[:, 1])))[:, None]; k = bend(v, t, normals(v, t), 1); r = np.hypot(v[:, 0], v[:, 1])
    c = mixc(hexc('#10323d'), hexc('#3a2a5e'), noise3(v, .9, 8)*1.6-.3); c = mixc(c, hexc('#8a4a86'), h*.45); c = mixc(c, hexc('#d08aa0'), step(1.55, 1.05, r)*.55); c *= (.55+.6*np.clip(.5+k*.5, 0, 1))[:, None]; spot = scatter(v, np.full(len(v), .46), 6); d, _ = cKDTree(v[spot]).query(v); g = step(.095, .03, d)*step(.5, .9, v[:, 2])*(r > 1.35); parts['flesh'] = [Bit(v, t, FLESH, c).less(.30)]
    parts['eye'] = [Bit(*ball((0, 0, 0), 1.24, 56, 40), 202, '#ffffff', 0)]; hinge['eye'] = (0, 0, 0)
    for s_, k_ in ((1, 'lidU'), (-1, 'lidD')): # half a shell, thick along its edge
        V_, t_ = [], []; A, B = 34, 14
        for i in range(A+1):
            for j in range(B+1): a = i/A*math.pi; b = j/B*math.pi*.5; rr = 1.30+.05*math.sin(j/B*9+i*.4)+.13*math.exp(-(j/2.2)**2)*math.sin(a)**.5; V_.append((rr*math.cos(a), s_*rr*math.sin(a)*math.sin(b), rr*math.sin(a)*math.cos(b)))
        for i in range(A):
            for j in range(B): w = i*(B+1)+j; t_ += [(w, w+1, w+B+2), (w, w+B+2, w+B+1)]
        for i in range(A+1): V_.append((1.25*math.cos(i/A*math.pi), 0, 1.25*math.sin(i/A*math.pi)))
        o = (A+1)*(B+1)
        for i in range(A): t_ += [(i*(B+1), (i+1)*(B+1), o+i+1), (i*(B+1), o+i+1, o+i)]
        V_, t_ = np.array(V_), np.array(t_); n = normals(V_, t_); t_ = t_ if (n*V_).sum() > 0 else t_[:, ::-1]; V_, h = bumps(V_, normals(V_, t_), .14, .03, 9, .9); c = mixc(hexc('#4a2c5c'), hexc('#c07a98'), h*.6+.2); c = mixc(c, hexc('#1a1024'), step(.16, .0, abs(V_[:, 1]))*.7); parts[k_] = [Bit(V_, t_, FLESH, c)]; hinge[k_] = (0, 0, 0)
    # broken boards, standing up where it came through
    L = []; r_ = SEED(4)
    for i in range(22):
        a = (i+r_.uniform(-.35, .35))/22*T; ln = r_.uniform(.9, 1.75); wd = r_.uniform(.14, .32); th = r_.uniform(.05, .10); q = [(-.15, -wd, 0), (-.15, wd, 0), (ln*.55, wd*.9, 0), (ln*r_.uniform(.75, 1), wd*.15, 0), (ln*.68, -wd*.1, 0), (ln*r_.uniform(.7, .95), -wd*.45, 0), (ln*.45, -wd, 0)]; m = len(q); v = [(x, y, -th) for x, y, _ in q]+[(x, y, th) for x, y, _ in q]; t = []
        for j in range(m): k = (j+1) % m; t += [(j, k, m+k), (j, m+k, m+j)]
        for j in range(1, m-1): t += [(0, j+1, j), (m, m+j, m+j+1)]
        o = mesh('b', v, t); mm = o.modifiers.new('s', 'SUBSURF'); mm.subdivision_type = 'SIMPLE'; mm.levels = mm.render_levels = 2; v, t = blend(o); bpy.data.objects.remove(o); v[:, 2] += .05*(noise3(v*np.array((.6, 5, 1))+i*7, 1.2, i)-.5)*2; M_ = Matrix.Translation((math.cos(a)*2.02, math.sin(a)*2.05, -.02))@Matrix.Rotation(a+r_.uniform(-.3, .3), 4, 'Z')@Matrix.Rotation(-r_.uniform(.30, .95), 4, 'Y')@Matrix.Rotation(r_.uniform(-.4, .4), 4, 'X'); gr = noise3(v*np.array((.5, 7, 7))+i*3, 1, 2); c = mixc(hexc('#3a2616'), hexc('#94683f'), gr*1.5-.25); c = mixc(c, hexc('#e0b880'), step(ln*.45, ln*.9, v[:, 0])*.75); L.append(Bit(v, t, WOOD, c, sharp=40).move(M_).less(.5))
    parts['planks'] = L; occlude(parts, 44, 1.4, own=['lidU', 'lidD', 'eye']); parts['eye'][0].ao[:] = 1; keep('lurker', parts, hinge)
    # one of its eight arms: along x, suckers underneath
    parts, hinge = {}, {}; N_ = 9; LN = 8.2; rad = lambda u: .47*(1-u)**.80+.05; xs = np.linspace(-.3, LN, 14); v, t = sweep([(x, 0, 0) for x in xs], lambda u: rad(u), 20, 0, 0, 9, (0, 0, 1), True); v = v.copy(); u = np.clip((v[:, 0]+.3)/(LN+.3), 0, 1); R_ = np.array([rad(a) for a in u]); low = v[:, 2] < -.35*R_; v[low, 2] = -.35*R_[low]-.25*(abs(v[low, 2])-.35*R_[low]); n = normals(v, t); v, h = bumps(v, n, .16, .035, 3, .9); k = bend(v, t, normals(v, t), 1); top = step(-.2, .8, v[:, 2]/R_)
    c = mixc(hexc('#c98aa2'), hexc('#5a2f6c'), step(-.42, -.02, v[:, 2]/R_)); c = mixc(c, hexc('#123a4e'), top*(.35+.75*noise3(v, .9, 4))); c = mixc(c, hexc('#a05a92'), h*.35); c *= (.6+.5*np.clip(.5+k*.5, 0, 1))[:, None]
    L = [Bit(v, t, FLESH, c)]; x = .35; i = 0
    while x < LN-.5:
        a = (x+.3)/(LN+.3); r0 = rad(a)*.46
        for q in (1, -1): w, t_ = spun([(0, -.25), (.42, -.18), (.60, .15), (.78, .42), (1.0, .36), (1.02, .05), (.8, -.25)], 14); w = w*r0; w[:, 2] *= -1; cc = mixc(hexc('#6a2c50'), hexc('#f2c4cc'), step(.3, .8, np.hypot(w[:, 0], w[:, 1])/r0)); w = w+np.array((x+(.5*r0 if q > 0 else 0), q*rad(a)*.50, -.40*rad(a))); L.append(Bit(w, t_[:, ::-1], FLESH, cc))
        x += r0*2.25; i += 1
    row(parts, hinge, 'a', list(np.linspace(0, LN, N_)), L); occlude(parts, 30, .5); keep('lurker-arm', parts, hinge, most=(5200, 2300))
# ---- a king who won't stay where they put him
def old(v, t, seed=0, k=None, dark='#3b3020', mid='#a08f68', pale='#e6dcba'):
    """What bone looks like after a few hundred years: pale where it's worn, brown where the earth lay."""
    n = normals(v, t); k = bend(v, t, n, 1) if k is None else k; q = np.clip(.5+.42*k, 0, 1); c = mixc(hexc(dark), hexc(mid), step(0, .5, q)); c = mixc(c, hexc(pale), step(.45, 1, q)); return mixc(c, hexc('#4a4a2a'), step(.52, .75, noise3(v, 1.9, seed))*.45)
def long_bone(ln, r, seed=0, k=.3, twin=False):
    """Thin in the middle, thick at the joints. Along x, from 0."""
    f = Field((-r*2, -r*2.6, -r*2.4), (ln+r*2, r*2.6, r*2.4), max(.018, r*.16))
    for y in ((-.62*r, .62*r) if twin else (0,)): f.path([(ln*u, y+.12*r*math.sin(u*5+y*9), .25*r*math.sin(u*math.pi)) for u in np.linspace(0, 1, 9)], lambda u: r*(.50 if twin else .58)+r*.42*abs(2*u-1)**4, .04)
    for x in (0, ln): both(lambda q: f.add(f.ball((x, .46*r*q, 0), (r*.80, r*.78, r*.82)), r*.3))
    v, t = f.mesh(); v = v+normals(v, t)*((noise3(v, 6, seed)-.5)*r*.16)[:, None]; return Bit(v, t, BONE, old(v, t, seed)).less(k)
def king_skull():
    """Nose along x, up along z."""
    parts, hinge = {}, {}; f = Field((-1.35, -1.05, -.75), (1.15, 1.05, 1.40), .026); f.add(f.ball((-.22, 0, .58), (.98, .80, .76)), 0); f.add(f.ball((-.55, 0, .42), (.68, .74, .66)), .2); f.add(f.bone((.30, 0, .20), (.62, 0, -.12), .50, .36, (1, 1.05, 1)), .22); f.add(f.bone((.34, 0, -.22), (.62, 0, -.26), .40, .30, (1, 1.06, .7)), .14)
    def side(q): f.path([(.93, .05*q, .33), (.90, .30*q, .45), (.70, .60*q, .62), (.40, .78*q, .50), (.24, .80*q, .22)], lambda u: .10+.07*math.sin(u*3), .09); f.path([(.70, .36*q, .0), (.52, .62*q, .06), (.18, .78*q, .10), (-.30, .74*q, .14)], lambda u: .125-.045*u, .08); f.add(f.ball((.56, .50*q, .04), (.22, .2, .16)), .1); f.add(f.ball((-.38, .60*q, -.02), (.22, .2, .26)), .12)
    both(side)
    def holes(q): f.cut(f.ball((.80, .345*q, .235), (.42, .235, .215)), .05); f.cut(f.ball((.50, .34*q, .22), (.40, .20, .18)), .05); f.cut(f.ball((.22, .70*q, .26), (.34, .17, .28)), .10)
    both(holes); f.cut(f.ball((1.0, 0, .02), (.30, .10, .17)), .03); both(lambda q: f.cut(f.ball((.98, .065*q, -.05), (.26, .075, .11)), .03)); f.add(f.bone((.90, 0, .34), (1.02, 0, .17), .075, .05), .05); f.cut(f.bone((-.1, 0, -.60), (.62, 0, -.52), .36, .24, (1, 1, .8)), .05)
    v, t = f.mesh(); n = normals(v, t); sut = np.exp(-((v[:, 0]+.15+.05*np.sin(v[:, 1]*34)+.03*np.sin(v[:, 1]*71))/.016)**2)*step(.7, .9, v[:, 2])+np.exp(-((v[:, 1]+.03*np.sin(v[:, 0]*37))/.014)**2)*step(.7, 1, v[:, 2])*(v[:, 0] < -.15); cr = np.exp(-((v[:, 1]-.28-.10*np.sin(v[:, 0]*6)-.04*np.sin(v[:, 0]*23))/.020)**2)*step(-.55, -.2, v[:, 0])*step(.62, .3, v[:, 0])*step(.55, .75, v[:, 2]); v = v+n*(-.028*np.clip(sut+cr*1.6, 0, 1.6)+(noise3(v, 5, 2)-.5)*.035)[:, None]; c = old(v, t, 3); eye = np.minimum(np.linalg.norm((v-[.72, .345, .235])/[.42, .25, .23], axis=1), np.linalg.norm((v-[.72, -.345, .235])/[.42, .25, .23], axis=1)); nose = np.linalg.norm((v-[.9, 0, 0])/[.24, .15, .19], axis=1); dk = np.maximum(step(1.02, .72, eye), step(1.0, .7, nose)); c = mixc(c, hexc('#0b0906'), np.clip(dk+sut*.6+cr, 0, 1)*.96); parts['skull'] = L = [Bit(v, t, BONE, c, dk*step(.9, .5, eye)*.16).less(.34)]
    def teeth(z, s, up, n_=14, wide=.33, front=.86):
        o = []
        for i in range(n_):
            a = (i-(n_-1)/2)/(n_-1)*math.pi*.98; y = math.sin(a)*wide; x = front-.46*(1-math.cos(a)); h = s*(1.25 if i in (4, 9) else .9+.15*math.sin(i*7.)); w, t_ = ball((0, 0, 0), (.050, .046, h), 10, 8); w = w@np.array(Matrix.Rotation(-a*.8, 3, 'Z')); w = w+np.array((x, y, z+up*h*.55)); o.append(Bit(w, t_, BONE, mixc(hexc('#6a5634'), hexc('#efe3bd'), step(0, .8, up*(w[:, 2]-z)/h+.35))))
        return o
    L += teeth(-.44, .135, -1); g = Field((-.95, -.85, -1.15), (1.05, .85, .35), .026); both(lambda q: g.path([(-.34, .64*q, .12), (-.30, .64*q, -.28), (-.06, .58*q, -.60), (.42, .36*q, -.76), (.74, .14*q, -.80), (.80, 0, -.80)], lambda u: .125+.045*math.sin(u*3), .07)); g.add(g.ball((.78, 0, -.84), (.16, .24, .17)), .1); v, t = g.mesh(); parts['jaw'] = [Bit(v, t, BONE, old(v, t, 5)).less(.34)]+teeth(-.70, .12, 1, 12, .30, .80); hinge['jaw'] = (-.34, 0, .05)
    for q, k in ((1, 'fireL'), (-1, 'fireR')): parts[k] = [Bit(*ball((.50, .345*q, .235), .085, 14, 10), GLASS, '#b8ffd0', 1)]; hinge[k] = (.50, .345*q, .235)
    return parts, hinge
def crown():
    """Iron and old gold, seven points, a green stone in each."""
    L = []; f = Field((-1.05, -1.05, -.25), (1.05, 1.05, 1.35), .026); p = f.p; r = np.hypot(p[..., 0], p[..., 1]); a = np.arctan2(p[..., 1], p[..., 0]); z = p[..., 2]; f.add(np.maximum(abs(r-.80-.10*z)-.045, np.maximum(z-.24, -.16-z)), 0)
    for zz, w in ((-.13, .055), (.22, .05)): f.add(np.hypot(r-.80-.10*zz, z-zz)-w, .03)
    u = (a/T*7+.5) % 1-.5; top = .22+.98*np.exp(-(abs(u)/.17)**1.25); f.add(np.maximum(abs(r-.80-.10*z-.10*np.clip(z, 0, 2)**2)-.05+.02*np.clip(z, 0, 1), np.maximum(z-top, -z)*.55), .03); f.add(np.maximum(abs(u)*T/7*.8-.022, np.maximum(abs(r-.86-.10*z-.10*np.clip(z, 0, 2)**2)-.03, np.maximum(z-top+.06, .2-z)))*.8, .02); v, t = f.mesh(); n = normals(v, t); v = v+n*((noise3(v, 7, 3)-.5)*.022)[:, None]; k = bend(v, t, normals(v, t), 1); c = mixc(hexc('#4a3010'), hexc('#d9a23c'), step(.2, .9, .5+.45*k)); c = mixc(c, hexc('#1d1a18'), step(.5, .72, noise3(v, 2.2, 8))*.55); L.append(Bit(v, t, GOLD, c).less(.16))
    for i in range(7): a = i/7*T; w, t_ = ball((0, 0, 0), (.055, .10, .14), 8, 5); M_ = Matrix.Rotation(a, 4, 'Z')@Matrix.Translation((.90, 0, .30)); L.append(Bit(w, t_, GLASS, '#39ff8c', .55, sharp=20).move(M_))
    return L
def bony_hand():
    """Lies along x with its back up. Every finger bends twice."""
    parts, hinge = {}, {}; L = []; f = Field((-.30, -.50, -.25), (1.05, .62, .3), .020)
    for i in range(7): f.add(f.ball((-.02+.13*(i % 3)*.9, (-.20, 0, .20)[i // 3 % 3]+.05*(i % 2), .02), (.105, .11, .10)), .03)
    f.path([(.0, .14, .0), (.12, .28, -.01), (.24, .38, .02)], lambda u: .085-.01*u, .03)
    F = [(-.28, .80, .52), (-.10, .88, .60), (.09, .86, .57), (.27, .76, .46)]
    for y, x1, _ in F: f.path([(.22, y*.62, .03), (.5, y*.9, .07), (x1-.06, y*1.08, .03)], lambda u: .050+.030*abs(2*u-1)**3, .03); f.add(f.ball((x1-.02, y*1.1, .03), .078), .03)
    v, t = f.mesh(); parts['hand'] = [Bit(v, t, BONE, old(v, t, 6)).less(.24)]; hinge['hand'] = (0, 0, 0)
    for i, (y, x1, ln) in enumerate(F+[(.34, .22, .44)]):
        y0 = y*1.1; th = i == 4; d = np.array((.72, .70, 0)) if th else np.array((1, y*.10, 0)); d = d/np.linalg.norm(d); a = math.degrees(math.atan2(d[1], d[0]))
        for j, (l, r) in enumerate(((ln, .068), (ln*.72, .056), (ln*.62, .045))):
            at = np.array((x1, y0, .03))+d*(0, ln, ln*1.72)[j]
            if j < 2: b = long_bone(l, r, i*3+j, .20)
            else: b = point([(0, 0, 0), (l*.5, 0, .02), (l*1.05, 0, -.05)], lambda u: r*(1.15-.15*u)*(1-u)**.55+.004, BONE, '#a08f68', '#2a2114', 9, pow_=1.5)
            k = f'h{i}{j}'; parts[k] = [b.move(Matrix.Translation(tuple(at))@Matrix.Rotation(math.radians(a), 4, 'Z'))]; hinge[k] = tuple(at)
    return parts, hinge
def lich():
    parts, hinge = king_skull(); parts['crown'] = [b.move(Matrix.Scale(1.04, 4)) for b in crown()]; hinge['crown'] = (0, 0, 0)
    f = Field((-.9, -1.5, -1.9), (.95, 1.5, .45), .034); f.path([(-.55, 0, .25), (-.62, 0, -.5), (-.55, 0, -1.3), (-.4, 0, -1.8)], lambda u: .15, .04); f.path([(.55, 0, .02), (.62, 0, -.5), (.55, 0, -.95)], lambda u: .13-.02*u, .05, (.6, 1.1, 1)); both(lambda q: f.path([(.52, .08*q, .06), (.48, .5*q, .14), (.1, .95*q, .22), (-.05, 1.28*q, .16)], lambda u: .085+.03*abs(2*u-1)**3, .04))
    for i in range(6):
        w = (.62, .82, .96, 1.02, 1.0, .92)[i]; z = -.02-i*.265; dr = .20+.05*i; both(lambda q: f.path([(-.55+.58*(1-math.cos(a)), w*q*math.sin(a)*1.0, z-dr*math.sin(a*.5)-.10*math.sin(a)) for a in np.linspace(.05, (2.75 if i < 4 else 2.1), 9)], lambda u: .068+.014*math.sin(u*9), .035))
    v, t = f.mesh(); v = v+normals(v, t)*((noise3(v, 5, 4)-.5)*.03)[:, None]; c = old(v, t, 7); c = c*(.35+.65*step(-1.5, -.2, v[:, 2]))[:, None]; parts['chest'] = [Bit(v, t, BONE, c).less(.20)]; hinge['chest'] = (0, 0, 0)
    for i in range(6): # the neck
        g = Field((-.35, -.4, -.25), (.35, .4, .25), .022); g.add(g.bone((0, 0, -.10), (0, 0, .10), .155, .165), 0); g.add(g.bone((0, -.28, 0), (0, .28, 0), .055, .055), .05); g.add(g.bone((-.1, 0, 0), (-.34, 0, -.08), .06, .04), .05); g.cut(g.bone((0, 0, -.02), (0, 0, .02), .0, .0)-.0, .01) if 0 else None; v, t = g.mesh(); v = v[:, [2, 1, 0]]*np.array((1, 1, -1)); t = t if (normals(v, t)*v).sum() > 0 else t[:, ::-1]; parts[f'v{i}'] = [Bit(v, t, BONE, old(v, t, i)).less(.3)]; hinge[f'v{i}'] = (0, 0, 0)
    for q, k in ((1, 'R'), (-1, 'L')): # shoulder plates: three lames, a gold edge, spikes
        L = []
        for i, (r, zz, xx) in enumerate(((.66, .0, 0), (.60, -.16, .20), (.52, -.34, .36))):
            v, t = spun([(0, .36*r/.66), (r*.35, .33*r/.66), (r*.68, .21), (r*.90, .04), (r, -.14), (r*.97, -.17), (r*.90, -.12), (r*.66, .12), (r*.3, .24), (0, .27)], 30); a = np.arctan2(v[:, 1], v[:, 0]); rr = np.hypot(v[:, 0], v[:, 1])/r; rib = np.cos(a*9)*.014*step(.2, .7, rr); v[:, 2] += rib; c = mixc(hexc('#3c3f49'), hexc('#a9b0c0'), .25+.6*noise3(v, 3.1, i)); c = mixc(c, hexc('#7a5530'), step(.6, .75, noise3(v, 1.7, 4+i))*.45); gold = step(.86, .92, rr); c = mixc(c, hexc('#e0a63e'), gold); b = Bit(v, t, IRON, c, sharp=50); b.v[:, 1] += xx; b.v[:, 2] += zz; L.append(b)
        for a, h in ((-.5, .42), (0, .62), (.5, .42)): L.append(point([(a*.7, -.06, .24-abs(a)*.14), (a*.9, -.02, .24+h*.6), (a*1.0, .10, .24+h)], lambda u: .088*(1-u)**.8+.004, IRON, '#4a4e5a', '#d0d6e4', 10, pow_=1.6))
        parts['pad'+k] = L if q > 0 else [b.move(Matrix.Scale(-1, 4, (0, 1, 0))) for b in L]; hinge['pad'+k] = (0, 0, 0)
    H, hp = bony_hand()
    for k in 'RL':
        parts['ua'+k] = [long_bone(1.75, .135, 11, .22)]; parts['fa'+k] = [long_bone(1.6, .12, 12, .26, True)]; hinge['ua'+k] = hinge['fa'+k] = (0, 0, 0)
        for m in H:
            parts[m+k] = [b.copy() for b in H[m]]; hinge[m+k] = hp[m]
            if k == 'L': [b.move(Matrix.Scale(-1, 4, (0, 1, 0))) for b in parts[m+k]]; hinge[m+k] = (hp[m][0], -hp[m][1], hp[m][2])
    grey = ('#3a3c40', '#767a7c', '#1f6a44'); parts['rock'] = rocks((0, -.35), 1.62, 15, .66, 3, .55, .3, .22, grey); r = SEED(12)
    for i in range(9): b = rocks((0, 0), 0, 1, r.uniform(.24, .46), 60+i, .28, 0, .05, grey)[0]; b.v -= b.v.mean(0); parts[f'chip{i}'] = [b]; hinge[f'chip{i}'] = (0, 0, 0)
    own = [k for k in parts if k not in ('skull', 'jaw', 'chest', 'rock')]; occlude(parts, 36, .9, own=own+['chest', 'rock']); keep('lich', parts, hinge)
# ---- cut off one, get two
def web(lines, nv=7, sag=.10, cut=.22):
    """Skin stretched between spines that run side by side."""
    V_, t, C = [], [], []
    for i in range(len(lines)-1):
        a, b_ = np.array(lines[i]), np.array(lines[i+1]); nu = len(a); o = len(V_)
        for j in range(nu):
            for m in range(nv): z = m/(nv-1); uu = j/(nu-1)*(1-cut*math.sin(math.pi*z)*j/(nu-1)); f = uu*(nu-1); lo = min(int(f), nu-2); fr = f-lo; V_.append((a[lo]*(1-fr)+a[lo+1]*fr)*(1-z)+(b_[lo]*(1-fr)+b_[lo+1]*fr)*z+np.array((-sag*math.sin(math.pi*z)*uu, 0, 0))); C.append((uu, z))
        for j in range(nu-1):
            for m in range(nv-1): w = o+j*nv+m; t += [(w, w+1, w+nv+1), (w, w+nv+1, w+nv)]
    return np.array(V_), np.array(t), np.array(C)
def hydra():
    parts, hinge = wyrm_head(); L = parts['head']; L = [L[0]]+[b for i, b in enumerate(L[1:37]) if i % 18 not in (0, 1)]+L[37:]; parts['head'] = L
    def green(c): c = c[:, [1, 0, 2]]; l = c.max(1); c = mixc(c, hexc('#0a3f3a')*.9, step(.16, .02, l)*.6); c[:, 2] += c[:, 1]*.10; g_ = c.mean(1, keepdims=True); return (c*.74+g_*.26)*.92
    for k in ('head', 'jaw', 'lidL', 'lidR'):
        for i, b in enumerate(parts[k]):
            if b.kind == HIDE: b.c = green(b.c); parts[k][i] = b.less(.34) if len(b.t) > 2000 else b
            b = parts[k][i]; b.v = b.v*np.array((1.06, .90, .94)); b.glow[:] = 0
    for k in hinge: hinge[k] = tuple(np.array(hinge[k])*np.array((1.06, .90, .94)))
    for k in ('eyeL', 'eyeR', 'tongue'): [b.move(Matrix.Scale(1.06, 4, (1, 0, 0))@Matrix.Scale(.90, 4, (0, 1, 0))@Matrix.Scale(.94, 4, (0, 0, 1))) for b in parts[k]]
    for q, k in ((1, 'frL'), (-1, 'frR')):
        o = np.array((-.55, .80*q, .05)); lines = []; L = []
        for a, ln in ((98, 1.25), (62, 1.75), (24, 1.95), (-14, 1.75), (-50, 1.25)):
            d = np.array((-.50, math.cos(math.radians(a))*q, math.sin(math.radians(a)))); P = [o+d*.05, o+d*ln*.5+np.array((-.08, 0, .03)), o+d*ln+np.array((.10, 0, .0))]; lines.append(arc(P, 8)); L.append(point(P, lambda u: .070*(1-u)**.7+.008, HORN, '#16301c', '#e0c080', 8, pow_=1.8))
        v, t, C = web(lines); c = mixc(hexc('#1c6a2c'), hexc('#e2b62c'), C[:, 0]*1.1-.1); c = mixc(c, hexc('#8a1f5a'), step(.62, .95, C[:, 0])*.8); vein = np.clip(1.15-abs(np.sin((C[:, 1]+.12*C[:, 0])*math.pi*3))*1.7, 0, 1); c = mixc(c, hexc('#0b2a14'), vein*.6+.4*step(.14, 0, np.minimum(C[:, 1], 1-C[:, 1]))); L.append(Bit(v, t, LEATHER, c, thin=.85)); parts[k] = L; hinge[k] = tuple(o)
    neck = hide([(x, 0, 0) for x in np.linspace(-.2, 6.2, 9)], lambda u: .74-.16*math.sin(u*math.pi)+.10*u, 40, 14, .21, .062, 11, top=('#062a24', '#0f7a1c', '#3f9a14'), belly='#b8c84a'); L = [neck.less(.30)]
    for i in range(14): x = .15+i*.44; L.append(point([(x, 0, .56), (x-.08, 0, .90), (x-.32, 0, 1.14)], lambda u: .11*(1-u)**.8+.006, HORN, '#16301c', '#e0c080', 8, pow_=2))
    row(parts, hinge, 'neck', list(np.linspace(0, 6.1, 9)), L); own = ['neck0', 'frL', 'frR']; occlude(parts, 34, 1.1, own=own); keep('hydra', parts, hinge, most=(13000, 5200))
# ---- wings that open
def feather():
    """One feather along x, a length of one. The quill is a ridge, the vane bends down on both sides, and there are gaps where it has split."""
    V_, t, C = [], [], []; nu, nv = 17, 9
    for i in range(nu):
        u = i/(nu-1); w = .155*min(1, (u/.16)**.8 if u < .16 else 1)*(1-max(0, (u-.72)/.28)**2.6*.97)*(.86+.14*math.sin(u*2.6)); x = u
        for j in range(nv): a = (j/(nv-1)-.5)*2; side = a*w*(1.18 if a > 0 else .82); nick = .05*(1 if (a > .6 and i in (9, 10)) or (a < -.6 and i == 12) else 0); V_.append((x-abs(a)**1.5*.05-nick*.4, side*(1-nick*3), .10*math.sin(u*2.9)-.30*side**2/.16+.012*math.exp(-(a/.14)**2)*(1-u*.7)-.06*u*u)); C.append((u, a))
    for i in range(nu-1):
        for j in range(nv-1): w = i*nv+j; t += [(w, w+nv, w+nv+1), (w, w+nv+1, w+1)]
    V_, t, C = np.array(V_), np.array(t), np.array(C); t = t if normals(V_, t)[:, 2].mean() > 0 else t[:, ::-1]; c = mixc(hexc('#f4efe4'), hexc('#cfc5b2'), step(.35, .0, C[:, 0])*.8); c = mixc(c, hexc('#a89678'), np.exp(-(C[:, 1]/.10)**2)*(1-C[:, 0])*.8); b = Bit(V_, t, PLUME, c, thin=.5); b.ao = .45+.55*step(.0, .45, C[:, 0]); return b
def ring(r, w, h, n=96, studs=0, gem=None):
    """A flat band of gold that stands on its edge like a wheel, with a ridge on both rims."""
    prof = [(r-h, -w), (r+h*.6, -w*1.05), (r+h*1.5, -w*.86), (r+h*.7, -w*.66), (r+h*.5, 0), (r+h*.7, w*.66), (r+h*1.5, w*.86), (r+h*.6, w*1.05), (r-h, w), (r-h*1.4, 0)]; v, t = spun(prof+[prof[0]], n, False); L = [Bit(v, t, GOLD, mixc(hexc('#7a4c12'), hexc('#ffd36e'), step(r-h, r+h*1.4, np.hypot(v[:, 0], v[:, 1]))), sharp=35)]
    for i in range(studs):
        a = i/studs*T; M_ = Matrix.Rotation(a, 4, 'Z')@Matrix.Translation((r+h*.75, 0, 0))
        if gem and i % 4 == 0: q, t_ = ball((0, 0, 0), (w*.45, w*.9, w*.62), 8, 5); L.append(Bit(q, t_, GLASS, gem, .7, sharp=20).move(M_))
        else: q, t_ = ball((0, 0, 0), (w*.30, w*.30, w*.30), 6, 4); L.append(Bit(q, t_, GOLD, '#ffe09a').move(M_))
    return L
def seraph():
    keep('seraph-plume', {'f': [feather()]}, {}, lods=((1, ''), (.6, '-m'), (.35, '-s')))
    parts, hinge = {}, {}; L = [] # the sword hangs point down; 0 is the middle of the guard
    V_, t = [], []; n = 26
    for i in range(n+1):
        u = i/n; y = -.25-5.2*u; w = (.36-.06*u+.03*math.sin(u*9))*(1 if u < .86 else max(.012, (1-u)/.14)**.8); hh = .085*(1 if u < .86 else max(.05, (1-u)/.14)); fl = .045*(u < .68)
        V_ += [(-w, y, 0), (-w*.52, y, hh*.72), (-w*.20, y, hh), (0, y, hh-fl), (w*.20, y, hh), (w*.52, y, hh*.72), (w, y, 0), (w*.52, y, -hh*.72), (0, y, -hh), (-w*.52, y, -hh*.72)]
    for i in range(n):
        for j in range(10): a = i*10+j; b_ = i*10+(j+1) % 10; t += [(a, a+10, b_+10), (a, b_+10, b_)]
    V_, t = np.array(V_), np.array(t); t = t if (normals(V_, t)[:, 2]*V_[:, 2]).sum() > 0 else t[:, ::-1]; gl = np.where((abs(V_[:, 0]) < .01)&(V_[:, 2] > 0)&(V_[:, 1] > -4.0), 1, 0); L.append(Bit(V_, t, STEEL, mixc(hexc('#dfe6f2'), hexc('#9fb0cc'), step(0, .1, V_[:, 2])*.4), gl*.9, sharp=24))
    f = Field((-1.75, -.85, -.35), (1.75, .75, .38), .026); f.add(f.ball((0, 0, 0), (.34, .30, .24)), 0)
    def wg(q):
        f.path([(.2*q, .0, 0), (.75*q, .12, 0), (1.25*q, .06, 0), (1.55*q, -.22, 0)], lambda u: .15-.085*u, .06)
        for i in range(5): u = .30+.28*i; f.path([(u*q, .10-.03*i, 0), ((u+.10)*q, -.14-.02*i, .02), ((u+.13)*q, -.42+.03*i, 0)], lambda k: .075*(1-k)+.012, .05)
    both(wg); v, t_ = f.mesh(); k = bend(v, t_, normals(v, t_), 1); L.append(Bit(v, t_, GOLD, mixc(hexc('#7a4a12'), hexc('#ffdc86'), .5+.5*k)).less(.18))
    v, t_ = sweep([(0, .22, 0), (0, .7, 0), (0, 1.25, 0)], lambda u: .125+.02*math.sin(u*math.pi), 14, 9, .12, 10, cap=True); L.append(Bit(v, t_, LEATHER, '#5a1f24')); q_, t_ = ball((0, 1.46, 0), (.25, .25, .22), 18, 12); L.append(Bit(q_, t_, GOLD, '#ffd36e')); q_, t_ = ball((0, 1.46, .15), (.15, .15, .14), 9, 6); L.append(Bit(q_, t_, GLASS, '#ffe9b0', .8, sharp=20)); q_, t_ = ball((0, 0, .20), (.17, .20, .15), 9, 6); L.append(Bit(q_, t_, GLASS, '#ffe9b0', .8, sharp=20)); parts['sword'] = L; hinge['sword'] = (0, 0, 0)
    parts['ring0'] = ring(1.90, .17, .05, 84, 48, '#fff0c0'); parts['ring1'] = ring(2.28, .12, .045, 84, 32, '#bfe4ff'); parts['ring2'] = ring(2.62, .09, .04, 84, 0)
    for i in range(24): a = i/24*T; parts['ring2'].append(point([(2.64*math.cos(a), 2.64*math.sin(a), 0), ((3.0 if i % 2 else 2.84)*math.cos(a), (3.0 if i % 2 else 2.84)*math.sin(a), 0)], lambda u: .060*(1-u)**.8+.004, GOLD, '#c98a2a', '#ffe9a8', 6))
    for k in ('ring0', 'ring1', 'ring2'): hinge[k] = (0, 0, 0)
    occlude(parts, 30, .5, own=list(parts)); keep('seraph', parts, hinge)
# ---- it looked like a treasure chest
def mimic():
    parts, hinge = {}, {}; S_ = .30; r = SEED(2) # the seam, a little below the middle
    for q, k, far in ((1, 'lidU', 5.0), (-1, 'lidD', -5.0)):
        L = []; y1 = S_*-1; w = 3.42; lo, hi = (y1, 4.86) if q > 0 else (-4.86, y1); nx, ny = 30, 18; V_, t = [], [] # its inside: wet, ridged, darker toward the hinge
        for i in range(ny+1):
            for j in range(nx+1): x = -w+2*w*j/nx; y = lo+(hi-lo)*i/ny; d = abs(y-y1); z = -.34-.16*math.sin(min(1, d/4)*math.pi)-.055*math.sin(d*5.2+.35*math.sin(x*2))-.03*math.sin(x*5+d*2); V_.append((x, y, z))
        for i in range(ny):
            for j in range(nx): a = i*(nx+1)+j; t += [(a, a+nx+1, a+nx+2), (a, a+nx+2, a+1)]
        V_, t = np.array(V_), np.array(t); t = t if normals(V_, t)[:, 2].mean() < 0 else t[:, ::-1]; d = abs(V_[:, 1]-y1); c = mixc(hexc('#a8323a'), hexc('#3a0a16'), d/4.6); c *= (.7+.5*(.5+.5*np.sin(d*5.2+.35*np.sin(V_[:, 0]*2))))[:, None]; L.append(Bit(V_, t, WET, c))
        rim_ = [(-3.50, y1, -.17), (-3.50, far-.25*q, -.17), (-3.2, far-.03*q, -.17), (3.2, far-.03*q, -.17), (3.50, far-.25*q, -.17), (3.50, y1, -.17)] # the wood has a thickness
        for a, b_ in zip(rim_[:-1], rim_[1:]): a, b_ = np.array(a), np.array(b_); e = (b_-a)/np.linalg.norm(b_-a); o = np.cross(e, (0, 0, 1))*(1 if q > 0 else -1)*.05; V2 = []; m = 8; [V2.extend([a+(b_-a)*i/m-o+np.array((0, 0, .16)), a+(b_-a)*i/m-o-np.array((0, 0, .20))]) for i in range(m+1)]; t2 = []; [t2.extend([(2*i, 2*i+1, 2*i+3), (2*i, 2*i+3, 2*i+2)]) for i in range(m)]; L.append(Bit(V2+V2, t2+[(x[0]+2*m+2, x[2]+2*m+2, x[1]+2*m+2) for x in t2], WOOD, '#3a2414', sharp=30))
        gum = lambda u: (-3.25+6.5*u, y1+(.06+.05*math.sin(u*23+q))*q, -.05+.02*math.sin(u*31)); v, t2 = sweep([gum(u) for u in np.linspace(0, 1, 30)], lambda u: .20+.045*math.sin(u*57+q), 12, n=44, cap=True); v, h = bumps(v, normals(v, t2), .12, .028, 4, .9); L.append(Bit(v, t2, WET, mixc(hexc('#8a1f30'), hexc('#d8606a'), h)).less(.6))
        n = 12 if q > 0 else 11
        for i in range(n):
            x = (i-(n-1)/2)*.535; big = (1.28 if i in (2, 3, n-3, n-4) else 1)*(1.0 if q > 0 else .86)*r.uniform(.86, 1.12); ln = .78*big; lean = r.uniform(-.07, .07); L.append(point([(x, y1+.10*q, .02), (x+lean*.4, y1-.28*ln*q, .22), (x+lean, y1-.78*ln*q, .25), (x+lean*1.3, y1-1.18*ln*q, .10)], lambda u: .185*big**.5*(1-u)**.62+.006, BONE, '#9a6f38', '#fff3d6', 12, pow_=.55))
        parts[k] = L; hinge[k] = (0, far, 0)
    V_, t, C = [], [], []; nu, nv = 24, 56 # the throat
    for i in range(nu+1):
        u = i/nu; d = 5.6*u**1.15; rx, ry, p = 3.40*(1-u)+.95*u, 4.84*(1-u)+1.25*u, 5*(1-u)+2*u
        for j in range(nv): a = j/nv*T; ca, sa = math.cos(a), math.sin(a); k = (abs(ca)**p+abs(sa)**p)**(-1/p); wob = 1+(.05*math.sin(u*34+math.sin(a*3))*min(1, u*5)+.035*math.sin(a*13+u*3)*min(1, u*4)); V_.append((rx*k*ca*wob, ry*k*sa*wob-.5*u, -.06-d)); C.append((u, a))
    for i in range(nu):
        for j in range(nv): a = i*nv+j; b_ = i*nv+(j+1) % nv; t += [(a, b_, b_+nv), (a, b_+nv, a+nv)]
    V_, t, C = np.array(V_), np.array(t), np.array(C); n_ = normals(V_, t); t = t if (n_[:, 0]*V_[:, 0]).sum() < 0 else t[:, ::-1]; c = mixc(hexc('#a52f3c'), hexc('#2a0614'), C[:, 0]*1.25); c *= (.62+.5*(.5+.5*np.sin(C[:, 0]*34+np.sin(C[:, 1]*3))))[:, None]; b = Bit(V_, t, WET, c); b.ao = np.clip(1.05-C[:, 0]*.95, .08, 1); parts['throat'] = [b]; hinge['throat'] = (0, 0, 0)
    L = []; coin = spun([(0, .035), (.60, .035), (.68, .075), (.92, .08), (1, .04), (1, -.04), (.92, -.08), (0, -.05)], 18); rr = SEED(8)
    for i in range(64): a, d = rr.uniform(0, T), rr.uniform(0, 1)**.6; M_ = Matrix.Translation((d*2.7*math.cos(a), -2.6+d*1.5*math.sin(a), -1.55-1.0*d+rr.uniform(-.2, .2)))@Matrix.Rotation(rr.uniform(-.8, .8), 4, 'X')@Matrix.Rotation(rr.uniform(-.8, .8), 4, 'Y')@Matrix.Scale(rr.uniform(.30, .40), 4); L.append(Bit(coin[0], coin[1], GOLD, mixc(hexc('#b87a1c'), hexc('#ffd668'), np.full(len(coin[0]), rr.uniform(0, 1))), sharp=40).move(M_))
    for i in range(7): a = rr.uniform(0, T); q, t_ = ball((0, 0, 0), (.24, .20, .26), 7, 4); L.append(Bit(q, t_, GLASS, ('#ff3b4e', '#3bd0ff', '#5cff8a', '#c07bff')[i % 4], .25, sharp=15).move(Matrix.Translation((1.9*math.cos(a), -2.5+1.0*math.sin(a), -1.5))@Matrix.Rotation(a*3, 4, 'X')))
    parts['hoard'] = L; hinge['hoard'] = (0, 0, 0)
    xs = list(np.linspace(0, 7.6, 11)); f = Field((-.5, -1.15, -.34), (8.8, 1.15, .34), .040); x_, y_, z_ = np.moveaxis(f.p, -1, 0); wd = np.interp(x_, [-.3, 0, 2, 5, 6.6], [.80, .92, .88, .70, .58]); body = np.hypot(np.maximum(abs(y_)-wd+.16, 0), z_*1.0)-.16; f.add(np.maximum(body, np.maximum(x_-6.6, -.3-x_)), 0); both(lambda q: f.path([(6.2, .24*q, 0), (6.9, .36*q, 0), (7.6, .58*q, .03), (8.5, .50*q, .10)], lambda u: .24*(1-u)**.75+.02, .10, (1, 1, .62)))
    v, t = f.mesh(); top = v[:, 2] > 0; groove = np.exp(-(v[:, 1]/.07)**2)*step(6.6, 5.6, v[:, 0]); v[:, 2] -= groove*.13*top; rib = np.clip(np.sin(v[:, 0]*8.5-abs(v[:, 1])*5.0), 0, 1)**2*top; v[:, 2] += rib*.050*step(.0, .2, abs(v[:, 1])); v, h = bumps(v, normals(v, t), .10, .018, 5, .9); c = mixc(hexc('#5a1020'), hexc('#a8283a'), rib*.75+h*.2); c = mixc(c, hexc('#3a0a1e'), np.clip(groove*.9+(~top)*.6+step(6.0, 8.0, v[:, 0])*.55, 0, 1)); b = Bit(v, t, WET, c).less(.10); row(parts, hinge, 'tongue', xs, [b])
    occlude(parts, 34, 1.5, own=['throat', 'hoard', 'tongue0']); parts['throat'][0].ao = np.minimum(parts['throat'][0].ao, b.ao.mean()); parts['throat'][0].ao = np.clip(1.05-C[:, 0]*.95, .08, 1); keep('mimic', parts, hinge)
    parts, hinge = {}, {}; v, t = sweep([(x, 0, 0) for x in np.linspace(-.1, 3.4, 9)], lambda u: .17-.05*math.sin(u*3)+.10*max(0, u-.8)*4, 12, 0, 0, 7, (0, 0, 1), True); v, h = bumps(v, normals(v, t), .10, .022, 5, .9); row(parts, hinge, 's', list(np.linspace(0, 3.4, 6)), [Bit(v, t, WET, mixc(hexc('#8a2440'), hexc('#d86a78'), h)).less(.6)]); parts['ball'] = [Bit(*ball((0, 0, 0), .46, 36, 26), 202, '#ffffff', 0)]; w, t_ = ball((0, 0, 0), .52, 28, 18); parts['cap'] = [Bit(w, t_[w[t_][:, :, 2].mean(1) > .02], FLESH, '#7a2038')]; occlude(parts, 24, .5, own=['ball', 'cap', 's0']); keep('mimic-eye', parts, hinge)
    f = Field((-1.1, -1.1, -.2), (1.1, 1.1, .2), .036); p = f.p; rr_ = np.hypot(p[..., 0], p[..., 1]); a = np.arctan2(p[..., 1], p[..., 0]); star = rr_-(.50+.14*np.cos(a*5)); f.add(np.maximum(rr_-.97, abs(p[..., 2])-.075), 0); f.add(np.maximum(abs(rr_-.90)-.07, abs(p[..., 2])-.13), .03); f.add(np.maximum(star, abs(p[..., 2])-.125)*.7, .03); v, t = f.mesh(); keep('mimic-coin', {'c': [Bit(v, t, GOLD, mixc(hexc('#8a5410'), hexc('#ffd668'), step(.07, .13, abs(v[:, 2])))).less(.05)]}, {})
# ---- a book that reads you
def tome():
    parts, hinge = {}, {}; L = []; w, hh = 3.52, 4.94; nx, ny = 10, 14; V_, t = [], [] # what's behind the cover: marbled paper, and boards with a thickness
    for i in range(ny+1):
        for j in range(nx+1): V_.append((-w+2*w*j/nx, -hh+2*hh*i/ny, -.20))
    for i in range(ny):
        for j in range(nx): a = i*(nx+1)+j; t += [(a, a+nx+2, a+nx+1), (a, a+1, a+nx+2)]
    V_ = np.array(V_, float); L.append(Bit(V_, t, PAPER, mixc(hexc('#3a1f4a'), hexc('#8a5a9a'), .5+.5*np.sin(noise3(V_, .8, 3)*22)))); E = [(-w, -hh), (w, -hh), (w, hh), (-w, hh)]
    for a, b_ in zip(E, E[1:]+E[:1]): m = 8; V2 = []; [V2.extend([(a[0]+(b_[0]-a[0])*i/m, a[1]+(b_[1]-a[1])*i/m, .02), (a[0]+(b_[0]-a[0])*i/m, a[1]+(b_[1]-a[1])*i/m, -.20)]) for i in range(m+1)]; t2 = []; [t2.extend([(2*i, 2*i+1, 2*i+3), (2*i, 2*i+3, 2*i+2)]) for i in range(m)]; L.append(Bit(V2, t2, LEATHER, '#2a1420', sharp=30)); L.append(Bit(V2, [(x[0], x[2], x[1]) for x in t2], LEATHER, '#2a1420', sharp=30))
    f = Field((-2.2, -2.0, -.1), (2.2, 2.0, 1.25), .034); f.add(f.ball((0, 0, 0), (1.95, 1.62, .62)), 0) # leather that has grown round an eye
    for i in range(14): a = i/14*T+.2; f.add(f.bone((math.cos(a)*1.25, math.sin(a)*.98, .50), (math.cos(a+.12)*2.02, math.sin(a+.12)*1.72, .0), .15, .05), .16)
    for s_ in (1, -1): f.path([(-1.42, .05*s_, .34), (-.85, .66*s_, .60), (0, .88*s_, .72), (.85, .66*s_, .60), (1.42, .05*s_, .34)], lambda u: .13+.06*math.sin(u*math.pi), .10)
    f.cut(f.ball((0, 0, .42), (1.18, .86, 1.0)), .07); v, t = f.mesh(); m_ = v[:, 2] > -.05; n = normals(v, t); v, h = bumps(v, n, .15, .035, 4, .8); k = bend(v, t, normals(v, t), 1); c = mixc(hexc('#2a0f1c'), hexc('#7a3a44'), .5+.45*k); c = mixc(c, hexc('#b06a5a'), h*.25); L.append(Bit(v, t, LEATHER, c).less(.22)); parts['cover'] = L; hinge['cover'] = (-3.55, 0, 0)
    parts['eye'] = [Bit(*ball((0, 0, 0), .96, 52, 36), 202, '#ffffff', 0)]; hinge['eye'] = (0, 0, .10)
    for b in parts['eye']: b.v[:, 2] += .10
    for s_, k_ in ((1, 'lidU'), (-1, 'lidD')):
        V_, t_ = [], []; A, B = 30, 12
        for i in range(A+1):
            for j in range(B+1): a = i/A*math.pi; b = j/B*math.pi*.5; rr = 1.01+.035*math.sin(j/B*11+i*.5)+.10*math.exp(-(j/2.)**2)*math.sin(a)**.5; V_.append((rr*math.cos(a), s_*rr*math.sin(a)*math.sin(b), rr*math.sin(a)*math.cos(b)))
        for i in range(A):
            for j in range(B): q = i*(B+1)+j; t_ += [(q, q+1, q+B+2), (q, q+B+2, q+B+1)]
        for i in range(A+1): V_.append((.97*math.cos(i/A*math.pi), 0, .97*math.sin(i/A*math.pi)))
        o = (A+1)*(B+1)
        for i in range(A): t_ += [(i*(B+1), (i+1)*(B+1), o+i+1), (i*(B+1), o+i+1, o+i)]
        V_, t_ = np.array(V_), np.array(t_); t_ = t_ if (normals(V_, t_)*V_).sum() > 0 else t_[:, ::-1]; V_, h = bumps(V_, normals(V_, t_), .12, .022, 9, .9); V_[:, 2] += .10; parts[k_] = [Bit(V_, t_, LEATHER, mixc(hexc('#3a1622'), hexc('#8a4448'), h*.7+.1))]; hinge[k_] = (0, 0, .10)
    V_, t = [], [] # the pages that stay: a block with gilt edges
    o = mesh('b', [(x, y, z) for z in (-.9, -.24) for x, y in ((-3.3, -4.7), (3.35, -4.7), (3.35, 4.7), (-3.3, 4.7))], [(4, 5, 6), (4, 6, 7), (0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6)]); v, t = blend(o); bpy.data.objects.remove(o); parts['block'] = [Bit(v, t, PAPER, '#e6d3a4', sharp=30)]; hinge['block'] = (0, 0, 0)
    for i, y in enumerate((2.55, -2.55)): # two straps with a buckle that bites
        L = []; v, t = sweep([(3.72, y, -.22), (3.74, y, .02), (3.50, y, .19), (2.7, y, .19), (1.75, y, .17)], lambda u: .30, 4, n=20, up=(0, 1, 0), cap=True); v = v.copy(); c_ = np.array((2.9, y, 0)); v[:, 1] = y+np.clip((v[:, 1]-y)*1.25, -.27, .27); mid = np.array(arc([(3.72, y, -.22), (3.74, y, .02), (3.50, y, .19), (2.7, y, .19), (1.75, y, .17)], 60)); d, j = cKDTree(mid[:, [0, 2]]).query(v[:, [0, 2]]); rel = v[:, [0, 2]]-mid[j][:, [0, 2]]; v[:, [0, 2]] = mid[j][:, [0, 2]]+rel*.22; L.append(Bit(v, t, LEATHER, '#4a2430', sharp=40)); g = Field((1.15, y-.62, -.05), (2.5, y+.62, .62), .028); g.add(np.maximum(g.ball((1.80, y, .12), (.56, .46, .26)), -.06-g.p[..., 2]), 0); both(lambda q: g.path([(1.55, y+.26*q, .24), (1.25, y+.34*q, .30), (1.20, y+.08*q, .22)], lambda u: .085-.03*u, .05)); g.cut(g.ball((1.84, y, .40), (.24, .18, .15)), .04); v, t = g.mesh(); k = bend(v, t, normals(v, t), 1); L.append(Bit(v, t, GOLD, mixc(hexc('#6a3f10'), hexc('#ffd36e'), .5+.5*k)).less(.16)); q_, t_ = ball((1.84, y, .30), (.19, .15, .14), 10, 6); L.append(Bit(q_, t_, GLASS, '#a06bff', .6, sharp=18)); parts[f'clasp{i}'] = L; hinge[f'clasp{i}'] = (3.72, y, 0)
    L = []; spine_ = lambda y: [(-3.56, y, -.18), (-3.82, y, -.02), (-3.66, y, .16), (-3.3, y, .17), (-2.95, y, .05)]
    for y in (-3.9, -1.95, 0, 1.95, 3.9): v, t = sweep(spine_(y), lambda u: .15*(1-.5*abs(2*u-1)**3), 12, n=9, up=(0, 1, 0), cap=True); L.append(Bit(v, t, GOLD if y in (-3.9, 3.9) else LEATHER, '#c98a2a' if y in (-3.9, 3.9) else '#5a2c38'))
    parts['spine'] = L; hinge['spine'] = (-3.55, 0, 0); occlude(parts, 34, .7, own=['block', 'eye']); parts['eye'][0].ao[:] = 1; parts['block'][0].ao[:] = .8; keep('tome', parts, hinge)
    parts, hinge = {}, {}; nx, ny = 15, 7; V_, t = [], []; r = SEED(3)
    for i in range(nx+1):
        for j in range(ny+1): x, y = 6.6*i/nx, -4.6+9.2*j/ny; V_.append((x-(.10*r.uniform() if i == nx else 0), y+(r.uniform(-.08, .08) if j in (0, ny) else 0), .05*math.sin(x*1.1+y*.6)))
    for i in range(nx):
        for j in range(ny): a = i*(ny+1)+j; t += [(a, a+ny+1, a+ny+2), (a, a+ny+2, a+1)]
    V_ = np.array(V_); ed = np.minimum(np.minimum(6.6-V_[:, 0], 4.6-abs(V_[:, 1])), 9); b = Bit(V_, t, PAPER, mixc(hexc('#a8813f'), hexc('#efdfb6'), step(-.1, .9, ed)), thin=.75); row(parts, hinge, 'p', [0, 1.5, 3.0, 4.7], [b]); keep('tome-page', parts, hinge, lods=((1, ''), (1, '-m'), (1, '-s')))
# ---- a whale that leaps through a porthole, and the moon that pulls it
def curve(xs, ys):
    from scipy.interpolate import PchipInterpolator
    f = PchipInterpolator(xs, ys); return lambda x: f(np.clip(x, xs[0], xs[-1]))
def whale():
    """Lies along x, its nose at 6. Its back is up (z), its throat is folded like a fan."""
    parts, hinge = {}, {}; X_ = [0, .35, .9, 1.6, 2.3, 3.0, 3.7, 4.3, 4.8, 5.25, 5.65, 5.95, 6.12]
    top = curve(X_, [.10, .17, .22, .31, .47, .63, .72, .70, .60, .46, .32, .20, .05]); low = curve(X_, [.09, .16, .22, .32, .50, .72, .88, .92, .86, .72, .52, .30, .06]); wide = curve(X_, [.07, .12, .16, .27, .46, .66, .78, .79, .73, .62, .47, .29, .05]); mid = curve(X_, [.02, .03, .03, .0, -.02, -.02, 0, .02, .03, .04, .03, .0, -.02])
    f = Field((-.15, -1.0, -1.15), (6.35, 1.0, 1.0), .034); x, y, z = np.moveaxis(f.p, -1, 0); zc = z-mid(x); h_ = np.where(zc > 0, top(x), low(x)); w_ = wide(x); e = np.where(zc > 0, 2.0, 2.25); k0 = (abs(y/w_)**e+abs(zc/h_)**e)**(1/e); d = (k0-1)*np.minimum(w_, h_)*.92; d = np.maximum(d, np.maximum(x-6.12, -.05-x)); f.add(d, 0)
    for i, a in enumerate(np.linspace(0, 1, 12)): f.add(f.ball((3.95+1.95*a, 0, float(mid(3.95+1.95*a)+top(3.95+1.95*a))-.03), (.20, .09-.05*a, .065)), .10) # the ridge on its nose
    f.path([(1.95, 0, .36), (1.78, 0, .60), (1.52, 0, .62)], lambda u: .13-.085*u, .20, (1, .42, 1)) # a small fin on its back
    for i in range(6): f.add(f.ball((1.42-.20*i, 0, float(mid(1.42-.20*i)+top(1.42-.20*i))-.005), (.07, .05, .045)), .06)
    both(lambda q: f.add(f.ball((4.52, .69*q, -.10), (.15, .08, .12)), .09)); both(lambda q: f.cut(f.ball((4.55, .785*q, -.10), (.075, .07, .06)), .025)) # where its eyes are
    f.cut(f.bone((4.30, -.055, .78), (4.16, -.055, .78), .030), .05); f.cut(f.bone((4.30, .055, .78), (4.16, .055, .78), .030), .05) # two holes to breathe through
    v, t = f.mesh(); n = normals(v, t); X1, Y1 = v[:, 0], v[:, 1]; Z1 = v[:, 2]-mid(X1); an = np.arctan2(abs(Y1)/wide(X1), -Z1/np.where(Z1 > 0, top(X1), low(X1))) # 0 is its belly, pi its back
    lip = np.interp(X1, [4.35, 4.62, 5.0, 5.5, 6.1], [-.42, -.19, .02, .10, .05]); ld = Z1-lip*np.where(lip > 0, top(X1)*1.25, low(X1)*1.0); mouth = np.exp(-(ld/.034)**2)*step(4.30, 4.55, X1); lipv = step(.0, .10, ld)*np.exp(-np.maximum(ld, 0)/.11)*step(4.5, 4.8, X1); v = v-n*(mouth*.062)[:, None]+n*(lipv*.022)[:, None]
    throat = step(2.55, 3.15, X1)*step(6.02, 5.75, X1)*step(1.62, 1.30, an)*np.where(X1 > 4.4, step(-.02, -.10, ld), 1); ph = an*wide(X1)/wide(3.9)**.5*15.5; pleat = .5+.5*np.cos(ph); v = v-n*(throat*(1-pleat)**1.6*.060)[:, None]
    n = normals(v, t); r = SEED(5); knobs = [(5.95-.20*i, q*(.02+.052*i+.02*(i % 2)), None) for i in range(7) for q in (1, -1)]+[(5.85-.24*i, q*(.10+.082*i), None) for i in range(5) for q in (1, -1)]+[(5.80-.19*i, .42*q*(.35+.5*i/6), 'low') for i in range(6) for q in (1, -1)]; kn = np.zeros(len(v)); tr = cKDTree(v)
    for a, b_, s_ in knobs: # the bumps whales have on their heads, one hair in each
        W_ = float(wide(a)); c_ = float(mid(a)); zz = (float(top(a))*math.sqrt(max(0, 1-min(1, abs(b_)/W_)**2)) if s_ is None else -float(low(a))*.10); q = np.array((a, b_ if s_ is None else math.copysign(W_*.985, b_), c_+zz)); i = tr.query(q)[1]; dd = np.linalg.norm(v-v[i], axis=1); kn = np.maximum(kn, np.clip(1-(dd/.082)**2, 0, 1)**1.3)
    v = v+n*(kn*.050)[:, None]; n = normals(v, t); v = v+n*(.012*(noise3(v, 2.6, 3)-.5)*2*(1-throat))[:, None]; k = bend(v, t, normals(v, t), 1); dark, blue, pale, cream = hexc('#0b1d2b'), hexc('#1f4a61'), hexc('#a9b7b4'), hexc('#efe6d2')
    edge = an+.30*(noise3(v, 1.5, 11)-.5)+.10*(noise3(v, 5, 12)-.5); up_ = step(1.28, 1.62, edge+np.where(X1 > 4.4, .32*step(4.4, 5.2, X1), 0)); c = mixc(mixc(cream, pale, noise3(v, 1.2, 9)*.9), mixc(blue, dark, step(1.6, 2.7, an)*.85+.2*noise3(v, 1.1, 4)), up_); c = mixc(c, hexc('#3c6b7c'), step(.52, .80, noise3(v, 2.1, 21))*up_*.35); c = mixc(c, hexc('#0d2733'), throat*(1-pleat)**1.4*.78); c = mixc(c, hexc('#08131b'), mouth*.85); c = mixc(c, hexc('#4d8494'), kn*.45*up_); c *= (.72+.42*np.clip(.5+k*.5, 0, 1))[:, None]
    for i in range(16): # old scratches
        a = r.uniform(.8, 5.0); u0 = r.uniform(1.5, 2.7); sl = r.uniform(-.5, .5); ln = r.uniform(.25, .75); q = (X1-a); on = np.exp(-((an-u0-q*sl-.05*np.sin(q*6))/.020)**2)*(abs(q) < ln)*(1-(q/ln)**2)*(Y1*(1 if i % 2 else -1) > 0); c = mixc(c, hexc('#9ab6bb'), on*.55)
    body = Bit(v, t, WET, c).less(.34); L = [body]
    for q in (1, -1): w, t_ = ball((0, 0, 0), .070, 14, 10); i = tr.query((4.55, .745*q, -.10))[1]; L.append(Bit(w[:, [1, 0, 2]] if False else w, t_, 12, '#0b1016').move(Matrix.Translation(Vector(v[i])+Vector((0, -.022*q, 0))))) # dark and shiny
    for i in range(34): # barnacles on its chin and along its jaw
        a = r.uniform(5.0, 5.95) if i < 20 else r.uniform(4.2, 5.4); b_ = r.uniform(.15, .95)*(1 if i % 2 else -1); q = np.array((a, float(wide(a))*b_, float(mid(a))-float(low(a))*math.sqrt(1-b_*b_))); j = tr.query(q)[1]; s_ = r.uniform(.030, .058); w, t_ = spun([(1.0, -.3), (.78, .55), (.50, .72), (.34, .60), (.20, .25), (0, .15)], 9); w = w*s_; nn = Vector(n[j]); L.append(Bit(w, t_, BONE, mixc(hexc('#5d6a60'), hexc('#e6dcc4'), step(0, .6, w[:, 2]/s_)), sharp=50).move(Matrix.Translation(Vector(v[j]))@nn.to_track_quat('Z', 'Y').to_matrix().to_4x4()))
    def fluke(q, f2): f2.path([(.30, .0, 0), (.12, .34*q, .0), (-.10, .80*q, .02), (-.42, 1.20*q, .05), (-.78, 1.46*q, .09)], lambda u: .165*(1-u)**.75+.028, .14, (1, 1, .38)); f2.path([(-.02, .12*q, 0), (-.22, .50*q, .01), (-.48, .92*q, .03)], lambda u: .20-.09*u, .14, (1, 1, .24))
    f2 = Field((-1.05, -1.65, -.25), (1.0, 1.65, .32), .030); f2.add(f2.bone((.85, 0, .02), (.10, 0, .0), .05, .135, (1, 1, .95)), 0); both(lambda q: fluke(q, f2)); f2.cut(f2.ball((-.42, 0, 0), (.34, .075, .3)), .05)
    for i in range(7): both(lambda q: f2.cut(f2.ball((-.40-.060*i, (.24+.19*i)*q, .02), (.085, .035, .2)), .03))
    v2, t2 = f2.mesh(); n2 = normals(v2, t2); rib = .5+.5*np.cos((abs(v2[:, 1])*1.0-v2[:, 0]*.6)*24); v2 = v2+n2*(.010*rib)[:, None]; low_ = step(.0, -.3, n2[:, 2]); c2 = mixc(mixc(blue, dark, .55+.4*noise3(v2, 2, 3)), mixc(cream, dark, step(.52, .72, noise3(v2, 2.4, 6)+.25*step(.9, 1.5, abs(v2[:, 1])))), low_); c2 = mixc(c2, hexc('#6fa3ad'), step(-.30, -.9, v2[:, 0]-abs(v2[:, 1])*.1)*.35); L.append(Bit(v2, t2, WET, c2*(.78+.3*rib)[:, None], thin=.35*step(.16, .03, abs(v2[:, 2]))).less(.42))
    row(parts, hinge, 'b', list(np.linspace(0, 6, 9)), L)
    for q, name in ((1, 'finL'), (-1, 'finR')): # arms as long as a third of the whale, with knobs along the front
        f3 = Field((-1.05, -.25, -.22), (.55, 2.75, .22), .030); pts = [(0, -.1, 0), (.05, .45, 0), (-.06, 1.05, .0), (-.28, 1.65, .0), (-.66, 2.30, .0)]; f3.path(pts, lambda u: .21*(1-.78*u**1.3)+.018, .08, (1, 1, .40)); A_ = arc(pts, 12)
        for i in range(10): a = A_[4+int(i*4.1)]; f3.add(f3.ball((a[0]+.165*(1-.70*i/9), a[1], 0), (.075-.030*i/9, .085-.032*i/9, .058-.02*i/9)), .05)
        v3, t3 = f3.mesh(); v3, h3 = bumps(v3, normals(v3, t3), .07, .008, 7, .9); n3 = normals(v3, t3); under = step(.10, -.25, n3[:, 2]); mot = noise3(v3, 2.2, 31); c3 = mixc(mixc(blue, dark, .5), cream, np.clip(step(.50, .62, mot)*.55+step(1.1, 2.3, v3[:, 1])*.35, 0, .85)); c3 = mixc(c3, mixc(cream, pale, mot), under); v3[:, 1] *= q; t3 = t3 if q > 0 else t3[:, ::-1]; parts[name] = [Bit(v3, t3, WET, c3, thin=.15).less(.30)]
        for i in range(9): a = A_[6+int(i*4)]; w, t_ = spun([(1.0, -.3), (.78, .55), (.50, .72), (.34, .60), (.20, .25), (0, .15)], 7); s_ = .040-.0016*i; parts[name].append(Bit(w*s_, t_, BONE, '#d9cfb8', sharp=50).move(Matrix.Translation((a[0]+.20*(1-.70*i/9), a[1]*q, .035))))
        hinge[name] = (0, 0, 0)
    far_ = {k: [p.copy().move(Matrix.Translation((4.05, .62 if k == 'finL' else -.62, -.38))) if k.startswith('fin') else p for p in l] for k, l in parts.items()}; occlude(far_, 30, .8)
    for k in ('finL', 'finR'):
        for p, q in zip(parts[k], far_[k]): p.ao = q.ao
    for p in (body, L[-1]): x_ = p.v[:, 0]; p.ao = np.maximum(p.ao, .72*step(1.5, .9, x_)*step(-.25, .0, x_)) # where the tail goes into the body it's one piece
    keep('tide-whale', parts, hinge, most=(13000, 4600))
def tide():
    parts, hinge = {}, {}; R_ = 2.42; gold, old_ = hexc('#f0b76a'), hexc('#7a4a1c')
    # the rim of the window: bolted down, worn bright where hands have been
    prof = [(R_-.02, -.20), (R_-.02, .30), (R_+.03, .38), (R_+.10, .38), (R_+.15, .30), (R_+.15, .20), (R_+.55, .20), (R_+.55, .27), (R_+.60, .32), (R_+.68, .30), (R_+.74, .18), (R_+.76, -.06)]; v, t = spun(prof, 132); t = t if normals(v, t)[:, 2].mean() > 0 else t[:, ::-1]; L = [Bit(v, t, BRASS, mixc(old_, gold, step(.10, .36, v[:, 2])), sharp=38)]
    for i in range(96): a = i/96*T; M_ = Matrix.Rotation(a, 4, 'Z')@Matrix.Translation((R_+.665, 0, .285))@Matrix.Rotation(.62, 4, 'X'); w, t_ = ball((0, 0, 0), (.058, .100, .060), 6, 4); L.append(Bit(w, t_, BRASS, mixc(old_, gold, step(-.03, .05, w[:, 2]))).move(M_)) # a rope of brass round the outside
    parts['ring'] = L; hinge['ring'] = (0, 0, 0)
    L = []; v, t = spun([(R_+.16, .18), (R_+.16, .245), (R_+.54, .245), (R_+.54, .18)], 132); t = t if normals(v, t)[:, 2].mean() > 0 else t[:, ::-1]; L.append(Bit(v, t, 12 if False else OBSID, '#15394a', sharp=30)) # a dial that turns in it, with eight moons
    for i in range(8):
        a = i/8*T; M_ = Matrix.Rotation(a, 4, 'Z')@Matrix.Translation((R_+.35, 0, .235)); w, t_ = spun([(.175, -.04), (.175, .05), (.150, .075), (.128, .058)], 30); L.append(Bit(w, t_ if normals(w, t_)[:, 2].mean() > 0 else t_[:, ::-1], BRASS, '#f0b76a', sharp=40).move(M_)); w, t_ = ball((0, 0, .0), (.135, .135, .052), 26, 9); g = t_[w[t_][:, :, 2].mean(1) > .004]; L.append(Bit(w, g, PEARL, '#ffeac5').move(M_))
        for j in (-1, 0, 1): b_ = a+(j*.20+T/16); w, t_ = ball((0, 0, 0), (.042 if j == 0 else .024,)*2+(.03,), 8, 5); L.append(Bit(w, t_, BRASS, '#f0b76a').move(Matrix.Rotation(b_, 4, 'Z')@Matrix.Translation((R_+.35, 0, .245))))
    parts['dial'] = L; hinge['dial'] = (0, 0, 0); L = []
    for a, b_, c_ in ((.84, .105, .15), (1.00, .062, .13), (1.10, .034, .12)): w, t_ = ball((0, R_+a, c_), (b_, b_, b_*.8), 14, 9); L.append(Bit(w, t_, BRASS, '#ffd08a')) # what points at the moon of the day
    for a in (math.pi, 0): # a hinge on one side, a bolt on the other
        M_ = Matrix.Rotation(a, 4, 'Z')@Matrix.Translation((R_+.86, 0, .10))
        if a: 
            for j in (-1, 0, 1): w, t_ = spun([(0, -.14), (.11, -.14), (.125, -.11), (.125, .11), (.11, .14), (0, .14)], 14); L.append(Bit(w, t_, BRASS, '#d69c52' if j else '#f0b76a', sharp=35).move(M_@Matrix.Translation((0, j*.30, .06))@Matrix.Rotation(math.pi/2, 4, 'X')))
        else:
            g = Field((-.3, -.55, -.12), (.3, .55, .36), .030); g.add(g.bone((0, -.30, .14), (0, .30, .14), .062), 0); both(lambda q: g.add(g.ball((0, .36*q, .15), (.10, .13, .085)), .05)); g.add(g.ball((0, 0, .12), (.13, .13, .15)), .05); v, t = g.mesh(); L.append(Bit(v, t, BRASS, mixc(old_, gold, step(.0, .25, v[:, 2]))).less(.35).move(M_@Matrix.Rotation(.5, 4, 'Z')))
    parts['fit'] = L; hinge['fit'] = (0, 0, 0)
    # the sea comes out of the window and over the frame: three breakers, one in front of the other
    deep_, glass, light_, foam = hexc('#04202e'), hexc('#12798a'), hexc('#7fe3d2'), hexc('#f6f3e6')
    def breaker(line_, rad, under, seed, z0, lift, froth, thick=.17):
        from skimage.draw import polygon as fill; from scipy.ndimage import distance_transform_edt as edt
        r = SEED(seed); P_ = np.array(arc([(x, y, 0) for x, y in line_], 24))[:, :2]; N = len(P_); q = np.linspace(0, 1, N); R1 = np.interp(q, np.linspace(0, 1, len(rad)), rad); d = np.gradient(P_, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); nr = np.stack([d[:, 1], -d[:, 0]], 1); turn = (d[:-1, 0]*d[1:, 1]-d[:-1, 1]*d[1:, 0]).sum(); nr = nr if turn > 0 else -nr # nr looks away from what it curls round
        h_ = .030; pad = .5; lo = np.minimum(P_.min(0), np.min(under, 0))-max(rad)*.2-pad; hi = np.maximum(P_.max(0), np.max(under, 0))+max(rad)*.2+pad; gx = np.arange(lo[0], hi[0], h_); gy = np.arange(lo[1], hi[1], h_); GX, GY = np.meshgrid(gx, gy, indexing='ij'); G = np.stack([GX.ravel(), GY.ravel()], 1); tr = cKDTree(P_); D, I = tr.query(G); e = ((G-P_[I])*nr[I]).sum(1); rope = (D-R1[I]).reshape(GX.shape); e = e.reshape(GX.shape); Q_ = q[I].reshape(GX.shape); RR = R1[I].reshape(GX.shape); D = D.reshape(GX.shape)
        U_ = np.array(under); m = np.zeros(GX.shape, bool); a, b_ = fill((U_[:, 0]-lo[0])/h_, (U_[:, 1]-lo[1])/h_, GX.shape); m[a, b_] = True; mass = gaussian_filter((edt(~m)-edt(m))*h_, 2.2); k_ = np.clip(.5+.5*(mass-rope)/.25, 0, 1); sil = mass*(1-k_)+rope*k_-.25*k_*(1-k_); inn = step(.10, -.25, rope)
        flow = np.where(rope < .05, e/np.maximum(RR, .05)*1.0, 1.0*np.sign(e)*(1+(D-RR)/.52)); g1 = .5+.5*np.cos(flow*8.2+4.5*Q_+.5*np.sin(Q_*19+flow*2)); g2 = .5+.5*np.cos(flow*19.+9*Q_); gr = .72*g1**.8+.28*g2; dome = np.sqrt(np.clip(1-(D/np.maximum(RR, .04))**2, 0, 1)); zc = z0+lift*Q_**1.5*inn; th = np.maximum(thick*np.clip(-mass/.16, 0, 1)**.5, dome*RR*.58); th = gaussian_filter(th, 1.5); up_ = zc+th*(1-.24*(1-gr))+.030*gr; dn = zc-np.minimum(th, .22)-.10
        zs = np.arange(z0-.5, z0+lift+max(rad)*.62+.25, h_); F_ = np.maximum(np.maximum(sil[..., None], zs-up_[..., None]), dn[..., None]-zs); from skimage.measure import marching_cubes as mc; v, t, _, _ = mc(F_, 0, spacing=(h_,)*3); v = v+np.array((lo[0], lo[1], zs[0])); vol = (v[t[:, 0]]*np.cross(v[t[:, 1]], v[t[:, 2]])).sum(); t = t if vol > 0 else t[:, ::-1]
        from scipy.ndimage import map_coordinates as mp; at = lambda A_: mp(A_, np.stack([(v[:, 0]-lo[0])/h_, (v[:, 1]-lo[1])/h_]), order=1, mode='nearest'); g, qq, ss, rp, ee = at(gr), at(Q_), at(sil), at(rope), at(e/np.maximum(RR, .05)); depth = np.clip((v[:, 1]-lo[1]-pad)/max(1e-3, P_[:, 1].max()-lo[1]-pad), 0, 1); k = step(.0, .9, depth)*.75+step(.1, -.3, rp)*.25; c = mixc(deep_, glass, k); c = mixc(c, light_, g**2.4*(.10+.55*k*k)); c = mixc(c, deep_, (1-g)**1.6*.72); rim = step(-.085, -.015, ss+.035*(noise3(v, 4, seed)-.5))*np.where(rp < .1, step(-.35, .25, ee)*step(.12, .35, qq), .55); tip = step(.93, 1.0, qq)*(rp < .1); c = mixc(c, foam, np.clip(rim+tip, 0, 1)*.95); L = [Bit(v, t, WET, c, thin=.45).less(.16)]
        fz = lambda x, y: float(np.interp(0, [0, 1], [mp(up_, [[(x-lo[0])/h_], [(y-lo[1])/h_]], order=1, mode='nearest')[0]]*2)); E_ = lambda k, o: P_[k]+nr[k]*R1[k]*o
        f = Field((lo[0], lo[1], z0-.25), (hi[0], hi[1], z0+lift+max(rad)*.62+.45), .030)
        for m_ in range(froth): # froth on the outside of the curl; here and there it reaches out like a little hand
            u = .20+.80*r.uniform()**.75; k = min(N-1, int(u*(N-1))); o = r.uniform(.80, 1.06); b_ = E_(k, o); s_ = r.uniform(.026, .078)*(.75+.45*u); z = z0+lift*q[k]**1.5+max(.02, R1[k]*.40*math.sqrt(max(0, 1-min(1, o)**2)))+r.uniform(.0, .06); f.add(f.ball((b_[0], b_[1], z), (s_*1.12, s_*1.12, s_)), .028)
            if m_ % 4 == 0: w_ = nr[k]*r.uniform(.05, .16)+d[k]*r.uniform(.10, .26); e_ = b_+w_; e2 = e_+d[k]*r.uniform(.04, .14)-nr[k]*r.uniform(.02, .08); f.path([(b_[0], b_[1], z), (e_[0], e_[1], z+.04), (e2[0], e2[1], z+.03)], lambda y_: s_*.62*(1-.62*y_), .03)
            if m_ % 7 == 0: w_ = b_+nr[k]*r.uniform(.18, .42)+d[k]*r.uniform(.1, .5); s2 = r.uniform(.022, .046); L.append(Bit(*ball((w_[0], w_[1], z+r.uniform(.0, .22)), (s2, s2, s2), 8, 5), PAPER, foam, thin=.4))
        v, t_ = f.mesh(); nn = normals(v, t_); L.append(Bit(v, t_, PAPER, mixc(hexc('#8fcfc8'), foam, step(-.6, .55, nn[:, 2])), thin=.5).less(.24)); return L
    W_ = [([(-3.30, -3.9), (-3.42, -3.05), (-3.16, -2.15), (-2.52, -1.58), (-1.78, -1.55), (-1.34, -2.02), (-1.58, -2.42), (-1.96, -2.34)], [.42, .50, .52, .44, .33, .22, .13, .05], [(-3.72, -4.97), (-3.78, -3.2), (-3.2, -2.3), (-2.72, -2.55), (-2.15, -3.05), (-1.1, -3.42), (.3, -3.62), (1.6, -3.95), (1.7, -4.97)], 21, .22, .34, 150),
        ([(3.32, -4.2), (3.46, -3.55), (3.24, -2.88), (2.72, -2.50), (2.16, -2.58), (1.90, -2.98), (2.12, -3.24), (2.40, -3.12)], [.34, .42, .43, .35, .26, .17, .10, .04], [(3.74, -4.97), (3.80, -3.7), (3.3, -3.0), (2.85, -3.20), (2.3, -3.66), (1.2, -3.95), (-.3, -4.12), (-1.5, -4.35), (-1.6, -4.97)], 22, .40, .30, 125),
        ([(-1.9, -4.35), (-1.25, -4.02), (-.55, -3.72), (.05, -3.66), (.42, -3.92), (.24, -4.14), (-.02, -4.08)], [.16, .24, .28, .22, .14, .08, .03], [(-3.4, -4.97), (-3.0, -4.60), (-1.9, -4.35), (-.8, -4.05), (.2, -4.20), (1.3, -4.42), (2.6, -4.62), (3.4, -4.97)], 23, .56, .20, 90)]
    for i, w_ in enumerate(W_): parts[f'wave{i}'] = breaker(*w_); hinge[f'wave{i}'] = ((-2.6, -3.9, 0), (2.5, -4.1, 0), (0, -4.5, 0))[i]
    occlude(parts, 34, .8, own=['dial']); parts['dial'][0].ao[:] = .9
    for p in parts['ring']+parts['fit']: g = step(.80, .35, p.ao)*(.35+.65*noise3(p.v, 1.8, 40))+.55*step(.60, .74, noise3(p.v, 1.1, 41)); p.c = mixc(p.c, hexc('#4f8f7c'), np.clip(g, 0, .85)) # green where the salt got to it
    keep('tide', parts, hinge, most=(17000, 5600))
if __name__ == '__main__': globals()[ID]()
