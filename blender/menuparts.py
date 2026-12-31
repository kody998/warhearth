"""The menu: a strongbox lying on the vault's table, its plates and drawers, the frame round every deck's commander, and the table itself.
Seen from straight above, 100 pixels to a unit. Usage: python menuparts.py OUT_DIR part[,part] [samples] [scale]"""
import sys, os
_here = os.path.dirname(os.path.abspath(__file__)); _argv = list(sys.argv); sys.argv = [_argv[0], _argv[1], 'none']+_argv[3:]
_src = open(os.path.join(_here, 'uiparts.py')).read(); exec(_src[:_src.rindex('for p in PARTS:')])
PARTS = _argv[2].split(',')

def slate(name, lo, mid, hi, sc, rough=.4, bump=.3):
    m, N, L, p, _ = nodes(name); c = N.new('ShaderNodeTexCoord'); n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = 9; n.inputs['Roughness'].default_value = .66; L.new(c.outputs['Object'], n.inputs['Vector']); r = ramp(N, (.34, lo), (.52, mid), (.72, hi)); L.new(n.outputs['Fac'], r.inputs[0])
    o = N.new('ShaderNodeAmbientOcclusion'); o.inputs['Distance'].default_value = .3; o.samples = 4; x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.inputs[6].default_value = (0, 0, 0, 1); L.new(o.outputs['AO'], x.inputs[0]); L.new(r.outputs[0], x.inputs[7]); L.new(x.outputs[2], p.inputs['Base Color'])
    b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump; b.inputs['Distance'].default_value = .04; L.new(n.outputs['Fac'], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal']); p.inputs['Roughness'].default_value = rough; return m
def metals():
    global BR, BL, IR, SL, OX
    for l in [x for x in bpy.data.objects if x.type == 'LIGHT' and x.location.x < -5.5]: l.data.color = rgb('#9fb0c8')[:3]; l.data.energy = 140       # no violet light on these
    BR = aged('BR', '#a9824a', '#5c4122', .34, 1, 2.8, .3, '#0e0704'); BL = aged('BL', '#d8b577', '#8f6a34', .24, 1, 3, .22, '#1a0d06'); IR = slate('IR', '#0b0a0b', '#1b1918', '#39332d', 5, .46, .5); SL = slate('SL', '#0d0b0b', '#191616', '#2b2623', 2.2, .42, .22); OX = slate('OX', '#2c0705', '#4c0f0b', '#681911', 4.5, .4, .22)
STONES = (('w', '#b9ae8c', '#fff0c4'), ('u', '#0b2f6b', '#3b8dff'), ('b', '#17121f', '#8f6cd0'), ('r', '#5f0b0c', '#ff4326'), ('g', '#0a3d20', '#35d877'))
def braid(R, a, k, r, m, z, c=.04, n=900):          # three cords plaited all the way round
    for j in range(3): rail([((R+a*math.sin(k*T*i/n+j*T/3))*math.cos(T*i/n), (R+a*math.sin(k*T*i/n+j*T/3))*math.sin(T*i/n), c*math.sin(2*(k*T*i/n+j*T/3))) for i in range(n)], r, m, z)
def stone(name, c, e, k):                            # deep at the edge, bright in the middle, with cloudy veins
    m = enamel(name, c, e, k); N, L = m.node_tree.nodes, m.node_tree.links; p = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); w = N.new('ShaderNodeLayerWeight'); w.inputs['Blend'].default_value = .5; q = N.new('ShaderNodeTexCoord'); t = N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 5; t.inputs['Detail'].default_value = 6; L.new(q.outputs['Object'], t.inputs['Vector'])
    a = N.new('ShaderNodeMapRange'); a.inputs[1].default_value = .1; a.inputs[2].default_value = .75; a.inputs[3].default_value = 1.15; a.inputs[4].default_value = .04; L.new(w.outputs['Facing'], a.inputs[0]); b = N.new('ShaderNodeMapRange'); b.inputs[1].default_value = .3; b.inputs[2].default_value = .7; b.inputs[3].default_value = .45; b.inputs[4].default_value = 1.2; L.new(t.outputs['Fac'], b.inputs[0]); u = N.new('ShaderNodeMath'); u.operation = 'MULTIPLY'; L.new(a.outputs[0], u.inputs[0]); L.new(b.outputs[0], u.inputs[1])
    v = N.new('ShaderNodeMath'); v.operation = 'MULTIPLY'; v.inputs[1].default_value = k; L.new(u.outputs[0], v.inputs[0]); L.new(v.outputs[0], p.inputs['Emission Strength']); return m
