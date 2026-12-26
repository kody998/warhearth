"""The interface, made of metal: frames, buttons, rings, gems, gates, banner, laurel, bursts and the pointer.
Seen from straight above, 100 pixels to a unit. Usage: python uiparts.py OUT_DIR part[,part] [samples] [scale]"""
import sys, os
argv = sys.argv; sys.argv = [argv[0], argv[1], 'none']; exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vault.py')).read())
PARTS = argv[2].split(','); SPP = int(argv[3]) if len(argv) > 3 else 64; SC = float(argv[4]) if len(argv) > 4 else 1
import numpy as np
def aged(name, hi, lo, rough=.26, metallic=1, scale=9, ao=.35, dark='#1a0d06'):
    m = metal(name, hi, lo, rough, scale); N, L = m.node_tree.nodes, m.node_tree.links; p = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); src = p.inputs['Base Color'].links[0].from_socket; p.inputs['Metallic'].default_value = metallic
    a = N.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = ao; a.samples = 8; c = N.new('ShaderNodeMapRange'); c.inputs[1].default_value = .25; c.inputs[2].default_value = .85; L.new(a.outputs['AO'], c.inputs[0]); mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = rgb(dark); L.new(c.outputs[0], mx.inputs[0]); L.new(src, mx.inputs[7]); L.new(mx.outputs[2], p.inputs['Base Color']); return m
def enamel(name, c, e, k=.12): return plain(name, c, .12, .0, k, e)
def setup():
    global s, AU, AG, FE, LE, VI, RU, EM, SA, DK, s
    s = reset(); _c.clear(); AU = aged('AU', '#f6b94a', '#d6922e', .22, 1, 2.2); AG = aged('AG', '#ffdf96', '#f0bb58', .14, 1, 2.2); FE = aged('FE', '#6a6270', '#2b2530', .42, 1, 14); DK = aged('DK', '#2b2130', '#140e18', .5, .6, 10); VI = enamel('VI', '#2c0a6e', '#6a20ff', .05); RU = enamel('RU', '#7a0312', '#ff1530', .05); EM = enamel('EM', '#0d6a3a', '#2ee07a'); SA = enamel('SA', '#123f9c', '#3f86ff'); LE = stoneb('LE', '#1c1024', '#38214a', 8)
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links; b = N['Background']; g = N.new('ShaderNodeTexCoord'); n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1.7; n.inputs['Detail'].default_value = 1; r = ramp(N, (.36, '#241a30'), (.5, '#8a7a86'), (.62, '#fff1d6')); L.new(g.outputs['Generated'], n.inputs['Vector']); L.new(n.outputs['Fac'], r.inputs[0]); L.new(r.outputs[0], b.inputs[0]); b.inputs[1].default_value = .5
    for loc, c, e, sz in (((-5, 7, 8), '#fff0d2', 900, 4), ((7, -3, 6), '#ffb46a', 330, 3), ((-6, -7, 5), '#8f78ff', 300, 4)): l = bpy.data.lights.new('k', 'AREA'); l.energy = e; l.color = rgb(c)[:3]; l.size = sz; o = bpy.data.objects.new('k', l); o.location = loc; o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
def shape(loops, depth, m, bv=.04, z=0, res=3):
    c = bpy.data.curves.new('sh', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = depth/2; c.bevel_depth = bv; c.bevel_resolution = res; c.offset = -bv
    for pts in loops:
        q = c.splines.new('POLY'); q.points.add(len(pts)-1); q.use_cyclic_u = True
        for i, p in enumerate(pts): q.points[i].co = (p[0], p[1], 0, 1)
    o = bpy.data.objects.new('sh', c); c.materials.append(m); o.location.z = z; bpy.context.collection.objects.link(o); return o
def rr(w, h, r, n=10, cx=0, cy=0, inv=False):
    P = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n+1):
            a = math.radians(a0+90*i/n); x, y = (w-r)*sx, (h-r)*sy
            if inv: a = math.radians(a0+270-90*i/n); x, y = w*sx, h*sy; P.append((cx+x+r*math.cos(a), cy+y+r*math.sin(a)))
            else: P.append((cx+x+r*math.cos(a), cy+y+r*math.sin(a)))
    return P
