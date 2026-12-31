"""The dice tray that is set on the middle of the table: dark leather, a carved wooden rim, brass and stones.
Saved as one picture from straight above, which the game lays over the same outline (public/js/dice.js).
Usage: python tray.py OUT.png [size] [samples]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
OUT = sys.argv[1]; SIZE = int(sys.argv[2]) if len(sys.argv) > 2 else 512; SAMPLES = int(sys.argv[3]) if len(sys.argv) > 3 else 32
s = reset(); T = math.tau; GANG = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/assets/gang/')
def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree.nodes; return m, N, m.node_tree.links, next(n for n in N if n.type == 'BSDF_PRINCIPLED')
def ramp(N, *st):
    r = N.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position, e[0].color = st[0][0], rgb(st[0][1]); e[1].position, e[1].color = st[-1][0], rgb(st[-1][1])
    for p, c in st[1:-1]: q = e.new(p); q.color = rgb(c)
    return r
def noise(N, L, scale, sc=(1, 1, 1), kind='Noise', **k):
    c = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = sc; L.new(c.outputs['Object'], mp.inputs[0]); t = N.new('ShaderNodeTex'+kind); L.new(mp.outputs[0], t.inputs['Vector']); t.inputs['Scale'].default_value = scale
    for a, v in k.items(): t.inputs[a].default_value = v
    return t
def bump(N, L, b, h, k, d): n = N.new('ShaderNodeBump'); n.inputs['Strength'].default_value = k; n.inputs['Distance'].default_value = d; L.new(h, n.inputs['Height']); L.new(n.outputs[0], b.inputs['Normal'])
def leather(name, a, b, rough=.62):
    m, N, L, p = nodes(name); n = noise(N, L, .55, Detail=8, Roughness=.6); r = ramp(N, (.3, a), (.72, b)); L.new(n.outputs['Fac'], r.inputs[0]); L.new(r.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = rough
    v = noise(N, L, 9, kind='Voronoi'); bump(N, L, p, v.outputs['Distance'], .35, .03); return m
def wood(name):
    m, N, L, p = nodes(name); n = noise(N, L, 1.5, (.6, .6, 6), Detail=9, Roughness=.62, Distortion=1.2); r = ramp(N, (.3, '#1a0b06'), (.52, '#43210f'), (.76, '#7a431d')); L.new(n.outputs['Fac'], r.inputs[0]); L.new(r.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .34; bump(N, L, p, n.outputs['Fac'], .25, .04); return m
def metal(name, a, b, rough=.24):
    m, N, L, p = nodes(name); n = noise(N, L, 3, Detail=7); r = ramp(N, (.32, b), (.6, a)); L.new(n.outputs['Fac'], r.inputs[0]); L.new(r.outputs[0], p.inputs['Base Color']); p.inputs['Metallic'].default_value = 1; p.inputs['Roughness'].default_value = rough; return m
gold = metal('gold', '#ffd27c', '#c48834', .2); brass = metal('brass', '#dda552', '#7a4f22', .3); oak = wood('oak'); hide = leather('hide', '#2a0f22', '#4d1f3b'); side = leather('side', '#1c0a18', '#3a1630')
def ring(prof, m, seg=220): return smooth(lathe('r', prof, seg, m, False), 35)
# floor, padded wall, rim
ring([(0, 0), (5.2, 0), (5.3, .02), (5.38, .1)], hide)
pad = ring([(5.3, .0), (5.42, .14), (5.56, .42), (5.62, .72), (5.68, .92), (5.74, .98)], side)
ring([(5.70, .92), (5.78, 1.04), (5.9, 1.1), (5.98, 1.1)], gold)
ring([(5.98, 1.05), (6.04, 1.16), (6.2, 1.22), (6.46, 1.22), (6.6, 1.15), (6.64, 1.04)], oak)
ring([(6.62, 1.04), (6.68, 1.12), (6.78, 1.1), (6.84, .96), (6.86, .8)], gold); ring([(6.84, .84), (6.92, .5), (7.02, .3), (7.14, .22), (7.2, 0)], oak)
# tooled leather: rings and a ring of little marks, pressed in with gold
for r, w in ((4.95, .035), (4.55, .02), (2.62, .03), (2.5, .014)): ring([(r-w, .012), (r, .03), (r+w, .012)], brass)
def curve(pts, r, m, closed=True):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 2; q = c.splines.new('POLY'); q.points.add(len(pts)-1); q.use_cyclic_u = closed
    for i, p in enumerate(pts): q.points[i].co = (*p, 1)
    o = bpy.data.objects.new('c', c); c.materials.append(m); bpy.context.collection.objects.link(o); return o
for i in range(40):
    a = i*T/40; c, sn = math.cos(a), math.sin(a); P = lambda r, t: (r*c - t*sn, r*sn + t*c, .015)
    if i % 2: curve([P(4.64, 0), P(4.75, .12), P(4.86, 0), P(4.75, -.12)], .016, brass)
    else: curve([P(4.66, 0), P(4.84, 0)], .018, brass, False)
# a star of twenty points round the middle: one for every side of the die
curve([((3.7 if k % 2 else 4.3)*math.sin(k*T/40), (3.7 if k % 2 else 4.3)*math.cos(k*T/40), .012) for k in range(40)], .018, brass)
# our mark, pressed into the leather
m, N, L, p = nodes('crest'); t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(GANG+'mark.webp'); hs = N.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = .75; hs.inputs['Value'].default_value = .62; L.new(t.outputs[0], hs.inputs['Color']); L.new(hs.outputs[0], p.inputs['Base Color']); k = N.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = .62; L.new(t.outputs[1], k.inputs[0]); L.new(k.outputs[0], p.inputs['Alpha']); p.inputs['Roughness'].default_value = .5
o = prim('plane', m, size=1); o.scale = (3.6, 3.6, 1); o.location = (0, 0, .02)
# stitches in the padded wall, studs and stones on the rim
for i in range(132): a = i*T/132; q = prim('uv_sphere', brass, segments=8, ring_count=5, radius=.034) if i == 0 else inst(_s, (0, 0, 0)); _s = q if i == 0 else _s; q.scale = (.7, 1.9, .7); q.location = (5.5*math.cos(a), 5.5*math.sin(a), .33); q.rotation_euler = (0, 0, a)
for i in range(72):
    a = i*T/72
    if i % 12: q = prim('uv_sphere', gold, segments=16, ring_count=8, radius=.07) if i == 1 else inst(_g, (0, 0, 0)); _g = q if i == 1 else _g; q.location = (6.33*math.cos(a), 6.33*math.sin(a), 1.22); q.scale = (1, 1, .7)
for i, (c1, c2) in enumerate((('#ffe9b8', '#fff6dc'), ('#0a56c8', '#2b8bff'), ('#2a0f45', '#5a2a96'), ('#c81408', '#ff4a26'), ('#0a7a34', '#27c25c'), ('#7a2ac8', '#b56bff'))):
    a = T/4+i*T/6; m, N, L, p = nodes('gem'); p.inputs['Base Color'].default_value = rgb(c1); p.inputs['Roughness'].default_value = .06; p.inputs['Emission Color'].default_value = rgb(c2); p.inputs['Emission Strength'].default_value = .5
    g = smooth(prim('uv_sphere', m, segments=32, ring_count=16, radius=.2), 60); g.location = (6.33*math.cos(a), 6.33*math.sin(a), 1.24); g.scale = (1, 1, .7); q = ring([(.2, .0), (.235, .07), (.27, .06), (.29, 0)], gold, 40); q.location = (6.33*math.cos(a), 6.33*math.sin(a), 1.2)
# candle light from the far left, a cooler light behind
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = rgb('#6b5a60'); next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[1].default_value = .55
def area(loc, c, e, size): l = bpy.data.lights.new('a', 'AREA'); l.energy = e; l.color = rgb(c)[:3]; l.size = size; o = bpy.data.objects.new('a', l); o.location = loc; o.rotation_euler = (Vector((0, 0, 0))-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
area((-9, 10, 13), '#ffcf94', 2600, 3.5); area((11, 6, 9), '#a892ff', 700, 4); area((0, -12, 12), '#ffdcb4', 700, 6)
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 14.4; o = bpy.data.objects.new('c', c); o.location = (0, 0, 20); bpy.context.collection.objects.link(o); s.camera = o; s.render.film_transparent = True; s.render.image_settings.color_mode = 'RGBA'
render(OUT, SIZE, SIZE, SAMPLES)