# The bronze seal at the top. The stones are lit in your deck's colours, so it's drawn with all of them lit, and with all of them out.
def ringed(lit):
    metals(); n = 200
    shape([circ(2.52, n), circ(1.74, n)], .3, IR, .05, 0); rail(circ(2.48, n), .062, BR, .16); rail(circ(2.36, n), .022, BL, .17); rail(circ(1.8, n), .07, BR, .17); rail(circ(1.725, n), .026, BL, .2); rail(circ(1.93, n), .018, BL, .17)
    shape([circ(2.33, n), circ(1.96, n)], .02, IR, .005, .15); braid(2.145, .1, 20, .04, BR, .205)
    for i in range(120):                                                                                       # fine teeth on the inner lip
        a = i*T/120; bead(1.868*math.cos(a), 1.868*math.sin(a), .021, BL, .175)
    for i, (k, c, e) in enumerate(STONES):
        a = math.pi/2-i*T/5; x, y = 2.36*math.cos(a), 2.36*math.sin(a); shape([circ(.56, 64, x, y)], .26, IR, .05, .13); rail(circ(.525, 64, x, y), .046, BR, .27); rail(circ(.44, 64, x, y), .02, BL, .29)
        for j in range(20): b = a+(j+.5)*T/20; bead(x+.482*math.cos(b), y+.482*math.sin(b), .021, BL, .28)
        cab(x, y, .33, stone('st'+k, c, e, (.8 if k != 'b' else 1.0) if lit else .025), .3, bez=BR)
        for j in range(4): b = a+math.pi/4+j*T/4; leaf(x+.46*math.cos(b), y+.46*math.sin(b), .24, .13, b+math.pi, BL, .34)   # claws
        for d in (-1, 1): leaf(x+.5*math.cos(a+d*1.35), y+.5*math.sin(a+d*1.35), .66, .2, a+d*1.72, BR, .16, d*.55)      # leaves that run along the rim
        q = a-T/10; qx, qy = math.cos(q), math.sin(q); shape([[(qx*u-qy*v, qy*u+qx*v) for u, v in ((2.44, .2), (2.6, .15), (2.84, 0), (2.6, -.15), (2.44, -.2))]], .16, BR, .045, .06); bead(qx*2.58, qy*2.58, .062, BL, .19)
def seal(lit): ringed(lit); shoot('seal'+('1' if lit else '0'), 620, 620)
# The game's mark: the same ring with every stone lit, round an M like a crown on a blade.
def mark():
    ringed(True); shape([circ(1.76, 120)], .05, SL, .01, .02); rail(circ(1.52, 120), .014, BR, .075)
    for i in range(40): a = i*T/40; q = lambda r: (r*math.cos(a), r*math.sin(a)); rail([q(1.56), q(1.66)], .012, BR, .075, False)
    L = [(0, .2), (-.5, .74), (-1.04, 1.02), (-.84, .62), (-.84, -.6), (-1.04, -.94), (-.63, -.8), (-.33, -.94), (-.46, -.56), (-.46, .2), (-.155, -.24), (-.17, -.72), (0, -1.2)]; M = [(x*1.12, y*1.12+.06) for x, y in L+[(-x, y) for x, y in L[-2:0:-1]]]
    shape([soften(M, .02)], .2, aged('MK', '#f0d79c', '#b98d4c', .24, 1, 3, .2), .055, .1); shape([soften([(x*1.075, (y-.06)*1.06+.06) for x, y in M], .02)], .06, IR, .02, .06)
    shoot('mark', 620, 620)
