"""The vault doors you pass on the way into a game: oak, iron and the game's mark, drawn as large as the biggest screens need.
The same doors as the first ones (uiparts.py, gates) and the same light, with the grain, the dents and the worn edges you only see up close. match.py then gives them exactly the first ones' colours.
Usage: python doors.py OUT_DIR region[,region] [samples] [dots to a unit]      a region: x0:x1:y0:y1, in units"""
import sys, os
_dir = os.path.dirname(os.path.abspath(__file__)); _args = list(sys.argv); sys.argv = [_args[0], _args[1], 'none']+_args[3:4]
_txt = open(os.path.join(_dir, 'menuparts.py')).read(); _cut = lambda a, b: _txt[_txt.index(a):_txt.index(b)]
exec((_cut('"""The menu', '\nBW, B0')+_cut('\ndef soften', '\ndef swords')).replace('__file__', repr(os.path.join(_dir, 'menuparts.py'))))
PARTS = _args[2].split(','); SPP = int(_args[3]) if len(_args) > 3 else 64; DOTS = float(_args[4]) if len(_args) > 4 else 345.6

# ---- what things are made of. Everything is measured in the same units, so the grain is as fine on a nail as on a plank.
def val(N, k): v = N.new('ShaderNodeValue'); v.outputs[0].default_value = k; return v.outputs[0]
def do(N, L, op, a, b=None, c=None):
    n = N.new('ShaderNodeMath'); n.operation = op
    for i, v in enumerate((a, b, c)):
        if v is None: continue
        if hasattr(v, 'links'): L.new(v, n.inputs[i])
        else: n.inputs[i].default_value = v
    return n.outputs[0]
