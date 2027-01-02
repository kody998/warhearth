"""The treasure vault around the table. Everything here is modelled in code and lit with Cycles, then saved as pictures:
hall  : the round hall as a 360-degree picture, seen from the middle of the table
floor : the floor from straight above
table : the carved table from straight above, with its light, and a mask of what is metal
Usage: python vault.py OUT_DIR hall|floor|table [scale]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
OUT, WHAT = sys.argv[1], sys.argv[2]; K = float(sys.argv[3]) if len(sys.argv) > 3 else 1
s = reset(); R = random.Random(7); T = math.tau; GANG = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/assets/gang/')

def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree.nodes; return m, N, m.node_tree.links, next(n for n in N if n.type == 'BSDF_PRINCIPLED'), next(n for n in N if n.type == 'OUTPUT_MATERIAL')
def ramp(N, *stops):
    r = N.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position, e[0].color = stops[0][0], rgb(stops[0][1]); e[1].position, e[1].color = stops[-1][0], rgb(stops[-1][1])
    for p, c in stops[1:-1]: q = e.new(p); q.color = rgb(c)
    return r
def bump(N, L, b, h, k, d=.1): n = N.new('ShaderNodeBump'); n.inputs['Strength'].default_value = k; n.inputs['Distance'].default_value = d; L.new(h, n.inputs['Height']); L.new(n.outputs[0], b.inputs['Normal'])
def tex(N, L, kind, scale, space='Object', **k):
    c = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = scale if hasattr(scale, '__len__') else (scale,)*3; L.new(c.outputs[space], mp.inputs[0]); t = N.new(f'ShaderNodeTex{kind}'); L.new(mp.outputs[0], t.inputs['Vector'])
    for a, v in k.items(): t.inputs[a].default_value = v
    return t
def wood(name, a, b, c, rough=.42, scale=(.55, 7, 2)):
    m, N, L, p, _ = nodes(name); n = tex(N, L, 'Noise', scale, Scale=1.6, Detail=9, Roughness=.62, Distortion=.7); r = ramp(N, (.3, a), (.52, b), (.74, c)); L.new(n.outputs['Fac'], r.inputs[0]); g = tex(N, L, 'Noise', 1.1, Scale=.35, Detail=3); mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .55; L.new(r.outputs[0], mx.inputs[6]); r2 = ramp(N, (.3, '#7a6a62'), (.7, '#ffffff')); L.new(g.outputs['Fac'], r2.inputs[0]); L.new(r2.outputs[0], mx.inputs[7]); L.new(mx.outputs[2], p.inputs['Base Color']); p.inputs['Roughness'].default_value = rough; bump(N, L, p, n.outputs['Fac'], .35, .06); return m
def metal(name, a, b, rough=.28, scale=3):
    m, N, L, p, _ = nodes(name); n = tex(N, L, 'Noise', 1, Scale=scale, Detail=7); r = ramp(N, (.32, b), (.6, a)); L.new(n.outputs['Fac'], r.inputs[0]); L.new(r.outputs[0], p.inputs['Base Color']); p.inputs['Metallic'].default_value = 1; q = N.new('ShaderNodeMapRange'); q.inputs[3].default_value = rough+.25; q.inputs[4].default_value = rough; L.new(n.outputs['Fac'], q.inputs[0]); L.new(q.outputs[0], p.inputs['Roughness']); bump(N, L, p, n.outputs['Fac'], .12, .03); return m
def stoneb(name, a, b, scale=1, brick=None):
    m, N, L, p, _ = nodes(name); n = tex(N, L, 'Noise', scale, Scale=.7, Detail=10, Roughness=.65); r = ramp(N, (.3, a), (.7, b)); L.new(n.outputs['Fac'], r.inputs[0]); L.new(r.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .82; h = n.outputs['Fac']
    if brick:
        u = tex(N, L, 'Brick', brick, 'UV', Scale=1); u.inputs['Mortar Size'].default_value = .022; u.inputs['Color1'].default_value = (1, 1, 1, 1); u.inputs['Color2'].default_value = (.72, .72, .72, 1); u.inputs['Mortar'].default_value = (0, 0, 0, 1); mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .8; L.new(r.outputs[0], mx.inputs[6]); L.new(u.outputs['Color'], mx.inputs[7]); L.new(mx.outputs[2], p.inputs['Base Color']); mm = N.new('ShaderNodeMath'); mm.operation = 'MULTIPLY_ADD'; L.new(u.outputs['Color'], mm.inputs[0]); mm.inputs[1].default_value = 1.6; L.new(h, mm.inputs[2]); h = mm.outputs[0]
    bump(N, L, p, h, .7, .18); return m
def plain(name, c, rough=.6, metal=0, emit=0, ec=None): m, N, L, p, _ = nodes(name); p.inputs['Base Color'].default_value = rgb(c); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal; p.inputs['Emission Color'].default_value = rgb(ec or c); p.inputs['Emission Strength'].default_value = emit; return m
def picture(name, path, rough=.8, emit=0, tint=None):
    m, N, L, p, o = nodes(name); t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path); L.new(t.outputs[0], p.inputs['Base Color']); L.new(t.outputs[1], p.inputs['Alpha']); p.inputs['Roughness'].default_value = rough
    if emit: L.new(t.outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = emit
    return m
gold = metal('gold', '#ffd27c', '#c98c38', .22); brass = metal('brass', '#e2ab58', '#7d5123', .3); iron = metal('iron', '#4a4549', '#1b181c', .45); wax = plain('wax', '#efdcb8', .5, 0, .35, '#ffb25e'); flame = plain('flame', '#ffc168', 1, 0, 34, '#ffb254')
def ring(name, prof, seg, m, close=True, sm=40, sharp=True): return smooth(lathe(name, prof, seg, m, False, close), sm)
def put(o, x=0, y=0, z=0, a=0): o.location = (x, y, z); o.rotation_euler = (0, 0, a); return o
_c = {}
def linked(key, make, loc, scale=1, rot=(0, 0, 0)):
    if key not in _c: _c[key] = make(); _c[key].location = (0, 0, -500)
    return inst(_c[key], loc, scale, rot)
def candle(x, y, z, h, r=.22, light=None):
    linked('wax', lambda: smooth(lathe('wax', [(0, 1), (.7, .985), (.86, 1.02), (1, .98), (1.02, .7), (1, 0), (1.25, -.02), (1.3, -.05), (0, -.05)], 14, wax, False)), (x, y, z), (r, r, h)); linked('flame', lambda: smooth(lathe('fl', [(0, 0), (.62, .28), (.72, .6), (.42, 1.2), (.12, 1.9), (0, 2.2)], 10, flame, False), 180), (x, y, z+h+.02), r*.62)
    if light: point((x, y, z+h+.5), '#ffb36c', light, .25)
def candles(x, y, z, n, spread, hi, light, seed=0):
    q = random.Random(seed+n)
    for i in range(n): a = i*2.4; d = spread*math.sqrt((i+.3)/n); candle(x+d*math.cos(a), y+d*math.sin(a), z, q.uniform(.35, 1)*hi, q.uniform(.17, .3))
    point((x, y, z+hi+1.1), '#ffb36c', light, .5)

if WHAT in ('hall', 'floor'):
    F = -9.6; st = stoneb('st', '#2b2530', '#5c515a'); wall = stoneb('wall', '#2a2430', '#584c58', 1, (52, 13, 1)); dark = stoneb('dk', '#17131b', '#2e2732'); velvet = plain('velvet', '#3d1259', .85); velvet2 = plain('v2', '#2a0d40', .9)
    # the round wall, with room for bricks
    def drum(r, z0, z1, m, seg=96):
        v = [(r*math.cos(i*T/seg), r*math.sin(i*T/seg), z) for z in (z0, z1) for i in range(seg+1)]; o = mesh('drum', v, [(i+1, i, i+seg+1, i+seg+2) for i in range(seg)], m, True); uv = o.data.uv_layers.new()
        for p in o.data.polygons:
            for li, vi in zip(p.loop_indices, p.vertices): uv.data[li].uv = ((vi % (seg+1))/seg, vi//(seg+1))
        return o
    drum(49, F, 40, wall); ring('dome', [(49, 39), (46, 48), (38, 56), (24, 62), (0, 65)], 64, dark, False)
    ring('plinth', [(49, F+3.4), (47.4, F+3.4), (47, F+2.9), (47, F)], 96, st, False); ring('cornice', [(49, 27), (47.6, 27), (47.2, 27.6), (47.6, 28.4), (46.9, 29.2), (46.9, 30), (49, 30)], 96, st, False); ring('goldline', [(46.86, 29.4), (46.7, 29.55), (46.7, 29.75), (46.86, 29.9)], 96, gold, False)
    n = 12
    def curve(pts, r, m, res=3):
        c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = res; q = c.splines.new('POLY'); q.points.add(len(pts)-1)
        for i, p in enumerate(pts): q.points[i].co = (*p, 1)
        o = bpy.data.objects.new('c', c); c.materials.append(m); bpy.context.collection.objects.link(o); return o
    def arch(a0, a1, r, z0, h, rr, m, k=18):
        # a pointed arch between two directions
        pts = []
        for i in range(k+1):
            t = i/k; u = abs(2*t-1); z = z0+h*math.sqrt(max(0, 1-u**1.7)); a = a0+(a1-a0)*t; pts.append((r*math.cos(a), r*math.sin(a), z))
        return curve(pts, rr, m)
    def col():
        o = ring('col', [(2.5, F), (2.5, F+1), (2.25, F+1.3), (2.35, F+1.8), (1.75, F+2.6), (1.55, F+3.1), (1.45, 12), (1.7, 12.3), (1.55, 12.8), (2.1, 14.2), (2.5, 14.8), (2.5, 15.8), (0, 15.8)], 28, st, False)
        for i in range(8): a = i*T/8; q = ring('sh', [(.42, F+2.6), (.38, 12.6)], 12, st, False); q.location = (1.55*math.cos(a), 1.55*math.sin(a), 0)
        b = ring('bd', [(2.02, 1.2), (2.12, 1.4), (2.12, 1.9), (2.02, 2.1)], 28, gold, False); b2 = ring('bd', [(2.02, 12.55), (2.2, 12.75), (2.02, 12.95)], 28, gold, False); return o
    for i in range(n):
        a = (i+.5)*T/n; before = set(bpy.data.objects); col(); 
        for o in set(bpy.data.objects)-before: p = Vector(o.location); o.location = (40*math.cos(a)+p.x*math.cos(a)-p.y*math.sin(a), 40*math.sin(a)+p.x*math.sin(a)+p.y*math.cos(a), p.z); o.rotation_euler.z += a
        a1 = a+T/n
        for rr, m, dz in ((.95, st, 0), (.42, st, -1.05), (.16, gold, -1.55)): arch(a+.035, a1-.035, 40, 15.6+dz, 9.5, rr, m)
        for d in (0,): # ribs that climb to the middle of the vault
            curve([(40*math.cos(a)*(1-t), 40*math.sin(a)*(1-t), 15.8+38*math.sin(t*math.pi/2)**.8) for t in [k/16 for k in range(17)]], .6, st)
        # iron brackets with candles on every pillar
        x, y = 37.2*math.cos(a), 37.2*math.sin(a); ring('dish', [(0, 5.7), (1.1, 5.8), (1.35, 6.1), (1.25, 5.7), (.3, 5.3), (0, 5.2)], 20, brass, False).location = (x, y, 0); curve([(38.2*math.cos(a), 38.2*math.sin(a), 3.4), (37.4*math.cos(a), 37.4*math.sin(a), 3.6), (x, y, 5.3)], .13, iron); candles(x, y, 5.85, 4, .75, 1.7, 420, i)
    glassc = ['#8b5cff', '#5a7bff', '#c44dff', '#ffb648', '#3fc7d8']
    def window(a, r=47.6, w=4.3, z0=1.5, h=21):
        q = Vector((-math.sin(a), math.cos(a), 0)); c = Vector((r*math.cos(a), r*math.sin(a), 0)); inn = Vector((-math.cos(a), -math.sin(a), 0)); prof = [(-1, 0), (1, 0), (1, .62)]+[(1-t, .62+.38*math.sqrt(1-(1-t)**1.9)) for t in [k/10 for k in range(1, 10)]]+[(0, 1)]+[(-t, .62+.38*math.sqrt(1-t**1.9)) for t in [k/10 for k in range(1, 10)]]+[(-1, .62)]
        P = [c+q*(x*w)+Vector((0, 0, z0+y*h)) for x, y in prof]; m, N, L, p, o = nodes('glass'); v = tex(N, L, 'Voronoi', .62, 'Object', Scale=1); rr = ramp(N, (0, '#2a1a86'), (.24, '#4c30b4'), (.44, '#234a9c'), (.62, '#6b2c98'), (.8, '#c98a34'), (1, '#1f7f8c')); rr.color_ramp.interpolation = 'CONSTANT'; sp = N.new('ShaderNodeSeparateColor'); L.new(v.outputs['Color'], sp.inputs[0]); L.new(sp.outputs[0], rr.inputs[0]); v2 = tex(N, L, 'Voronoi', .62, 'Object', Scale=1); v2.feature = 'DISTANCE_TO_EDGE'; le = N.new('ShaderNodeMapRange'); le.inputs[1].default_value = .02; le.inputs[2].default_value = .07; L.new(v2.outputs['Distance'], le.inputs[0]); lm = N.new('ShaderNodeMath'); lm.operation = 'MULTIPLY'; lm.inputs[1].default_value = 2.3; L.new(le.outputs[0], lm.inputs[0]); L.new(rr.outputs[0], p.inputs['Emission Color']); L.new(lm.outputs[0], p.inputs['Emission Strength']); p.inputs['Base Color'].default_value = (0, 0, 0, 1)
        mesh('win', [tuple(x) for x in P], [tuple(range(len(P)))], m); L2 = [tuple(x+inn*.2) for x in P]; curve(L2+[L2[0]], .5, st); curve([tuple(Vector(x)+inn*.35) for x in L2]+[tuple(Vector(L2[0])+inn*.35)], .16, gold)
        for x in (-.34, .34): curve([tuple(c+inn*.25+q*(x*w)+Vector((0, 0, z0))), tuple(c+inn*.25+q*(x*w)+Vector((0, 0, z0+h*.72)))], .17, st)
        for y in (.2, .4, .6): curve([tuple(c+inn*.25+q*(-w)+Vector((0, 0, z0+h*y))), tuple(c+inn*.25+q*w+Vector((0, 0, z0+h*y)))], .09, iron)
        ro = [tuple(c+inn*.3+q*(1.5*math.cos(t*T/24))+Vector((0, 0, z0+h*.8+1.5*math.sin(t*T/24)))) for t in range(25)]; curve(ro, .16, st); l = bpy.data.lights.new('wl', 'AREA'); l.energy = 2600; l.color = rgb('#8a6cff')[:3]; l.shape = 'RECTANGLE'; l.size = w*1.8; l.size_y = h*.8; o2 = bpy.data.objects.new('wl', l); o2.location = c+inn*1.2+Vector((0, 0, z0+h*.5)); o2.rotation_euler = (inn+Vector((0, 0, -.35))).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o2); o2.visible_camera = False
        # light falling in: a soft sheet that fades toward the floor
        m2, N, L, p, o = nodes('shaft'); N.remove(p); e = N.new('ShaderNodeEmission'); e.inputs[0].default_value = rgb('#8f78ff'); tr = N.new('ShaderNodeBsdfTransparent'); mx = N.new('ShaderNodeMixShader'); uvn = N.new('ShaderNodeTexCoord'); se = N.new('ShaderNodeSeparateXYZ'); L.new(uvn.outputs['UV'], se.inputs[0]); wv = N.new('ShaderNodeMath'); wv.operation = 'POWER'; L.new(se.outputs[1], wv.inputs[0]); wv.inputs[1].default_value = 1.7; si = N.new('ShaderNodeMath'); si.operation = 'SINE'; mu = N.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = math.pi; L.new(se.outputs[0], mu.inputs[0]); L.new(mu.outputs[0], si.inputs[0]); pr = N.new('ShaderNodeMath'); pr.operation = 'MULTIPLY'; L.new(wv.outputs[0], pr.inputs[0]); L.new(si.outputs[0], pr.inputs[1]); p3 = N.new('ShaderNodeMath'); p3.operation = 'MULTIPLY'; L.new(pr.outputs[0], p3.inputs[0]); p3.inputs[1].default_value = .075; L.new(p3.outputs[0], mx.inputs[0]); L.new(tr.outputs[0], mx.inputs[1]); L.new(e.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], o.inputs[0]); e.inputs[1].default_value = 1.6
        for x0 in (-.6, 0, .6):
            A = c+q*((x0-.4)*w)+inn*.6+Vector((0, 0, z0+h*.86)); B = c+q*((x0+.4)*w)+inn*.6+Vector((0, 0, z0+h*.86)); d = inn*21+Vector((0, 0, -26)); f = mesh('shaft', [tuple(A+d), tuple(B+d), tuple(B), tuple(A)], [(0, 1, 2, 3)], m2); uv = f.data.uv_layers.new(); 
            for li, u in zip(range(4), ((0, 0), (1, 0), (1, 1), (0, 1))): uv.data[li].uv = u
            f.visible_shadow = False; f.visible_diffuse = False; f.visible_glossy = False
    crest = picture('crest', GANG+'mark.webp', .45, .35)
    def banner(a, r=46.4, w=2.9, z1=22, h=17):
        q = Vector((-math.sin(a), math.cos(a), 0)); c = Vector((r*math.cos(a), r*math.sin(a), 0)); inn = Vector((-math.cos(a), -math.sin(a), 0)); nx, nz = 24, 30; v = []
        for k in range(nz+1):
            for i in range(nx+1): u = i/nx*2-1; t = k/nz; fold = .34*math.sin(u*7+t*1.2)*(.35+t*.65)+.16*math.sin(u*17+1); tip = -2.4*(1-abs(u))*(t == 1); v.append(tuple(c+q*(u*w)+inn*(fold+.5)+Vector((0, 0, z1-t*h+tip))))
        f = [(k*(nx+1)+i, k*(nx+1)+i+1, (k+1)*(nx+1)+i+1, (k+1)*(nx+1)+i) for k in range(nz) for i in range(nx)]; mesh('ban', v, f, velvet, True); curve([tuple(Vector(v[k*(nx+1)])+inn*.06) for k in range(nz+1)], .11, gold); curve([tuple(Vector(v[k*(nx+1)+nx])+inn*.06) for k in range(nz+1)], .11, gold); curve([tuple(Vector(v[nz*(nx+1)+i])+inn*.06) for i in range(nx+1)], .13, gold); curve([tuple(c+q*(-w-1)+inn*.5+Vector((0, 0, z1+.1))), tuple(c+q*(w+1)+inn*.5+Vector((0, 0, z1+.1)))], .2, gold)
        o = prim('plane', crest, size=1); o.scale = (4.7, 4.7, 1); o.location = c+inn*1.05+Vector((0, 0, z1-h*.45)); o.rotation_euler = (math.pi/2, 0, a-math.pi/2)
    cols = ['#1f7a48', '#5a2a96', '#8f2238', '#1f4f8f', '#a8702a', '#7a2a86']; pots = [plain('pot'+str(i), c, .08, 0, .42, c) for i, c in enumerate(cols)]; oak = wood('oak', '#150a06', '#3a1f10', '#643a1e'); books = [plain('bk'+str(i), c, .7) for i, c in enumerate(['#5a1420', '#1c2f52', '#2f4a24', '#4b2a6a', '#6e4a1c', '#23262c'])]
    def shelves(a, r=46.2, w=4.6):
        q = Vector((-math.sin(a), math.cos(a), 0)); c = Vector((r*math.cos(a), r*math.sin(a), 0)); inn = Vector((-math.cos(a), -math.sin(a), 0)); back = bevel(prim('cube', oak, size=1), .05); back.scale = (.5, w*2+1, 21); back.location = c-inn*.9+Vector((0, 0, 4.5)); back.rotation_euler.z = a
        for sx in (-1, 1): o = bevel(prim('cube', oak, size=1), .08); o.scale = (2.4, .6, 22); o.location = c+q*(sx*(w+.3))+Vector((0, 0, 4.5)); o.rotation_euler.z = a
        for z in (-5, -1, 3, 7, 11, 15):
            o = bevel(prim('cube', oak, size=1), .06); o.scale = (2.3, w*2+.6, .35); o.location = c+Vector((0, 0, z)); o.rotation_euler.z = a; x = -w+.4
            while x < w-.4:
                k = R.random(); b = c+q*x+inn*R.uniform(-.1, .4)+Vector((0, 0, z+.18))
                if k < .62:
                    h = R.uniform(1.9, 3.1); t = R.uniform(.28, .62); o = prim('cube', R.choice(books), size=1); o.scale = (1.5, t, h); o.location = b+Vector((0, 0, h/2)); o.rotation_euler = (R.choice((0, 0, 0, .12)), 0, a); g = prim('cube', gold, size=1); g.scale = (1.53, t*1.02, .1); g.location = b+Vector((0, 0, h*.8)); g.rotation_euler = o.rotation_euler; x += t+.05
                elif k < .86: h = R.uniform(.7, 1.15); o = smooth(lathe('pt', [(0, 0), (.62, .05), (.8, .5), (.7, .95), (.28, 1.3), (.25, 1.8), (.34, 1.85), (0, 1.86)], 14, R.choice(pots), False)); o.scale = (h,)*3; o.location = b; x += 1.7*h
                elif k < .93: candle(*b, R.uniform(.9, 1.7), .24); x += .9
                else: x += R.uniform(.4, 1.2)
        point(c+inn*3+Vector((0, 0, 9)), '#ffb571', 700, 1); point(c+inn*3+Vector((0, 0, 1)), '#ffb571', 420, 1)
    for i in range(n):
        a = i*T/n+T/4
        if i % 3 == 0: window(a)
        elif i % 3 == 1: shelves(a)
        else: banner(a)
    # treasure: drifts of coins, with chalices, chests and gems half buried
    def coin(): return smooth(lathe('coin', [(0, .06), (.7, .06), (.78, .11), (.95, .11), (1, .06), (1, -.06), (.95, -.11), (0, -.11)], 18, gold, False), 40)
    def goblet(): return smooth(lathe('gob', [(0, 0), (.8, .02), (.75, .14), (.2, .3), (.15, 1), (.3, 1.2), (.78, 1.6), (.9, 2.3), (.84, 2.3), (.7, 1.7), (0, 1.35)], 20, gold, False), 50)
    gems = [plain('gm'+str(i), c, .05, 0, .6, c) for i, c in enumerate(['#e0203c', '#2f6bff', '#1fbf63', '#a03cff'])]
    def drift(a, r, w, h, k):
        cx, cy = r*math.cos(a), r*math.sin(a); H = lambda x, y: h*math.exp(-((x*x+y*y)/(w*w))*1.6)
        o, _ = grid('dr', w*2.6, w*2.6, 46, 46, lambda X, Y: h*np.exp(-((X*X+Y*Y)/(w*w))*1.6)*(1+.25*fbm(X*.7+a*9, Y*.7, 3))-.25, gold); o.location = (cx, cy, F)
        for _ in range(k):
            d = w*1.25*math.sqrt(R.random()); b = R.uniform(0, T); x, y = d*math.cos(b), d*math.sin(b); z = H(x, y); sl = 3.2*z/(w*w)*d; linked('coin', coin, (cx+x, cy+y, F+z*1.13+R.uniform(-.1, .28)), R.uniform(.42, .6), (R.uniform(-.5, .5)+sl*-math.sin(b)*.7, R.uniform(-.5, .5)+sl*math.cos(b)*.7, R.uniform(0, 6)))
        for _ in range(int(3+w)):
            d = w*.8*math.sqrt(R.random()); b = R.uniform(0, T); x, y = d*math.cos(b), d*math.sin(b); z = F+H(x, y)*1.08
            if R.random() < .5: linked('gob', goblet, (cx+x, cy+y, z-.2), R.uniform(.8, 1.3), (R.uniform(-.7, .7), R.uniform(-.7, .7), 0))
            else: g = prim('ico_sphere', R.choice(gems), subdivisions=1, radius=R.uniform(.35, .75)); g.location = (cx+x, cy+y, z+.2); g.rotation_euler = (R.random()*3, R.random()*3, 0)
    def chest(a, r, z, turn=0, sc=1):
        x, y = r*math.cos(a), r*math.sin(a); e = bpy.data.objects.new('e', None); bpy.context.collection.objects.link(e); e.location = (x, y, z); e.rotation_euler = (.06, .08, a+math.pi/2+turn); e.scale = (sc,)*3; parts = []
        def bx(m, l, sz, rot=(0, 0, 0), b=.08): o = bevel(prim('cube', m, size=1), b); o.scale = sz; o.location = l; o.rotation_euler = rot; o.parent = e; return o
        bx(oak, (0, 0, 1.2), (5, 3, 2.4)); 
        for q in (-2.2, 0, 2.2): bx(brass, (q, 0, 1.2), (.36, 3.12, 2.5))
        bx(brass, (0, 0, 2.35), (5.1, 3.1, .22)); bx(gold, (0, -1.6, 1.9), (.8, .2, 1)); lid = bx(oak, (0, 1.9, 3.7), (5, .5, 3), (-.45, 0, 0)); 
        for q in (-2.2, 0, 2.2): bx(brass, (q, 1.86, 3.7), (.36, .64, 3.08), (-.45, 0, 0))
        for _ in range(70): c = linked('coin', coin, (0, 0, 0), .42); c.parent = e; c.location = (R.uniform(-2.2, 2.2), R.uniform(-1.2, 1.2), 2.4+R.uniform(0, .7)); c.rotation_euler = (R.uniform(-.6, .6), R.uniform(-.6, .6), 0)
    for i in range(n):
        a = i*T/n+T/4; big = i % 3 != 1; drift(a+R.uniform(-.05, .05), 41.5, 7.4 if big else 5.4, R.uniform(8.6, 11.5) if big else 5.2, int(620 if big else 300)); drift(a+T/n/2, 37, 4.2, R.uniform(2.6, 4.2), 170)
        if i % 3 == 2: chest(a, 33.6, F+.9, R.uniform(-.4, .4), 1.25)
        if i % 3 == 0: candles(33.5*math.cos(a+.16), 33.5*math.sin(a+.16), F, 9, 2.1, 3.6, 900, i)
        if i % 3 == 1: candles(35*math.cos(a), 35*math.sin(a), F, 7, 1.6, 4.4, 900, i)
    # chandeliers on chains, out over the hall
    for i in range(6):
        a = i*T/6+T/12; x, y = 27*math.cos(a), 27*math.sin(a); o = ring('ch', [(3.1, 19.8), (3.35, 20), (3.35, 20.4), (3.1, 20.5)], 40, brass); o.location = (x, y, 0); curve([(x, y, 25), (x, y, 60)], .12, iron)
        for k in range(8): b = k*T/8; candle(x+3.2*math.cos(b), y+3.2*math.sin(b), 20.5, 1.2, .2); curve([(x+3.2*math.cos(b), y+3.2*math.sin(b), 20.4), (x, y, 25)], .06, iron)
        point((x, y, 22.4), '#ffa85c', 1500, .8)
    slabs = stoneb('slabs', '#1b161d', '#433944', .55)
    for k, (r0, r1, m_) in enumerate([(0, 9, 8), (9, 16, 16), (16, 24, 24), (24, 33, 32), (33, 49, 48)]):
        for i in range(m_): a0, a1 = i*T/m_+k*.13+.006, (i+1)*T/m_+k*.13-.006; q = 5; v = [((r0+.06 if e == 0 else r1-.06)*math.cos(a0+(a1-a0)*j/q), (r0+.06 if e == 0 else r1-.06)*math.sin(a0+(a1-a0)*j/q), F+R.uniform(-.03, .03)) for j in range(q+1) for e in (0, 1)]; o = mesh('sl', v, [(2*j, 2*j+1, 2*j+3, 2*j+2) for j in range(q)], slabs); so = o.modifiers.new('s', 'SOLIDIFY'); so.thickness = .5; bevel(o, .05, 1)
    ring('sub', [(0, F-.4), (50, F-.4)], 48, dark, False); ring('rug', [(27.4, F+.12), (21, F+.12)], 96, velvet2, False); ring('rugl', [(27, F+.16), (26.6, F+.16)], 96, gold, False); ring('rugl', [(21.8, F+.16), (21.4, F+.16)], 96, gold, False)
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; b = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); b.inputs[0].default_value = rgb('#4a3a66'); b.inputs[1].default_value = .5
    point((0, 0, 31), '#ffd2a0', 15000, 7)
if os.environ.get('SAVE') and WHAT == 'hall': bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(os.path.join(OUT, 'hall.blend')))
def cycles(w, h, spp, path):
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = int(w*K), int(h*K), 100; c = s.cycles; c.samples = spp; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 5; c.diffuse_bounces = 3; c.glossy_bounces = 3; c.transparent_max_bounces = 12; c.sample_clamp_indirect = 4; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.caustics_reflective = False; c.caustics_refractive = False
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.render.filepath = path; bpy.ops.render.render(write_still=True); print('WROTE', path, flush=True)
def ortho(z, half, clip0=.1, clip1=60):
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = half*2; c.clip_start = clip0; c.clip_end = clip1; o = bpy.data.objects.new('c', c); o.location = (0, 0, z); bpy.context.collection.objects.link(o); s.camera = o
if WHAT == 'hall':
    c = bpy.data.cameras.new('c'); c.type = 'PANO'; o = bpy.data.objects.new('c', c); o.location = (0, 0, 9); o.rotation_euler = (math.pi/2, 0, 0); bpy.context.collection.objects.link(o); s.camera = o; c.clip_end = 400
    cc = c if hasattr(c, 'panorama_type') else c.cycles; cc.panorama_type = 'EQUIRECTANGULAR'; cc.latitude_min = math.radians(-26); cc.latitude_max = math.radians(38); cc.longitude_min = -math.pi; cc.longitude_max = math.pi
    cycles(6144, 1092, 56, os.path.join(OUT, 'hall.exr'))
if WHAT == 'floor':
    t = ring('tbl', [(0, 0), (20, 0), (20, -.9), (17, -2)], 64, iron, False); t.visible_camera = False; ring('ped', [(9, -3.4), (5.4, -6), (5, -8.4), (6.8, -9.2), (6.8, -9.6)], 48, iron, False).visible_camera = False
    ortho(4, 46, .1, 40); cycles(2048, 2048, 48, os.path.join(OUT, 'floor.exr'))
if WHAT == 'table':
    # Seen from straight above, 20.6 units each way. The game wraps this picture over a simple ring with the same outline.
    walnut = wood('walnut', '#170a06', '#46250f', '#7a4824', .38, (.4, 7, 2)); burl = wood('burl', '#1c0d06', '#4d2814', '#87512a', .34, (.32, 6, 2)); ebony = wood('ebony', '#0b0709', '#1d1417', '#33262a', .3); marble = stoneb('marble', '#120e16', '#2c2433', 1.6); leather = stoneb('leather', '#1d0f26', '#37204a', 9)
    def sector(r0, r1, a0, a1, z, h, m, q=10, bv=.03):
        v = [(r*math.cos(a0+(a1-a0)*j/q), r*math.sin(a0+(a1-a0)*j/q), zz) for zz in (z, z-h) for j in range(q+1) for r in (r0, r1)]; b = 2*(q+1); f = []
        for j in range(q): i = 2*j; f += [(i, i+1, i+3, i+2), (b+i, b+i+2, b+i+3, b+i+1), (i+1, b+i+1, b+i+3, i+3), (i, i+2, b+i+2, b+i)]
        f += [(0, b, b+1, 1), (2*q, 2*q+1, b+2*q+1, b+2*q)]; o = mesh('sec', v, f, m); bevel(o, bv, 2); return o
    def local(o, a): # turn the grain so it follows the board
        o.data.transform(__import__('mathutils').Matrix.Rotation(-a, 4, 'Z')); o.rotation_euler.z = a; return o
    ring('base', [(0, -.35), (20, -.35)], 64, ebony, False)
    # the middle: black marble under the life counter, with a gold compass
    ring('mid', [(0, 0), (6.3, 0), (6.3, -.3)], 96, marble, False)
    for r in (3.1, 5.9): ring('l', [(r-.05, .0), (r-.03, .025), (r+.03, .025), (r+.05, 0)], 128, gold, False)
    for i in range(12):
        a = i*T/12; L0 = 5.8 if i % 3 == 0 else 5.0; mesh('ray', [(3.2, -.0, .02), (4.0, .16, .035), (L0, 0, .02), (4.0, -.16, .035), (4.0, 0, .07)], [(0, 3, 4), (3, 2, 4), (2, 1, 4), (1, 0, 4)], gold).rotation_euler.z = a
    # boards run around the table in two courses, with thin gold between them
    for k, (r0, r1, n, m) in enumerate([(7.35, 11.2, 24, walnut), (11.2, 15.7, 36, burl)]):
        for i in range(n):
            a0, a1 = i*T/n, (i+1)*T/n; g = .012/r0*2; o = sector(r0+.012, r1-.012, -T/n/2+g, T/n/2-g, R.uniform(-.004, .004), .3, m, 6, .022); o.data.transform(__import__('mathutils').Matrix.Translation((0, 0, 0))); o.rotation_euler.z = a0; o.location.z = 0
            o.data.transform(__import__('mathutils').Matrix.Translation((R.uniform(-1, 1)*0, 0, 0)))
    for r, w_ in ((7.3, .07), (11.2, .045), (15.75, .07)): ring('l', [(r-w_, 0), (r-w_*.5, .03), (r+w_*.5, .03), (r+w_, 0)], 160, gold, False)
    # the band of runes round the middle, and one round the edge
    def rune(k, h):
        q = random.Random(k*7+3); w = h*.36; st = [[(-w, -h/2), (-w, h/2)]]
        for _ in range(q.choice((2, 2, 3))): st.append([(q.choice((-w, 0, w)), q.choice((-h/2, -h*.1, h*.2, h/2))), (q.choice((-w, w)), q.choice((-h/2, 0, h/2)))])
        return [x for x in st if x[0] != x[1]]
    def strokes(r, n, h, m, seed, t=.05):
        for i in range(n):
            a = i*T/n
            for (x0, y0), (x1, y1) in rune(i*5+seed, h):
                d = math.hypot(x1-x0, y1-y0); o = prim('cube', m, size=1); o.scale = (d+t, t, .05); th = math.atan2(y1-y0, x1-x0); mx, my = (x0+x1)/2, (y0+y1)/2; A = a-math.pi/2; o.location = (r*math.cos(a)+mx*math.cos(A)-my*math.sin(A), r*math.sin(a)+mx*math.sin(A)+my*math.cos(A), .012); o.rotation_euler = (0, 0, A+th); bevel(o, .012, 1)
    ring('band', [(6.36, 0), (7.24, 0)], 128, ebony, False); strokes(6.8, 48, .5, gold, 1, .045)
    ring('band2', [(15.8, 0), (17.35, 0)], 160, ebony, False); strokes(16.55, 84, .72, gold, 40, .055)
    for i in range(12): # diamonds between the runes
        a = (i+.5)*T/12; o = prim('cylinder', gold, radius=.62, depth=.09, vertices=4); o.location = (16.55*math.cos(a), 16.55*math.sin(a), .02); o.rotation_euler = (0, 0, a); o.scale = (1, .62, 1); bevel(o, .03); g = prim('ico_sphere', plain('gmt', '#5a1fb0', .05, 0, .14, '#7a3cff'), subdivisions=3, radius=.3); g.location = (16.55*math.cos(a), 16.55*math.sin(a), .06); g.scale = (1, .62, .5); g.rotation_euler = (0, 0, a); smooth(g, 60)
    # the rail: walnut and stitched leather, with carved gold corners. Outline shared with the game: public/js/scene.js
    ring('cove', [(17.35, 0), (17.62, .02), (17.7, .09), (17.92, .09), (18, .03)], 160, gold, False); ring('rail', [(18, .02), (18.02, .3), (18.2, .46), (18.45, .5)], 160, walnut, False, 60); ring('rail2', [(19.55, .5), (19.8, .44), (20.05, .2), (20.12, -.3), (19.8, -1.2)], 160, walnut, False, 60)
    ring('pad', [(18.45, .5), (18.6, .58), (18.9, .63), (19.1, .63), (19.4, .58), (19.55, .5)], 160, leather, False, 80)
    for r in (18.47, 19.53): ring('l', [(r-.05, .49), (r-.02, .555), (r+.02, .555), (r+.05, .49)], 160, gold, False)
    for r in (18.63, 19.37):
        for i in range(420): a = (i+.5)*T/420; o = linked('stitch', lambda: smooth(prim('uv_sphere', brass, radius=1, segments=8, ring_count=5), 180), (r*math.cos(a), r*math.sin(a), .6), (.028, .085, .02), (0, 0, a))
    for i in range(12):
        a = (i+.5)*T/12; p = sector(18.05, 20.0, -.052, .052, .7, .6, gold, 6, .07); p.rotation_euler.z = a; p2 = sector(18.3, 19.75, -.036, .036, .76, .3, ebony, 6, .04); p2.rotation_euler.z = a
        g = prim('ico_sphere', plain('gmr', '#7a0d1e', .04, 0, .1, '#ff2b45') if i % 2 else plain('gma', '#42197f', .04, 0, .12, '#8a4cff'), subdivisions=3, radius=.42); g.location = (19*math.cos(a), 19*math.sin(a), .8); g.scale = (1, 1, .55); ring('bz', [(.42, .72), (.44, .86), (.54, .88), (.6, .74)], 32, gold, False).location = (19*math.cos(a), 19*math.sin(a), 0)
        for d in (-1, 1):
            for k in range(3): b = a+d*(.075+k*.028); o = smooth(prim('uv_sphere', gold, radius=.15-k*.035, segments=16, ring_count=10), 180); o.location = (19*math.cos(b), 19*math.sin(b), .62); o.scale.z = .7
    # light: a warm chandelier just off centre, and cool glass far away
    for x, y, z, c, e, r in ((4, 5, 17, '#ffc489', 5200, 1.6), (-9, -6, 15, '#ffb878', 2600, 1.4), (0, 0, 26, '#ffdcb0', 5200, 7)): point((x, y, z), c, e, r)
    for a in (.8, 2.9, 5.0): l = bpy.data.lights.new('w', 'AREA'); l.energy = 2400; l.color = rgb('#8a72ff')[:3]; l.size = 9; o = bpy.data.objects.new('w', l); o.location = (34*math.cos(a), 34*math.sin(a), 13); o.rotation_euler = (-Vector(o.location)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; b = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); b.inputs[0].default_value = rgb('#5a4866'); b.inputs[1].default_value = .35
    ortho(20, 20.6)
    if not os.environ.get('LEAN'): cycles(3072, 3072, 72, os.path.join(OUT, 'table.exr'))
    # The second picture: what is metal (red), and which way the surface leans (green to the right, blue up), so that the game can light it for real.
    def lean(k):
        m, N, L, p_, out = nodes('lean%d' % k); e = N.new('ShaderNodeEmission'); g_ = N.new('ShaderNodeNewGeometry'); x = N.new('ShaderNodeSeparateXYZ'); c = N.new('ShaderNodeCombineColor'); L.new(g_.outputs['Normal'], x.inputs[0]); c.inputs[0].default_value = k
        for i in (0, 1): q = N.new('ShaderNodeMath'); q.operation = 'MULTIPLY_ADD'; q.inputs[1].default_value = .5; q.inputs[2].default_value = .5; L.new(x.outputs[i], q.inputs[0]); L.new(q.outputs[0], c.inputs[1+i])
        L.new(c.outputs[0], e.inputs[0]); L.new(e.outputs[0], out.inputs[0]); return m
    glow, black = lean(1), lean(0)
    for o in bpy.data.objects:
        if o.type == 'MESH': m = o.data.materials[0].name.split('.')[0]; o.data.materials[0] = glow if m in ('gold', 'brass') else black
        elif o.type == 'LIGHT': o.data.energy = 0
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 0; s.view_settings.view_transform = 'Raw'; s.render.film_transparent = False
    def plainly(w, h, spp, path): s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.render.resolution_percentage = 100; s.render.resolution_x, s.render.resolution_y = int(w*K), int(h*K); s.cycles.samples = spp; s.cycles.use_denoising = False; s.cycles.use_adaptive_sampling = False; s.render.filepath = path; bpy.ops.render.render(write_still=True); print('WROTE', path, flush=True)
    plainly(3072, 3072, 12, os.path.join(OUT, 'shine.exr'))