def circ(r, n=72, cx=0, cy=0, k=0, m=0): return [(cx+(r+k*math.cos(m*i*T/n))*math.cos(i*T/n), cy+(r+k*math.cos(m*i*T/n))*math.sin(i*T/n)) for i in range(n)]
def rail(pts, r, m, z=0, cyc=True, taper=None, flat=1):
    c = bpy.data.curves.new('r', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 5; q = c.splines.new('POLY'); q.points.add(len(pts)-1); q.use_cyclic_u = cyc
    for i, p in enumerate(pts): q.points[i].co = (p[0], p[1], p[2] if len(p) > 2 else 0, 1); q.points[i].radius = taper(i/(len(pts)-1)) if taper else 1
    c.use_fill_caps = True; o = bpy.data.objects.new('r', c); c.materials.append(m); o.location.z = z; o.scale.z = flat; bpy.context.collection.objects.link(o); return o
def scroll(x, y, r, a0, turns, d, m, w=.05, z=.1, tail=0):
    # a leaf-like curl: starts wide at the outside, thins into its own centre, and ends in a bead
    n = int(30*turns)+8; P = []
    for i in range(n+1): t = i/n; a = a0+d*t*turns*T; q = r*(1-t)**.85+r*.13; P.append((x+q*math.cos(a), y+q*math.sin(a), .05*math.sin(t*math.pi)))
    rail(P, w, m, z, False, lambda t: .45+.75*math.sin(min(1, t*1.4+.12)*math.pi)**.7*(1-t*.35)); e = smooth(prim('uv_sphere', m, radius=w*1.75, segments=20, ring_count=12, location=(P[-1][0], P[-1][1], z)), 180); return P[0]
def cab(x, y, r, m, z=.1, sx=1, sy=1, bez=None, facet=False):
    g = prim('ico_sphere', m, subdivisions=1 if facet else 4, radius=r); g.location = (x, y, z); g.scale = (sx, sy, .62)
    if not facet: smooth(g, 180)
    b = smooth(prim('torus', bez or AU, major_radius=r*1.06, minor_radius=r*.17, major_segments=48, minor_segments=12, location=(x, y, z)), 180); b.scale = (sx, sy, .8); return g
def bead(x, y, r, m, z=.1): return smooth(prim('uv_sphere', m, radius=r, segments=24, ring_count=14, location=(x, y, z)), 180)
def leaf(x, y, L, w, a, m, z=.1, bend=0):
    n = 14; v = []; f = []
    for i in range(n+1):
        t = i/n; q = w*math.sin(math.pi*t**.75)*.5; b = a+bend*t; px = x+L*t*math.cos(a+bend*t*.5); py = y+L*t*math.sin(a+bend*t*.5); nx, ny = -math.sin(b), math.cos(b); up = z+.12*math.sin(math.pi*t)*w*3; v += [(px+nx*q, py+ny*q, up-.05), (px, py, up+w*.28*math.sin(math.pi*t)), (px-nx*q, py-ny*q, up-.05)]
        if i: k = 3*i; f += [(k-3, k-2, k+1, k), (k-2, k-1, k+2, k+1)]
    return smooth(mesh('leaf', v, f, m), 40)
def shoot(name, w, h, spp=None, fmt='webp'):
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = max(w, h)/100; o = bpy.data.objects.new('c', c); o.location = (0, 0, 12); bpy.context.collection.objects.link(o); s.camera = o
    r = s.render; r.engine = 'CYCLES'; r.film_transparent = True; r.resolution_x, r.resolution_y, r.resolution_percentage = int(w*SC), int(h*SC), 100; k = s.cycles; k.samples = spp or SPP; k.use_denoising = True; k.denoiser = 'OPENIMAGEDENOISE'; k.max_bounces = 4; k.sample_clamp_indirect = 4; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = os.path.join(OUT, name+'.png'); s.view_settings.view_transform = 'Standard'; s.view_settings.exposure = -.12; bpy.ops.render.render(write_still=True); print('SHOT', name, flush=True)

def frame():     # panel frame, 4.2 across, corner slice 1.4
    W = 2.02; shape([rr(W, W, .3), rr(W-.2, W-.2, .2)], .12, AU, .05); rail(rr(W-.1, W-.1, .24), .045, AG, .1); shape([rr(W-.2, W-.2, .2), rr(W-.3, W-.3, .14)], .06, DK, .02, -.02); rail(rr(W-.32, W-.32, .13), .022, AU, .04)
    for sx in (-1, 1):
        for sy in (-1, 1):
            q = lambda x, y: (sx*x, sy*y); d = sx*sy; x, y = q(1.62, 1.62); shape([[q(*p) for p in [(2.08, 2.08), (1.02, 2.08), (1.2, 1.86), (1.46, 1.8), (1.6, 1.6), (1.8, 1.46), (1.86, 1.2), (2.08, 1.02)]]], .14, AU, .045, .05); cab(*q(1.79, 1.79), .13, VI, .2)
            a = math.atan2(sy, sx); scroll(*q(1.36, 1.68), .16, a+d*2.4, 1.25, d, AG, .034, .14); scroll(*q(1.68, 1.36), .16, a-d*2.4, 1.25, -d, AG, .034, .14); bead(*q(1.1, 1.93), .045, AG, .14); bead(*q(1.93, 1.1), .045, AG, .14); leaf(*q(1.52, 1.52), .34, .13, a+math.pi, AG, .1)
    shoot('frame', 420, 420)
def bezel():     # button frame, 2 across, slice .7
    W = .97; shape([rr(W, W, .36, 14), rr(W-.17, W-.17, .24, 14)], .13, AU, .05); rail(rr(W-.09, W-.09, .29, 14), .038, AG, .1); shape([rr(W-.15, W-.15, .25, 14), rr(W-.215, W-.215, .2, 14)], .05, DK, .015, -.02)
    for sx in (-1, 1):
        for sy in (-1, 1): bead(sx*(W-.17), sy*(W-.17), .062, AG, .14)
    shoot('bezel', 200, 200)
def great():     # the great button: ends slice 1.2, height whole
    H = .92; X = 2.36; P = lambda k: [(X-k*1.15, 0), (X-.36-k*.8, H-k), (-X+.36+k*.8, H-k), (-X+k*1.15, 0), (-X+.36+k*.8, -H+k), (X-.36-k*.8, -H+k)]
    def rnd(L, r=.1):
        o = []
        for i, p in enumerate(L):
            a, b, c = Vector(L[i-1]), Vector(p), Vector(L[(i+1) % len(L)]); u, v = (a-b).normalized()*r, (c-b).normalized()*r
            for t in [k/6 for k in range(7)]: o.append(tuple((b+u)*(1-t)**2+b*2*t*(1-t)+(b+v)*t*t))
        return o
    shape([rnd(P(0), .16), rnd(P(.19), .12)], .16, AU, .06); rail(rnd(P(.095), .14), .045, AG, .12); shape([rnd(P(.17), .12), rnd(P(.26), .1)], .05, DK, .015, -.03)
    for d in (-1, 1): cab(d*2.13, 0, .17, VI, .22, .8, 1.15); scroll(d*1.83, .67, .13, math.pi/2+d*.6, 1.2, d, AG, .03, .16); scroll(d*1.83, -.67, .13, -math.pi/2-d*.6, 1.2, -d, AG, .03, .16)
    shoot('great', 500, 200)
def ringp():     # portrait ring, 3.2 across, hole .98 of radius 1.2
    shape([circ(1.46), circ(1.18)], .16, AU, .06); rail(circ(1.32), .06, AG, .13); rail(circ(1.19), .03, AG, .06)
    for i in range(24):
        a = i*T/24; bead(1.44*math.cos(a), 1.44*math.sin(a), .04, AG, .1)
    for a in (0, math.pi): cab(1.36*math.cos(a), 0, .12, VI, .2); leaf(1.36*math.cos(a), .12, .5, .2, math.pi/2+(.5 if a == 0 else -.5), AG, .14, .6 if a == 0 else -.6); leaf(1.36*math.cos(a), -.12, .5, .2, -math.pi/2-(.5 if a == 0 else -.5), AG, .14, -.6 if a == 0 else .6)
    c = [(-.42, 1.32), (-.5, 1.72), (-.24, 1.52), (0, 1.86), (.24, 1.52), (.5, 1.72), (.42, 1.32), (0, 1.42)]; 
    shape([[(x*.8, 1.18+(y-1.32)*.75) for x, y in c]], .16, AG, .04, .1); cab(0, 1.36, .085, RU, .26)
    for x in (-.4, 0, .4): bead(x, 1.18+((.4 if x else .54))*.75+.02, .05, AG, .22)
    shoot('ring', 320, 320)
def orb():       # round icon button
    shape([circ(.97), circ(.8)], .13, AU, .05); rail(circ(.885), .035, AG, .1); shape([circ(.82), circ(.74)], .05, DK, .015, -.02)
    for i in range(4): a = i*T/4+T/8; bead(.89*math.cos(a), .89*math.sin(a), .07, AG, .13)
    shoot('orb', 200, 200)
def gem():       # the life gem: a cut ruby in a gold claw
    P = [(0, -1.02), (.72, -.34), (.8, .32), (.42, .78), (0, .6), (-.42, .78), (-.8, .32), (-.72, -.34)]; k = .8; shape([[(x*1.08, y*1.08) for x, y in P]], .14, AU, .06); rail([(x*1.0, y*1.0) for x, y in P], .05, AG, .12)
    v = [(x*k*.98, y*k*.98, .1) for x, y in P]+[(x*k*.62, y*k*.62, .3) for x, y in P]; n = len(P); mesh('g', v, [(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)]+[tuple(range(n, 2*n))], RU)
    shoot('gem', 200, 220)
def burst(name, m, rim, seed):
    q = random.Random(seed); n = 13; R0 = [1.0+q.uniform(-.12, .16) for _ in range(n)]
    def star(k, inn): return [((R0[i//2]*k if i % 2 == 0 else inn*k)*math.cos(i*T/(2*n)+.1), (R0[i//2]*k if i % 2 == 0 else inn*k)*math.sin(i*T/(2*n)+.1)) for i in range(2*n)]
    shape([star(1.12, .74)], .12, rim, .05); O = star(.98, .72); I = [(x*.55, y*.55) for x, y in O]; c = len(O); mesh('st', [(x, y, .1) for x, y in O]+[(x, y, .3) for x, y in I]+[(0, 0, .34)], [(i, (i+1) % c, c+(i+1) % c, c+i) for i in range(c)]+[(c+i, c+(i+1) % c, 2*c) for i in range(c)], m); shoot(name, 260, 260)
def hurt(): burst('hurt', enamel('H', '#7d0a0a', '#ff2a12', .1), AU, 3)
def heal(): burst('heal', enamel('L', '#0a5a2a', '#2cff7a', .08), AG, 5)
def banner():    # the turn banner: a velvet plate held by wings. Middle slice stretches
    W, H = 3.6, .82; P = [(W, 0), (W-.35, H), (-W+.35, H), (-W, 0), (-W+.35, -H), (W-.35, -H)]; ve = stoneb('ve', '#2a0c4a', '#4a1f7a', 5); mesh('plate', [(x, y, -.03) for x, y in P], [tuple(range(6))][:0]+[(0, 5, 4, 1), (1, 4, 3, 2)], ve); shape([P, [(x*.955, y*.87) for x, y in P]], .18, AU, .06); rail([(x*.978, y*.935) for x, y in P], .05, AG, .14); rail([(x*.93, y*.8) for x, y in P], .02, AU, .05)
    for d in (-1, 1):
        for i in range(8): t = i/7; a = math.pi/2-d*(math.pi/2-.95+t*1.35); a = (math.pi/2-1.45+t*1.5) if d > 0 else (math.pi/2+1.45-t*1.5); leaf(d*(3.35-.1*t), .05+.3*t, 2.25-1.0*t, .42-.1*t, a if d > 0 else a, AU if i % 2 else AG, .06+.03*i, d*.35)
        for i in range(4): t = i/3; leaf(d*3.4, -.1-.1*t, 1.35-.55*t, .34, (-.35-t*.75) if d > 0 else math.pi+.35+t*.75, AU if i % 2 else AG, .05+.03*i, -d*.3)
        cab(d*3.42, 0, .3, VI, .4)
    for d in (-1, 1): scroll(d*.62, .98, .24, math.pi*(1 if d > 0 else 0), 1.4, -d, AG, .05, .16); scroll(d*.5, -.95, .18, math.pi*(1 if d > 0 else 0), 1.3, d, AG, .04, .16)
    cab(0, 1.02, .26, RU, .28); cab(0, -.95, .15, RU, .24); shoot('banner', 1120, 420)
def laurel():    # around the winner
    shape([circ(2.62, 120), circ(2.2, 120)], .24, AU, .1); rail(circ(2.41, 120), .09, AG, .2); rail(circ(2.2, 120), .045, AG, .1)
    for i in range(48): a = i*T/48; bead(2.58*math.cos(a), 2.58*math.sin(a), .055, AG, .16)
    for d in (-1, 1):
        for i in range(13):
            t = i/12; a = -math.pi/2+d*(.3+t*2.35); x, y = 2.95*math.cos(a), 2.95*math.sin(a); f = a+d*math.pi/2; leaf(x, y, .95-.25*t, .34, f-d*.55, AU, .1+.004*i, d*.5); leaf(x, y, .95-.25*t, .34, f+d*.5, AG, .16+.004*i, -d*.3); bead(2.98*math.cos(a+d*.06), 2.98*math.sin(a+d*.06), .075, RU if i % 3 == 0 else AG, .24)
        for i in range(9): t = i/8; leaf(d*2.55, .2+.12*t, 2.5-1.15*t, .5-.14*t, (.05+t*1.15) if d > 0 else math.pi-.05-t*1.15, AU if i % 2 else AG, -.1+.02*i, d*.4)
    c = [(-1.15, 0), (-1.42, 1.12), (-.68, .62), (0, 1.55), (.68, .62), (1.42, 1.12), (1.15, 0), (0, .24)]; shape([[(x*.86, 2.42+y*.86) for x, y in c]], .3, AG, .08, .25); [bead(x*.86, 2.42+y*.86+.1, .13, AG, .5) for x, y in ((-1.42, 1.12), (0, 1.55), (1.42, 1.12))]; cab(0, 2.95, .22, RU, .5); cab(-.62, 2.82, .13, VI, .48); cab(.62, 2.82, .13, VI, .48)
    for i, x in enumerate((-.7, 0, .7)): cab(x, -2.55-.12*(i == 1), .2 if i != 1 else .28, (VI, RU, VI)[i], .36)
    shoot('laurel', 1040, 880)
def cursor():    # an ornate arrow. The tip is at the top left
    P = [(-.92, .92), (-.92, -.62), (-.52, -.26), (-.22, -.9), (.12, -.74), (-.16, -.12), (.4, -.1)]; shape([P], .22, AU, .07); q = [(-.84, .72), (-.84, -.42), (-.5, -.12), (.18, -.02)]; shape([[(-.8, .62), (-.8, -.34), (-.5, -.02), (.1, .0)]], .12, VI, .03, .13); shoot('cursor', 200, 200)
def gates():     # the vault doors. Lock in the middle; cut down the centre afterwards
    W, H = 5.0, 6.0; wd = wood('dw', '#1d0e08', '#4a2614', '#7b4a28', .4, (5, .5, 2))
    for sx in (-1, 1):
        for k in range(5): x = sx*(.55+k*1.0); o = bevel(prim('cube', wd, size=1, location=(x, 0, 0)), .06); o.scale = (.94, H*2, .3)
        shape([[(sx*.02, H), (sx*W, H), (sx*W, -H), (sx*.02, -H)], [(sx*.36, H-.5), (sx*(W-.3), H-.5), (sx*(W-.3), -H+.5), (sx*.36, -H+.5)]], .24, FE, .06, .16)
        for x in (.19, W-.15):
            for i in range(17): bead(sx*x, -5.6+i*.7, .1, AU, .32)
        for i in range(7): bead(sx*(.75+i*.62), 5.75, .1, AU, .32); bead(sx*(.75+i*.62), -5.75, .1, AU, .32)
        rail([(sx*.42, H-.56), (sx*(W-.36), H-.56), (sx*(W-.36), -H+.56), (sx*.42, -H+.56)], .05, AU, .26)
        for y in (3.55, -3.55): # hinges that grow into branches
            shape([[(sx*5, y+.34), (sx*2.3, y+.24), (sx*1.7, y), (sx*2.3, y-.24), (sx*5, y-.34)]], .16, FE, .05, .22); rail([(sx*4.8, y), (sx*1.95, y)], .05, AU, .36, False); cab(sx*1.75, y, .2, VI, .4)
            for d in (-1, 1):
                scroll(sx*2.55, y+d*.72, .4, math.pi*(0 if sx > 0 else 1)-sx*d*.9, 1.35, sx*d, AU, .075, .28); scroll(sx*3.6, y+d*.68, .34, math.pi*(0 if sx > 0 else 1)-sx*d*.9, 1.3, sx*d, AU, .065, .28); leaf(sx*2.0, y+d*.1, .9, .3, (math.pi if sx > 0 else 0)-sx*d*.75, AG, .24, sx*d*.7); leaf(sx*4.2, y+d*.3, .8, .26, math.pi/2*d, AG, .24, sx*.6)
                bead(sx*3.05, y+d*.12, .1, AU, .36); bead(sx*4.1, y+d*.15, .1, AU, .36)
        for d in (-1, 1): scroll(sx*3.1, d*1.35, .62, math.pi*(0 if sx > 0 else 1)+sx*d*1.2, 1.7, -sx*d, AU, .1, .28); scroll(sx*3.9, d*.55, .3, math.pi*(0 if sx > 0 else 1)+sx*d*1.2, 1.4, -sx*d, AG, .06, .28); leaf(sx*2.35, d*.5, 1.3, .36, (0 if sx > 0 else math.pi)+sx*d*.5, AG, .22, sx*d*.7)
    # the lock
    shape([circ(2.35, 120), circ(1.9, 120)], .4, AU, .12, .3); rail(circ(2.12, 120), .1, AG, .56); shape([circ(1.92, 96)], .2, DK, .02, .24); rail(circ(1.8, 96), .04, AU, .38)
    for i in range(12): a = (i+.5)*T/12; cab(2.12*math.cos(a), 2.12*math.sin(a), .13, RU if i % 2 else VI, .66)
    for i in range(6): a = (i+.5)*T/6; leaf(2.3*math.cos(a), 2.3*math.sin(a), .62, .42, a, AG, .3)
    em = picture('em', GANG+'crest.webp', .35, .16); im = em.node_tree.nodes; o = prim('plane', em, size=1, location=(0, .02, .5)); o.scale = (3.1, 3.1, 1); shoot('gates', 1000, 1200)
for p in PARTS: setup(); {'ring': ringp}.get(p, globals().get(p))()