def seal0(): seal(False)
def seal1(): seal(True)

BW, B0, B1, CY, CR = 4.7, -6.55, 3.1, 4.56, 2.35   # half width, bottom, shoulders, middle and radius of the round top
def outline(k, n=60):
    w, b, t, r = BW-k, B0+k, B1-k, CR-k; c = .55; P = []
    def corner(x, y, a0): return [(x+c*math.cos(math.radians(a0+9*i)), y+c*math.sin(math.radians(a0+9*i))) for i in range(11)]
    P += corner(-w+c, b+c, 180)+corner(w-c, b+c, 270)
    P += [(w, t-.5), (w-.12, t-.42), (w-.42, t-.12), (w-.5, t)]            # stepped shoulders
    x = math.sqrt(max(.01, r*r-(CY-t)**2)); a = math.asin(max(-.98, (t-CY)/r)); P += [(r*math.cos(a+(math.pi-2*a)*i/n), CY+r*math.sin(a+(math.pi-2*a)*i/n)) for i in range(n+1)]
    P += [(-w+.5, t), (-w+.42, t-.12), (-w+.12, t-.42), (-w, t-.5)]; return P
def outer(k, cx, cy, sx, sy):                          # an iron corner, held on with rivets
    q = lambda x, y: (cx+sx*x*k, cy+sy*y*k); shape([soften([q(*p) for p in [(.05, .05), (-1.0, .05), (-.86, -.3), (-.42, -.42), (-.3, -.86), (.05, -1.0)]], .05)], .2, IR, .05, .33); rail(soften([q(*p) for p in [(-.02, -.02), (-.9, -.02), (-.8, -.24), (-.36, -.36), (-.24, -.8), (-.02, -.9)]], .05), .022, BR, .47)
    for x, y in ((-.2, -.2), (-.68, -.13), (-.13, -.68)): bead(*q(x, y), .062*k, BL, .47)
def well(cy, w, h, cx=0, r=.12, m=None):
    shape([rr(w/2+.15, h/2+.15, r+.08, cx=cx, cy=cy), rr(w/2+.02, h/2+.02, r, cx=cx, cy=cy)], .14, BR, .04, .22); rail(rr(w/2+.085, h/2+.085, r+.04, cx=cx, cy=cy), .026, BL, .315); shape([rr(w/2+.06, h/2+.06, r, cx=cx, cy=cy)], .03, m or SL, .01, .2)
def wing(sx, x, y, z=.24):                             # feathers folded along the shoulder, instead of curls
    for i in range(6): t = i/5; leaf(x+sx*.1*i, y+.42-.12*i, 1.95-.72*t, .42-.1*t, (.62-t*.62) if sx > 0 else math.pi-.62+t*.62, BR if i % 2 else BL, z+.02*(5-i), -sx*.34)
    for i in range(4): t = i/3; leaf(x-sx*.05+sx*.08*i, y+.24-.1*i, .95-.3*t, .3-.06*t, (.75-t*.6) if sx > 0 else math.pi-.75+t*.6, BL if i % 2 else BR, z+.16+.02*(3-i), -sx*.3)
