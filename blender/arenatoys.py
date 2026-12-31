"""The things to play with on the table of every arena: three each, with parts that move.
Each is one mesh with its light baked into one picture; moving parts are cut out afterwards and hang on their own hinge.
Usage: python arenatoys.py OUT_DIR ID [size] [samples] [only]      LOOK=1 also makes a picture of all three"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); A0 = sys.argv[1:]; sys.argv = [sys.argv[0], A0[0], A0[1], 'none']; __name__ = 'part'
exec(open(os.path.join(HERE, 'arenas.py')).read())
import json, bmesh
from mathutils import Matrix
from mathutils.bvhtree import BVHTree
SIZE = int(A0[2]) if len(A0) > 2 else 1024; SPP = int(A0[3]) if len(A0) > 3 else 64; ONLY = A0[4].split(',') if len(A0) > 4 else None; FL = []; HINGE = {}
def soft(m, k=.4): next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Metallic'].default_value = k; return m # baked metal must not be a mirror
def part(name, pivot, make):
    have = set(bpy.data.objects); make(); HINGE[name] = tuple(pivot)
    for o in bpy.data.objects:
        if o not in have: o['part'] = name
def sph(m, loc, sc, seg=20, rot=(0, 0, 0)): return fit(smooth(prim('uv_sphere', m, radius=1, segments=seg, ring_count=max(6, seg*5//8)), 180), loc, sc if hasattr(sc, '__len__') else (sc,)*3, rot)
def turn(prof, m, loc=(0, 0, 0), seg=28, sm=50, sc=(1, 1, 1), rot=(0, 0, 0)): return fit(smooth(lathe('t', prof, seg, m, False), sm), loc, sc, rot)
def stone_(m, seed, loc, w, z=.7): return fit(smooth(rock(m, seed, 1, 2), 35), loc, (w, w, w*z), (0, 0, seed))
gold2 = soft(metal('gold2', '#f7c765', '#b57a2a', .3)); COIN = [(0, .05), (.68, .05), (.74, .1), (.93, .1), (1, .05), (1, -.05), (.93, -.1), (0, -.1)]
def mcoin(x, y, z, rot=(0, 0, 0), r=.4): return fit(smooth(lathe('co', COIN, 16, gold2, False), 40), (x, y, z), (r,)*3, rot)

# ---- the forge
def brazier():
    ir = soft(metal('ir', '#94857a', '#3a302e', .42, 5)); cop = soft(metal('cp', '#f0a058', '#9a4a24', .3)); coal = cracked('coal', '#120c0a', '#3a2c28', '#ff5a10', 2.4, 9, .16); ash = plain('ash', '#ff7a20', 1, 0, 3.2, '#ff6414')
    turn([(0, .75), (.9, .8), (1.5, 1.12), (1.8, 1.7), (1.95, 1.7), (1.95, 1.6), (1.68, .98), (1.0, .55), (0, .48)], ir, seg=40); ring('rim', [(1.84, 1.66), (2.06, 1.68), (2.06, 1.84), (1.84, 1.86)], 40, cop); ring('belt', [(1.72, 1.12), (1.82, 1.14), (1.86, 1.24), (1.8, 1.26)], 40, cop)
    prim('cylinder', ash, radius=1.6, depth=.1, vertices=28, location=(0, 0, 1.28))
    for i in range(3): a = i*T/3+math.pi/2; curve([at(a, 1.2, .8), at(a, 1.75, .78), at(a, 1.95, .5), at(a, 1.72, .2), at(a, 1.95, .06), at(a, 2.2, .1)], .13, ir, 2, lambda t: 1.25-.4*t); sph(cop, at(a, 1.72, .86), .2, 14)
    for i in range(34): d = 1.55*math.sqrt((i+.5)/34); a = i*2.4; stone_(coal, i, at(a, d, 1.42+.34*(1-(d/1.55)**2)), R.uniform(.24, .4), .85)
    for i in range(12): a = (i+.5)*T/12; sph(cop, at(a, 1.98, 1.75), .09, 8)
    for x, y, r in ((0, 0, 1.05), (.72, .3, .8), (-.68, .42, .84), (.18, -.8, .82), (-.62, -.56, .66), (.86, -.5, .58)): FL.append((x, y, 1.7, r)); point((x*.8, y*.8, 2.6), '#ff9a4a', 26, .3)
def anvil():
    ir = soft(metal('ir', '#8d8c94', '#3c3b42', .34, 4), .35); w = wood('stump', '#1a0e07', '#4a2c16', '#7a5230', .7, (3, 3, .5)); band = soft(metal('bd', '#77706e', '#2e2928', .45, 6)); hot = plain('hot', '#ff8a30', .6, 0, 4.5, '#ff6a14'); hand = wood('hand', '#2a1409', '#6b3f1e', '#a06a38', .5, (.6, 6, 6))
    o = turn([(0, 1.05), (1.2, 1.05), (1.3, .98), (1.26, .5), (1.4, .1), (1.42, 0), (0, 0)], w, seg=26); 
    for v in o.data.vertices: a = math.atan2(v.co.y, v.co.x); k = 1+.05*math.sin(a*5)+.03*math.sin(a*11); v.co.x *= k; v.co.y *= k
    for z in (.25, .78): ring('b', [(1.3, z), (1.42, z), (1.42, z+.14), (1.3, z+.14)], 26, band)
    box(ir, (0, 0, 1.17), (1.9, 1.15, .24), b=.06); box(ir, (0, 0, 1.45), (1.05, .62, .5), b=.14); box(ir, (.1, 0, 1.86), (2.0, .82, .42), b=.05); o = turn([(.4, 0), (.36, .3), (.24, .75), (.06, 1.15), (0, 1.18)], ir, seg=20); fit(o, (-.88, 0, 1.9), (.52, 1, 1), (0, -math.pi/2-.12, 0)); box(ir, (.98, 0, 1.74), (.5, .5, .22), b=.05)
    # a sword, still glowing
    mesh('blade', [(-1.6, -.42, 2.1), (-1.0, -.62, 2.1), (1.35, -.05, 2.1), (1.42, .1, 2.1), (1.27, .1, 2.1), (-1.12, -.36, 2.1), (-1.6, -.42, 2.13), (-1.05, -.49, 2.17), (1.35, .04, 2.17)], [(0, 1, 7, 6), (1, 2, 8, 7), (2, 3, 8), (3, 4, 8), (4, 5, 7, 8), (5, 0, 6, 7)], hot); point((0, -.3, 2.6), '#ff7a24', 30, .3)
    def ham(): curve([(.42, -.2, 2.62), (1.5, -.26, 2.66), (2.35, -.3, 2.62)], .085, hand, 2); box(ir, (.36, -.2, 2.62), (.46, .5, .78), b=.07); box(gold2, (.36, -.2, 2.62), (.5, .54, .14), b=.03); sph(gold2, (2.38, -.3, 2.62), .13, 12)
    part('hammer', (2.35, -.3, 2.62), ham); box(band, (-.55, 1.75, .06), (1.7, .2, .1), (0, 0, .4)); mcoin(1.7, -1.05, .05); mcoin(1.5, 1.2, .05); box(ir, (-1.75, -.9, .14), (.8, .3, .26), (0, 0, .7), .05)
def egg():
    ch = stoneb('ch', '#141012', '#4a3e3e', 2); hotr = cracked('hr', '#120c0a', '#33262a', '#ff5a10', 1.6, 6, .1); bone = stoneb('bone', '#8f7c60', '#e2d3b4', 2.2)
    for i in range(22): a = i*T/22+R.uniform(-.1, .1); k = 1.42+R.uniform(-.1, .45); stone_(hotr if i % 3 == 0 else ch, i+3, at(a, k, .26+.1*R.random()), R.uniform(.34, .58), .8)
    for i in range(18): a = R.uniform(0, T); mcoin(*at(a, R.uniform(.8, 1.95), .16+.3*R.random()), (R.uniform(-.7, .7), R.uniform(-.7, .7), 0), R.uniform(.28, .38))
    for i in range(7): a = R.uniform(0, T); curve([at(a, 1.2, .5), at(a+.25, 1.7, .5), at(a+.5, 1.95, .24)], .07, bone, 1); 
    sph(ch, (0, 0, .1), (1.4, 1.4, .3))
    # the egg: rows of scales, dark at the foot, with gilded edges
    m, N, L, p, _ = nodes('sc'); c = N.new('ShaderNodeVertexColor'); c.layer_name = 'c'; L.new(c.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .32
    def shell():
        rows, seg = 90, 108; v, col = [], []; ca, cb, cg = (np.array(rgb(x)[:3]) for x in ('#2a0508', '#a81a12', '#ffb84a'))
        for j in range(rows+1):
            t = j/rows; ph = t*math.pi; rr = .96*math.sin(ph)**.9*(1+.17*math.cos(ph)); z = .34+1.42-1.42*math.cos(ph)
            for i in range(seg): a = i*T/seg; q = t*12; k = int(q); u = (a/T*12+(k % 2)*.5) % 1; f = q-k; edge = 1-2*abs(u-.5); s_ = max(0, min(1, (f+.75*edge-.5)/.75)); lift = .05*(1-s_)*math.sin(ph)*(.4+.6*edge); rim = max(0, 1-abs(s_-.06)*13); v.append(((rr+lift)*math.cos(a), (rr+lift)*math.sin(a), z)); col.append(np.clip((ca+(cb-ca)*(.25+.75*s_)*(.55+.6*t))*(1-rim)+cg*rim*.85, 0, 1))
        f = [(j*seg+i, j*seg+(i+1) % seg, (j+1)*seg+(i+1) % seg, (j+1)*seg+i) for j in range(rows) for i in range(seg)]; o = mesh('egg', v, f, m, True); ly = o.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); ly.data.foreach_set('color', np.concatenate([np.array(col), np.ones((len(col), 1))], 1).astype(np.float32).ravel()); md = o.modifiers.new('d', 'DECIMATE'); md.ratio = .3
    part('egg', (0, 0, .42), shell); point((0, -1.5, .8), '#ff6a20', 18, .3)

# ---- the drowned observatory
def valve(m, inner, sg, r=1.75, dep=.62, ribs=9):
    """Half a clam as one closed shell: ribbed outside, smooth inside, hinge at the back."""
    nu, nv = 54, 12; n = nu+1; N_ = n*(nv+1)
    def P(u, v, off): a = -math.pi/2+(u-.5)*3.24; q = 1-abs(2*u-1)**5; w = math.cos((u-.5)*ribs*T)*v; rr = r*(1+.055*w)*v**.8*(1 if off else .97); z = (dep*math.sin(min(1, v*1.02)*math.pi*.92)**.75*(1-.35*v)+.05*w)*q; return (rr*math.cos(a)*1.04+.42*(2*u-1)*(1-v), 1.35+rr*math.sin(a)*.98, sg*(z if off else z*.84-.05))
    v = [P(i/nu, .02+.98*j/nv, off) for off in (1, 0) for j in range(nv+1) for i in range(n)]; f = [(k+j*n+i, k+j*n+i+1, k+(j+1)*n+i+1, k+(j+1)*n+i)[::1 if k == 0 else -1] for k in (0, N_) for j in range(nv) for i in range(nu)]
    f += [(j*n+i, j*n+i+1, N_+j*n+i+1, N_+j*n+i) for j in (0, nv) for i in range(nu)]+[(j*n+i, (j+1)*n+i, N_+(j+1)*n+i, N_+j*n+i) for i in (0, nu) for j in range(nv)]; o = mesh('v', v, f, m); o.data.materials.append(inner); [setattr(p, 'material_index', 1) for p in list(o.data.polygons)[nu*nv:]]; b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); return smooth(o, 60)
def clam():
    sh = stoneb('sh', '#5a7f86', '#d8c8b4', 1.6); mo = plain('mo', '#e8b8c0', .25, 0, .06, '#ff9ab0'); prl = plain('prl', '#f4fbff', .08, 0, .5, '#bff0ff'); sand = stoneb('sand', '#6b5a42', '#c9b48c', 3); co = [plain('k'+str(i), c, .6, 0, .08, c) for i, c in enumerate(('#ff5a6a', '#ff9a4a', '#b05aff'))]
    o = turn([(0, .2), (1.6, .16), (2.1, .05), (2.2, 0), (0, 0)], sand, seg=30); have = set(bpy.data.objects); valve(sh, mo, -1); [setattr(o, 'location', o.location+Vector((0, 0, .72))) for o in bpy.data.objects if o not in have]
    sph(mo, (0, -.05, .5), (1.05, 1.0, .22)); sph(prl, (0, -.28, 1.02), .5, 28); part('pearl', (0, -.28, 1.02), lambda: 0); point((0, -.5, 1.9), '#c8f4ff', 10, .3)
    def lid():
        h = set(bpy.data.objects); valve(sh, mo, 1); M = Matrix.Translation((0, 1.35, .74))@Matrix.Rotation(-.95, 4, 'X')@Matrix.Translation((0, -1.35, 0)); [setattr(o, 'matrix_basis', M@o.matrix_basis) for o in bpy.data.objects if o not in h]
    part('lid', (0, 1.35, .74), lid)
    def br(c, d, l, r, m, n): e_ = c+d*l; curve([c, e_], r, m, 1, lambda t: 1-.3*t); [br(e_, (d+Vector((R.uniform(-.8, .8), R.uniform(-.8, .8), .2))).normalized(), l*.74, r*.7, m, n-1) for _ in range(2 if n else 0)]
    for x, y, k in ((1.75, .7, 0), (-1.8, .55, 2), (1.55, -.95, 1)): br(Vector((x, y, .05)), UP, .4, .1, co[k], 3)
    st = [(0, 0, .2)]+[(at((i+.5*0)*T/10, .52 if i % 2 == 0 else .2, .06 if i % 2 == 0 else .13)) for i in range(10)]; o = mesh('star', [tuple(p) for p in st], [(0, 1+i, 1+(i+1) % 10) for i in range(10)], co[1]); o.location = (-1.35, -1.25, .06)
def sphere_():
    br = soft(metal('br', '#f0d58a', '#8a7a3c', .3, 4)); vd = soft(metal('vd', '#8fd0b8', '#2f6e62', .4, 4)); st = stoneb('st', '#2c4a52', '#8fb0ac', 1.5); blue = stoneb('gl', '#0f3f6a', '#2f9ab0', 2.4); C = (0, 0, 2.02)
    turn([(0, .5), (.3, .5), (.36, .42), (.8, .36), (1.3, .26), (1.42, .12), (1.42, 0), (0, 0)], st, seg=36); ring('bb', [(1.36, .1), (1.5, .12), (1.5, .2), (1.36, .22)], 36, br); turn([(.3, .5), (.2, .56), (.16, .62), (.28, .68), (.16, .74), (0, .76)], br)
    curve([Vector((1.42*math.sin(t), 0, 2.02-1.42*math.cos(t))) for t in [(-1.45+2.9*k/24) for k in range(25)]], .075, vd, 2); [sph(br, (q*1.41, 0, 2.2), .13, 12) for q in (-1, 1)]
    def hoop(r, w, m, rot, marks=0):
        o = fit(smooth(lathe('h', [(r-.03, -w), (r+.03, -w), (r+.03, w), (r-.03, w)], 56, m, False, True), 50), C, (1, 1, 1), rot)
        for i in range(marks): a = i*T/marks; q = prim('cube', br, size=1); q.matrix_basis = Matrix.Translation(C)@__import__('mathutils').Euler(rot).to_matrix().to_4x4()@Matrix.Translation(at(a, r+.02))@Matrix.Rotation(a, 4, 'Z')@Matrix.Diagonal((.05, .05, w*1.7, 1))
    part('a', C, lambda: (hoop(1.26, .1, br, (math.pi/2, 0, .25)), [sph(vd, (q*1.27*math.cos(.25), q*1.27*math.sin(.25), 2.02), .1, 10) for q in (-1, 1)])); part('b', C, lambda: hoop(1.08, .075, vd, (.62, .35, 0), 12)); part('c', C, lambda: hoop(.9, .06, br, (-.5, .5, .4)))
    part('core', C, lambda: (sph(blue, C, .42, 28), fit(smooth(lathe('q', [(.44, -.02), (.47, -.02), (.47, .02), (.44, .02)], 36, br, False, True), 50), C, (1, 1, 1), (.4, 0, 0)), curve([Vector(C)+Vector((0, -.32, -.66)), Vector(C)+Vector((0, .32, .66))], .03, br, 1)))
    part('moon', C, lambda: (sph(plain('mn', '#e8fbff', .2, 0, .5, '#bfeaff'), (.72, 0, 2.02), .13, 16)))
    box(plain('chart', '#c9b48c', .9), (-1.6, -1.0, .03), (1.2, .85, .04), (0, 0, .5), 0); o = prim('cylinder', plain('ch2', '#d8c59c', .9), radius=.12, depth=1.5, vertices=14); fit(o, (1.55, -.9, .13), (1, 1, 1), (math.pi/2, 0, 1.1)); mcoin(1.7, .6, .05, r=.3)
def basin():
    st = stoneb('st', '#36565e', '#a9c4bf', 1.5); br = soft(metal('br', '#e8cf8c', '#7a8a50', .3, 4)); deep = plain('deep', '#06323e', .5, 0, .05, '#0f8fa0')
    turn([(1.62, 1.08), (1.68, 1.16), (1.95, 1.18), (2.02, 1.08), (1.86, .72), (1.4, .4), (1.05, .3), (1.2, .12), (1.36, .08), (1.36, 0), (0, 0)], st, seg=44); turn([(0, .6), (1.0, .62), (1.49, .82), (1.62, 1.08)], deep, seg=44); ring('rb', [(1.9, .82), (2.0, .86), (2.0, .92), (1.92, .94)], 44, br)
    for i in range(24): a = (i+.5)*T/24; sph(plain('pr'+str(i), '#eafcff', .15, 0, .3, '#a8e8ff') if i % 2 else br, at(a, 1.99, 1.0), .075, 10)
    for i in range(12): a = i*T/12; curve([at(a, 1.9, .74), at(a, 1.46, .4), at(a, 1.1, .28)], .05, st, 1)
    for i in range(9): a = R.uniform(0, T); mcoin(*at(a, R.uniform(.1, 1.0), .66), (R.uniform(-.1, .1), R.uniform(-.1, .1), 0), .24)
    for i in range(9): a = R.uniform(0, T); stone_(st, i+40, at(a, R.uniform(1.75, 2.15), .08), R.uniform(.12, .26))

# ---- the crypt
def bigskull(m, dk, tooth, c, k, tilt=0):
    M = Matrix.Translation(c)@Matrix.Rotation(tilt, 4, 'Z')@Matrix.Scale(k, 4); have = set(bpy.data.objects)
    o = sph(m, (0, .06, .72), (.5, .6, .52), 30); 
    for v in o.data.vertices: # temples in, brow out
        x, y, z = v.co; v.co.x *= 1-.14*math.exp(-((z+.25)**2)*9)*(y < .2); v.co.y *= 1+.05*math.exp(-((z-.12)**2)*60)*(y < -.5)
    sph(m, (0, -.32, .42), (.34, .3, .24), 18); [sph(dk, (q*.19, -.46, .62), (.145, .16, .13), 14, (0, 0, q*.3)) for q in (-1, 1)]; [curve([Vector((q*.36, -.42, .5)), Vector((q*.45, -.2, .52)), Vector((q*.44, .05, .56))], .055, m, 2) for q in (-1, 1)]; [curve([Vector((q*.06, -.53, .73)), Vector((q*.2, -.545, .78)), Vector((q*.36, -.44, .7))], .05, m, 2) for q in (-1, 1)]
    mesh('nose', [(-.075, -.605, .38), (.075, -.605, .38), (0, -.6, .55), (0, -.5, .44)], [(0, 1, 2)], dk); curve([Vector((0, -.56, .62)), Vector((0, -.6, .5))], .035, m, 1)
    for i in range(8): a = (i-3.5)*.24; fit(bevel(prim('cube', tooth, size=1), .015, 1), (.3*math.sin(a), -.33-.27*math.cos(a), .24), (.062, .06, .13), (0, 0, a))
    new = [o for o in bpy.data.objects if o not in have]; bpy.context.view_layer.update(); [setattr(o, 'matrix_basis', M@o.matrix_basis) for o in new]; return M
def jawbone(m, tooth, M):
    have = set(bpy.data.objects); curve([Vector((.4, .04, .42)), Vector((.4, -.02, .2)), Vector((.33, -.28, .08)), Vector((.17, -.5, .05)), Vector((0, -.56, .05)), Vector((-.17, -.5, .05)), Vector((-.33, -.28, .08)), Vector((-.4, -.02, .2)), Vector((-.4, .04, .42))], .075, m, 2)
    for i in range(8): a = (i-3.5)*.24; fit(bevel(prim('cube', tooth, size=1), .015, 1), (.28*math.sin(a), -.31-.25*math.cos(a), .125), (.056, .055, .1), (0, 0, a))
    new = [o for o in bpy.data.objects if o not in have]; bpy.context.view_layer.update(); [setattr(o, 'matrix_basis', M@o.matrix_basis) for o in new]
def wax_(x, y, z, h, r, m):
    prof = [(.02, h-.1), (.55*r, h-.09), (.82*r, h+.03), (r, h-.02), (1.02*r, h*.7), (1.0*r, h*.2), (1.12*r, 0), (0, 0)]; o = lathe('w', prof, 16, m, False)
    for v in o.data.vertices:
        a = math.atan2(v.co.y, v.co.x); k = 1+.06*math.sin(a*3+x)+.05*math.sin(a*5+y*3); v.co.x *= k; v.co.y *= k
    o.location = (x, y, z); smooth(o, 70)
    for i in range(4): a = i*1.7+x; L = R.uniform(.25, .7)*h+.1; sph(m, (x+r*math.cos(a), y+r*math.sin(a), z+h-L/2-.03), (.07, .07, L/2), 8)
    prim('cylinder', plain('wick', '#101010', .9), radius=.025, depth=.18, vertices=6, location=(x, y, z+h)); point((x, y, z+h+.5), '#7dffb4', 9, .2); FL.append((x, y, z+h+.06, r*1.15))
def skulls():
    bone = stoneb('bone', '#8f8468', '#e6dcbc', 2.4); old = stoneb('old', '#6b6450', '#b8ac8a', 2.4); dk = plain('dk', '#040606', .95); wx = plain('wx', '#cfe0cc', .5, 0, .06, '#6affb0'); bk = [stoneb('bk'+str(i), a, b, 5) for i, (a, b) in enumerate((('#10201a', '#2a4a3a'), ('#241020', '#4a2440')))]; pg = plain('pg', '#c8bb94', .9); sil = soft(metal('sil', '#d0d8d0', '#5e6a62', .34))
    for z, w, d, a, m in ((0, 2.7, 2.1, .12, 0), (.5, 2.3, 1.8, -.2, 1)): box(bk[m], (0, .1, z+.05), (w, d, .1), (0, 0, a), .03); box(bk[m], (0, .1, z+.45), (w, d, .1), (0, 0, a), .03); box(pg, (0, .1, z+.25), (w-.16, d-.14, .34), (0, 0, a), .01); [box(sil, (math.cos(a)*x-math.sin(a)*y, .1+math.sin(a)*x+math.cos(a)*y, z+.47), (.34, .34, .1), (0, 0, a), .03) for x in (w/2-.17, -w/2+.17) for y in (d/2-.17, -d/2+.17)]
    M = bigskull(bone, dk, bone, (0, 0, .98), 1.75, .08); part('jaw', tuple(M@Vector((0, .04, .42))), lambda: jawbone(bone, bone, M)); 
    for x, y, k, a in ((-1.75, -.65, .95, -.5), (1.72, -.4, 1.0, .55)): M2 = bigskull(old, dk, old, (x, y, -.02), k, a); jawbone(old, old, M2)
    wax_(.15, .15, 3.08, .7, .36, wx); wax_(-1.78, -.55, 1.12, .55, .26, wx); wax_(1.72, 1.15, 0, 1.5, .34, wx); wax_(-1.6, 1.2, 0, 1.0, .3, wx); part('eyes', tuple(M@Vector((0, -.5, .62))), lambda: 0)
def cauldron():
    ir = soft(metal('ir', '#6e7672', '#22282a', .42, 5)); sil = soft(metal('sil', '#d0d8d0', '#5e6a62', .34)); lg = wood('lg', '#120c08', '#3a2a1c', '#5c4630', .8, (3, 3, .6)); em = cracked('em', '#0c0c0a', '#2a2620', '#4dff96', 2.6, 8, .14); deep = plain('deep', '#0c2a18', .6, 0, .3, '#2fd070')
    turn([(1.2, 2.06), (1.26, 1.7), (0, .52), (.5, .54), (.95, .68), (1.34, .94), (1.6, 1.28), (1.66, 1.56), (1.56, 1.82), (1.36, 2.02), (1.32, 2.1), (1.54, 2.24), (1.58, 2.33), (1.5, 2.38), (1.28, 2.32), (1.2, 2.2), (1.2, 2.06)][0:2]+[(1.24, 1.66)], ir, seg=40); turn([(0, .52), (.5, .54), (.95, .68), (1.34, .94), (1.6, 1.28), (1.66, 1.56), (1.56, 1.82), (1.36, 2.02), (1.32, 2.1), (1.54, 2.24), (1.58, 2.33), (1.5, 2.38), (1.28, 2.32), (1.2, 2.2), (1.2, 2.06)], ir, seg=40); prim('cylinder', deep, radius=1.25, depth=.06, vertices=32, location=(0, 0, 1.76)); ring('rb', [(1.62, 1.44), (1.72, 1.46), (1.72, 1.56), (1.62, 1.6)], 40, sil)
    for i in range(3): a = i*T/3+math.pi/2; curve([at(a, 1.0, .75), at(a, 1.42, .55), at(a, 1.5, .2), at(a, 1.62, .02)], .14, ir, 2, lambda t: 1.2-.4*t)
    for q in (-1, 1): curve([Vector((q*1.72, .28*math.cos(t), 1.5+.3*math.sin(t))) for t in [k*T/14 for k in range(15)]], .06, sil, 1); sph(sil, (q*1.68, 0, 1.8), .13, 10)
    for i in range(5): a = i*T/5+.3; o = turn([(0, -.95), (.2, -.93), (.22, 0), (.19, .93), (0, .95)], lg, at(a, .95, .22), 12, 50, (1, 1, 1), (math.pi/2-.1, 0, a+math.pi/2)); 
    for i in range(16): a = R.uniform(0, T); stone_(em, i, at(a, R.uniform(.1, 1.3), .1), R.uniform(.14, .28))
    for i in range(9): a = i*T/9+.2; stone_(stoneb('rk', '#1c2224', '#4c5550', 2), i+9, at(a, 1.95+R.uniform(-.08, .1), .12), R.uniform(.22, .34))
    for a, r in ((.5, .5), (2.4, .46), (4.2, .52), (5.4, .4)): c = at(a, .85, .3); FL.append((c.x, c.y, c.z, r)); point((c.x, c.y, .5), '#5affa0', 12, .2)
def coffin():
    st = stoneb('st', '#262d2e', '#6e7a74', 1.5); dk = plain('dk', '#04100a', .9, 0, .12, '#1fae60'); sil = soft(metal('sil', '#d6ded6', '#66726a', .32)); L_, W_, H_ = 3.7, 1.9, 1.25
    box(st, (0, 0, .12), (L_+.35, W_+.35, .24), b=.06)
    for q in (-1, 1): box(st, (0, q*(W_/2-.11), H_/2+.1), (L_, .22, H_), b=.04); box(st, (q*(L_/2-.11), 0, H_/2+.1), (.22, W_, H_), b=.04)
    prim('plane', dk, size=1, location=(0, 0, .3)).scale = (L_-.3, W_-.3, 1)
    for q in (-1, 1):
        for x in (-1.2, -.4, .4, 1.2): curve([Vector((x+.28*math.cos(t), q*(W_/2+.01), .72+(.38 if math.sin(t) > 0 else .3)*math.sin(t))) for t in [k*T/16 for k in range(17)]], .035, sil, 1)
    def lid(): box(st, (0, 0, H_+.24), (L_+.24, W_+.24, .24), b=.07); mesh('rf', [(-L_/2, -W_/2, H_+.35), (L_/2, -W_/2, H_+.35), (L_/2, W_/2, H_+.35), (-L_/2, W_/2, H_+.35), (-L_/2+.35, 0, H_+.68), (L_/2-.35, 0, H_+.68)], [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4)], st); box(sil, (0, 0, H_+.68), (2.9, .13, .1), b=.03); box(sil, (.75, 0, H_+.6), (.14, 1.05, .16), b=.03); sph(plain('gm', '#1fae5e', .05, 0, .8, '#4dff96'), (.75, 0, H_+.75), (.15, .15, .1), 14)
    part('lid', (0, 0, H_+.12), lid)
    ske = stoneb('bone', '#8f8468', '#e6dcbc', 2.4); d2 = plain('d2', '#040606', .95); M2 = bigskull(ske, d2, ske, (-1.5, -1.45, 0), .9, .4); jawbone(ske, ske, M2); [fit(smooth(lathe('bn', [(0, -1), (.16, -.98), (.2, -.86), (.09, -.7), (.08, .7), (.2, .86), (.16, .98), (0, 1)], 10, ske, False), 180), (x, -1.45, z), (.55,)*3, (math.pi/2, 0, a)) for x, z, a in ((.4, .1, 1.2), (.7, .1, 2.1), (.55, .26, 1.7))]

# ---- the grove
def mushrooms():
    moss = stoneb('moss', '#1c2e12', '#5f8a30', 5); bark = stoneb('bark', '#1e150e', '#5c4632', (2.4, 2.4, 1)); caps = [('#0f5f58', '#3affdc'), ('#3c2272', '#9a6aff'), ('#7d4312', '#ffb050'), ('#1a4a7c', '#6ab8ff'), ('#6e2440', '#ff8ab0')]; stem = plain('stem', '#d8dcc4', .7, 0, .12, '#a0ffe0'); gl = plain('gill', '#f4f0d8', .8, 0, .7, '#b0ffe8'); dot = plain('dot', '#f8fff0', .6, 0, .7, '#e0fff0')
    o = sph(moss, (0, 0, -.1), (2.05, 1.7, .5), 30); [setattr(v, 'co', v.co*(1+.07*math.sin(v.co.x*9)+.06*math.sin(v.co.y*11+1))) for v in o.data.vertices]; [curve([at(a, .5, .28), at(a+.1, 1.4, .3), at(a+.2, 2.1, .06)], .13, bark, 2, lambda t: 1.1-.6*t) for a in (.3, 2.0, 3.6, 5.0)]
    for i, (x, y, h, w) in enumerate(((-.15, .35, 1.75, 1.0), (1.05, -.05, 1.1, .74), (-1.15, -.25, 1.2, .78), (.3, -.95, .62, .52), (-.55, -1.05, .42, .38))):
        c = Vector((x, y, .22)); e = c+Vector((.08*(i % 3-1), -.05, h)); curve([c, c+(e-c)*.4+Vector((.06, 0, 0)), e], w*.17, stem, 3, lambda t: 1.45-.55*t); m = plain('cap'+str(i), caps[i][0], .36, 0, .1, caps[i][1]); dot = plain('dot'+str(i), caps[i][1], .5, 0, 1.6, caps[i][1])
        def cap(e=e, w=w, m=m, i=i, dot=dot):
            turn([(0, .66), (.3, .62), (.62, .46), (.88, .2), (1, -.06), (.96, -.12)], m, e, 30, 180, (w, w, w)); turn([(.96, -.12), (.6, .0), (.16, .06), (0, .06)], gl, e, 30, 60, (w, w, w))
            for k in range(9): b = k*2.4+i; q = .28+.6*((k*.37) % 1); z = .66-.62*q**2.1; sph(dot, e+Vector((q*w*math.cos(b), q*w*math.sin(b), z*w)), (.05*w, .05*w, .03*w), 7)
        part('c'+str(i), tuple(e), cap); point(tuple(e+Vector((0, -.6*w, -.1))), caps[i][1], 5*w, .2)
    for i in range(10): a = R.uniform(0, T); stone_(moss if i % 2 else bark, i, at(a, R.uniform(1.6, 2.05), .08), R.uniform(.14, .3))
def lantern():
    bark = stoneb('bark', '#1e150e', '#5c4632', (2.4, 2.4, 1)); cut = wood('cut', '#4a2f18', '#8a6338', '#b8905c', .6, (2, 2, 2)); br = soft(metal('br', '#e8c074', '#7a5a28', .34, 5)); moss = stoneb('moss', '#1c2e12', '#5f8a30', 5); lf = plain('lf', '#3f8a34', .5); inner = plain('inn', '#ffcf7a', .8, 0, 1.6, '#ffb650')
    o = turn([(0, .82), (1.25, .82), (1.36, .76)], cut, seg=26); o = turn([(1.36, .78), (1.34, .5), (1.5, .16), (1.9, 0)], bark, seg=26); [(setattr(v.co, 'x', v.co.x*(1+.07*math.sin(math.atan2(v.co.y, v.co.x)*6))), setattr(v.co, 'y', v.co.y*(1+.07*math.sin(math.atan2(v.co.y, v.co.x)*6)))) for v in o.data.vertices]
    B = .82; turn([(0, .22), (.7, .2), (.92, .1), (.95, 0), (0, 0)], br, (0, 0, B), 24); turn([(0, 2.34), (.12, 2.3), (.2, 2.14), (.5, 2.0), (.9, 1.72), (.95, 1.62), (0, 1.62)], br, (0, 0, B), 24)
    for i in range(6):
        a = (i+.5)*T/6; curve([at(a, .8, B+.18), at(a, .84, B+.9), at(a, .8, B+1.64)], .055, br, 1)
    curve([Vector((.5*math.sin(t), 0, B+2.42+.5*math.cos(t)*1.1)) for t in [(-2.6+5.2*k/22) for k in range(23)]], .05, br, 1); turn([(0, .34), (.2, .3), (.24, .1), (0, .06)], inner, (0, 0, B+.18), 14); part('core', (0, 0, B+.92), lambda: 0)
    def door(): c = B+.91; a0, a1 = -math.pi/2-.5, -math.pi/2+.5; [curve([at(a0+(a1-a0)*k/8, .86, z) for k in range(9)], .045, br, 1) for z in (B+.28, c, B+1.54)]; [curve([at(a, .86, B+.28), at(a, .86, B+1.54)], .045, br, 1) for a in (a0, a1)]; sph(br, at(a1-.08, .94, c), .07, 8)
    part('door', tuple(at(-math.pi/2-.5, .86, B+.9)), door)
    for i in range(16): a = R.uniform(0, T); mesh('lf', [tuple(at(a, 1.3, .8-.1*R.random())+Vector(p)) for p in ((0, 0, 0), (.16, .08, .06), (.34, 0, .02), (.16, -.08, .06))], [(0, 1, 2, 3)], lf); stone_(moss, i, at(a+1, R.uniform(1.4, 1.95), .1), R.uniform(.12, .3), .5)
    point((0, 0, B+.95), '#ffc060', 24, .3)
def petal(m, r, w, curl_, z0, n=10, k=6):
    v = []
    for j in range(n+1):
        t = j/n
        for i in range(k+1): u = i/k*2-1; ww = w*math.sin(min(1, t*.94+.06)*math.pi)**.62*(1-.25*t); v.append((u*ww, -(r*t), z0+curl_*t*t+.22*w*u*u*(1-t*.4)+.03*math.sin(u*6)*t))
    return smooth(mesh('pt', v, [(j*(k+1)+i, j*(k+1)+i+1, (j+1)*(k+1)+i+1, (j+1)*(k+1)+i) for j in range(n) for i in range(k)], m), 180)
def bloom():
    m, N, L, p, _ = nodes('pet'); g = N.new('ShaderNodeTexCoord'); s_ = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Object'], s_.inputs[0]); mu = N.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = -.55; L.new(s_.outputs[1], mu.inputs[0]); r = ramp(N, (0, '#5a2f9c'), (.45, '#a98ae8'), (1, '#f4f0ff')); L.new(mu.outputs[0], r.inputs[0]); L.new(r.outputs[0], p.inputs['Base Color']); L.new(r.outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = .22; p.inputs['Roughness'].default_value = .5; lf = stoneb('leaf', '#1c4a20', '#4f9a3a', 3); gl = plain('stam', '#ffe08a', .5, 0, 2.2, '#ffd060'); moss = stoneb('moss', '#1c2e12', '#5f8a30', 5)
    sph(moss, (0, 0, -.12), (1.7, 1.6, .42), 24); C = Vector((0, 0, .75)); turn([(0, 0), (.42, .02), (.36, .3), (.5, .62), (.34, .7), (0, .7)], lf, (0, 0, .1), 20)
    for i in range(7): a = i*T/7+.2; o = petal(lf, 1.95, .46, -.32, 0); o.matrix_basis = Matrix.Translation((0, 0, .3))@Matrix.Rotation(a, 4, 'Z')@Matrix.Rotation(-.12, 4, 'X')
    for j, (n, r_, w, tilt, off) in enumerate(((7, 1.62, .5, .62, 0), (6, 1.25, .42, .98, .3))):
        for i in range(n):
            a = i*T/n+off
            def one(a=a, r_=r_, w=w, tilt=tilt): q = petal(m, r_, w, .3, 0); q.matrix_basis = Matrix.Translation(C)@Matrix.Rotation(a, 4, 'Z')@Matrix.Rotation(-tilt, 4, 'X')@Matrix.Translation((0, -.14, 0)); md = q.modifiers.new('s', 'SOLIDIFY'); md.thickness = .02
            part(('p' if j == 0 else 'q')+str(i), tuple(C), one)
    sph(lf, C+UP*.02, (.3, .3, .2), 14); [curve([C, C+Vector((.1*math.cos(i), .1*math.sin(i), .3)), C+Vector((.24*math.cos(i), .24*math.sin(i), .52))], .02, gl, 1) for i in range(9)]; [sph(gl, C+Vector((.24*math.cos(i), .24*math.sin(i), .55)), .06, 8) for i in range(9)]; part('heart', tuple(C+UP*.5), lambda: 0); point(tuple(C+UP*1.1), '#ffe0a0', 9, .2)

# ---- the white court
def marb(): return stoneb('ma', '#a3988a', '#f2e9da', 1.4), soft(metal('au', '#ffdc8a', '#c98f3a', .26, 4)), stoneb('mb', '#2a3a58', '#5f76a0', 1.6)
def bell():
    ma, au, mb = marb(); br = soft(metal('bz', '#ffce74', '#b0762c', .24, 3)); dk = plain('dk', '#3a2410', .8); box(ma, (0, 0, .14), (3.6, 1.7, .28), b=.07); box(mb, (0, 0, .34), (3.2, 1.35, .16), b=.04)
    for q in (-1, 1): turn([(0, 0), (.3, 0), (.3, .12), (.22, .2), (.18, 2.1), (.24, 2.2), (.32, 2.36), (0, 2.36)], ma, (q*1.32, 0, .42), 20); ring('g', [(.24, 0), (.31, .03), (.31, .1), (.24, .12)], 20, au).location = (q*1.32, 0, 2.48); sph(au, (q*1.32, 0, 3.22), .2, 14)
    box(ma, (0, 0, 2.9), (3.3, .5, .3), b=.06); box(au, (0, 0, 3.07), (3.36, .56, .07), b=.02)
    o = turn([(0, -.05), (.34, -.05), (.34, .05), (0, .05)], au, (0, -.27, 2.9), 24, 40, (1, 1, 1), (math.pi/2, 0, 0)); [curve([Vector((.38*math.cos(t), -.3, 2.9+.38*math.sin(t))), Vector((.62*math.cos(t), -.3, 2.9+.62*math.sin(t)))], .03, au, 1) for t in [k*T/12 for k in range(12)]]
    def bl(): turn([(0, 2.42), (.1, 2.42), (.3, 2.34), (.46, 2.1), (.54, 1.6), (.7, 1.2), (.92, .98), (.96, .9), (.88, .88), (.62, 1.16), (.44, 1.6), (.36, 2.04), (0, 2.2)], br, seg=36); ring('r1', [(.52, 1.74), (.6, 1.76), (.6, 1.82), (.52, 1.84)], 36, au); ring('r2', [(.7, 1.22), (.78, 1.24), (.78, 1.3), (.68, 1.32)], 36, au); curve([Vector((0, 0, 2.2)), Vector((0, 0, 1.05))], .04, dk, 1); sph(dk, (0, 0, .98), .15, 12); ring('lp', [(.05, 2.4), (.12, 2.4), (.12, 2.72), (.05, 2.72)], 14, au)
    part('bell', (0, 0, 2.7), bl); [mcoin(x, y, .05, r=.3) for x, y in ((1.9, -1.05), (-1.8, -1.1), (1.5, -1.25))]
def hourglass():
    ma, au, mb = marb(); sand = stoneb('sand', '#d8a24a', '#ffdc96', 6); C = (0, 0, 1.95); turn([(0, .26), (1.15, .26), (1.3, .2), (1.36, .1), (1.36, 0), (0, 0)], ma, seg=36); ring('g', [(1.28, .18), (1.36, .2), (1.36, .26), (1.26, .28)], 36, au)
    for q in (-1, 1): curve([Vector((q*1.05, 0, .24)), Vector((q*1.28, 0, .7)), Vector((q*1.24, 0, 1.4)), Vector((q*1.16, 0, 1.95))], .1, au, 2, lambda t: 1.25-.4*t); sph(au, (q*1.18, 0, 1.95), .17, 14)
    def frame():
        for q in (-1, 1): turn([(0, -.08), (.92, -.08), (.96, 0), (.92, .08), (0, .08)], ma, (0, 0, 1.95+q*1.32), 32); ring('g', [(.92, -.05), (1.0, -.04), (1.0, .04), (.92, .05)], 32, au).location = (0, 0, 1.95+q*1.32)
        for i in range(4): a = (i+.5)*T/4; turn([(.05, -1.3), (.1, -1.15), (.05, -1.0), (.085, 0), (.05, 1.0), (.1, 1.15), (.05, 1.3)], au, tuple(at(a, .8, 1.95)), 10); 
        curve([Vector((-1.1, 0, 1.95)), Vector((-.78, 0, 1.95))], .06, au, 1); curve([Vector((1.1, 0, 1.95)), Vector((.78, 0, 1.95))], .06, au, 1); ring('nk', [(.13, -.06), (.2, -.05), (.2, .05), (.13, .06)], 18, au).location = C
    part('frame', C, frame); G = [(.09, 0), (.16, .12), (.42, .4), (.62, .74), (.62, 1.0), (.5, 1.2), (0, 1.24)]
    part('top', C, lambda: turn([(0, .02), (.07, .02), (.14, .13), (.38, .4), (.55, .7), (.5, .74), (0, .66)], sand, C, 26)); part('bot', (0, 0, 1.95-1.24), lambda: turn([(0, .72), (.2, .58), (.44, .3), (.56, .12), (.5, .0), (0, 0)], sand, (0, 0, 1.95-1.24), 26))
    def glass(): g = plain('glass', '#9fc4e0', .1); turn(G[::-1], g, C, 30, 180); turn([(r, -z) for r, z in G], g, C, 30, 180)
    part('glass', C, glass); [mcoin(x, y, .05, r=.28) for x, y in ((1.75, -.7), (-1.7, -.8))]
def scales():
    ma, au, mb = marb(); P = 2.95; turn([(0, .5), (.24, .5), (.3, .42), (.9, .34), (1.05, .2), (1.2, .14), (1.2, 0), (0, 0)], ma, seg=36); ring('g', [(1.12, .1), (1.24, .12), (1.24, .18), (1.1, .2)], 36, au); turn([(.22, .5), (.15, .62), (.24, .7), (.12, .82), (.1, 1.6), (.2, 1.7), (.1, 1.8), (.08, 2.7), (.16, 2.8), (.1, 2.9), (0, 2.92)], au, seg=20)
    sph(au, (0, 0, P+.16), .17, 14); [mesh('wg', [(q*.1, 0, P+.1), (q*.5, .02, P+.62), (q*.95, .04, P+.6), (q*.78, .03, P+.34), (q*.7, .03, P+.16), (q*.4, .02, P+.02), (q*.1, -.04, P)], [(0, 1, 2, 3, 4, 5, 6)], au) for q in (-1, 1)]
    def beam_(): curve([Vector((x, 0, P+.1-.1*abs(x)+.05*math.cos(x*4))) for x in [(-1.62+3.24*k/20) for k in range(21)]], .06, au, 2, lambda t: 1.5-1.1*abs(2*t-1)); [sph(au, (q*1.62, 0, P-.08), .09, 10) for q in (-1, 1)]
    part('beam', (0, 0, P), beam_)
    def pan(q, fill):
        c = Vector((q*1.62, 0, P-.1)); z = P-1.75; [curve([c, Vector((q*1.62, 0, z))+at(k*T/3+.5, .66)], .018, au, 1) for k in range(3)]; turn([(0, .02), (.4, .08), (.68, .26), (.72, .26), (.44, .02), (0, -.06)], au, (q*1.62, 0, z-.2), 28); fill(q*1.62, z-.14)
    part('l', (-1.62, 0, P-.1), lambda: pan(-1, lambda x, z: [mcoin(x+.24*math.cos(i*2.4)*(i > 0), .24*math.sin(i*2.4)*(i > 0), z+.08+.05*i, (.1*math.sin(i), .1, 0), .22) for i in range(8)]))
    def heart(x, z): sph(plain('ht', '#b01226', .25, 0, .22, '#ff3048'), (x, 0, z+.26), (.26, .2, .3), 18); [sph(plain('ht2', '#b01226', .25, 0, .22, '#ff3048'), (x+k*.13, 0, z+.42), (.17, .17, .17), 14) for k in (-1, 1)]
    part('r', (1.62, 0, P-.1), lambda: pan(1, heart))

SETS = {'ember': [('brazier', brazier, '#ffb27a'), ('anvil', anvil, '#ffb27a'), ('egg', egg, '#ff9a5a')], 'tide': [('clam', clam, '#d8fff4'), ('sphere', sphere_, '#d8fff4'), ('basin', basin, '#d8fff4')], 'crypt': [('skulls', skulls, '#d8ffe8'), ('cauldron', cauldron, '#d8ffe8'), ('coffin', coffin, '#d8ffe8')], 'grove': [('mushrooms', mushrooms, '#fff0c8'), ('lantern', lantern, '#fff0c8'), ('bloom', bloom, '#e8f0ff')], 'dawn': [('bell', bell, '#ffe2b4'), ('hourglass', hourglass, '#ffe2b4'), ('scales', scales, '#ffe2b4')]}
SIDE = {'ember': ('#ff8a4a', '#7a86c0', '#6a5450'), 'tide': ('#a8f0e0', '#6a9aff', '#4a7a84'), 'crypt': ('#9ff0c4', '#8a9aff', '#4a6460'), 'grove': ('#c8ffb8', '#7ab8ff', '#4a6a54'), 'dawn': ('#ffc98a', '#9ab4ff', '#a09aa8')}[ID]
GROUND = {'ember': '#1a1310', 'tide': '#123a44', 'crypt': '#121818', 'grove': '#3a2814', 'dawn': '#5a5a68'}[ID]
info = {}; keep = []
for name, fn, key_ in SETS[ID]:
    if ONLY and name not in ONLY: continue
    bpy.ops.object.select_all(action='SELECT'); [o.select_set(False) for o in keep]; bpy.ops.object.delete(); [setattr(o, 'hide_render', True) for o in keep]; FL.clear(); HINGE.clear(); _c.clear(); R.seed(5); g = prim('plane', plain('ground', GROUND, .5), size=40); g.name = 'ground'; fn()
    point((3, -5, 10), key_, 1700, 1.8); point((-6, 5, 9), SIDE[0], 800, 2.5); area((-11, -6, 6), (0, 0, 0), SIDE[1], 700, 7); area((9, 8, 5), (0, 0, 0), SIDE[1], 380, 6); world(SIDE[2], .55)
    obs = [o for o in bpy.context.scene.objects if o.type in ('MESH', 'CURVE') and o != g and o not in keep]; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.make_single_user(object=True, obdata=True); bpy.ops.object.convert(target='MESH'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    names = ['']+list(HINGE)
    for o in obs: a = o.data.attributes.new('part', 'INT', 'FACE'); a.data.foreach_set('value', [names.index(o.get('part', ''))]*len(o.data.polygons))
    bpy.ops.object.join(); o = bpy.context.object; o.name = name; me = o.data
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    # nobody can see the inside of a heap, so those faces go. What moves is only hidden by itself
    ids = np.empty(len(me.polygons), np.int32); me.attributes['part'].data.foreach_get('value', ids); dirs = [Vector((math.cos(i*2.4)*math.sqrt(1-z*z), math.sin(i*2.4)*math.sqrt(1-z*z), z)) for i in range(48) for z in [.0+1.0*i/48]]; full = dirs+[Vector((d.x, d.y, -d.z)) for d in dirs[2:]]; dead = set()
    for k in range(len(names)):
        P = [p for p in me.polygons if ids[p.index] == k]; 
        if not P: continue
        bv = BVHTree.FromPolygons([v.co for v in me.vertices], [tuple(p.vertices) for p in P]); D = dirs if k == 0 else full
        for p in P:
            n = p.normal
            if not any(d.dot(n) > .02 and bv.ray_cast(c+n*.004, d)[0] is None for c in [p.center]+[p.center.lerp(me.vertices[v].co, .8) for v in p.vertices] for d in D): dead.add(p.index)
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.faces[i] for i in dead], context='FACES'); bm.to_mesh(me); bm.free()
    [me.uv_layers.remove(u) for u in list(me.uv_layers)]; me.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.0025, area_weight=.4); bpy.ops.object.mode_set(mode='OBJECT')
    img = bpy.data.images.new(name, SIZE, SIZE, float_buffer=True)
    for m in {m for m in me.materials}: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n; [setattr(x, 'select', False) for x in m.node_tree.nodes]; n.select = True
    s.cycles.samples = SPP; s.cycles.max_bounces = 5; s.cycles.sample_clamp_indirect = 3; s.cycles.use_denoising = False; s.render.bake.margin = 6; s.render.bake.view_from = 'ABOVE_SURFACE'; bpy.ops.object.bake(type='COMBINED'); img.filepath_raw = os.path.join(OUT, name+'.exr'); img.file_format = 'OPEN_EXR'; img.save()
    m = bpy.data.materials.new(name); me.materials.clear(); me.materials.append(m); [setattr(p, 'material_index', 0) for p in me.polygons]; [me.color_attributes.remove(c) for c in list(me.color_attributes)]
    ids = np.empty(len(me.polygons), np.int32); me.attributes['part'].data.foreach_get('value', ids); info[name] = {'flames': [[round(v, 3) for v in (f[0], f[2], -f[1], f[3])] for f in FL], 'faces': len(me.polygons), 'hinge': {k: [round(v[0], 3), round(v[2], 3), round(-v[1], 3)] for k, v in HINGE.items()}}
    def only(ob, k): bm = bmesh.new(); bm.from_mesh(ob.data); l = bm.faces.layers.int['part']; bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[l] != k], context='FACES'); bm.to_mesh(ob.data); bm.free()
    for k, nm in enumerate(names[1:], 1):
        if not (ids == k).any(): continue
        q = bpy.data.objects.new(name+'_'+nm, me.copy()); bpy.context.collection.objects.link(q); only(q, k); pv = Vector(HINGE[nm]); q.data.transform(Matrix.Translation(-pv)); q.location = pv; q.parent = o; keep.append(q)
    only(o, 0); [ob.data.attributes.remove(ob.data.attributes['part']) for ob in [o]+[x for x in keep if x.parent == o]]; keep.append(o); print('BAKED', name, len(ids), len(dead), flush=True)
for o in keep: o.hide_render = False
top = [o for o in keep if not o.parent]
if os.environ.get('LOOK'):
    for i, o in enumerate(top):
        m, N, L, p, out = nodes('v'); t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images[o.name]; e = N.new('ShaderNodeEmission'); L.new(t.outputs[0], e.inputs[0]); L.new(e.outputs[0], out.inputs[0]); o.location.x = (i-(len(top)-1)/2)*5.2
        for q in [o]+[x for x in keep if x.parent == o]: q.data.materials.clear(); q.data.materials.append(m)
    for l in [x for x in bpy.data.objects if x.type == 'LIGHT' or x.name.startswith('ground')]: bpy.data.objects.remove(l)
    world('#101014', 1); camera((0, -13, 8.4), (0, 0, 1.1), 34); s.render.film_transparent = False; cycles(1500, 620, 8, os.path.join(OUT, ID+'-look.exr')); [setattr(o.location, 'x', 0) for o in top]
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in keep]
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, ID+'.glb'), export_format='GLB', use_selection=True, export_apply=True, export_normals=False, export_materials='PLACEHOLDER', export_yup=True); json.dump(info, open(os.path.join(OUT, ID+'.json'), 'w')); print('DONE', flush=True)
