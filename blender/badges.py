"""The seven rank badges, cast in metal. Seen from straight above, 100 pixels to a unit.
Each rank adds something to the one before it, so the order can be read from the outline alone.
Usage: python badges.py OUT_DIR rank[,rank] [samples] [scale]"""
import sys, os
WANT = sys.argv[2].split(','); argv = sys.argv; HERE = os.path.dirname(os.path.abspath(__file__)); sys.argv = [argv[0], argv[1], 'none'] + argv[3:]; exec(open(os.path.join(HERE, 'uiparts.py')).read().split("\nfor p in PARTS")[0])

def star(n, r, inn, a0=math.pi/2): return [((r if i % 2 == 0 else inn)*math.cos(a0+i*math.pi/n), (r if i % 2 == 0 else inn)*math.sin(a0+i*math.pi/n)) for i in range(2*n)]
def poly(n, r, a0=math.pi/2): return [(r*math.cos(a0+i*T/n), r*math.sin(a0+i*T/n)) for i in range(n)]
def cut(P, k, m, z=.1, up=.24):   # a stone cut to an outline: a steep girdle, a ring of kite facets, and a small flat top that is a little lighter
    n = len(P); mid = [((P[i][0]+P[(i+1) % n][0])*.41, (P[i][1]+P[(i+1) % n][1])*.41) for i in range(n)]; v = [(x, y, z) for x, y in P]+[(x, y, z+up*.72) for x, y in mid]+[(x*k, y*k, z+up) for x, y in P]
    return mesh('cut', v, [f for i in range(n) for f in ((i, (i+1) % n, n+i), (i, n+i, 2*n+i), (n+i, (i+1) % n, 2*n+(i+1) % n), (n+i, 2*n+(i+1) % n, 2*n+i))]+[tuple(range(2*n, 3*n))], m)
def glow(name, deep, lit, k):   # brighter toward the lower edge, as if light had gone in at the top and gathered there
    m = enamel(name, deep, lit, k); N, L = m.node_tree.nodes, m.node_tree.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); g = N.new('ShaderNodeNewGeometry'); x = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Position'], x.inputs[0]); r = N.new('ShaderNodeMapRange'); r.inputs[1].default_value = .75; r.inputs[2].default_value = -.75; r.inputs[3].default_value = k*.15; r.inputs[4].default_value = k*1.7; L.new(x.outputs[1], r.inputs[0]); L.new(r.outputs[0], b.inputs['Emission Strength']); return m
def ringof(r0, r1, m, hi, z=0): shape([circ(r0, 96), circ(r1, 96)], .16, m, .05, z); rail(circ((r0+r1)/2, 96), .045, hi, z+.12)
def disc(r, m, z=-.04): shape([circ(r, 96)], .08, m, .02, z)
def beads(n, r, s, m, z=.12, a0=0): [bead(r*math.cos(a0+i*T/n), r*math.sin(a0+i*T/n), s, m, z) for i in range(n)]
def spikes(n, r0, r1, w, m, z=.0, a0=math.pi/2):
    for i in range(n): a = a0+i*T/n; c, q = math.cos(a), math.sin(a); shape([[(r0*c-w*q, r0*q+w*c), (r1*c, r1*q), (r0*c+w*q, r0*q-w*c)]], .12, m, .035, z)