def span(N, L, x, a, b, c=0, d=1): n = N.new('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'; L.new(x, n.inputs[0]); [setattr(n.inputs[i], 'default_value', v) for i, v in zip((1, 2, 3, 4), (a, b, c, d))]; return n.outputs[0]
def blend(N, L, f, a, b, how='MIX'):
    m = N.new('ShaderNodeMix'); m.data_type = 'RGBA'; m.blend_type = how
    for i, v in ((0, f), (6, a), (7, b)):
        if hasattr(v, 'links'): L.new(v, m.inputs[i])
        else: m.inputs[i].default_value = rgb(v) if isinstance(v, str) else v
    return m.outputs[2]
def place(N, L, sc, turn=0, own=True):                 # a spot on the surface; own: every piece has its own stretch of it
    g = N.new('ShaderNodeNewGeometry'); p = g.outputs['Position']
    if own: o = N.new('ShaderNodeObjectInfo'); q = N.new('ShaderNodeVectorMath'); q.operation = 'SCALE'; q.inputs[0].default_value = (37, 91, 53); L.new(o.outputs['Random'], q.inputs['Scale']); a = N.new('ShaderNodeVectorMath'); L.new(p, a.inputs[0]); L.new(q.outputs[0], a.inputs[1]); p = a.outputs[0]
    m = N.new('ShaderNodeMapping'); m.inputs['Scale'].default_value = sc if hasattr(sc, '__len__') else (sc,)*3; m.inputs['Rotation'].default_value = (0, 0, turn); L.new(p, m.inputs[0]); return m.outputs[0]
def fuzz(N, L, at, detail=6, rough=.6, warp=0): t = N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 1; t.inputs['Detail'].default_value = detail; t.inputs['Roughness'].default_value = rough; t.inputs['Distortion'].default_value = warp; L.new(at, t.inputs['Vector']); return t.outputs['Fac']
def worn(N, L, r=.045):                                # where an edge has been rubbed bright
    b = N.new('ShaderNodeBevel'); b.samples = 4; b.inputs['Radius'].default_value = r; g = N.new('ShaderNodeNewGeometry'); d = N.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; L.new(b.outputs[0], d.inputs[0]); L.new(g.outputs['Normal'], d.inputs[1]); return span(N, L, d.outputs['Value'], .995, .86), b.outputs[0]
def nook(N, L, r=.3): a = N.new('ShaderNodeAmbientOcclusion'); a.samples = 6; a.inputs['Distance'].default_value = r; return a.outputs['AO']
def relief(N, L, p, h, k, d, base=None): b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = k; b.inputs['Distance'].default_value = d; L.new(h, b.inputs['Height']); base and L.new(base, b.inputs['Normal']); L.new(b.outputs[0], p.inputs['Normal'])
def oak(name, dark, mid, pale):
    m, N, L, p, _ = nodes(name); drift = fuzz(N, L, place(N, L, (.55, .16, .5)), 3, .5); c = N.new('ShaderNodeSeparateXYZ'); L.new(place(N, L, (1, 1, 1)), c.inputs[0])
    ring = do(N, L, 'FRACT', do(N, L, 'MULTIPLY_ADD', c.outputs[0], 2.1, do(N, L, 'MULTIPLY', drift, 9.5))); late = do(N, L, 'MULTIPLY', span(N, L, ring, .25, .93), span(N, L, ring, 1, .95))            # a year: soft and pale, then dark and hard
    fib = fuzz(N, L, place(N, L, (46, 1.5, 40)), 5, .62); pore = span(N, L, fuzz(N, L, place(N, L, (120, 5.5, 90)), 2, .5), .62, .72); big = fuzz(N, L, place(N, L, (1.1, .35, 1)), 5, .6)
    col = blend(N, L, span(N, L, fib, .28, .74), dark, mid); col = blend(N, L, do(N, L, 'MULTIPLY', span(N, L, big, .42, .72), .8), col, pale); col = blend(N, L, do(N, L, 'MULTIPLY', late, .72), col, dark); col = blend(N, L, do(N, L, 'MULTIPLY', pore, .55), col, '#0c0604')
    o = N.new('ShaderNodeObjectInfo'); col = blend(N, L, 1, col, blend(N, L, o.outputs['Random'], '#9c8a80', '#ffffff'), 'MULTIPLY'); ao = nook(N, L, .5); col = blend(N, L, span(N, L, ao, .2, .95), '#020101', col); edge, soft = worn(N, L, .05); col = blend(N, L, do(N, L, 'MULTIPLY', edge, .45), col, pale); L.new(col, p.inputs['Base Color'])
    L.new(span(N, L, fib, .2, .8, .62, .40), p.inputs['Roughness']); h = do(N, L, 'SUBTRACT', do(N, L, 'MULTIPLY_ADD', fib, .8, do(N, L, 'MULTIPLY', late, .5)), do(N, L, 'MULTIPLY', pore, .9)); relief(N, L, p, h, .5, .018, soft); return m
def forged(name, deep, face, bright, rough=.4, dent=2.6, hit=.5):   # iron, beaten by hand
    m, N, L, p, _ = nodes(name); v = N.new('ShaderNodeTexVoronoi'); v.feature = 'SMOOTH_F1'; v.inputs['Scale'].default_value = 1; v.inputs['Smoothness'].default_value = .55; L.new(place(N, L, dent), v.inputs['Vector']); blow = v.outputs['Distance']; pit = fuzz(N, L, place(N, L, 11), 8, .70); spot = fuzz(N, L, place(N, L, 2.3), 5, .6); cut = fuzz(N, L, place(N, L, (3, 150, 3), .5), 2, .5)
    col = blend(N, L, span(N, L, pit, .30, .60), deep, face); rust = do(N, L, 'MULTIPLY', span(N, L, spot, .52, .78), .10); col = blend(N, L, rust, col, '#3a1c0e'); ao = nook(N, L, .28); col = blend(N, L, span(N, L, ao, .25, .95), '#050302', col); edge, soft = worn(N, L); edge = do(N, L, 'MULTIPLY', edge, span(N, L, pit, .3, .6)); col = blend(N, L, edge, col, bright); L.new(col, p.inputs['Base Color'])
    p.inputs['Metallic'].default_value = .92; L.new(do(N, L, 'SUBTRACT', do(N, L, 'MULTIPLY_ADD', pit, .34, rough-.14), do(N, L, 'MULTIPLY', edge, .12)), p.inputs['Roughness']); relief(N, L, p, do(N, L, 'ADD', do(N, L, 'MULTIPLY', blow, 2.2), do(N, L, 'MULTIPLY_ADD', pit, .16, do(N, L, 'MULTIPLY', span(N, L, cut, .7, .76), -.05))), hit, .13, soft); return m
def cast(name, deep, face, bright, rough=.25, old=.55):             # bronze and gold: poured, polished, handled for ages
    m, N, L, p, _ = nodes(name); pit = fuzz(N, L, place(N, L, 15), 7, .66); spot = fuzz(N, L, place(N, L, 3.2), 5, .6); s1, s2 = (fuzz(N, L, place(N, L, (2.4, 130, 2.4), a), 1, .5) for a in (.6, -1.0)); cut = do(N, L, 'MAXIMUM', span(N, L, s1, .74, .82), span(N, L, s2, .75, .83))
    col = blend(N, L, span(N, L, spot, .25, .72), deep, face); ao = nook(N, L, .2); dirt = span(N, L, do(N, L, 'MULTIPLY_ADD', pit, .3, ao), .34, .92); col = blend(N, L, dirt, '#0d0603', col); edge, soft = worn(N, L, .03); col = blend(N, L, do(N, L, 'MULTIPLY', edge, .85), col, bright); L.new(col, p.inputs['Base Color']); p.inputs['Metallic'].default_value = 1
    r = do(N, L, 'MULTIPLY_ADD', pit, .22, rough-.08); r = do(N, L, 'MULTIPLY_ADD', do(N, L, 'SUBTRACT', 1, dirt), .4, r); L.new(do(N, L, 'MULTIPLY_ADD', cut, .06, r), p.inputs['Roughness']); relief(N, L, p, do(N, L, 'MULTIPLY_ADD', pit, old, do(N, L, 'MULTIPLY', cut, -.10)), .19, .03, soft); return m
CORE = {}
def stone(name, c, e, k):                              # clear glass over a cloudy heart; k: how much it glows
    lit = k > .1; m, N, L, p, _ = nodes(name+'h'); w = N.new('ShaderNodeLayerWeight'); w.inputs['Blend'].default_value = .42; a = fuzz(N, L, place(N, L, 2.6), 7, .58, .5); b = fuzz(N, L, place(N, L, 7), 5, .6, .3); vein = span(N, L, do(N, L, 'ABSOLUTE', do(N, L, 'SUBTRACT', b, .5)), .09, 0); deep = span(N, L, w.outputs['Facing'], .85, .05)
    col = blend(N, L, span(N, L, a, .3, .68), c, e); col = blend(N, L, do(N, L, 'MULTIPLY', vein, .10), col, '#ffffff'); L.new(col, p.inputs['Base Color']); L.new(col, p.inputs['Emission Color']); p.inputs['Roughness'].default_value = .35
    L.new(do(N, L, 'MULTIPLY', do(N, L, 'MULTIPLY_ADD', span(N, L, b, .25, .8), .45, .75), do(N, L, 'MULTIPLY', do(N, L, 'MULTIPLY_ADD', deep, 1.1, .12), (.62 if lit else .03)*(1.25 if k > .9 else 1))), p.inputs['Emission Strength']); g, N, L, p, _ = nodes(name); p.inputs['Base Color'].default_value = tuple(.55+.45*x for x in rgb(e)[:3])+(1,); p.inputs['Transmission Weight'].default_value = 1; p.inputs['IOR'].default_value = 1.52; p.inputs['Roughness'].default_value = .015; p.inputs['Coat Weight'].default_value = .6; p.inputs['Coat Roughness'].default_value = .01; CORE[g.name] = (m, e, lit); return g
def cab(x, y, r, m, z=.1, sx=1, sy=1, bez=None, facet=False):
    heart, e, lit = CORE[m.name]; d = smooth(prim('uv_sphere', m, radius=r, segments=128, ring_count=64, location=(x, y, z)), 180); d.scale = (1, 1, .74); h = smooth(prim('uv_sphere', heart, radius=r*.93, segments=96, ring_count=48, location=(x, y, z-.03)), 180); h.scale = (1, 1, .46)
    b = smooth(prim('torus', bez, major_radius=r*1.06, minor_radius=r*.17, major_segments=128, minor_segments=24, location=(x, y, z)), 180); b.scale = (1, 1, .8)
    if lit: l = bpy.data.lights.new('g', 'POINT'); l.energy = 2.5; l.color = rgb(e)[:3]; l.shadow_soft_size = .3; o = bpy.data.objects.new('g', l); o.location = (x, y, z+.75); bpy.context.collection.objects.link(o)
    return d
def bead(x, y, r, m, z=.1): return smooth(prim('uv_sphere', m, radius=r, segments=40, ring_count=24, location=(x, y, z)), 180)
def metals():
    global BR, BL, IR, SL, MK, AU, AG, FE
    AU = cast('AU', '#5c4122', '#a9824a', '#e9c88c', .30); AG = cast('AG', '#8f6a34', '#d8b577', '#ffe9b8', .24, .4); FE = forged('FE', '#3a333f', '#675f6d', '#b9aebb', .42, 3.1, .42)
    BR = cast('BR', '#5c4122', '#a9824a', '#e9c88c', .30); BL = AG; IR = forged('IR', '#27211f', '#3d3632', '#8d7b68', .46, 3.6, .34); SL = forged('SL', '#211c1b', '#2f2826', '#5a4d44', .5, 2.2, .22); MK = cast('MK', '#b98d4c', '#f0d79c', '#fff3d0', .26, .4)

# ---- the smith's work
def curl(x, y, r, a0, turns, d, m, w=.05, z=.1):       # starts wide, thins into its own middle, and ends in a bead
    n = 220; P = []
    for i in range(n+1): t = i/n; a = a0+d*t*turns*T; q = r*(1-t)**.85+r*.13; P.append((x+q*math.cos(a), y+q*math.sin(a), .05*math.sin(t*math.pi)))
    f = lambda t: .45+.75*math.sin(min(1, t*1.4+.12)*math.pi)**.7*(1-t*.35); rail(P, w, m, z, False, f); bead(P[-1][0], P[-1][1], w*1.75, m, z); o = bead(P[0][0], P[0][1], w*f(0)*1.5, m, z); o.scale.z = .8
def leaf(x, y, L, w, a, m, z=.1, bend=0):              # with a raised rib and veins running off it
    n, k = 60, 12; v = []; f = []; c = 2*k+1
    for i in range(n+1):
        t = i/n; q = w*math.sin(math.pi*t**.75)*.5; b = a+bend*t; px = x+L*t*math.cos(a+bend*t*.5); py = y+L*t*math.sin(a+bend*t*.5); nx, ny = -math.sin(b), math.cos(b); up = z+.12*math.sin(math.pi*t)*w*3; s0 = math.sin(math.pi*t)
        for j in range(-k, k+1):
            u = j/k; h = (1-abs(u)**1.25)*(w*.28*s0+.05)-.05; h += w*.030*s0*math.sin((t*11-abs(u)*2.1)*T)*(abs(u)*(1-abs(u))*4)**.6; v.append((px+nx*q*u, py+ny*q*u, up+h))
        if i: f += [(c*(i-1)+j, c*i+j, c*i+j+1, c*(i-1)+j+1) for j in range(c-1)]
    return smooth(mesh('leaf', v, f, m), 60)
def stud(x, y, r, m, z): o = bead(x, y, r, m, z); return o
def doors():
    W, H = 5.0, 6.0; wd = oak('oak', '#1d0e08', '#4a2614', '#7b4a28'); q = random.Random(4); prim('plane', plain('void', '#000000', 1), size=60, location=(0, 0, -.4))
    for sx in (-1, 1):
        for k in range(5):
            x = sx*(.55+k*1.0); o = bevel(prim('cube', wd, size=1, location=(x, 0, 0)), .035, 3); o.scale = (.95, H*2+.4, .3); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            for y in (-5.1, -2.2, 2.2, 5.1): [stud(x+d*.27, y+q.uniform(-.02, .02), .036, FE, .15) for d in (-1, 1)]
        shape([[(sx*.02, H+.2), (sx*(W+.2), H+.2), (sx*(W+.2), -H-.2), (sx*.02, -H-.2)], [(sx*.36, H-.5), (sx*(W-.3), H-.5), (sx*(W-.3), -H+.5), (sx*.36, -H+.5)]], .24, FE, .05, .16, 6)
        for x in (.19, W-.15):
            for i in range(17): stud(sx*x, -5.6+i*.7, .1, AU, .32)
        for i in range(7): stud(sx*(.75+i*.62), 5.75, .1, AU, .32); stud(sx*(.75+i*.62), -5.75, .1, AU, .32)
        rail([(sx*.42, H-.56), (sx*(W-.36), H-.56), (sx*(W-.36), -H+.56), (sx*.42, -H+.56)], .05, AU, .26)
        for y in (3.55, -3.55):                         # hinges that grow into branches
            shape([[(sx*5.2, y+.34), (sx*2.3, y+.24), (sx*1.7, y), (sx*2.3, y-.24), (sx*5.2, y-.34)]], .16, FE, .05, .22, 6); rail([(sx*4.8, y), (sx*1.95, y)], .05, AU, .36, False); cab(sx*1.75, y, .2, HI, .4, bez=AU); back = math.pi*(0 if sx > 0 else 1)
            for d in (-1, 1):
                curl(sx*2.55, y+d*.72, .4, back-sx*d*.9, 1.35, sx*d, AU, .075, .28); curl(sx*3.6, y+d*.68, .34, back-sx*d*.9, 1.3, sx*d, AU, .065, .28); leaf(sx*2.0, y+d*.1, .9, .3, math.pi-back-sx*d*.75, AG, .24, sx*d*.7); leaf(sx*4.2, y+d*.3, .8, .26, math.pi/2*d, AG, .24, sx*.6)
                stud(sx*3.05, y+d*.12, .1, AU, .36); stud(sx*4.1, y+d*.15, .1, AU, .36)
        for d in (-1, 1): curl(sx*3.1, d*1.35, .62, back+sx*d*1.2, 1.7, -sx*d, AU, .1, .28); curl(sx*3.9, d*.55, .3, back+sx*d*1.2, 1.4, -sx*d, AG, .06, .28); leaf(sx*2.35, d*.5, 1.3, .36, back+sx*d*.5, AG, .22, sx*d*.7)
    shape([circ(2.9, 300)], .3, FE, .1, .2, 6); rail(circ(2.8, 300), .07, AU, .5)                                      # the lock
    for i in range(6): a = (i+.5)*T/6; leaf(2.85*math.cos(a), 2.85*math.sin(a), .62, .42, a, AG, .3)
    bowl = plain('bowl', '#070202', 1); bowl.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = .05; prim('cylinder', bowl, radius=2.76, depth=.02, vertices=200, location=(0, 0, .46))
def emblem():                                           # the mark itself, where the first doors had a picture of it. menuparts.py, mark
    was = set(bpy.data.objects); ringed(True); k = 200; shape([circ(1.76, k)], .05, SL, .01, .02); rail(circ(1.52, k), .014, BR, .075)
    for i in range(40): a = i*T/40; r = lambda r: (r*math.cos(a), r*math.sin(a)); rail([r(1.56), r(1.66)], .012, BR, .075, False)
    P = [(0, .2), (-.5, .74), (-1.04, 1.02), (-.84, .62), (-.84, -.6), (-1.04, -.94), (-.63, -.8), (-.33, -.94), (-.46, -.56), (-.46, .2), (-.155, -.24), (-.17, -.72), (0, -1.2)]; M = [(x*1.12, y*1.12+.06) for x, y in P+[(-x, y) for x, y in P[-2:0:-1]]]
    shape([soften(M, .02)], .2, MK, .055, .1, 6); shape([soften([(x*1.075, (y-.06)*1.06+.06) for x, y in M], .02)], .06, IR, .02, .06)
    f = .985; e = bpy.data.objects.new('mark', None); bpy.context.collection.objects.link(e)
    for o in set(bpy.data.objects)-was-{e}: o.parent = e
    e.scale = (f, f, f); e.location = (0, .02, .52)
def shots():
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); s.camera = o; r = s.render; r.engine = 'CYCLES'; r.film_transparent = False; r.resolution_percentage = 100; r.use_persistent_data = True
    k = s.cycles; k.samples = SPP; k.use_adaptive_sampling = True; k.adaptive_threshold = .015; k.use_denoising = True; k.denoiser = 'OPENIMAGEDENOISE'; k.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; k.denoising_prefilter = 'ACCURATE'; k.max_bounces = 5; k.transmission_bounces = 5; k.sample_clamp_indirect = 4; k.filter_width = 1.1; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGB'; r.image_settings.color_depth = '16'; s.view_settings.view_transform = 'Standard'; s.view_settings.exposure = -.12
    for n in PARTS: x0, x1, y0, y1 = map(float, n.split(':')); w, h = x1-x0, y1-y0; c.ortho_scale = max(w, h); o.location = ((x0+x1)/2, (y0+y1)/2, 12); r.resolution_x, r.resolution_y = round(w*DOTS), round(h*DOTS); r.filepath = os.path.join(OUT, n.replace(':', '_')+'.png'); bpy.ops.render.render(write_still=True); print('SHOT', n, flush=True)
setup(); real = metals; real(); HI = stone('hinge', '#1b2533', '#46627f', .06); lights = [(l, l.data.color[:], l.data.energy) for l in bpy.data.objects if l.type == 'LIGHT']; doors(); metals = lambda: None; emblem(); shots()