def box():
    metals(); shape([outline(.1)], .3, IR, .05, 0)
    shape([outline(0), outline(.3)], .34, BR, .06, .14); rail(outline(.15), .05, BL, .345); shape([outline(.28), outline(.44)], .12, IR, .03, .18); rail(outline(.47), .022, BR, .22)
    for y in (1.28, -.74, -2.52, -4.32):               # iron bands with rivets, so it looks able to keep something in
        shape([[(-BW+.45, y+.075), (BW-.45, y+.075), (BW-.45, y-.075), (-BW+.45, y-.075)]], .1, IR, .02, .2)
        for sx in (-1, 1): bead(sx*(BW-.62), y, .065, BL, .3)
    shape([circ(2.0, 120, 0, CY)], .1, IR, .02, .24); shape([circ(1.62, 120, 0, CY)], .04, SL, .01, .3)      # where the seal lies (seal0, seal1)
    for sx in (-1, 1): wing(sx, sx*2.08, 3.2)
    well(2.02, 8.1, 1.06, 0, .1); well(.27, 7.7, 1.84); well(-1.63, 7.7, 1.6); well(-3.42, 7.7, 1.6)
    for x in (-2.64, 0, 2.64): well(-5.32, 2.42, 1.72, x)
    for sx in (-1, 1):
        outer(1.25, sx*(BW-.02), B0+.02, sx, -1); bead(sx*(BW-.3), B1-.42, .1, BL, .36)
        bead(sx*(BW-.18), -1.63, .13, BL, .44); smooth(prim('torus', BR, major_radius=.4, minor_radius=.062, major_segments=56, minor_segments=14, location=(sx*(BW-.12), -2.02, .5)), 180)     # ring handles
    shootc('box', 1040, 1380, 0, .18)
def shootc(name, w, h, x=0, y=0, spp=None):
    shoot(name, w, h, spp) if not (x or y) else None
    if x or y:
        for o in bpy.context.scene.objects:
            if o.parent is None and o.type in ('MESH', 'CURVE'): o.location.x -= x; o.location.y -= y
        shoot(name, w, h, spp)

def octa(X, H, c, k):
    q = .42*k; return [(X-k, H-c-q*.0), (X-c-q*.0, H-k), (-X+c, H-k), (-X+k, H-c), (-X+k, -H+c), (-X+c, -H+k), (X-c, -H+k), (X-k, -H+c)]
def soften(L, r=.08):
    o = []
    for i, p in enumerate(L):
        a, b, c = Vector(L[i-1]), Vector(p), Vector(L[(i+1) % len(L)]); r1 = min(r, (a-b).length*.45, (c-b).length*.45); u, v = (a-b).normalized()*r1, (c-b).normalized()*r1
        for t in [k/6 for k in range(7)]: o.append(tuple((b+u)*(1-t)**2+b*2*t*(1-t)+(b+v)*t*t))
    return o
def swords(x, r):
    for d in (-1, 1):
        a = math.pi/2+d*.72; u = (math.cos(a), math.sin(a)); v = (-u[1], u[0]); P = lambda s, t: (x+u[0]*s*r+v[0]*t*r, u[1]*s*r+v[1]*t*r); z = .2+.05*(d > 0)
        shape([[P(-.34, .085), P(.72, .075), P(.96, 0), P(.72, -.075), P(-.34, -.085)]], .05, BL, .02, z); rail([(*P(-.3, 0), z+.05), (*P(.8, 0), z+.05)], .012*r, IR, 0, False); shape([[P(-.32, .27), P(-.42, .3), P(-.45, 0), P(-.42, -.3), P(-.32, -.27), P(-.35, 0)]], .07, BR, .02, z+.02); rail([(*P(-.42, 0), z), (*P(-.74, 0), z)], .055*r, IR, .02, False); bead(*P(-.82, 0), .095*r, BL, z+.02)
def knot(x, r):                                        # three rings, each held by the other two
    for j in range(3): a = math.pi/2+j*T/3; cx, cy = x+.33*r*math.cos(a), .33*r*math.sin(a)-.04*r; rail([(cx+.46*r*math.cos(t*T/90), cy+.46*r*math.sin(t*T/90), .055*math.sin(3*t*T/90+j)) for t in range(90)], .082*r, BL if j == 0 else BR, .24)
