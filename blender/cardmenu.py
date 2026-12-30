"""The other main menu: one great card lying on the table, black bordered, with a window for your commander's picture and
buttons where a card has its rules text. One frame for every colour a deck can be.
Seen from straight above, 100 pixels to a unit, the card is 10 by 14. Usage: python cardmenu.py OUT_DIR part[,part] [samples] [scale]"""
import sys, os
_here = os.path.dirname(os.path.abspath(__file__)); _argv = list(sys.argv); sys.argv = [_argv[0], _argv[1], 'none']+_argv[3:]
_src = open(os.path.join(_here, 'uiparts.py')).read(); exec(_src[:_src.rindex('for p in PARTS:')])
PARTS = _argv[2].split(',')

# Stone for each colour: deep, middle and bright veins, how coarse, how stretched.
STONE = {'w': ('#4a4334', '#8d8266', '#c9bd98', 1.5, (1, 1.6)), 'u': ('#07182c', '#123f66', '#3f86a8', 1.3, (.7, 1.8)), 'b': ('#0c0a10', '#26202c', '#55495a', 1.7, (1, 1)), 'r': ('#240907', '#5e1d12', '#a4482a', 1.6, (1, 1)),
         'g': ('#081509', '#1d4020', '#527a3c', 1.5, (1.8, .6)), 'm': ('#3a2404', '#a3741a', '#f2cb62', 1.3, (1, 1.2)), 'c': ('#17181b', '#43464c', '#8a8d92', 1.8, (1, 1))}
