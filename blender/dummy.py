"""The practice dummy: a wooden post with a canvas head and an iron cap, as a portrait. Usage: python dummy.py OUT_DIR part[,part] [samples] [scale]"""
import sys, os
_here = os.path.dirname(os.path.abspath(__file__)); 
_src = open(os.path.join(_here, 'menuparts.py')).read(); _src = _src[:_src.index('# The bronze seal at the top.')]; __file__ = os.path.join(_here, 'menuparts.py'); exec(_src)
def grain(name, lo, hi, sc, rough=.7, bump=.6, stretch=(1, 6, 1), wave=False):
    m, N, L, p, _ = nodes(name); c = N.new('ShaderNodeTexCoord'); q = N.new('ShaderNodeMapping'); q.inputs['Scale'].default_value = stretch; L.new(c.outputs['Object'], q.inputs['Vector']); n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = 10; n.inputs['Roughness'].default_value = .7; L.new(q.outputs[0], n.inputs['Vector']); r = ramp(N, (.32, lo), (.7, hi)); L.new(n.outputs['Fac'], r.inputs[0])
    o = N.new('ShaderNodeAmbientOcclusion'); o.inputs['Distance'].default_value = .5; x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.inputs[6].default_value = (.01, .006, .003, 1); L.new(o.outputs['AO'], x.inputs[0]); L.new(r.outputs[0], x.inputs[7]); L.new(x.outputs[2], p.inputs['Base Color']); b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump; b.inputs['Distance'].default_value = .05; L.new(n.outputs['Fac'], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal']); p.inputs['Roughness'].default_value = rough; return m
def dummy():
    metals(); wood = grain('wood', '#2a170b', '#7a4d28', 3, .62, .7, (5, .7, 5)); sack = grain('sack', '#7d6440', '#c9ab78', 16, .92, .9, (1, 1, 1)); rope = grain('rope', '#5b4122', '#a98650', 20, .9, .8); red = grain('red', '#4c0f0b', '#8a1f16', 9, .85, .4)
    shape([circ(1.56, 120)], .1, slate('bg', '#0b0809', '#1d1412', '#38261c', 1.4, .8, .2), .02, -1.6)
    p = smooth(prim('cylinder', wood, radius=.36, depth=2.2, vertices=40, location=(0, -1.5, -.7), rotation=(math.pi/2, 0, 0)), 40); a = smooth(prim('cylinder', wood, radius=.2, depth=3, vertices=32, location=(0, -1.05, -.45), rotation=(0, math.pi/2, .06)), 40)
    b = smooth(prim('uv_sphere', sack, radius=1, segments=64, ring_count=40, location=(0, -1.72, -.42)), 180); b.scale = (.98, .8, .55)
    h = prim('uv_sphere', sack, radius=.82, segments=96, ring_count=64, location=(0, .12, 0)); h.scale = (.93, 1.06, .86)
    for v in h.data.vertices: v.co *= 1+.035*math.sin(7*v.co.x+3*v.co.y)*math.cos(5*v.co.y+2*v.co.z)+.02*math.sin(19*math.atan2(v.co.x, v.co.z))*max(0, -v.co.y-.3)
    smooth(h, 180)
    for i in range(3): rail([(.43*math.cos(T*k/60), -.74-.085*i+.02*math.sin(T*k/60), .37*math.sin(T*k/60)-.05) for k in range(60)], .055, rope, 0)
    Z = lambda x, y: .82*.86*math.sqrt(max(0, 1-(x/(.82*.93))**2-((y-.12)/(.82*1.06))**2))
    st = lambda P, r, m: rail([(x, y, Z(x, y)+.012) for x, y in P], r, m, 0, False)
    for sx in (-1, 1):                                                        # crossed stitches for eyes
        for d in (-1, 1): st([(sx*.3+(t/12-.5)*.27, .1+d*(t/12-.5)*.27) for t in range(13)], .034, IR)
    st([(-.3+.6*t/20, -.36+.02*math.sin(t)) for t in range(21)], .022, IR)
    for i in range(6): st([(-.25+.1*i, -.36+.075*(k/6-.5)*2) for k in range(7)], .024, IR)
    c = lathe('cap', [(0, .98), (.3, .95), (.6, .78), (.79, .5), (.86, .36), (.9, .33)], 72, FE, False, False); smooth(c, 40); c.rotation_euler = (-math.pi/2, 0, 0); c.location = (0, .12, 0); c.scale = (.96, .92, 1.1)
    rail([(.9*.96*math.cos(T*k/90), .47, .92*.9*math.sin(T*k/90)) for k in range(90)], .06, BR, 0)
    for k in range(9): t = math.pi*(k+.5)/9; bead(.885*.96*math.cos(t), .47, .042, BL, .92*.94*math.sin(t))
    rail([(0, .47+.62*math.sin(t/20*math.pi/2), .9*math.cos(t/20*math.pi/2)) for t in range(21)], .05, BR, 0, False)
    for i, r in enumerate((.5, .33, .15)): q = lathe('t%d' % i, [(0, 0), (r, 0), (r, .02), (0, .02)], 60, red if i % 2 == 0 else sack, False, False); q.location = (0, -1.55, .12+.012*i); q.rotation_euler = (-.12, 0, 0)
    k = bpy.data.lights.new('rim', 'AREA'); k.energy = 260; k.color = rgb('#ff9b4a')[:3]; k.size = 2; o = bpy.data.objects.new('rim', k); o.location = (4, 2.5, -1); o.rotation_euler = (-Vector((4, 2.5, -1))).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
    shoot('dummy', 320, 320)
for p in PARTS: setup(); globals()[p]()