def tome(x, r):
    for d in (-1, 1):
        shape([[(x+d*X*r, Y*r) for X, Y in ((0, -.62), (.88, -.5), (.88, .62), (0, .5))]], .06, BR, .025, .17)
        shape([[(x+d*X*r, Y*r) for X, Y in ((.03, -.5), (.42, -.44), (.78, -.42), (.78, .6), (.42, .6), (.03, .5))]], .06, page, .03, .225)
        for i in range(4): y = .36-.2*i; rail([(x+d*.17*r, y*r), (x+d*.65*r, (y+.055)*r)], .022*r, IR, .285, False)
    rail([(x, -.6*r), (x, .55*r)], .05*r, BL, .24, False)
def plate(name, m, sign, H=.79, X=3.8):
    global page
    metals(); page = aged('page', '#cdb07a', '#94703c', .34, 1, 3, .2); o = lambda k: soften(octa(X, H, .3, k), .05); shape([o(0), o(.14)], .2, BR, .045, .08); rail(o(.07), .026, BL, .2); shape([o(.12), o(.2)], .07, IR, .015, .02); shape([o(.17)], .05, dict(o=OX, u=slate('SU', '#090d14', '#141d2a', '#27364a', 2.4, .42, .22), g=slate('SG', '#090e0a', '#15201a', '#28382b', 2.4, .42, .22))[m], .01, 0); rail(o(.27), .009, BR, .035)
    x = -X+H+.02; R0 = H-.16; shape([circ(R0+.07, 90, x), circ(R0-.08, 90, x)], .16, BR, .04, .14); rail(circ(R0-.01, 90, x), .026, BL, .25); shape([circ(R0-.05, 72, x)], .05, SL, .01, .06); sign(x, R0*.78)
    for d in (-1, 1): bead(X-.42, d*(H-.42), .04, BR, .05)
    shoot(name, round(X*200)+16, round(H*200)+16)
def drawer():
    metals(); W, H = 1.21, .86; q = lambda k: rr(W-k, H-k, .12); shape([q(0), q(.13)], .18, BR, .04, .08); rail(q(.065), .024, BL, .18); shape([q(.11), q(.18)], .06, IR, .015, .02)
    for sx in (-1, 1):
        for sy in (-1, 1): bead(sx*(W-.12), sy*(H-.12), .055, BL, .2)
    shoot('drawer', 258, 188)
def flag():    # start a table: a banner raised on its pole
    metals(); cloth = OX; rail([(-.95, -1.5), (-.95, 1.42)], .075, IR, .2, False); bead(-.95, 1.52, .15, BL, .2); rail([(-1.15, 1.16), (1.12, 1.16)], .055, BR, .3, False); bead(1.16, 1.16, .1, BL, .3)
    c = [(-.78, 1.1), (1.0, 1.1), (1.0, -.78), (.55, -.42), (.11, -.98), (-.33, -.42), (-.78, -.78)]; shape([soften(c, .03)], .05, cloth, .015, .2)
    k = lambda P, q: [(.11+(x-.11)*q, .22+(y-.22)*q) for x, y in P]; rail(k(c, .9), .022, BL, .27)
    for i in range(5): a = T/4+i*T/5; bead(.11+.46*math.cos(a), .34+.46*math.sin(a), .11, BL, .27)
    rail([(.11+.46*math.cos(t*T/60), .34+.46*math.sin(t*T/60)) for t in range(60)], .03, BR, .26)
    shoot('flag', 260, 330)
def key():     # join a table: an old iron and bronze key
    metals(); rail([(.62*math.cos(t*T/80), .86+.62*math.sin(t*T/80)) for t in range(80)], .12, BR, .25)
    for i in range(3): a = -T/4+i*T/3; rail([(.3*math.cos(a)+.24*math.cos(t*T/50), .86+.3*math.sin(a)+.24*math.sin(t*T/50)) for t in range(50)], .05, BL, .27)
    rail([(0, .22), (0, -1.42)], .13, BR, .25, False); bead(0, .2, .2, BL, .25); bead(0, -1.45, .15, BL, .25)
    for y in (.02, -.12, -.6): rail([(.15*math.cos(t*T/40)*1.15, y+.05*math.sin(t*T/40)) for t in range(40)], .045, BL, .3)
    shape([[(.05, -.74), (.66, -.74), (.66, -.92), (.5, -.92), (.5, -1.02), (.66, -1.02), (.66, -1.26), (.05, -1.26)]], .13, IR, .03, .19); rail([(.12, -.79), (.6, -.79)], .02, BL, .33, False)
    shoot('key', 200, 330)