def marble(name, lo, mid, hi, sc, st, lift=1, rough=.34):
    m, N, L, p, _ = nodes(name); c = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (st[0], st[1], 1); L.new(c.outputs['Object'], mp.inputs[0])
    w = N.new('ShaderNodeTexNoise'); w.inputs['Scale'].default_value = sc*.55; w.inputs['Detail'].default_value = 5; L.new(mp.outputs[0], w.inputs['Vector']); a = N.new('ShaderNodeVectorMath'); a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value = (1.7,)*3; L.new(w.outputs['Color'], a.inputs[0]); L.new(mp.outputs[0], a.inputs[2])
    n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = 8; n.inputs['Roughness'].default_value = .62; L.new(a.outputs[0], n.inputs['Vector']); r = ramp(N, (.3, lo), (.5, mid), (.66, mid), (.78, hi)); L.new(n.outputs['Fac'], r.inputs[0])
    o = N.new('ShaderNodeAmbientOcclusion'); o.inputs['Distance'].default_value = .4; o.samples = 3; x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.inputs[6].default_value = (0, 0, 0, 1); L.new(o.outputs['AO'], x.inputs[0]); L.new(r.outputs[0], x.inputs[7]); L.new(x.outputs[2], p.inputs['Base Color'])
    if lift != 1: h = N.new('ShaderNodeHueSaturation'); h.inputs['Value'].default_value = lift; h.inputs['Saturation'].default_value = .9; L.new(r.outputs[0], h.inputs['Color']); L.new(h.outputs[0], x.inputs[7])
    b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .25; b.inputs['Distance'].default_value = .05; L.new(n.outputs['Fac'], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal']); p.inputs['Roughness'].default_value = rough; return m
def box4(x0, x1, y0, y1, r=.1): return rr((x1-x0)/2, (y1-y0)/2, r, 10, (x0+x1)/2, (y0+y1)/2)
def notch(X, y, H, c=.26, k=0):     # a bar whose ends step in, like a cut stone
    P = [(X-c, H), (-X+c, H), (-X+c, H-.12), (-X, H-c-.02), (-X, -H+c+.02), (-X+c, -H+.12), (-X+c, -H), (X-c, -H), (X-c, -H+.12), (X, -H+c+.02), (X, H-c-.02), (X-c, H-.12)]
    fx, fy = (X-k)/X, (H-k)/H; return [(px*fx, y+py*fy) for px, py in P]
def card(k):
    BR = aged('BR', '#c99a4c', '#7d5626', .3, 1, 2.6); BL = aged('BL', '#efcf8a', '#b98a42', .2, 1, 2.6); ink = marble('ink', '#040305', '#0b090c', '#1a161b', 3, (1, 1), 1, .3); st = STONE[k]; body = marble('body', st[0], st[1], st[2], st[3]*1.5, st[4]); bar = marble('bar', *st, lift=1.5, rough=.26); slate = marble('slate', '#0a0709', '#150f11', '#2a1f1d', 1.1, (1, 1), 1, .5)
    art = box4(-4.18, 4.18, .42, 5.16, .06)
    shape([rr(4.94, 6.94, .4), art], .36, ink, .07, 0)                                                     # the black border
    rail(rr(4.86, 6.86, .36), .022, BR, .2)
    shape([box4(-4.56, 4.56, -6.2, 6.56, .14), art], .2, body, .035, .16); rail(box4(-4.56, 4.56, -6.2, 6.56, .14), .035, BR, .24)       # the coloured frame
    for y, h in ((5.84, .48), (-.2, .44)): shape([notch(4.38, y, h)], .14, bar, .04, .28); rail(notch(4.38, y, h, k=.01), .026, BL, .35); rail(notch(4.38, y, h, k=.09), .011, BR, .355)
    shape([box4(-4.33, 4.33, .27, 5.31, .1), art], .1, BR, .035, .26); rail(box4(-4.26, 4.26, .34, 5.24, .08), .032, BL, .32); rail(box4(-4.19, 4.19, .41, 5.17, .05), .018, BR, .25)  # the window
    tx = box4(-4.2, 4.2, -5.98, -.86, .08); shape([box4(-4.33, 4.33, -6.11, -.73, .12), tx], .1, BR, .035, .26); rail(box4(-4.26, 4.26, -6.04, -.8, .1), .028, BL, .32); shape([box4(-4.24, 4.24, -6.02, -.82, .08)], .03, slate, .008, .312)
    for sx in (-1, 1):                                                                                         # studs where the bars meet the frame
        for y in (5.36, .24, -.68, -6.16): bead(sx*4.44, y, .055, BL, .3)
    for i, (n, c, e) in enumerate((('W', '#cfc6a8', '#fff3cf'), ('U', '#0b3a86', '#3f8cff'), ('B', '#0a0810', '#3a2a55'), ('R', '#7a0a10', '#ff3a2a'), ('G', '#0a5228', '#2fd070'))): cab(2.66+i*.335, 5.84, .115, enamel(n, c, e, .05), .42, bez=BL)
    shoot('card-'+k, 1000, 1400)
for _k in STONE: globals()['card_'+_k] = (lambda k: lambda: card(k))(_k)
def tablet(name, X, H, m, rim, lip, gem=None):
    shape([notch(X, 0, H, .2), notch(X, 0, H, .2, .13)], .2, rim, .045, .08); rail(notch(X, 0, H, .2, .065), .032, lip, .19); shape([notch(X, 0, H, .2, .1)], .1, m, .03, .02); rail(notch(X, 0, H, .2, .24), .012, rim, .075)
    if gem:
        for d in (-1, 1): cab(d*(X-.42), 0, .15, gem, .14, .8, 1.2, bez=lip)
    shoot(name, round(X*200)+8, round(H*200)+8)
def gilt(H):     # beaten gold: bright along the top, deep at the foot, with fine hammer marks
    m, N, L, p, _ = nodes('gilt'); c = N.new('ShaderNodeTexCoord'); e = N.new('ShaderNodeSeparateXYZ'); L.new(c.outputs['Object'], e.inputs[0]); g = N.new('ShaderNodeMapRange'); g.inputs[1].default_value = -H; g.inputs[2].default_value = H; L.new(e.outputs[1], g.inputs[0]); r = ramp(N, (.03, '#a35e12'), (.3, '#dc962a'), (.6, '#ffc850'), (.95, '#fff0b4')); L.new(g.outputs[0], r.inputs[0])
    n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 3.2; n.inputs['Detail'].default_value = 8; L.new(c.outputs['Object'], n.inputs['Vector']); d = N.new('ShaderNodeMapRange'); d.inputs[1].default_value = .3; d.inputs[2].default_value = .7; d.inputs[3].default_value = .78; d.inputs[4].default_value = 1.12; L.new(n.outputs['Fac'], d.inputs[0]); x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; L.new(r.outputs[0], x.inputs[6]); L.new(d.outputs[0], x.inputs[7])
    a = N.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = .3; a.samples = 8; q = N.new('ShaderNodeMix'); q.data_type = 'RGBA'; q.inputs[6].default_value = rgb('#2a1204'); L.new(a.outputs['AO'], q.inputs[0]); L.new(x.outputs[2], q.inputs[7]); L.new(q.outputs[2], p.inputs['Base Color']); L.new(q.outputs[2], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = .3
    v = N.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 7; L.new(c.outputs['Object'], v.inputs['Vector']); b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .16; b.inputs['Distance'].default_value = .04; L.new(v.outputs['Distance'], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal']); p.inputs['Metallic'].default_value = .55; p.inputs['Roughness'].default_value = .27; return m
def play():
    BR = aged('BR', '#8a5f28', '#4e3212', .3, 1, 2.6); BL = aged('BL', '#ffe3a0', '#d3a14e', .16, 1, 2.6); tablet('play', 4.06, .93, gilt(.93), BR, BL, RU)
def wide(): _slab('wide', 4.06, .7, SA)
def small(): _slab('small', 1.3, .76)
def _slab(n, X, H, gem=None): tablet(n, X, H, marble('sl', '#140d10', '#2c1f22', '#5a4238', 1.6, (1, 1.4), 1, .32), aged('BR', '#b98a42', '#6e4a1e', .3, 1, 2.6), aged('BL', '#efcf8a', '#b98a42', .2, 1, 2.6), gem)
for p in PARTS: setup(); globals()[p]()