def metals():
    global IR, IH, BR, BH, SI, SH, PL, PH, BK, STONE
    IR = aged('IR', '#8d8a92', '#4d4a52', .4, 1, 8); IH = aged('IH', '#b9b6bf', '#7b7780', .3, 1, 5); BR = aged('BR', '#c9743a', '#8a4419', .3, 1, 4); BH = aged('BH', '#f0a56a', '#c06f36', .2, 1, 3); SI = aged('SI', '#cfd6e2', '#8c94a6', .22, 1, 3); SH = aged('SH', '#f4f7ff', '#c3cbdc', .14, 1, 3); PL = aged('PL', '#fff3dc', '#d9c3a0', .16, 1, 3); PH = aged('PH', '#ffffff', '#ffe9c4', .1, 1, 3); BK = aged('BK', '#3a2a52', '#160c24', .26, .9, 6)
    STONE = {'grey': glow('g1', '#59616e', '#b9c6da', .1), 'green': glow('g2', '#0f8a4c', '#3dffa0', .22), 'teal': glow('g3', '#0c8496', '#3beaff', .24), 'red': glow('g4', '#b3081f', '#ff3a48', .26), 'blue': glow('g5', '#1746d6', '#5a9aff', .3), 'fire': glow('g6', '#e06a00', '#ffb52e', .34), 'violet': glow('g7', '#6a22e0', '#b770ff', .45)}
    global VM, VH, HAT; VM = aged('VM', '#7a4bd8', '#4a2496', .24, 1, 4); VH = aged('VH', '#b48cff', '#7f4fe0', .16, 1, 3); HAT = glow('hat', '#5a1ed0', '#9a58ff', .3)

def apprentice(): ringof(1.0, .72, IR, IH); disc(.74, DK); cut(poly(4, .5), .5, STONE['grey'], .02, .16); beads(4, .86, .075, IH, .14, T/8)
def conjurer(): shape([poly(6, 1.2), circ(.74, 72)], .18, BR, .06); rail(circ(.8, 72), .045, BH, .13); disc(.76, DK); cut(poly(6, .56), .56, STONE['green'], .02, .22); beads(6, 1.0, .08, BH, .14, T/12+T/6)
def sorcerer(): spikes(4, .86, 1.36, .3, SI, -.04); ringof(1.08, .72, SI, SH); disc(.74, DK); cut(poly(8, .58, T/16), .56, STONE['teal'], .02, .24); beads(4, .92, .085, SH, .14, T/8); [cab(.94*math.cos(a), .94*math.sin(a), .11, STONE['teal'], .18, 1, 1, SH) for a in (T/4, 3*T/4, 0, T/2)]
def warlock(): spikes(8, .84, 1.24, .22, AU, -.08, T/16); spikes(4, .86, 1.52, .3, AG, -.02); ringof(1.1, .74, AU, AG); disc(.76, DK); cut(star(4, .72, .46, T/8), .5, STONE['red'], .02, .28); beads(8, .92, .06, AG, .14, T/16); [cab(.95*math.cos(a), .95*math.sin(a), .11, RU, .2) for a in (T/4, 3*T/4, 0, T/2)]
def archmage():
    for d in (-1, 1):
        for i in range(4): t = i/3; leaf(d*.74, -.1+.16*t, 1.12-.26*t, .4-.08*t, (.2+t*.8) if d > 0 else math.pi-.2-t*.8, AU if i % 2 else AG, -.12+.03*i, d*.45)
    spikes(6, .84, 1.34, .26, AU, -.04); ringof(1.1, .74, AU, AG); disc(.76, DK); cut(star(6, .74, .5), .52, STONE['blue'], .02, .3); beads(12, .92, .055, AG, .14, T/24); cab(0, .95, .14, SA, .22); cab(0, -.95, .14, SA, .22)
