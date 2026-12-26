"""The menu: a strongbox lying on the vault's table, its plates and drawers, the frame round every deck's commander, and the table itself.
Seen from straight above, 100 pixels to a unit. Usage: python menuparts.py OUT_DIR part[,part] [samples] [scale]"""
import sys, os
_here = os.path.dirname(os.path.abspath(__file__)); _argv = list(sys.argv); sys.argv = [_argv[0], _argv[1], 'none']+_argv[3:]
_src = open(os.path.join(_here, 'uiparts.py')).read(); exec(_src[:_src.rindex('for p in PARTS:')])
PARTS = _argv[2].split(',')

BW, B0, B1, CY, CR = 4.7, -6.55, 3.1, 4.56, 2.35   # half width, bottom, shoulders, middle and radius of the round top
def outline(k, n=60):
    w, b, t, r = BW-k, B0+k, B1-k, CR-k; c = .55; P = []
    def corner(x, y, a0): return [(x+c*math.cos(math.radians(a0+9*i)), y+c*math.sin(math.radians(a0+9*i))) for i in range(11)]
    P += corner(-w+c, b+c, 180)+corner(w-c, b+c, 270)
    P += [(w, t-.5), (w-.12, t-.42), (w-.42, t-.12), (w-.5, t)]            # stepped shoulders
    x = math.sqrt(max(.01, r*r-(CY-t)**2)); a = math.asin(max(-.98, (t-CY)/r)); P += [(r*math.cos(a+(math.pi-2*a)*i/n), CY+r*math.sin(a+(math.pi-2*a)*i/n)) for i in range(n+1)]
    P += [(-w+.5, t), (-w+.42, t-.12), (-w+.12, t-.42), (-w, t-.5)]; return P
def corner(cx, cy, sx, sy, k=1.7, z=.3):
    q = lambda x, y: (cx+sx*x*k, cy+sy*y*k); d = sx*sy; a = math.atan2(sy, sx)
    shape([[q(*p) for p in [(.04, .04), (-1.02, .04), (-.84, -.18), (-.58, -.24), (-.44, -.44), (-.24, -.58), (-.18, -.84), (.04, -1.02)]]], .2, AU, .05, z); cab(*q(-.25, -.25), .13*k, VI, z+.16)
    scroll(*q(-.68, -.36), .16*k, a+d*2.4, 1.25, d, AG, .034*k, z+.08); scroll(*q(-.36, -.68), .16*k, a-d*2.4, 1.25, -d, AG, .034*k, z+.08); leaf(*q(-.52, -.52), .34*k, .13*k, a+math.pi, AG, z+.02); bead(*q(-.94, -.11), .045*k, AG, z+.12); bead(*q(-.11, -.94), .045*k, AG, z+.12)
def well(cy, w, h, cx=0, r=.2, m=None):
    shape([rr(w/2+.2, h/2+.2, r+.12, cx=cx, cy=cy), rr(w/2+.02, h/2+.02, r, cx=cx, cy=cy)], .16, AU, .045, .24); rail(rr(w/2+.11, h/2+.11, r+.06, cx=cx, cy=cy), .042, AG, .35); shape([rr(w/2+.06, h/2+.06, r, cx=cx, cy=cy)], .03, m or DK, .01, .205)