def mugs():    # a casual game: two tankards clinked over the table
    metals(); WD = slate('WD', '#241006', '#4d2811', '#7a4822', 6, .55, .5); FO = plain('FO', '#f1e2c0', .6); rnd = random.Random(4)
    for s in (-1, 1):
        a = s*.3; at = lambda x, y: (s*.74+x*math.cos(a)-y*math.sin(a), -.12+x*math.sin(a)+y*math.cos(a)); spin = lambda o: (setattr(o, 'rotation_euler', (-T/4, 0, 0)), setattr(o, 'location', (*at(0, 0), .5)), setattr(o, 'rotation_mode', 'XYZ'), o)[-1]
        V, F, seg, n = [], [], 144, 12; prof = [(.5, -.86), (.56, -.8), (.545, 0), (.5, .74), (.44, .74)]           # staves with a groove between each two
        for i in range(seg): g = 1-.05*abs(math.cos(i/seg*T*n/2))**24; V += [(r*g*math.cos(T*i/seg), r*g*math.sin(T*i/seg), z) for r, z in prof]
        for i in range(seg): j = (i+1) % seg; F += [(i*5+k, j*5+k, j*5+k+1, i*5+k+1) for k in range(4)]
        parts = [mesh('mug', V, F, WD, True)]
        for z, r, h in ((-.68, .57, .1), (.06, .56, .08), (.6, .53, .1)): parts.append(smooth(lathe("hoop", [(r-.05, z-h), (r+.02, z-h), (r+.045, z-h*.6), (r+.045, z+h*.6), (r+.02, z+h), (r-.05, z+h)], 96, BR if h > .09 else IR), 40))
        for o in parts: o.rotation_euler = (-T/4, 0, a); o.location = (*at(0, 0), .5)
        rail([at(s*x, y) for x, y in [(.5, .44)]+[(.62+.36*math.sin(k/12*math.pi), .42-.92*k/12) for k in range(13)]+[(.5, -.52)]], .085, IR, .5, False)     # the handle, on the outside
        for z in (.6, -.68):
            for x in (-.3, 0, .3): bead(*at(x, z), .045, BL, 1.02)
        for i in range(26): x = rnd.uniform(-.46, .46); y = .8+rnd.uniform(-.08, .2)*(1-abs(x)*1.1); q = rnd.uniform(.13, .22); u = smooth(prim('uv_sphere', FO, segments=28, ring_count=16, radius=q, location=(*at(x, y), .5+rnd.uniform(-.1, .34)*(1-abs(x)))), 180)
        bead(*at(s*-.3, .56), .1, FO, 1.0); bead(*at(s*-.31, .42), .075, FO, .98)                                      # a drop of foam running down
    for x, y, q in ((-.1, 1.36, .07), (.14, 1.44, .05), (.02, 1.2, .05), (-.28, 1.5, .04), (.3, 1.3, .045)): bead(x, y, q, FO, .9)
    shoot('mugs', 390, 330)
