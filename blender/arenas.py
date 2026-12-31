"""Five more places to play, one for each color of mana. Same table outline and same camera as the vault (vault.py), so the game can swap one for another.
ember : a forge in the heart of a volcano    tide : a drowned observatory, under a glass dome
crypt : a crypt of bones and green fire      grove: a clearing between giant trees at night
dawn  : a white court above the clouds
Everything is modelled in code; no downloaded models or pictures.
Usage: python arenas.py OUT_DIR ID hall|floor|table [scale] [samples]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); ARGS = sys.argv[1:]; sys.argv = [sys.argv[0], ARGS[0], 'none', ARGS[3] if len(ARGS) > 3 else '1']
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vault.py')).read())
ID, PART = ARGS[1], ARGS[2]; SPP = int(ARGS[4]) if len(ARGS) > 4 else 48; F = -9.6; UP = Vector((0, 0, 1))
if __name__ == '__main__': s.cycles.max_bounces = 5

# ---- helpers
def at(a, r, z=0): return Vector((r*math.cos(a), r*math.sin(a), z))
def curve(pts, r, m, res=3, taper=None, closed=False):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = res; q = c.splines.new('POLY'); q.points.add(len(pts)-1); q.use_cyclic_u = closed
    for i, p in enumerate(pts):
        q.points[i].co = (*p, 1)
        if taper: q.points[i].radius = taper(i/(len(pts)-1))
    o = bpy.data.objects.new('c', c); c.materials.append(m); bpy.context.collection.objects.link(o); return o
def drum(r, z0, z1, m, seg=96, rows=1, wob=None, a0=0, a1=T):
    """A round wall, seen from inside. wob(a, z) pushes it in or out."""
    v = []; closed = a1-a0 > T-.001
    for j in range(rows+1):
        for i in range(seg+1): z = z0+(z1-z0)*j/rows; a = a0+(a1-a0)*i/seg; rr = r+(wob(a, z) if wob else 0); v.append((rr*math.cos(a), rr*math.sin(a), z))
    n = seg+1; o = mesh('drum', v, [(j*n+i+1, j*n+i, (j+1)*n+i, (j+1)*n+i+1) for j in range(rows) for i in range(seg)], m, True); uv = o.data.uv_layers.new()
    for p in o.data.polygons:
        for li, vi in zip(p.loop_indices, p.vertices): uv.data[li].uv = ((vi % n)/seg, (vi//n)/rows)
    return o
def strip(pts, m, uvs=True):
    """A ribbon through pairs of points: (left, right), from the bottom up."""
    v = [tuple(p) for q in pts for p in q]; o = mesh('strip', v, [(2*i, 2*i+1, 2*i+3, 2*i+2) for i in range(len(pts)-1)], m, True); uv = o.data.uv_layers.new(); n = len(pts)-1
    for i in range(n):
        for li, u in zip(range(i*4, i*4+4), ((0, i/n), (1, i/n), (1, (i+1)/n), (0, (i+1)/n))): uv.data[li].uv = u
    return o
def area(loc, to, color, power, w, h=None):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = power; l.color = rgb(color)[:3]; l.size = w
    if h: l.shape = 'RECTANGLE'; l.size_y = h
    o = bpy.data.objects.new('a', l); o.location = loc; o.rotation_euler = (Vector(to)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); o.visible_camera = False; return o
def world(c, k):
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; b = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); b.inputs[0].default_value = rgb(c); b.inputs[1].default_value = k
def glowing(name, stops, k, kind='UV', noise=None, add=0):
    """Light that changes with height (UV y), broken up by noise. stops: (height, color)."""
    m, N, L, p, o = nodes(name); N.remove(p); e = N.new('ShaderNodeEmission'); u = N.new('ShaderNodeTexCoord'); sp = N.new('ShaderNodeSeparateXYZ'); L.new(u.outputs['UV'], sp.inputs[0]); r = ramp(N, *stops); f = sp.outputs[1]
    if noise:
        n = tex(N, L, 'Noise', noise[0], kind, Scale=noise[1], Detail=6, Roughness=.6); a = N.new('ShaderNodeMath'); a.operation = 'MULTIPLY_ADD'; L.new(n.outputs['Fac'], a.inputs[0]); a.inputs[1].default_value = noise[2]; a2 = N.new('ShaderNodeMath'); a2.operation = 'SUBTRACT'; L.new(f, a2.inputs[0]); a2.inputs[1].default_value = noise[2]/2; L.new(a2.outputs[0], a.inputs[2]); f = a.outputs[0]
    L.new(f, r.inputs[0]); L.new(r.outputs[0], e.inputs[0]); e.inputs[1].default_value = k; L.new(e.outputs[0], o.inputs[0]); return m
def shaft(name, color, k, soft=1.7, thick=.3):
    """A sheet of light in the air: strong at the top, gone at the bottom, soft at its sides."""
    m, N, L, p, o = nodes(name); N.remove(p); e = N.new('ShaderNodeEmission'); e.inputs[0].default_value = rgb(color); e.inputs[1].default_value = k; t = N.new('ShaderNodeBsdfTransparent'); mx = N.new('ShaderNodeMixShader'); u = N.new('ShaderNodeTexCoord'); sp = N.new('ShaderNodeSeparateXYZ'); L.new(u.outputs['UV'], sp.inputs[0])
    def op(kind, a, b): q = N.new('ShaderNodeMath'); q.operation = kind; [L.new(x, q.inputs[i]) if hasattr(x, 'links') else setattr(q.inputs[i], 'default_value', x) for i, x in enumerate((a, b)) if x is not None]; return q.outputs[0]
    f = op('MULTIPLY', op('POWER', sp.outputs[1], soft), op('POWER', op('SINE', op('MULTIPLY', sp.outputs[0], math.pi), None), 1.8)); L.new(op('MULTIPLY', f, thick), mx.inputs[0]); L.new(t.outputs[0], mx.inputs[1]); L.new(e.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], o.inputs[0]); return m
def ghost(o): o.visible_shadow = False; o.visible_diffuse = False; o.visible_glossy = False; return o
def beam(top, w, d, m, side):
    A, B = top-side*w, top+side*w; f = mesh('beam', [tuple(A*1+d-side*w*.8), tuple(B+d+side*w*.8), tuple(B), tuple(A)], [(0, 1, 2, 3)], m); uv = f.data.uv_layers.new()
    for li, u in zip(range(4), ((0, 0), (1, 0), (1, 1), (0, 1))): uv.data[li].uv = u
    return ghost(f)
def cracked(name, a, b, hot, scale, k=6, width=.05, rough=.9):
    """Dark stone with light in its cracks."""
    m, N, L, p, _ = nodes(name); n = tex(N, L, 'Noise', scale, Scale=1.4, Detail=9, Roughness=.65); r = ramp(N, (.3, a), (.7, b)); L.new(n.outputs['Fac'], r.inputs[0]); L.new(r.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = rough
    c = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale,)*3; L.new(c.outputs['Object'], mp.inputs[0]); ad = N.new('ShaderNodeMix'); ad.data_type = 'RGBA'; ad.blend_type = 'ADD'; ad.inputs[0].default_value = .35; L.new(mp.outputs[0], ad.inputs[6]); L.new(n.outputs['Color'], ad.inputs[7]); v = N.new('ShaderNodeTexVoronoi'); v.feature = 'DISTANCE_TO_EDGE'; L.new(ad.outputs[2], v.inputs['Vector'])
    q = N.new('ShaderNodeMapRange'); q.inputs[1].default_value = 0; q.inputs[2].default_value = width; q.inputs[3].default_value = 1; q.inputs[4].default_value = 0; L.new(v.outputs['Distance'], q.inputs[0]); q2 = N.new('ShaderNodeMath'); q2.operation = 'POWER'; L.new(q.outputs[0], q2.inputs[0]); q2.inputs[1].default_value = 2; g = tex(N, L, 'Noise', scale*.33, Scale=1, Detail=2); g2 = N.new('ShaderNodeMapRange'); g2.inputs[1].default_value = .53; g2.inputs[2].default_value = .68; L.new(g.outputs['Fac'], g2.inputs[0]); mu = N.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; L.new(q2.outputs[0], mu.inputs[0]); L.new(g2.outputs[0], mu.inputs[1]); m2 = N.new('ShaderNodeMath'); m2.operation = 'MULTIPLY'; L.new(mu.outputs[0], m2.inputs[0]); m2.inputs[1].default_value = k
    p.inputs['Emission Color'].default_value = rgb(hot); L.new(m2.outputs[0], p.inputs['Emission Strength']); bump(N, L, p, v.outputs['Distance'], .6, .2); return m
def pillars(n, r, make, off=.5):
    """Builds one thing and stands copies of it all the way round, facing the middle."""
    from mathutils import Matrix
    have = set(bpy.data.objects); make(); new = [o for o in bpy.data.objects if o not in have]; bpy.context.view_layer.update(); base = [o.matrix_basis.copy() for o in new]
    for i in range(n):
        a = (i+off)*T/n; M = Matrix.Translation(at(a, r))@Matrix.Rotation(a, 4, 'Z')
        for o, m in zip(new, base): q = o.copy() if i else o; (i and bpy.context.collection.objects.link(q)); q.matrix_basis = M@m
def fit(o, loc, sc=(1, 1, 1), rot=(0, 0, 0)): o.location = loc; o.scale = sc; o.rotation_euler = rot; return o
def box(m, loc, sc, rot=(0, 0, 0), b=.06): o = prim('cube', m, size=1); fit(o, loc, sc, rot); return bevel(o, b) if b else o
def slabs(m, rings, gap=.06, up=.03, z=F):
    for k, (r0, r1, n) in enumerate(rings):
        for i in range(n):
            a0, a1 = i*T/n+k*.13+gap/r1, (i+1)*T/n+k*.13-gap/r1; q = 5; v = [((r0+gap if e == 0 else r1-gap)*math.cos(a0+(a1-a0)*j/q), (r0+gap if e == 0 else r1-gap)*math.sin(a0+(a1-a0)*j/q), z+R.uniform(-up, up)) for j in range(q+1) for e in (0, 1)]; o = mesh('sl', v, [(2*j, 2*j+1, 2*j+3, 2*j+2) for j in range(q)], m); so = o.modifiers.new('s', 'SOLIDIFY'); so.thickness = .5; bevel(o, .05, 1)
CIRCLES = [(0, 9, 8), (9, 16, 16), (16, 24, 24), (24, 33, 32), (33, 49, 48)]

# ---- the halls
def ember():
    rockm = cracked('rock', '#0c0b0d', '#48434a', '#ff4a0c', .085, 2.2, .022); bas = stoneb('bas', '#141013', '#3c3236', .7); lava = glowing('lava', [(0, '#ffd27a'), (.35, '#ff7a18'), (.6, '#ff3c06'), (.85, '#8a1402'), (1, '#ff5a10')], 7, 'UV', ((9, 1.1, 1), 1.6, 1.3)); lake, N, L, p, _ = nodes('lake'); n = tex(N, L, 'Noise', .16, Scale=1, Detail=8, Distortion=1.2); r = ramp(N, (.36, '#120403'), (.47, '#c02004'), (.56, '#ff6a12'), (.7, '#ffd07a')); L.new(n.outputs['Fac'], r.inputs[0]); L.new(r.outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = 3; p.inputs['Base Color'].default_value = rgb('#0a0504')
    iron2 = metal('iron2', '#6b5a52', '#231b1a', .42); hot = plain('hot', '#ff7a1c', 1, 0, 9, '#ff6a14')
    def wob(a, z): return 5.5*(float(fbm(np.array([[a*9]]), np.array([[z*.22+9]]), 4, 5, True)[0, 0])-.55)-max(0, z-16)*.75
    drum(50, F-1, 46, rockm, 240, 70, wob); prim('cylinder', bas, radius=30, depth=1, location=(0, 0, 47))
    ring('lake', [(49, F+.12), (30.5, F+.12)], 96, lake, False); slabs(bas, CIRCLES[:4], .1, .05); ring('lip', [(33.4, F+.9), (33.2, F+1), (32.2, F+1), (32, F-.2)], 96, bas, False)
    hexm = lambda: bevel(prim('cylinder', bas, radius=1, depth=1, vertices=6), .06)
    for i in range(230): # basalt columns, like organ pipes
        a = R.uniform(0, T); k = .5+.5*math.cos(a*4); r = R.uniform(38+4*k, 47); h = R.uniform(1.5, 7)+11*(1-k)*R.random()*(r-37)/9; w = R.uniform(1.1, 1.9); linked('hex', hexm, (*at(a, r)[:2], F+h/2), (w, w, h), (0, 0, R.uniform(0, .5)))
    for i in range(70): a = R.uniform(0, T); h = R.uniform(4, 13); w = R.uniform(.8, 2); linked('spike', lambda: smooth(prim('cone', rockm, radius1=1, radius2=.05, depth=1, vertices=9), 50), (*at(a, R.uniform(30, 45))[:2], 37-h/2), (w, w, h), (math.pi, 0, a))
    for i in range(4): # falls of lava
        a = i*T/4+T/8; q = at(a+math.pi/2, 1); w0 = 2.6; pts = []
        for j in range(26):
            t = j/25; z = F+t*38; rr = 45.5-3.4*(1-t)**2.4-max(0, z-15)*.1; w = w0*(1+.35*math.sin(t*9+i)*.5+(1-t)**4*.9); c = at(a, rr, z)+q*math.sin(t*5+i)*.5; pts.append((c-q*w, c+q*w))
        strip(pts, lava); point(at(a, 38, 1), '#ff7a30', 5200, 2.4); point(at(a, 39, 16), '#ff7030', 2600, 2)
        for j in range(16): b = a+R.uniform(-.16, .16); o = rock(bas, i*20+j, R.uniform(.8, 2)); o.location = (*at(b, R.uniform(37, 41))[:2], F+.6); smooth(o, 40)
    def pillar(): # dwarf-cut pillars, banded with iron, a line of fire in each
        box(bas, (0, 0, F+1.2), (6, 6, 2.4), b=.25); box(bas, (0, 0, F+2.9), (5, 5, 1), b=.2); box(bas, (0, 0, 8), (3.7, 3.7, 34), b=.35); box(bas, (0, 0, 17.4), (5.2, 5.2, 1.6), b=.25); box(bas, (0, 0, 19), (6.6, 6.6, 1.6), b=.3)
        for z in (-2.4, 4, 10.4, 15.6): box(iron2, (0, 0, z), (4.1, 4.1, .8), b=.12)
        for z in (.8, 7.2, 13): # cut runes, glowing
            for y, zz, l, t in ((-.55, 0, 3, 0), (.55, 0, 3, 0), (0, .9, 1.5, .8), (0, -.7, 1.5, -.8)): box(hot, (-1.87, y, z+zz), (.08, .16, l), (t, 0, 0), 0)
    pillars(8, 38.5, pillar, .25)
    for i in range(8): point(at((i+.25)*T/8, 33.5, 7), '#ff9a4a', 1500, 1)
    for i in range(4): # a hearth with an anvil before it, under great wheels
        a = i*T/4; c = at(a, 45); inn = at(a, -1); q = at(a+math.pi/2, 1); o = prim('cylinder', bas, radius=5.4, depth=4, vertices=40); fit(o, c+UP*(F+5), rot=(math.pi/2, 0, a+math.pi/2)); o = prim('cylinder', hot, radius=3.6, depth=.4, vertices=32); fit(o, c+inn*2.2+UP*(F+5), rot=(math.pi/2, 0, a+math.pi/2)); curve([c+inn*2.3+q*(4.3*math.cos(t*T/40))+UP*(F+5+4.3*math.sin(t*T/40)) for t in range(41)], .42, iron2)
        for x in (-2.4, -1.2, 0, 1.2, 2.4): curve([c+inn*2.7+q*x+UP*(F+5-math.sqrt(16-x*x)), c+inn*2.7+q*x+UP*(F+5+math.sqrt(16-x*x))], .14, iron2)
        point(c+inn*5+UP*(F+5), '#ff7a22', 4200, 1.5)
        for x, y, w in ((0, 12.5, 5.6), (6.2, 17, 3.4), (-6.4, 9.5, 3)):
            k = c+inn*1.6+q*x+UP*y; g = lathe('gear', [(.62*w, -.4), (w, -.4), (w, .4), (.62*w, .4)], 40, iron2, False, True); fit(g, k, rot=(math.pi/2, 0, a+math.pi/2)); n = int(w*4)
            for j in range(n): b = j*T/n; box(iron2, k+q*(w*1.06*math.cos(b))+UP*(w*1.06*math.sin(b)), (.7, .75, .55), (b, 0, a), .06) if False else fit(bevel(prim('cube', iron2, size=1), .06), k+q*(w*1.06*math.cos(b))+UP*(w*1.06*math.sin(b)), (.55, .7, .75), (b, 0, a))
            for j in range(3): b = j*T/6; curve([k+q*(.7*w*math.cos(b))+UP*(.7*w*math.sin(b)), k-q*(.7*w*math.cos(b))-UP*(.7*w*math.sin(b))], .2, iron2)
        p0 = at(a, 33); box(bas, p0+UP*(F+.9), (2.4, 2.4, 1.8), (0, 0, a), .2); box(iron2, p0+UP*(F+2.5), (1.5, 4.2, .9), (0, 0, a), .2); box(iron2, p0+UP*(F+1.95), (.9, 1.8, .7), (0, 0, a), .15)
    for i in range(8): # chains, and a bucket of fire on each
        a = (i+.25)*T/8+.12; c = at(a, 29+i % 2*5); z0 = 17+3*(i % 3); 
        for j in range(20): linked('link', lambda: smooth(prim('torus', iron2, major_radius=1, minor_radius=.3, major_segments=14, minor_segments=6), 180), (c.x, c.y, z0+3+j*1.05), (.34, .6, .5), (math.pi/2, 0, a+(j % 2)*math.pi/2))
        o = smooth(lathe('bk', [(0, 0), (1.2, .1), (1.7, 1.5), (1.5, 1.5), (1.1, .4), (0, .4)], 20, iron2, False)); o.location = (c.x, c.y, z0); o = prim('cylinder', hot, radius=1.45, depth=.2, vertices=20, location=(c.x, c.y, z0+1.25)); curve([c+UP*(z0+3)+at(a, .1), c+UP*(z0+1.5)+at(a, 1.6)], .07, iron2); curve([c+UP*(z0+3), c+UP*(z0+1.5)-at(a, 1.6)], .07, iron2); point(c+UP*(z0+2.6), '#ff8a30', 1500, .7)
    point((0, 0, 24), '#ffe0c4', 11000, 8); area((0, 0, 34), (0, 0, 0), '#8a9ad0', 9000, 26); world('#2c2c3c', .5)

def tide():
    stone = stoneb('pale', '#24414a', '#7fa3a0', .8); dark = stoneb('dk', '#0a2028', '#1f434a', .8); verd = metal('verd', '#6fc2a8', '#1f5a52', .36); gold_ = metal('goldt', '#e6d08a', '#6d8a5c', .3); pearl = plain('pearl', '#e8fbff', .12, 0, 5, '#9fe8ff'); warmp = plain('warm', '#ffe2b0', .3, 0, 7, '#ffc97a')
    sea, N, L, p, o = nodes('sea'); N.remove(p); e = N.new('ShaderNodeEmission'); u = N.new('ShaderNodeTexCoord'); sp = N.new('ShaderNodeSeparateXYZ'); L.new(u.outputs['UV'], sp.inputs[0]); r = ramp(N, (0, '#010f16'), (.25, '#04303c'), (.55, '#0a6474'), (.85, '#2fb3b6'), (1, '#9ff0e0')); n = tex(N, L, 'Noise', (.065, .065, .078), 'Object', Scale=1, Detail=5, Distortion=1.4); a = N.new('ShaderNodeMath'); a.operation = 'MULTIPLY_ADD'; L.new(n.outputs['Fac'], a.inputs[0]); a.inputs[1].default_value = .34; b = N.new('ShaderNodeMath'); b.operation = 'SUBTRACT'; L.new(sp.outputs[1], b.inputs[0]); b.inputs[1].default_value = .17; L.new(b.outputs[0], a.inputs[2]); L.new(a.outputs[0], r.inputs[0]); L.new(r.outputs[0], e.inputs[0]); e.inputs[1].default_value = 1.05; L.new(e.outputs[0], o.inputs[0]); drum(74, F-2, 62, sea, 96)
    # what lives outside the glass
    kelp = plain('kelp', '#04262a', .9); kelp2 = plain('kelp2', '#0a4a44', .9); fishm = plain('fish', '#a8e6e0', .4, .3, .25, '#7fe0e0'); reef = stoneb('reef', '#041a20', '#0f3c40', .5)
    for i in range(34):
        a = R.uniform(0, T); r = R.uniform(56, 68); h = R.uniform(14, 36); q = at(a+math.pi/2, 1); w = R.uniform(.5, 1.1); ph = R.uniform(0, 6); strip([((lambda c: (c-q*w*(1-t*.8), c+q*w*(1-t*.8)))(at(a, r, F-1+t*h)+q*math.sin(t*5+ph)*2.2*t)) for t in [j/14 for j in range(15)]], R.choice((kelp, kelp, kelp2)))
    for i in range(40): a = R.uniform(0, T); w = R.uniform(3, 8); o = rock(reef, i, 1); fit(smooth(o, 50), at(a, R.uniform(55, 64), F+R.uniform(-1, 2)), (w, w, w*R.uniform(.6, 1.5)))
    def fish(): o = mesh('fish', [(1, 0, 0), (.2, .12, .34), (.2, -.12, .34), (.2, .12, -.3), (.2, -.12, -.3), (-.75, 0, .04), (-1.2, 0, .42), (-1.2, 0, -.38), (-.75, 0, -.04)], [(0, 1, 2), (0, 2, 4), (0, 4, 3), (0, 3, 1), (1, 5, 2), (2, 5, 8, 4), (4, 8, 3), (3, 8, 5, 1), (5, 6, 7, 8)], fishm); return o
    for k in range(7):
        a0 = k*T/7+.3; z0 = R.uniform(4, 22); d = R.choice((-1, 1))
        for i in range(26): a = a0+R.gauss(0, .07); linked('fish', fish, at(a, R.uniform(54, 60), z0+R.gauss(0, 1.6)), R.uniform(.5, .95), (0, R.uniform(-.2, .2), a+d*math.pi/2))
    # a great whale going by
    whale = plain('whale', '#06323c', .8); W = 60; aw = 2.2; body = smooth(prim('uv_sphere', whale, radius=1, segments=32, ring_count=18), 180); fit(body, at(aw, W, 21), (13, 3.4, 3.8), (0, .12, aw+math.pi/2)); q = at(aw+math.pi/2, 1); mesh('fl', [tuple(at(aw, W-1, 19)-q*11), tuple(at(aw, W-1, 20.6)-q*17), tuple(at(aw, W-1, 23.6)-q*19.5), tuple(at(aw, W-1, 21.4)-q*17.4), tuple(at(aw, W-1, 19.6)-q*19.8), tuple(at(aw, W-1, 19.2)-q*16)], [(0, 1, 2, 3), (0, 3, 4, 5)], whale); mesh('fin', [tuple(at(aw, W-3, 18.5)+q*3), tuple(at(aw, W-6, 13)+q*-1), tuple(at(aw, W-3, 18.2)-q*1)], [(0, 1, 2)], whale)
    # the dome: ribs and rings of old bronze
    prof = lambda t: (50*math.cos(t*math.pi/2)**.62, F+8+52*math.sin(t*math.pi/2))
    for i in range(24):
        a = i*T/24; big = i % 2 == 0; curve([at(a, 50, F), at(a, 50, F+8)]+[at(a, *prof(t/20)) for t in range(1, 20)], .75 if big else .28, verd)
    for t in (0, .12, .25, .4, .58): r_, z = prof(t); ring('hoop', [(r_-.5, z-.4), (r_+.4, z-.4), (r_+.4, z+.4), (r_-.5, z+.4)], 96, verd)
    ring('wall', [(50, F), (50, F+4.2), (48.6, F+4.4), (48.2, F+3.6), (48.2, F)], 96, stone, False); ring('gl', [(48.15, F+3), (47.9, F+3.1), (47.9, F+3.5), (48.15, F+3.6)], 96, gold_, False)
    def col():
        ring('c', [(2.9, F), (2.9, F+1), (2.3, F+1.5), (2.5, F+2), (1.9, F+2.8), (1.55, 9), (1.8, 9.4), (1.6, 9.8), (2.6, 11.8), (3, 12), (3, 13), (0, 13)], 30, stone, False)
        for i in range(10): a = i*T/10; curve([(1.75*math.cos(a+t*1.5), 1.75*math.sin(a+t*1.5), F+3+t*18) for t in [k/10 for k in range(11)]], .2, stone)
        ring('cb', [(2.62, 10.2), (2.8, 10.4), (2.62, 10.7)], 30, gold_, False); o = smooth(prim('uv_sphere', pearl, radius=1.5, segments=28, ring_count=16), 180); o.location = (0, 0, 14.5)
        for i in range(6): a = i*T/6; curve([(2.6*math.cos(a), 2.6*math.sin(a), 13), (2.1*math.cos(a), 2.1*math.sin(a), 14.8), (1.3*math.cos(a), 1.3*math.sin(a), 16)], .22, gold_, taper=lambda t: 1-.7*t)
    pillars(12, 41, col)
    for i in range(12): point(at((i+.5)*T/12, 37.5, 13), '#8fe6ff', 1700, 1.2)
    # coral gardens between the pillars, with a clam in some
    corals = [plain('co'+str(i), c, .75, 0, .16, c) for i, c in enumerate(('#ff5a6a', '#ff9a4a', '#c45aff', '#ffd36a', '#4affc8', '#ff6ac0'))]
    def branch(c, d, l, r, m, n):
        e_ = c+d*l; curve([c, (c+e_)/2+Vector((R.uniform(-.1, .1), R.uniform(-.1, .1), 0))*l, e_], r, m, 2, lambda t: 1-.35*t)
        if n:
            for _ in range(R.choice((2, 2, 3))): branch(e_, (d+Vector((R.uniform(-.8, .8), R.uniform(-.8, .8), R.uniform(-.1, .5)))).normalized(), l*R.uniform(.62, .85), r*.68, m, n-1)
    for i in range(12):
        a = i*T/12; c = at(a, 42.5, F)
        for j in range(5): o = rock(dark, i*7+j, 1); w = R.uniform(1, 2.6); fit(smooth(o, 50), at(a+R.uniform(-.09, .09), R.uniform(39, 46), F+.3), (w, w, w*R.uniform(.6, 1.3)))
        for j in range(6): b = at(a+R.uniform(-.1, .1), R.uniform(38.5, 45), F+.5); branch(b, UP, R.uniform(1.4, 2.6), R.uniform(.22, .4), R.choice(corals), 3)
        for j in range(5): o = smooth(prim('uv_sphere', R.choice(corals), radius=1, segments=16, ring_count=10), 180); w = R.uniform(.5, 1.2); fit(o, at(a+R.uniform(-.1, .1), R.uniform(37.5, 44), F+.4), (w, w, w*.7))
        if i % 3 == 1:
            k = at(a, 35.5, F+.2); o = smooth(lathe('sh', [(0, 0), (1.6, .2), (2.6, 1.1), (2.75, 1.5), (2.4, 1.2), (0, .5)], 26, stone, False)); o.location = k; o = smooth(prim('uv_sphere', pearl, radius=.8, segments=20, ring_count=12), 180); o.location = k+UP*1.3; point(k+UP*3, '#a8f0ff', 900, .6)
        point(at(a, 36, F+5), '#ffb98a' if i % 2 else '#7adfff', 1300, 1.2)
    sm = shaft('sun', '#a8fff0', 1.4, 1.2, .2)
    for i in range(9): a = i*T/9+.2; beam(at(a, 40, 44), 3.4, at(a, -17)+UP*-50, sm, at(a+math.pi/2, 1))
    slabs(stone, CIRCLES); ring('sub', [(0, F-.4), (50, F-.4)], 48, dark, False)
    for r0 in (21.4, 27.2): ring('in', [(r0, F+.12), (r0-.5, F+.12)], 128, gold_, False)
    area((0, 0, 48), (0, 0, 0), '#8ff0e6', 26000, 26); point((0, 0, 28), '#bff7f0', 6000, 8); world('#0d4a56', .5)

def skull(m, dk, tooth):
    """One skull, joined, looking along -y."""
    have = set(bpy.data.objects); o = smooth(prim('uv_sphere', m, radius=.52, segments=18, ring_count=12), 180); fit(o, (0, 0, .62), (.92, 1.08, .95)); o = bevel(prim('cube', m, size=1), .1); fit(o, (0, -.38, .24), (.5, .42, .36))
    for q in (-1, 1): fit(smooth(prim('uv_sphere', dk, radius=.15, segments=10, ring_count=8), 180), (q*.2, -.47, .56)); fit(smooth(prim('uv_sphere', m, radius=.13, segments=10, ring_count=8), 180), (q*.34, -.4, .42))
    fit(prim('cone', dk, radius1=.08, depth=.16, vertices=3), (0, -.56, .42)); fit(prim('cube', dk, size=1), (0, -.57, .22), (.42, .05, .03)); new = [o for o in bpy.data.objects if o not in have]
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in new]; bpy.context.view_layer.objects.active = new[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); o = bpy.context.object; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); o.select_set(False); return o
def crypt():
    st = stoneb('st', '#1c2224', '#4c5550', .9); wall = stoneb('wl', '#171c1f', '#434a48', 1, (52, 13, 1)); dk = plain('dk', '#050607', .95); bone = stoneb('bone', '#7c7460', '#cfc4a4', 2); ir = metal('ir', '#4c5654', '#15191a', .45); fire = plain('gf', '#b8ffcf', 1, 0, 26, '#4dff96'); moon = plain('moon', '#e8f4ff', 1, 0, 7, '#cfe4ff'); silver = metal('sil', '#c3ccc4', '#5a665f', .34); shroud = plain('shroud', '#1a2b28', .95)
    n = 12; drum(49, F, 40, wall); ring('dome', [(49, 39), (46, 48), (38, 56), (24, 62), (0, 65)], 64, dk, False); ring('pl', [(49, F+2.4), (47.4, F+2.4), (47, F+2), (47, F)], 96, st, False)
    def col():
        for x, y in ((0, 0), (.0, 1.5), (0, -1.5), (-1.3, .8), (-1.3, -.8)): ring('c', [(1.05, F), (1.05, F+1.4), (.75, F+2), (.7, 13), (1, 13.4), (1.2, 14.6), (0, 14.6)], 14, st, False).location = (x, y, 0)
        box(st, (0, 0, F+.7), (5, 5.4, 1.4), b=.2); box(st, (0, 0, 15.2), (5, 5.4, 1.4), b=.25)
    pillars(n, 40, col)
    for i in range(n):
        a = (i+.5)*T/n; a1 = a+T/n
        for rr, m, dz in ((.95, st, 0), (.45, st, -1.2), (.2, silver, -1.9)): curve([at(a+.05+(a1-a-.1)*t, 40, 15.8+dz+12*(1-abs(2*t-1)**1.35)) for t in [k/22 for k in range(23)]], rr, m)
        curve([at(a, 40*(1-t), 15.8+38*math.sin(t*math.pi/2)**.8) for t in [k/16 for k in range(17)]], .6, st)
        # a dish of green fire on every pillar, held up by a chain
        c = at(a, 36.4, 4.6); o = ring('dish', [(0, 0), (1.1, .1), (1.5, .8), (1.3, .8), (.9, .3), (0, .3)], 20, ir, False); o.location = c
        for j in range(3): b = j*T/3; curve([c+at(b, 1.4)+UP*.8, c+UP*5], .05, ir)
        curve([c+UP*5, at(a, 38.4, 11)], .08, ir)
        for j in range(6): b = R.uniform(0, T); w = R.uniform(.35, .62); o = linked('gfl', lambda: smooth(lathe('fl', [(0, 0), (.62, .28), (.72, .6), (.42, 1.2), (.12, 1.9), (0, 2.2)], 10, fire, False), 180), c+at(b, R.uniform(0, .8))+UP*.6, (w, w, w*R.uniform(1, 1.9)))
        point(c+UP*2.2, '#4dff96', 1800, .8)
    sk = lambda: skull(bone, dk, bone)
    def moonwin(a):
        c = at(a, 47.4); q = at(a+math.pi/2, 1); inn = at(a, -1); P = [c+q*(4.8*x)+UP*(0+19*y) for x, y in [(-1, 0), (1, 0), (1, .6)]+[(1-t, .6+.4*(1-(1-t)**1.6)**.7) for t in [k/12 for k in range(1, 12)]]+[(0, 1)]+[(-t, .6+.4*(1-t**1.6)**.7) for t in [k/12 for k in range(1, 12)]]+[(-1, .6)]]
        sky_ = glowing('msky', [(0, '#1b3a4a'), (.5, '#16283e'), (1, '#0a1426')], 1.1); f = mesh('win', [tuple(p) for p in P], [tuple(range(len(P)))], sky_); uv = f.data.uv_layers.new(); [setattr(uv.data[i], 'uv', (0, (P[i].z)/19)) for i in range(len(P))]
        o = prim('cylinder', moon, radius=2.3, depth=.05, vertices=40); fit(o, c+inn*.15+q*1.2+UP*11.5, rot=(math.pi/2, 0, a+math.pi/2)); curve([p+inn*.3 for p in P], .55, st, closed=True); [curve([c+inn*.4+q*x+UP*0, c+inn*.4+q*x+UP*(17.5-abs(x)*1.3)], .13, ir) for x in (-3.2, -1.6, 0, 1.6, 3.2)]; [curve([c+inn*.4-q*4.8+UP*z, c+inn*.4+q*4.8+UP*z], .1, ir) for z in (4, 8, 12)]
        def tree(p, d, l, r, k):
            e_ = p+d*l; curve([p, e_], r, dk, 1, lambda t: 1-.3*t); [tree(e_, (d+q*R.uniform(-.9, .9)+UP*R.uniform(-.15, .45)).normalized(), l*R.uniform(.6, .85), r*.68, k-1) for _ in range(2 if k else 0)]
        tree(c+inn*.2-q*2.4, UP, 5, .32, 5); area(c+inn*2+UP*10, c+inn*26+UP*F, '#8fb4ff', 9000, 8, 16); m = shaft('msh', '#9fc4ff', 1.3); [beam(c+inn*.8+q*x+UP*15, 1.1, inn*24+UP*-25, m, q) for x in (-3, 0, 3)]
    def bones(a): # a wall of skulls behind an arch
        c = at(a, 45.4); q = at(a+math.pi/2, 1)
        for j in range(9):
            w = 4.6 if j < 6 else 4.6*math.sqrt(max(0, 1-((j-5)/4.4)**2)); k = int(w*2/1.16)
            for i in range(k): linked('skull', sk, c+q*(-w+w*2*(i+.5)/k)+UP*(F+2.6+j*1.55), 1.32*R.uniform(.92, 1.06), (R.uniform(-.1, .1), R.uniform(-.14, .14), a-math.pi/2+R.uniform(-.25, .25)))
            box(st, c+at(a, .6)+UP*(F+2.5+j*1.55), (1.8, 9.8, .2), (0, 0, a), .04)
        for x in (-3, 0, 3): p = at(a, 43.4)+q*x+UP*(F+2.4); candle(p.x, p.y, p.z, R.uniform(.5, 1.1), .24)
        point(at(a, 41, F+7), '#7dffb0', 900, 1)
    def tomb_(a): # a stone lord asleep on his coffin, under a torn cloth
        c = at(a, 41.5, F); box(st, c+UP*1.6, (4, 9, 3.2), (0, 0, a), .25); box(st, c+UP*3.5, (4.8, 9.8, .7), (0, 0, a), .2); q = at(a+math.pi/2, 1)
        for x in (-3, -1, 1, 3): box(silver, c+at(a, -2.06)+q*x+UP*1.6, (.1, 1.3, 2), (0, 0, a), .05)
        o = smooth(prim('uv_sphere', st, radius=1, segments=24, ring_count=14), 180); fit(o, c+UP*4.3+q*-.6, (1.15, 3.4, .75), (0, 0, a)); o = smooth(prim('uv_sphere', st, radius=.8, segments=20, ring_count=12), 180); fit(o, c+UP*4.6+q*3.5); box(silver, c+UP*5.1+q*-.4, (.35, 4.6, .16), (0, 0, a), .04); box(silver, c+UP*5.1+q*1.2, (1.7, .35, .2), (0, 0, a), .04)
        nx, nz = 20, 26; v = []; b = at(a, 46.6)
        for k in range(nz+1):
            for i in range(nx+1): u = i/nx*2-1; t = k/nz; v.append(tuple(b+q*(u*3.6)+at(a, -1)*(.5+.4*math.sin(u*8+t)*(.3+t*.7))+UP*(19-t*(13+2.2*math.sin(u*13)+1.6*math.sin(u*29)))))
        mesh('cl', v, [(k*(nx+1)+i, k*(nx+1)+i+1, (k+1)*(nx+1)+i+1, (k+1)*(nx+1)+i) for k in range(nz) for i in range(nx)], shroud, True); curve([b+q*-4.2+at(a, -.5)+UP*19.1, b+q*4.2+at(a, -.5)+UP*19.1], .2, silver)
        for x in (-5.4, 5.4): p = at(a, 38.5)+q*x; candles(p.x, p.y, F, 6, 1.1, 2.4, 340, int(a*9+x))
    for i in range(n): a = i*T/n+T/4; (moonwin, bones, tomb_)[i % 3](a)
    slabs(stoneb('sl', '#12171a', '#363f3d', .55), CIRCLES); ring('sub', [(0, F-.4), (50, F-.4)], 48, dk, False)
    for i in range(170): a = R.uniform(0, T); linked('skull', sk, at(a, R.uniform(33, 40), F+R.uniform(-.1, .3)), R.uniform(1.1, 1.5), (R.uniform(-.5, .5), R.uniform(-.5, .5), R.uniform(0, 6))) if i % 3 == 0 else fit(linked('bn', lambda: smooth(lathe('bn', [(0, -1), (.16, -.98), (.2, -.86), (.09, -.7), (.08, .7), (.2, .86), (.16, .98), (0, 1)], 8, bone, False)), at(a, R.uniform(31, 41), F+.16), 1), at(a, R.uniform(31, 41), F+.16), (1.2,)*3, (math.pi/2, 0, R.uniform(0, 6)))
    mist = glowing('mist', [(0, '#1f6b52'), (1, '#1f6b52')], .5); 
    for r_, z_ in ((44, 2.6), (39, 1.7), (34, .9)): # low mist
        m, N, L, p, o = nodes('mist'); N.remove(p); e = N.new('ShaderNodeEmission'); e.inputs[0].default_value = rgb('#3fae84'); e.inputs[1].default_value = .32; t_ = N.new('ShaderNodeBsdfTransparent'); mx = N.new('ShaderNodeMixShader'); u = N.new('ShaderNodeTexCoord'); sp = N.new('ShaderNodeSeparateXYZ'); L.new(u.outputs['UV'], sp.inputs[0]); nn = tex(N, L, 'Noise', (22, 1.6, 1), 'UV', Scale=1, Detail=5); q_ = N.new('ShaderNodeMath'); q_.operation = 'SUBTRACT'; L.new(nn.outputs['Fac'], q_.inputs[0]); L.new(sp.outputs[1], q_.inputs[1]); q2 = N.new('ShaderNodeMath'); q2.operation = 'MULTIPLY'; q2.use_clamp = True; L.new(q_.outputs[0], q2.inputs[0]); q2.inputs[1].default_value = .8; L.new(q2.outputs[0], mx.inputs[0]); L.new(t_.outputs[0], mx.inputs[1]); L.new(e.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], o.inputs[0]); ghost(drum(r_, F, F+z_*4, m, 72))
    point((0, 0, 30), '#b8ffd8', 11000, 7); area((0, 0, 40), (0, 0, 0), '#7f9cff', 7000, 24); world('#1a3a3a', .4)

def grove():
    bark = stoneb('bark', '#15100d', '#4a382a', (.9, .9, .22)); moss = stoneb('moss', '#16240f', '#3f5a20', 1.6); leafs = [plain('lf'+str(i), c, .7, 0, .02, c) for i, c in enumerate(('#1d4a1c', '#2d6424', '#173c22', '#4a7a2a'))]; ruin = stoneb('ruin', '#2c322c', '#6b705c', .8); shroom = plain('shr', '#7affe0', .6, 0, 4.5, '#3fffd0'); shroom2 = plain('shr2', '#ffc46a', .6, 0, 4, '#ffa040'); stem = plain('stem', '#cfd8c0', .7, 0, .25, '#8affd8'); br = metal('br', '#c9a256', '#5a4420', .35); lamp = plain('lamp', '#ffe0a0', .4, 0, 16, '#ffbe62'); fog = [plain('fb', '#0b1f22', 1)]
    drum(80, F-2, 66, glowing('night', [(0, '#0f3a30'), (.18, '#1c5a4c'), (.42, '#12404c'), (.7, '#0a2038'), (1, '#050d1c')], .9, 'Object', ((.032, .032, .06), 1, .16)), 96)
    def trunk(a, r, w, h, m, seed, roots=7, lean=0):
        q = random.Random(seed); ph = [q.uniform(0, 6) for _ in range(6)]; seg, rows = 34, 30; v = []; c0 = at(a, r)
        for j in range(rows+1):
            t = j/rows; z = F-.5+t*h; fl = 1+1.7*math.exp(-t*h/3.2); c = c0+Vector((math.sin(t*2+ph[0])*lean, math.cos(t*2.3+ph[1])*lean, 0))
            for i in range(seg): b = i*T/seg; k = w*fl*(1-.25*t)*(1+(.10+.22*math.exp(-t*h/4))*math.sin(b*roots+ph[2]+t*1.5)+.07*math.sin(b*3+ph[3]+t*4)+.05*math.sin(b*11+t*9)); v.append((c.x+k*math.cos(b), c.y+k*math.sin(b), z))
        return mesh('trunk', v, [(j*seg+i, j*seg+(i+1) % seg, (j+1)*seg+(i+1) % seg, (j+1)*seg+i) for j in range(rows) for i in range(seg)], m, True)
    far = [plain('far'+str(i), c, 1, 0, .5, c) for i, c in enumerate(('#0d2b2a', '#0b2226', '#123a34'))]
    for i in range(44): a = R.uniform(0, T); trunk(a, R.uniform(60, 74), R.uniform(1.2, 2.8), 70, R.choice(far), i, 5, 1)
    def cap(x, m, c, h, w, tilt=0): # a glowing mushroom
        e = Vector((R.uniform(-.2, .2)*h, R.uniform(-.2, .2)*h, h)); curve([c, c+e*.5+Vector((.1, .05, 0)), c+e], w*.16, stem, 2, lambda t: 1.3-.5*t); o = linked('cap'+m.name, lambda: smooth(lathe('cap', [(0, .62), (.4, .55), (.8, .28), (1, -.04), (.9, -.1), (.4, .06), (0, .1)], 18, m, False)), c+e, (w, w, w), (R.uniform(-.25, .25), R.uniform(-.25, .25), 0))
    n = 10
    for i in range(n): # the ring of old giants
        a = (i+.5)*T/n+R.uniform(-.05, .05); r = 44+R.uniform(-2, 2.5); w = R.uniform(3.2, 4.6); trunk(a, r, w, 60, bark, i*13+5, R.choice((6, 7, 8)), .8)
        for j in range(5): # shelf mushrooms and moss up the trunk
            b = a+math.pi+R.uniform(-.7, .7); z = F+R.uniform(3, 17); p = at(a, r)+at(b, w*1.12, z); o = linked('shelf', lambda: smooth(lathe('sf', [(0, .2), (.7, .14), (1, 0), (.7, -.12), (0, -.14)], 14, shroom, False)), p, R.uniform(.6, 1.3), (R.uniform(-.1, .1), .1, 0))
        for j in range(4): cap(0, R.choice((shroom, shroom, shroom2)), at(a+R.uniform(-.13, .13), r-w*1.9-R.uniform(0, 3), F), R.uniform(1, 3.4), R.uniform(.7, 1.7))
        point(at(a, r-w-4, F+3), '#5affd4', 1100, 1)
        for j in range(4): # roots running in over the floor
            b = a+R.uniform(-.09, .09); curve([at(b+math.sin(t*5+j)*.03, r-w-t*13, F+.7*(1-t)-.1) for t in [k/12 for k in range(13)]], .75, bark, 2, lambda t: 1.1-t)
    # leaves overhead: thousands, in clumps, with gaps for the moon
    def clump(m):
        q = random.Random(m.name); v, f = [], []
        for i in range(90):
            d = Vector((q.gauss(0, 1), q.gauss(0, 1), q.gauss(0, .55))); d = d.normalized()*q.uniform(.55, 1); u = Vector((q.gauss(0, 1), q.gauss(0, 1), q.gauss(0, .6))).normalized(); w = u.cross(d).normalized()*.09; k = len(v); v += [tuple(d), tuple(d+u*.17+w), tuple(d+u*.42), tuple(d+u*.17-w)]; f.append((k, k+1, k+2, k+3))
        return mesh('cl', v, f, m)
    for i in range(420):
        a = R.uniform(0, T); r = 26+26*math.sqrt(R.random()); z = 25+R.uniform(-3, 9)-(r-26)*.22+3*math.sin(a*5); m = R.choice(leafs); w = R.uniform(3.4, 6.4); linked('leaf'+m.name, lambda: clump(m), at(a, r, z), (w, w, w*.72), (0, 0, R.uniform(0, 6)))
    for i in range(46): # vines
        a = R.uniform(0, T); r = R.uniform(31, 45); h = R.uniform(6, 17); z = 24; b = a+R.uniform(.08, .22); pts = [at(a+(b-a)*t, r, z-h*4*t*(1-t)*.8) for t in [k/14 for k in range(15)]]; curve(pts, .12, moss, 1)
        for p in pts[2:-2]: m = R.choice(leafs); linked('leaf'+m.name, lambda: clump(m), p, R.uniform(.45, .8), (0, 0, R.uniform(0, 6)))
    for i in range(130): # ferns and undergrowth
        a = R.uniform(0, T); m = R.choice(leafs); w = R.uniform(1, 2.6); linked('leaf'+m.name, lambda: clump(m), at(a, R.uniform(37, 50), F+R.uniform(0, 1.2)), (w, w, w*.8), (0, 0, R.uniform(0, 6)))
    for i in range(5): # what is left of an old ring of arches
        a = i*T/5+T/4; q = at(a+math.pi/2, 1); c = at(a, 39.5); 
        for x in (-4.6, 4.6):
            for j in range(6): box(ruin, c+q*(x+R.uniform(-.12, .12))+UP*(F+1.1+j*2.25), (2.3, 2.2, 2.15), (R.uniform(-.03, .03), 0, a+R.uniform(-.06, .06)), .2)
        k = 11; broken = i % 2
        for j in range(k):
            if broken and 4 < j < 8: continue
            t = (j+.5)/k*math.pi; box(ruin, c+q*(4.6*math.cos(t))+UP*(F+14.4+4.6*math.sin(t)), (2.2, 1.5, 2), (t, 0, a), .18)
        p = at(a, 38.4, F+13.2); curve([c+UP*(F+18.4), p+UP*1.4], .06, br); o = ring('lt', [(0, 1.4), (.9, 1), (.95, .85), (.7, .85), (.7, -.8), (.95, -.85), (.9, -1), (0, -1.05)], 8, br, False); o.location = p; o = smooth(prim('uv_sphere', lamp, radius=.62, segments=16, ring_count=10), 180); o.location = p; point(p+at(a, -1.6), '#ffc070', 2100, .7)
        curve([c+q*(1.6*math.cos(t*T/30))+at(a, 3.5)+UP*(F+7+1.6*math.sin(t*T/30)) for t in range(31)], .13, shroom)
    m = shaft('ms', '#a8d8ff', 1.3, 1.3, .17)
    for i in range(8): a = i*T/8+.3; beam(at(a, 34, 34), 3.4, at(a, -12)+UP*-42, m, at(a+math.pi/2, 1))
    for i in range(260): a = R.uniform(0, T); linked('fly', lambda: prim('ico_sphere', lamp, subdivisions=1, radius=1), at(a, R.uniform(30, 46), R.uniform(F+2, 20)), R.uniform(.05, .12))
    # floor: turf, stepping stones in rings, small lights
    o, _ = grid('turf', 104, 104, 130, 130, lambda X, Y: .5*fbm(X*.35+9, Y*.35, 5)-.42, moss); o.location.z = F
    for r0, k in ((12, 10), (18, 16), (23.5, 22), (28.5, 28), (34, 30)):
        for i in range(k): a = (i+R.uniform(-.2, .2))*T/k+r0; o = rock(ruin, i+int(r0), 1, 2, .3); w = R.uniform(1.3, 2.3); fit(smooth(o, 40), at(a, r0+R.uniform(-.7, .7), F-.05), (w, w*R.uniform(.7, 1), .8), (0, 0, R.uniform(0, 6)))
    for i in range(60): a = R.uniform(0, T); cap(0, R.choice((shroom, shroom2)), at(a, R.uniform(21, 36), F), R.uniform(.3, .9), R.uniform(.25, .6))
    area((0, 0, 36), (0, 0, 0), '#9fd0ff', 15000, 22); point((0, 0, 26), '#cfeedd', 5000, 7); point((0, 0, 4), '#ffd9a0', 700, 8); world('#123a3a', .5)

def dawn():
    marble = stoneb('mar', '#8b7f72', '#d9cdb9', .5); marble2 = stoneb('mar2', '#8d8074', '#cbbfae', .6); gold_ = metal('gd', '#ffdc8a', '#c98f3a', .24); cloth = plain('clo', '#e9e2d4', .9); blue = plain('blu', '#2f5a9c', .85); fire = plain('ff', '#ffd9a0', 1, 0, 26, '#ffc06a')
    sky_, N, L, p, o = nodes('sky'); N.remove(p); e = N.new('ShaderNodeEmission'); u = N.new('ShaderNodeTexCoord'); sp = N.new('ShaderNodeSeparateXYZ'); L.new(u.outputs['UV'], sp.inputs[0]); r = ramp(N, (0, '#d98a4e'), (.22, '#ffb25e'), (.36, '#e08a62'), (.52, '#6f6a94'), (.72, '#2f4c86'), (1, '#14264e')); L.new(sp.outputs[1], r.inputs[0])
    n = tex(N, L, 'Noise', (.0085, .0085, .0225), 'Object', Scale=1.1, Detail=9, Roughness=.58, Distortion=.5); cr = ramp(N, (.5, '#000000'), (.7, '#c8c8c8')); L.new(n.outputs['Fac'], cr.inputs[0]); mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(cr.outputs[0], mx.inputs[0]); L.new(r.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = rgb('#ffb98a'); L.new(mx.outputs[2], e.inputs[0]); e.inputs[1].default_value = .7; L.new(e.outputs[0], o.inputs[0]); drum(170, -70, 150, sky_, 128)
    SA = math.pi/2+.62; o = prim('uv_sphere', plain('sun', '#fff4d8', 1, 0, 42, '#ffe2a8'), radius=7, segments=32, ring_count=16); o.location = at(SA, 160, 34); area(at(SA, 90, 48), (0, 0, 4), '#ffbd70', 300000, 26)
    haze = [plain('hz'+str(i), c, 1, 0, .8, c) for i, c in enumerate(('#c98c6c', '#94677a', '#5a4a72'))]
    for k, (r0, h) in enumerate(((150, 40), (128, 28), (108, 18))): # mountains over the clouds, each row nearer and darker
        x = np.linspace(0, T, 241); hh = fbm((np.cos(x)*3+20+k*9)[None], (np.sin(x)*3+20)[None], 8+k, 6, True)[0]; v = []
        for i in range(241): v += [tuple(at(x[i], r0, -60)), tuple(at(x[i], r0, -34+h*1.9*hh[i]**1.5+k*3))]
        mesh('mt', v, [(2*i, 2*i+2, 2*i+3, 2*i+1) for i in range(240)], haze[k])
    # a sea of cloud below
    o, _ = grid('cl', 380, 380, 190, 190, lambda X, Y: 15*fbm(X*.045+30, Y*.045+30, 3, 6)-34, plain('cloud', '#e8b99a', 1, 0, .2, '#ff9a5a'))
    def tower(p, r_, h, k=1): # a far white city
        m = plain('tw', '#caa58e', 1, 0, .16, '#e8a070'); o = prim('cylinder', m, radius=r_, depth=h, vertices=20); o.location = p+UP*h/2; o = prim('cone', haze[2], radius1=r_*1.35, radius2=0, depth=r_*3.2, vertices=20); o.location = p+UP*(h+r_*1.5); o = prim('cylinder', m, radius=r_*1.25, depth=r_*.5, vertices=20); o.location = p+UP*(h-.2)
    for a0 in (math.pi/2-.55, math.pi*1.5+.35, .1):
        for i in range(15): d = R.gauss(0, .05); tower(at(a0+d, 98+R.uniform(-5, 5), -27), R.uniform(1.1, 2.6), max(8, 40-abs(d)*330)*R.uniform(.55, 1.05))
    n = 16
    def col():
        box(marble, (0, 0, F+.5), (5, 5, 1), b=.15); ring('c', [(2.35, F+1), (2.4, F+1.5), (1.95, F+2), (2.15, F+2.4), (1.75, F+2.9), (1.45, 12.2), (1.7, 12.5), (0, 12.6)], 30, marble, False)
        for i in range(14): a = i*T/14; ring('fl', [(.24, F+3), (.2, 12)], 8, marble, False).location = (1.5*math.cos(a), 1.5*math.sin(a), 0)
        ring('g', [(1.66, 12.5), (1.95, 12.7), (1.66, 13)], 30, gold_, False); ring('cap', [(1.6, 12.8), (2.2, 14.4), (2.7, 15), (0, 15)], 30, marble, False); box(marble, (0, 0, 15.4), (5.4, 5.4, .8), b=.12)
        for x, y in ((1, 1), (1, -1), (-1, 1), (-1, -1)): o = smooth(prim('torus', gold_, major_radius=.6, minor_radius=.24, major_segments=20, minor_segments=8), 180); fit(o, (x*2.1, y*2.1, 14.5), rot=(math.pi/2, 0, math.atan2(y, x)))
    pillars(n, 40, col)
    ring('ent', [(42.6, 15.8), (37.4, 15.8), (37.2, 16.6), (37.6, 17), (37.6, 19.4), (36.8, 20), (36.6, 20.8), (43.4, 20.8), (43.2, 20), (42.6, 19.4)], 160, marble); ring('entg', [(37.55, 17.3), (37.4, 17.45), (37.4, 17.7), (37.55, 17.85)], 160, gold_, False); ring('entg', [(37.55, 18.7), (37.4, 18.85), (37.4, 19.1), (37.55, 19.25)], 160, gold_, False)
    for i in range(96): a = (i+.5)*T/96; box(gold_ if i % 2 else marble2, at(a, 37.5, 18.25), (.25, 1.1, .6), (0, 0, a), .05)
    for i in range(n): # statues on the roof line, banners and low walls between the pillars
        a = i*T/n+T/4; q = at(a+math.pi/2, 1); inn = at(a, -1); a2 = a+T/n/2
        for x in range(-6, 7): p = at(a, 42)+q*(x*.98)+UP*F; linked('bal', lambda: smooth(lathe('bal', [(.3, 0), (.34, .2), (.18, .5), (.36, 1.3), (.3, 1.8), (.16, 2.5), (.3, 2.9), (0, 2.9)], 12, marble, False)), p, 1)
        box(marble, at(a, 42, F+3.2), (1.3, 13.4, .6), (0, 0, a), .12); box(marble, at(a, 42, F+.12), (1.5, 13.4, .3), (0, 0, a), .05)
        c = at(a2, 40, 20.8); box(marble, c+UP*.6, (3, 3, 1.2), (0, 0, a2), .15) # winged guard with a spear
        k = at(a2, -1); w = at(a2+math.pi/2, 1); o = smooth(lathe('gd', [(1.05, 0), (.95, 1.6), (.62, 3), (.8, 4.1), (.5, 4.7), (.28, 5), (0, 5.05)], 16, marble, False)); o.location = c+UP*1.2; o = smooth(prim('uv_sphere', marble, radius=.46, segments=16, ring_count=10), 180); o.location = c+UP*6.6; curve([c+k*.4+w*1.25+UP*1.2, c+k*.4+w*1.25+UP*9], .09, gold_)
        for sd in (-1, 1): mesh('wing', [tuple(c-k*.4+w*sd*.3+UP*5.6), tuple(c-k*.7+w*sd*1.7+UP*8.4), tuple(c-k*.8+w*sd*2.7+UP*8), tuple(c-k*.7+w*sd*2.5+UP*5.4), tuple(c-k*.6+w*sd*1.6+UP*3), tuple(c-k*.5+w*sd*.6+UP*2.4)], [(0, 1, 2, 3, 4, 5)], marble)
        if i % 4 == 2:
            nx, nz = 20, 26; b = at(a, 38); v = []
            for j in range(nz+1):
                for g in range(nx+1): uu = g/nx*2-1; t = j/nz; v.append(tuple(b+q*(uu*2.7)+inn*(.35*math.sin(uu*6+t*1.6)*(.3+t*.7)+.25)+UP*(15-t*14-1.8*(1-abs(uu))*(j == nz))))
            mesh('ban', v, [(j*(nx+1)+g, j*(nx+1)+g+1, (j+1)*(nx+1)+g+1, (j+1)*(nx+1)+g) for j in range(nz) for g in range(nx)], blue, True); [curve([Vector(v[j*(nx+1)+g])+inn*.07 for j in range(nz+1)], .13, gold_) for g in (0, nx)]; curve([Vector(v[nz*(nx+1)+g])+inn*.07 for g in range(nx+1)], .15, gold_); o = ring('sunb', [(1.1, -.05), (1.35, -.05), (1.35, .05), (1.1, .05)], 40, gold_); fit(o, b+inn*.75+UP*9, rot=(math.pi/2, 0, a+math.pi/2))
            for j in range(12): t = j*T/12; curve([b+inn*.75+q*(1.5*math.cos(t))+UP*(9+1.5*math.sin(t)), b+inn*.75+q*((2.1+.3*(j % 2))*math.cos(t))+UP*(9+(2.1+.3*(j % 2))*math.sin(t))], .09, gold_)
        if i % 4 == 0:
            p = at(a, 35, F); o = ring('bz', [(0, 0), (1.5, 0), (1.3, .5), (.4, .9), (.35, 3), (.6, 3.3), (1.7, 4), (1.9, 4.8), (1.6, 4.8), (1.2, 4.2), (0, 4)], 26, gold_, False); o.location = p
            for j in range(8): w_ = R.uniform(.5, .9); linked('flm', lambda: smooth(lathe('fl', [(0, 0), (.62, .28), (.72, .6), (.42, 1.2), (.12, 1.9), (0, 2.2)], 10, fire, False), 180), p+at(R.uniform(0, 6), R.uniform(0, 1.1))+UP*4.3, (w_, w_, w_*R.uniform(1, 1.7)))
            point(p+UP*7, '#ffc070', 1800, .8)
    floor_a, floor_b = stoneb('fa', '#8b7f72', '#cfc3b0', .5), stoneb('fb', '#2f3b52', '#5c6a84', .5); 
    for k, (r0, r1, m_) in enumerate(CIRCLES): slabs(floor_a if k % 2 == 0 else floor_b, [(r0, r1, m_)])
    for r0 in (9, 16, 24, 33): ring('in', [(r0+.22, F+.08), (r0-.22, F+.08)], 128, gold_, False)
    ring('sub', [(0, F-.6), (46, F-.6), (46, F-14)], 64, marble2, False)
    area((0, 0, 60), (0, 0, 0), '#7f98e0', 9000, 50); world('#8a7a9a', .2)

if PART in ('hall', 'floor'): {'ember': ember, 'tide': tide, 'crypt': crypt, 'grove': grove, 'dawn': dawn}[ID](); print('BUILT', ID, len(bpy.data.objects), flush=True)
if PART == 'hall':
    c = bpy.data.cameras.new('c'); c.type = 'PANO'; o = bpy.data.objects.new('c', c); o.location = (0, 0, 9); o.rotation_euler = (math.pi/2, 0, 0); bpy.context.collection.objects.link(o); s.camera = o; c.clip_end = 600
    cc = c if hasattr(c, 'panorama_type') else c.cycles; cc.panorama_type = 'EQUIRECTANGULAR'; cc.latitude_min = math.radians(-26); cc.latitude_max = math.radians(38); cc.longitude_min = -math.pi; cc.longitude_max = math.pi; cycles(6144, 1092, SPP, os.path.join(OUT, ID+'-hall.exr'))
if PART == 'floor':
    t = ring('tbl', [(0, 0), (20, 0), (20, -.9), (17, -2)], 64, iron, False); t.visible_camera = False; ring('ped', [(9, -3.4), (5.4, -6), (5, -8.4), (6.8, -9.2), (6.8, -9.6)], 48, iron, False).visible_camera = False
    ortho(4, 46, .1, 40); cycles(2048, 2048, SPP, os.path.join(OUT, ID+'-floor.exr'))
