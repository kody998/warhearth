"""The four league crests: a stone of the league's color on a shield. The higher the league, the more there is around the shield.
Usage: python leagues.py OUT_DIR league[,league] [samples] [scale]"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); LG = sys.argv[2].split(','); exec(open(os.path.join(HERE, 'badges.py')).read().split("\nSIZE = {")[0])

def shield(k=1, y=0, n=26):   # flat shoulders, a small peak in the middle, and sides that run down to a point
    side = [(.87*(1-a**2.3)*(1-.1*a), .4-1.62*a) for a in (i/n for i in range(n+1))]; right = [(0, .86), (.34, .74), (.7, .8), (.9, .7), (.88, .5)]+side
    return [(x*k, (v+.12)*k-.12+y) for x, v in right]+[(-x*k, (v+.12)*k-.12+y) for x, v in reversed(right[1:-1])]
def oval(rx, ry, n, a0=0): return [(rx*math.cos(a0+i*T/n), ry*math.sin(a0+i*T/n)) for i in range(n)]
def base(m, hi, field, w=.14): shape([shield(1.12), shield(1.12-w)], .2, m, .055); rail(shield(1.12-w*.5), .045, hi, .14); shape([shield(1.02)], .06, field, .02, -.03); rail(shield(.86), .016, hi, .03)
def jewel(P, shades, z=.03, up=.34, tiers=((1, 0), (.9, .34), (.62, .8), (.4, 1)), turn=0):   # a stone cut in tiers. Every facet has its own shade, by which way it faces, like light broken up inside it
    n = len(P); P = P if sum(P[i][0]*P[(i+1) % n][1]-P[(i+1) % n][0]*P[i][1] for i in range(n)) > 0 else P[::-1]; mid = lambda Q: [((Q[i][0]+Q[(i+1) % n][0])/2, (Q[i][1]+Q[(i+1) % n][1])/2) for i in range(n)]; v, rings = [], []
    for t, (k, h) in enumerate(tiers): Q = mid(P) if t % 2 else P; rings.append(len(v)); v += [(x*k, y*k, z+up*h) for x, y in Q]
    f = []
    for t in range(len(tiers)-1):
        a, b = rings[t], rings[t+1]
        for i in range(n): j = (i+1) % n; f += [(a+i, a+j, b+i), (b+i, a+j, b+j)] if t % 2 == 0 else [(a+i, a+j, b+j), (a+i, b+j, b+i)]
    f.append(tuple(rings[-1]+i for i in range(n))); o = mesh('jewel', v, f, shades[2]); o.data.materials.clear(); [o.data.materials.append(m) for m in shades]; rnd = random.Random(n*7+len(f))
    for q in o.data.polygons:
        N = q.normal; c = q.center; lit = N.x*-.55+N.y*.75; deep = -c.y*.9*(1 if N.z > .5 else .4); w = 2.1+lit*2.4+deep+rnd.uniform(-.75, .75); q.material_index = max(0, min(len(shades)-1, round(w if N.z < .985 else 3.1))); q.use_smooth = False
    return o
def hues(name, *l):
    out = []
    for i, c in enumerate(l): m = plain(f'{name}{i}', c, .12); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Emission Color'].default_value = rgb(c); b.inputs['Emission Strength'].default_value = .12+.09*i; out.append(m)
    return out
def tilt(d, a): return a if d > 0 else math.pi-a

def emerald():
    f = aged('fe', '#0d3a22', '#04140b', .45, .5, 8); base(BR, BH, f); jewel([(-.32, .56), (0, .56), (.32, .56), (.5, .38), (.5, 0), (.5, -.38), (.32, -.56), (0, -.56), (-.32, -.56), (-.5, -.38), (-.5, 0), (-.5, .38)], hues('em', '#04492a', '#07743f', '#0fa35a', '#35d183', '#8bf5bd', '#dcffec'), tiers=((1, 0), (.93, .4), (.72, .72), (.56, 1))); [bead(x, .73, .07, BH, .14) for x in (-.62, .62)]
def sapphire():
    f = aged('fs', '#0e2350', '#050b1e', .45, .5, 8)
    for d in (-1, 1):
        for i in range(3): leaf(d*.84, .3-.3*i, .62-.08*i, .24, tilt(d, .5-.42*i), SI if i % 2 == 0 else SH, -.14+.03*i, d*.6)
    base(SI, SH, f); jewel(oval(.5, .63, 12, T/24), hues('sa', '#081f7a', '#0e39b8', '#1f5fe6', '#4b92ff', '#9cc9ff', '#e6f2ff')); [bead(x, .73, .075, SH, .14) for x in (-.62, .62)]; cab(0, .98, .13, STONE['blue'], .14, 1, 1, SH)
def amethyst():
    f = aged('fa', '#331458', '#110520', .45, .5, 8)
    for d in (-1, 1):
        for i in range(5): t = i/4; leaf(d*(.86-.06*t), -.3+.24*t, .98-.12*t, .3-.03*t, tilt(d, -.25+t*1.2), AU if i % 2 else AG, -.18+.03*i, d*.55)
    spikes(1, .8, 1.36, .34, AG, .0); base(AU, AG, f); drop = [(.46*math.sin(a)*(1-.32*math.cos(a)), .12-.0+.5*math.cos(a)-.14) for a in (i*T/12 for i in range(12))]; jewel([(x*1.16, y*1.16-.06) for x, y in drop], hues('am', '#38098a', '#5b17c4', '#8234ee', '#a968ff', '#d3adff', '#f5eaff')); [cab(x, .72, .11, STONE['violet'], .16, 1, 1, AG) for x in (-.62, .62)]
def sunstone():
    f = aged('fo', '#5a1c04', '#1d0701', .45, .5, 8); spikes(16, .8, 1.56, .2, AG, -.16, T/32); spikes(8, .8, 1.8, .26, AU, -.12)
    for d in (-1, 1):
        for i in range(6): t = i/5; leaf(d*(.84-.1*t), -.42+.25*t, 1.16-.2*t, .34-.05*t, tilt(d, -.4+t*1.35), PL if i % 2 else AG, -.1+.03*i, d*.55)
    c = [(-.6, 0), (-.74, .5), (-.34, .26), (0, .72), (.34, .26), (.74, .5), (.6, 0), (0, .1)]; shape([[(x*.86, .98+y*.86) for x, y in c]], .2, AG, .05, .06); [bead(x*.86, 1.02+y*.86, .08, AU, .24) for x, y in ((-.74, .5), (0, .72), (.74, .5))]
    base(AU, AG, f); jewel(oval(.56, .6, 16, T/32), hues('su', '#8f2a00', '#cf4c00', '#f57d08', '#ffab2e', '#ffd676', '#fff4d2'), up=.4, tiers=((1, 0), (.92, .36), (.66, .8), (.36, 1))); [cab(x, .7, .11, STONE['fire'], .16, 1, 1, AG) for x in (-.64, .64)]
FRAME = {'emerald': (-.2, 1.16), 'sapphire': (-.1, 1.42), 'amethyst': (-.02, 1.95), 'sunstone': (.06, 2.12)}
for n in LG:
    setup(); metals(); globals()[n](); y, r = FRAME[n]
    for o in bpy.context.scene.objects:
        if o.type in ('MESH', 'CURVE'): o.location.y -= y
    shoot(n, int(r*200), int(r*200)); print('CREST', n, flush=True)