def tile():    # the frame round a commander: an arched window over a name plate
    metals(); W, t, b = 1.42, .55, -1.72; A = 1.12
    def arch(k): r = W-k; return [(r*math.cos(math.pi*i/60), t+(A-k)*math.sin(math.pi*i/60)) for i in range(61)]+[(-r, b+.3+k), (-r+.3, b+k), (r-.3, b+k), (r, b+.3+k)]
    def win(k): r = W-k; return [(r*math.cos(math.pi*i/60), t+(A-k)*math.sin(math.pi*i/60)) for i in range(61)]+[(-r, -.86+k*.2), (r, -.86+k*.2)]
    shape([soften(arch(0), .06), win(.17)], .2, BR, .045, .08); rail(soften(arch(.08), .06), .026, BL, .2); shape([win(.14), win(.22)], .07, IR, .015, .03)
    n = lambda k: soften([(1.5-k, -1.28), (1.3-k*.7, -.88-k), (-1.3+k*.7, -.88-k), (-1.5+k, -1.28), (-1.3+k*.7, -1.68+k), (1.3-k*.7, -1.68+k)], .05); shape([n(0), n(.09)], .14, BR, .03, .26); shape([n(.06)], .06, SL, .01, .2); rail(n(.045), .016, BL, .35)
    for sx in (-1, 1): bead(sx*1.4, -1.28, .06, BL, .36)
    shape([[(-.2, 1.6), (0, 1.86), (.2, 1.6), (0, 1.5)]], .12, BL, .03, .2); shoot('tile', 320, 360)