def box():
    oak = wood('boxoak', '#1b0d08', '#3f2212', '#6b4123', .4, (7, .55, 2)); shape([outline(.1)], .3, oak, .05, 0)
    for x in (-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6): rail([(x, B0+.4), (x, B1-.3)], .035, DK, .16, False)
    shape([outline(0), outline(.36)], .34, AU, .07, .14); rail(outline(.18), .085, AG, .34); shape([outline(.34), outline(.5)], .12, DK, .03, .18); rail(outline(.52), .04, AU, .22)
    # iron bands with rivets, so it looks able to keep something in
    for y in (1.28, -.74, -2.52, -4.32):
        shape([[(-BW+.45, y+.085), (BW-.45, y+.085), (BW-.45, y-.085), (-BW+.45, y-.085)]], .1, FE, .02, .2)
        for sx in (-1, 1): bead(sx*(BW-.62), y, .085, AG, .3)
    # the round top, where the emblem sits
    shape([circ(2.02, 120, 0, CY), circ(1.66, 120, 0, CY)], .3, AU, .08, .3); rail(circ(1.84, 120, 0, CY), .075, AG, .5); shape([circ(1.7, 96, 0, CY)], .06, LE, .01, .2); rail(circ(1.56, 96, 0, CY), .035, AU, .3)
    for i in range(12): a = (i+.5)*T/12; cab(1.84*math.cos(a), CY+1.84*math.sin(a), .115, RU if i % 2 else VI, .58)
    for i in range(24): a = (i+.5)*T/24; leaf(1.5*math.cos(a), CY+1.5*math.sin(a), .5, .12, a+math.pi, AU, .24)
    for sx in (-1, 1):
        scroll(sx*2.95, 3.55, .52, math.pi/2+sx*1.7, 1.5, -sx, AU, .1, .22); scroll(sx*3.85, 3.36, .34, math.pi/2+sx*1.7, 1.35, -sx, AU, .075, .22); leaf(sx*2.35, 3.3, 1.0, .34, math.pi/2-sx*.5, AG, .24, -sx*.6); leaf(sx*3.4, 3.2, .8, .26, math.pi/2-sx*.75, AG, .22, -sx*.6); cab(sx*2.3, 3.08, .17, RU, .42)
    well(2.02, 8.1, 1.06, 0, .16, LE); well(.27, 7.7, 1.84); well(-1.63, 7.7, 1.6); well(-3.42, 7.7, 1.6)
    for sx in (-1, 1): well(-5.32, 3.74, 1.72, sx*1.98)
    for sx in (-1, 1): corner(sx*(BW-.05), B0+.05, sx, -1, 1.25, .3); cab(sx*(BW-.3), B1-.42, .16, VI, .42)
    for sx in (-1, 1): # ring handles on both sides
        cab(sx*(BW-.18), -1.63, .2, RU, .46); b = smooth(prim('torus', AU, major_radius=.42, minor_radius=.075, major_segments=56, minor_segments=14, location=(sx*(BW-.12), -2.02, .5)), 180)
    shootc('box', 1040, 1380, 0, .18)
def shootc(name, w, h, x=0, y=0, spp=None):
    shoot(name, w, h, spp) if not (x or y) else None
    if x or y:
        for o in bpy.context.scene.objects:
            if o.parent is None and o.type in ('MESH', 'CURVE'): o.location.x -= x; o.location.y -= y
        shoot(name, w, h, spp)