def umbramancer():   # the sun gone dark: black stone in front, its fire breaking out all around
    for d in (-1, 1):
        for i in range(6): t = i/5; leaf(d*.72, -.24+.17*t, 1.3-.3*t, .42-.08*t, (-.05+t*1.15) if d > 0 else math.pi+.05-t*1.15, PL if i % 2 else AG, -.16+.03*i, d*.5)
    spikes(8, .84, 1.4, .24, AG, -.03); spikes(1, .8, 1.7, .34, PH, .0); ringof(1.12, .8, PL, PH); disc(.82, DK); wave = lambda a, b, n, t: [((a if i % 2 == 0 else b)*math.cos(math.pi/2+t+i*math.pi/n), (a if i % 2 == 0 else b)*math.sin(math.pi/2+t+i*math.pi/n)) for i in range(2*n)]
    tongues = [(q*math.cos(math.pi/2+i*math.pi/16+(.05 if q > .6 else 0)), q*math.sin(math.pi/2+i*math.pi/16+(.05 if q > .6 else 0))) for i in range(32) for q in [(.79 if i % 4 == 0 else .69) if i % 2 == 0 else .545]]
    cut(tongues, .72, glow('corona', '#b32c00', '#ff6a0c', .5), .0, .1); cut(wave(.6, .52, 16, 0), .8, glow('corona2', '#ff7a10', '#ffae32', .7), .04, .1)
    hot = glow('hot', '#ffc65a', '#ffe7ac', 1.5); n = 72; rail([(.5*math.cos(T*k/n+.75), .5*math.sin(T*k/n+.75)) for k in range(n+1)], .05, hot, .16, False, lambda t: .4+1.1*abs(2*t-1)**5)
    night = glow('night', '#07040d', '#2c1452', .05); moon = prim('ico_sphere', night, subdivisions=5, radius=.475); moon.location = (0, 0, .16); moon.scale = (1, 1, .5); smooth(moon, 180); x, y = .5*math.cos(.75), .5*math.sin(.75); shape([[(x+(.3 if i % 4 == 0 else .2 if i % 2 == 0 else .05)*math.cos(.75+i*T/16), y+(.3 if i % 4 == 0 else .2 if i % 2 == 0 else .05)*math.sin(.75+i*T/16)) for i in range(16)]], .03, hot, .01, .44)
    beads(16, .96, .05, PH, .14, T/32); [cab(.96*math.cos(a), .96*math.sin(a), .13, STONE['violet'], .22, 1, 1, PH) for a in (T/4, 3*T/4)]
def shadow():
    for d in (-1, 1):
        for i in range(7): t = i/6; leaf(d*.7, -.4+.19*t, 1.42-.36*t, .44-.08*t, (-.3+t*1.3) if d > 0 else math.pi+.3-t*1.3, (VH, AG)[i % 2], -.2+.03*i, d*.5)
    spikes(8, .84, 1.42, .24, AU, -.03, T/16); ringof(1.14, .78, VM, AG); rail(circ(1.13, 96), .04, AG, .06); shape([circ(.8, 96)], .06, BK, .02, -.03)
    # the hat of the gang: a bent point, a wide brim and two eyes in the dark under it
    hat = [(-.5, -.02), (-.36, .34), (-.2, .74), (.02, .96), (.42, .9), (.22, .72), (.3, .4), (.5, -.02)]; brim = [(.86*math.cos(i*T/40), -.08+.2*math.sin(i*T/40)) for i in range(40)]
    shape([hat], .26, HAT, .06, .2); shape([brim], .14, VM, .05, .3); rail([(-.47, .1), (-.2, .03), (.2, .03), (.47, .1)], .06, AG, .42, False); cab(0, .06, .1, RU, .5)
    for d in (-1, 1): o = cut([(d*.12, -.36), (d*.3, -.26), (d*.48, -.32), (d*.32, -.44)], .5, STONE['fire'], .1, .06)
    cut(poly(4, .2, T/4), .5, STONE['violet'], .1, .12).location.y = -.66
    c = [(-.6, 0), (-.74, .52), (-.34, .28), (0, .74), (.34, .28), (.74, .52), (.6, 0), (0, .1)]; shape([[(x*.8, 1.12+y*.8) for x, y in c]], .2, AG, .05, .16); [bead(x*.8, 1.12+y*.8+.05, .075, AG, .3) for x, y in ((-.74, .52), (0, .74), (.74, .52))]; cab(0, 1.36, .11, STONE['violet'], .36); beads(16, .96, .05, AG, .14, T/32)
SIZE = {'apprentice': (0, 1.12), 'conjurer': (0, 1.26), 'sorcerer': (0, 1.44), 'warlock': (0, 1.6), 'archmage': (.02, 1.86), 'umbramancer': (.16, 2.02), 'shadow': (.24, 2.1)}
for n in WANT:
    setup(); metals(); globals()[n](); y, r = SIZE[n]
    for o in bpy.context.scene.objects:
        if o.type in ('MESH', 'CURVE'): o.location.y -= y
    shoot(n, int(r*200), int(r*200)); print('BADGE', n, flush=True)