# The table. Coins, dice and the fan of cards aren't in the picture: on the menu they are real things to play with (public/js/toys.js).
# `dark` is the same table with every candle blown out: a little moonlight, and the crystal ball glowing by itself.
# The pack is bare, because real card backs lie on it. `python calm.py` then takes the colours down a little.
def desk(portrait=False, dark=False):
    global gold2, oak, bone, waxm, wick, leath, page, dish, orbm, FL, mcoin
    exec(next(l for l in open(os.path.join(_here, 'vault.py')) if l.startswith('gold = metal(')), globals())
    src = open(os.path.join(_here, 'treasure.py')).read(); a = src.index("gold2 = metal("); exec(src[a:src.index('import json')], globals())
    faces = []
    for k in (0, 1): # the gang's coins, with a face on them
        m = gold2.copy(); m.name = 'coin%d' % k; N, L = m.node_tree.nodes, m.node_tree.links; p = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); c = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (.25+.5*k, .5, 0); mp.inputs['Scale'].default_value = (.25, .5, 1); L.new(c.outputs['Object'], mp.inputs[0]); t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(_here, '..', 'public', 'assets', 'menu', 'coin.webp'), check_existing=True); t.image.colorspace_settings.name = 'Non-Color'; L.new(mp.outputs[0], t.inputs[0])
        b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 1; b.inputs['Distance'].default_value = .16; L.new(t.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal']); g = N.new('ShaderNodeMapRange'); g.inputs[1].default_value = .1; g.inputs[2].default_value = .5; g.inputs[3].default_value = .5; g.inputs[4].default_value = 1; L.new(t.outputs[0], g.inputs[0]); x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; old = p.inputs['Base Color'].links[0].from_socket; L.new(old, x.inputs[6]); L.new(g.outputs[0], x.inputs[7]); L.new(x.outputs[2], p.inputs['Base Color']); faces.append(m)
    def mcoin(x, y, z, rot, r=.42): o = smooth(lathe('co', [(0, .05), (.78, .05), (.82, .09), (.94, .09), (1, .045), (1, -.055), (.93, -.1), (0, -.1)], 44, faces[random.Random(x*7+y*13+z).random() < .4], False), 40); o.scale = (r,)*3; o.location = (x, y, z); o.rotation_euler = rot; return o
    if dark:
        orbm = plain('orbm', '#160a2c', .06, 0, 1.15, '#6a3cff')
        for m in (waxm,): next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Emission Strength'].default_value = 0
    W, H = (10, 21) if portrait else (24, 15); q = random.Random(4)
    for l in [x for x in bpy.data.objects if x.type == 'LIGHT']: bpy.data.objects.remove(l)
    b = s.world.node_tree.nodes['Background']; b.inputs[1].default_value = .1 if dark else .16
    l = bpy.data.lights.new('k', 'AREA'); l.energy = 900 if dark else 2300; l.color = rgb('#93a6ff' if dark else '#ffdcb0')[:3]; l.size = 9; o = bpy.data.objects.new('k', l); o.location = (-7, 9, 15); o.rotation_euler = (-Vector(o.location)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
    l = bpy.data.lights.new('k2', 'AREA'); l.energy = 420 if dark else 620; l.color = rgb('#7f6cff')[:3]; l.size = 10; o = bpy.data.objects.new('k2', l); o.location = (11, -9, 12); o.rotation_euler = (-Vector(o.location)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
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
        before = set(bpy.data.objects); f0 = len(FL); fn(); dark and [bpy.data.objects.remove(o) for o in set(bpy.data.objects)-before if o.type == 'LIGHT']; e = bpy.data.objects.new('e', None); bpy.context.collection.objects.link(e)
        for o in set(bpy.data.objects)-before-{e}:
            if o.parent is None: o.parent = e
        e.location = (x, y, 0); e.rotation_euler.z = rot; e.scale = (sc,)*3
        for i in range(f0, len(FL)) if not dark else ():
            fx, fy, fz, r = FL[i]; c, d = math.cos(rot), math.sin(rot); fl = smooth(prim('uv_sphere', plain('fl', '#ffdf9a', 1, 0, 16, '#ffb14a'), radius=.1*sc, segments=12, ring_count=8, location=(x+sc*(fx*c-fy*d), y+sc*(fx*d+fy*c), sc*(fz+.2))), 180); fl.scale.z = 1.8; fl.visible_shadow = False
            point((x+sc*(fx*c-fy*d), y+sc*(fx*d+fy*c), sc*(fz+.9)), '#ff9a48', 26*sc, .3)
    back = plain('cardback', '#2a170c', .5)
    def card(x, y, a, z): o = bevel(prim('cube', plain('edge', '#1a1012', .6), size=1), .02); o.scale = (1.63, 2.28, .025); o.location = (x, y, z); o.rotation_euler.z = a; p = prim('plane', back, size=1); p.scale = (1.6, 2.24, 1); p.location = (x, y, z+.016); p.rotation_euler.z = a
    def pack(x, y, a, n=16):
        for i in range(n): card(x+q.uniform(-.015, .015), y+q.uniform(-.015, .015), a+q.uniform(-.02, .02), .02+i*.028)
    # Where things stand is known to public/js/toys.js too (PLACES).
    if portrait: place(one, -3.4, 6.9, .9, .4); place(two, 3.45, 6.9, .84, 2); place(three, .2, -7.25, .8, .3); pack(-3.6, -6.72, .3); place(one, -4.4, -11.6, .8, 2)
    else: place(one, -9.4, 4.7, 1.12, .3); place(two, 9.3, 4.9, 1.1, 2.2); place(three, 9.0, -4.7, 1.1, .4); pack(-6.35, -5.9, -.18); place(one, 11.4, .3, .8, 1.4)
    if dark and (o := [x for x in bpy.data.objects if x.type == 'MESH' and x.data.materials and x.data.materials[0] == orbm]): bpy.context.view_layer.update(); point(tuple(o[0].matrix_world.translation+Vector((0, 0, 1.6))), '#7a4dff', 190, .8)
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = max(W, H); o = bpy.data.objects.new('c', c); o.location = (0, 0, 14); bpy.context.collection.objects.link(o); s.camera = o; s.render.film_transparent = False; s.view_settings.exposure = 0
    cycles(int(W*100*SC), int(H*100*SC), SPP, os.path.join(OUT, ('deskp' if portrait else 'desk')+('d' if dark else '')+'.exr'))
def deskp(): desk(True)
def deskd(): desk(dark=True)
def deskpd(): desk(True, True)
def plate1(): plate('plate1', 'o', swords, .9)
def plate2(): plate('plate2', 'u', knot, .78)
def plate3(): plate('plate3', 'g', tome, .78)
for p in PARTS: setup(); globals()[p]()