def lacquer(name, hi, mid, lo, H, glow=.05):
    # deep glossy colour, lighter toward the top, with a faint woven pattern under the surface
    m, N, L, p, _ = nodes(name); c = N.new('ShaderNodeTexCoord'); se = N.new('ShaderNodeSeparateXYZ'); L.new(c.outputs['Object'], se.inputs[0]); mr = N.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -H; mr.inputs[2].default_value = H; L.new(se.outputs[1], mr.inputs[0]); r = ramp(N, (.1, lo), (.55, mid), (.92, hi)); L.new(mr.outputs[0], r.inputs[0])
    v = N.new('ShaderNodeTexVoronoi'); v.feature = 'DISTANCE_TO_EDGE'; v.inputs['Scale'].default_value = 4.2; v.inputs['Randomness'].default_value = 0; mp = N.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, math.pi/4); L.new(c.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], v.inputs['Vector']); g = N.new('ShaderNodeMapRange'); g.inputs[1].default_value = .02; g.inputs[2].default_value = .06; g.inputs[3].default_value = 1.22; g.inputs[4].default_value = 1; L.new(v.outputs['Distance'], g.inputs[0])
    x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; L.new(r.outputs[0], x.inputs[6]); L.new(g.outputs[0], x.inputs[7]); a = N.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = .5; a.samples = 8; y = N.new('ShaderNodeMix'); y.data_type = 'RGBA'; y.inputs[6].default_value = (0, 0, 0, 1); L.new(a.outputs['AO'], y.inputs[0]); L.new(x.outputs[2], y.inputs[7])
    L.new(y.outputs[2], p.inputs['Base Color']); L.new(y.outputs[2], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = glow; p.inputs['Roughness'].default_value = .16; return m
def octa(X, H, c, k):
    q = .42*k; return [(X-k, H-c-q*.0), (X-c-q*.0, H-k), (-X+c, H-k), (-X+k, H-c), (-X+k, -H+c), (-X+c, -H+k), (X-c, -H+k), (X-k, -H+c)]
def soften(L, r=.08):
    o = []
    for i, p in enumerate(L):
        a, b, c = Vector(L[i-1]), Vector(p), Vector(L[(i+1) % len(L)]); r1 = min(r, (a-b).length*.45, (c-b).length*.45); u, v = (a-b).normalized()*r1, (c-b).normalized()*r1
        for t in [k/6 for k in range(7)]: o.append(tuple((b+u)*(1-t)**2+b*2*t*(1-t)+(b+v)*t*t))
    return o
def plate(name, m, gem, H=.79, X=3.8):
    o = lambda k: soften(octa(X, H, .34, k), .1); shape([o(0), o(.17)], .2, AU, .05, .08); rail(o(.085), .042, AG, .2); shape([o(.15), o(.24)], .07, DK, .015, .02); shape([o(.2)], .05, m, .01, 0); rail(o(.3), .016, AG, .04)
    x = -X+H+.02; R0 = H-.2; shape([circ(R0+.09, 90, x), circ(R0-.09, 90, x)], .16, AU, .05, .14); rail(circ(R0, 90, x), .035, AG, .26); shape([circ(R0-.06, 72, x)], .05, DK, .01, .05)
    for i in range(8): a = i*T/8+T/16; bead(x+R0*math.cos(a), R0*math.sin(a), .05, AG, .26)
    for d in (-1, 1):
        scroll(X-.62, d*(H-.47), .17, d*1.9, 1.35, -d, AG, .036, .1); leaf(X-.82, d*(H-.36), .62, .13, math.pi-d*.12, AG, .13, d*.18); scroll(x+R0+.34, d*(H-.43), .12, math.pi-d*1.9, 1.3, d, AG, .03, .1); leaf(x+R0+.46, d*(H-.36), .5, .11, d*.12, AG, .13, -d*.18)
    cab(X-.3, 0, .15, gem, .16, .75, 1.25); shoot(name, round(X*200)+16, round(H*200)+16)
def drawer():
    W, H = 1.87, .86; q = lambda k: rr(W-k, H-k, .2); shape([q(0), q(.17)], .18, AU, .045, .08); rail(q(.085), .036, AG, .18); shape([q(.15), q(.22)], .06, DK, .015, .02)
    for sx in (-1, 1):
        for sy in (-1, 1): bead(sx*(W-.13), sy*(H-.13), .075, AG, .2); scroll(sx*(W-.4), sy*(H-.29), .1, math.atan2(sy, sx)+sx*sy*2.4, 1.25, sx*sy, AG, .026, .1)
    cab(0, H-.09, .12, VI, .2, 1.3, .8); shoot('drawer', 390, 188)
def tile():    # the frame round a commander: an arched window over a name plate
    W, t, b = 1.42, .55, -1.72; A = 1.12
    def arch(k): r = W-k; return [(r*math.cos(math.pi*i/60), t+(A-k)*math.sin(math.pi*i/60)) for i in range(61)]+[(-r, b+.3+k), (-r+.3, b+k), (r-.3, b+k), (r, b+.3+k)]
    def win(k): r = W-k; return [(r*math.cos(math.pi*i/60), t+(A-k)*math.sin(math.pi*i/60)) for i in range(61)]+[(-r, -.86+k*.2), (r, -.86+k*.2)]
    shape([soften(arch(0), .06), win(.19)], .2, AU, .05, .08); rail(soften(arch(.09), .06), .042, AG, .2); shape([win(.16), win(.25)], .07, DK, .015, .03)
    n = lambda k: soften([(1.5-k, -1.28), (1.3-k*.7, -.88-k), (-1.3+k*.7, -.88-k), (-1.5+k, -1.28), (-1.3+k*.7, -1.68+k), (1.3-k*.7, -1.68+k)], .06); shape([n(0), n(.1)], .14, AU, .035, .26); shape([n(.07)], .06, enamel('ink', '#0d0716', '#2a1450', .03), .01, .2); rail(n(.05), .024, AG, .35)
    for sx in (-1, 1): cab(sx*1.46, -1.28, .1, VI, .36, .8, 1.1); scroll(sx*1.02, 1.42, .16, math.pi/2+sx*2.2, 1.3, -sx, AG, .034, .22)
    cab(0, 1.62, .15, RU, .28); shoot('tile', 320, 360)

def desk(portrait=False):
    global gold2, oak, bone, waxm, wick, leath, page, dish, orbm, FL
    exec(next(l for l in open(os.path.join(_here, 'vault.py')) if l.startswith('gold = metal(')), globals())
    src = open(os.path.join(_here, 'treasure.py')).read(); a = src.index("gold2 = metal("); exec(src[a:src.index('import json')], globals())
    W, H = (10, 21) if portrait else (24, 15); q = random.Random(4)
    for l in [x for x in bpy.data.objects if x.type == 'LIGHT']: bpy.data.objects.remove(l)
    b = s.world.node_tree.nodes['Background']; b.inputs[1].default_value = .16
    l = bpy.data.lights.new('k', 'AREA'); l.energy = 2300; l.color = rgb('#ffdcb0')[:3]; l.size = 9; o = bpy.data.objects.new('k', l); o.location = (-7, 9, 15); o.rotation_euler = (-Vector(o.location)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
    l = bpy.data.lights.new('k2', 'AREA'); l.energy = 620; l.color = rgb('#7f6cff')[:3]; l.size = 10; o = bpy.data.objects.new('k2', l); o.location = (11, -9, 12); o.rotation_euler = (-Vector(o.location)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
    # broad old boards
    n = 9; bw = 26/n
    for i in range(n):
        m = wood('bd%d' % i, *[('#140a06', '#33190c', '#5a341b'), ('#170b06', '#3a1d0e', '#643b1f'), ('#120905', '#2e170b', '#523019')][i % 3], .38, (.5, 6.5, 2)); y = -13+bw*(i+.5); x = 0; o = bevel(prim('cube', m, size=1), .06, 3); o.scale = (30, bw-.05, .5); o.location = (q.uniform(-2, 2), y, -.27+q.uniform(-.015, .015))
    u = prim('plane', plain('under', '#050302', 1), size=60); u.location.z = -.56
    # a wizard's circle let into the wood in brass
    r0 = 9.1 if portrait else 8.3
    for r, w in ((r0, .05), (r0+1.15, .07), (r0+1.3, .03)): rail(circ(r, 220), w, brass, .0)
    for i in range(36):
        a = i*T/36; g = random.Random(i*7+3); c = Vector(((r0+.58)*math.cos(a), (r0+.58)*math.sin(a))); u = Vector((-math.sin(a), math.cos(a))); v = Vector((math.cos(a), math.sin(a))); P = lambda x, y: (*(c+u*x+v*y), 0)
        rail([P(0, -.34), P(0, .34)], .045, brass, .012, False)
        for _ in range(g.choice((1, 2, 2))): y = g.choice((-.3, -.05, .2)); sx = g.choice((-1, 1)); rail([P(0, y), P(sx*.2, y+g.choice((.18, -.18, 0)))], .045, brass, .012, False)
    def place(fn, x, y, sc=1, rot=0):
        before = set(bpy.data.objects); f0 = len(FL); fn(); e = bpy.data.objects.new('e', None); bpy.context.collection.objects.link(e)
        for o in set(bpy.data.objects)-before-{e}:
            if o.parent is None: o.parent = e
        e.location = (x, y, 0); e.rotation_euler.z = rot; e.scale = (sc,)*3
        for i in range(f0, len(FL)):
            fx, fy, fz, r = FL[i]; c, d = math.cos(rot), math.sin(rot); fl = smooth(prim('uv_sphere', plain('fl', '#ffdf9a', 1, 0, 16, '#ffb14a'), radius=.1*sc, segments=12, ring_count=8, location=(x+sc*(fx*c-fy*d), y+sc*(fx*d+fy*c), sc*(fz+.2))), 180); fl.scale.z = 1.8; fl.visible_shadow = False
            point((x+sc*(fx*c-fy*d), y+sc*(fx*d+fy*c), sc*(fz+.9)), '#ff9a48', 26*sc, .3)
    back = picture('cardback', GANG+'back.jpg', .35)
    def card(x, y, a, z): o = bevel(prim('cube', plain('edge', '#1a1012', .6), size=1), .02); o.scale = (1.63, 2.28, .025); o.location = (x, y, z); o.rotation_euler.z = a; p = prim('plane', back, size=1); p.scale = (1.6, 2.24, 1); p.location = (x, y, z+.016); p.rotation_euler.z = a
    def fan(x, y, a, n=5):
        for i in range(n): t = (i-(n-1)/2)*.24; card(x-2.6*math.sin(a+t)+2.6*math.sin(a), y+2.6*math.cos(a+t)-2.6*math.cos(a), a+t, .03+i*.03)
    def pack(x, y, a, n=16):
        for i in range(n): card(x+q.uniform(-.015, .015), y+q.uniform(-.015, .015), a+q.uniform(-.02, .02), .02+i*.028)
    def d20(x, y, r, m): o = prim('ico_sphere', m, subdivisions=1, radius=r); o.location = (x, y, r*.8); o.rotation_euler = (q.random()*3, q.random()*3, q.random()*3); bevel(o, r*.05)
    def coins(x, y, n, w):
        for i in range(n): a = q.uniform(0, T); d = w*q.random()**.7; mcoin(x+d*math.cos(a), y+d*math.sin(a), .04+.03*(i % 3), (q.uniform(-.06, .06), q.uniform(-.06, .06), q.uniform(0, 6)), q.uniform(.34, .42))
    if portrait:
        place(one, -3.2, 8.9, .95, .4); place(two, 3.3, 9.0, .9, 2); place(three, 3.1, -9.0, .95, .3); fan(-2.7, -9.4, .35); coins(-4.3, -7.2, 7, .9); coins(.4, 9.6, 8, 1.2); d20(.3, -8.6, .34, VI); d20(1.1, -9.5, .3, RU); place(one, -4.6, -11.2, .8, 2)
    else:
        place(one, -9.4, 4.7, 1.12, .3); place(two, 9.3, 4.9, 1.1, 2.2); place(three, 9.0, -4.7, 1.1, .4); fan(-8.6, -4.2, .38, 6); pack(-6.35, -5.9, -.18); coins(-6.6, 1.9, 9, 1.1); coins(6.9, 1.2, 8, 1.1); d20(-6.6, -2.2, .4, VI); d20(-10.9, -.6, .36, RU); d20(6.8, -1.9, .34, EM); place(one, 11.4, .3, .8, 1.4); coins(-11, -6.6, 6, .9); jewel(-7.4, 5.9, .16, .3, '#8f1024', '#ff2b45'); jewel(7.0, 6.2, .14, .26, '#0f3f9c', '#3f86ff')
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = max(W, H); o = bpy.data.objects.new('c', c); o.location = (0, 0, 14); bpy.context.collection.objects.link(o); s.camera = o; s.render.film_transparent = False; s.view_settings.exposure = 0
    cycles(int(W*100*SC), int(H*100*SC), SPP, os.path.join(OUT, ('deskp' if portrait else 'desk')+'.exr'))
def deskp(): desk(True)
def plates():
    plate('plate1', lacquer('amber', '#f0a326', '#b65a08', '#5c2203', .8, .3), RU, .9)
def plate2(): plate('plate2', lacquer('violet', '#6a35dc', '#3a128c', '#170542', .7, .16), RU, .78)
def plate3(): plate('plate3', lacquer('teal', '#16988c', '#075c58', '#022b2b', .7, .16), RU, .78)
for p in PARTS: setup(); globals()[p]()
