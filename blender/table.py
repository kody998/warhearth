"""Models the table, terrace, sky-islands and props, bakes soft shading into vertex colours and exports GLB.
Usage: python table.py OUT_DIR"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
OUT = sys.argv[1]; reset(); R = random.Random(11); T = math.tau
stone = mat('stone', '#e9dcc6', .75); dark = mat('slate', '#23454f', .85); brass = mat('brass', '#c9954a', .3, 1); felt = mat('felt', '#1d4a55', .95); coal = mat('coal', '#ff6a2a', .7, emit=2)
rockm = mat('rock', '#a9705c', .95); turf = mat('turf', '#6f9a5c', .95); coral = mat('coral', '#d9553b', .85); glow = mat('glow', '#ffd28a', .5, emit=4); wood = mat('wood', '#6e4636', .8)
def ring(name, prof, seg, m, close=True, sm=35): o = lathe(name, prof, seg, m, False, close); return smooth(o, sm)
# --- table: play surface sits at z = 0
ring('felt', [(2.75, 0), (6, 0), (10, 0), (14, 0), (17.7, 0)], 144, felt, False)
ring('inlay', [(17.62, .02), (17.7, .07), (17.92, .07), (18, .02)], 144, brass, False)
ring('rim', [(18, 0), (18, .28), (18.18, .46), (18.5, .5), (19.5, .5), (19.9, .4), (20.1, .1), (20.1, -.5), (19.8, -.8), (19.2, -.95), (18.6, -1.5), (17, -1.9), (17, -1)], 144, stone)
ring('rimline', [(18.86, .49), (18.9, .54), (19.1, .54), (19.14, .49)], 144, brass, False)
for i in range(12):
    a = i*T/12+T/24; o = lathe('stud', [(0, .74), (.26, .68), (.4, .54), (.46, .44)], 20, brass); o.location = (19*math.cos(a), 19*math.sin(a), 0); smooth(o, 60)
    for d in (-1, 1): o = bevel(prim('cube', dark, size=1, location=(19*math.cos(a+d*.075), 19*math.sin(a+d*.075), .5), scale=(.62, .34, .07), rotation=(0, 0, a)), .05)
ring('pedestal', [(16, -1.8), (9, -3.4), (5.4, -6), (5, -8.4), (6.8, -9.2), (6.8, -10)], 48, stone, False)
for i in range(6): a = i*T/6; o = bevel(prim('cube', brass, size=1, location=(10.6*math.cos(a), 10.6*math.sin(a), -4.4), scale=(8.4, .5, .5), rotation=(0, -.55, a)), .1)
# --- hearth
ring('hearthstone', [(2.78, 0), (2.7, .3), (2.52, .4), (2.2, .4), (2.08, .26), (2.02, -.1), (2.02, -.3), (2.78, -.3)], 72, stone)
ring('bowl', [(1.98, .34), (2.1, .42), (2.04, .47), (1.86, .42), (1.6, .05), (.9, -.2), (0, -.26)], 72, brass, False, 60)
for i in range(6): a = i*T/6; o = bevel(prim('cube', brass, size=1, location=(2.46*math.cos(a), 2.46*math.sin(a), .42), scale=(.34, .16, .12), rotation=(0, 0, a)), .03)
for i in range(46): r = 1.42*math.sqrt(R.random()); a = R.uniform(0, T); o = rock(coal if i % 3 else dark, i, R.uniform(.14, .3), 1, .8); o.location = (r*math.cos(a), r*math.sin(a), -.08+R.uniform(0, .12)); o.rotation_euler = (R.uniform(0, 6),)*3
# --- terrace: rings of paving with gaps, then a ragged rock underside
def slab(r0, r1, a0, a1, z, h, m, n=4):
    v = []; f = []
    for zz in (z, z-h):
        for k in range(n+1): a = a0+(a1-a0)*k/n; v += [(r0*math.cos(a), r0*math.sin(a), zz), (r1*math.cos(a), r1*math.sin(a), zz)]
    b = 2*(n+1)
    for k in range(n): i = 2*k; f += [(i, i+1, i+3, i+2), (b+i, b+i+2, b+i+3, b+i+1), (i+1, b+i+1, b+i+3, i+3), (i, i+2, b+i+2, b+i)]
    f += [(0, b, b+1, 1), (2*n, 2*n+1, b+2*n+1, b+2*n)]; return mesh('slab', v, f, m)
for k, (r0, r1, n) in enumerate([(5, 11, 12), (11, 17, 18), (17, 23, 24), (23, 29.5, 30), (29.5, 36, 36)]):
    for i in range(n):
        if k == 4 and R.random() < .22: continue
        a = i*T/n+k*.1; g = .05/r1*6; slab(r0+.1, r1-.1-(R.uniform(0, 1.8) if k == 4 else 0), a+g*.3, a+T/n-g*.3, -9.6+R.uniform(-.06, .06), .7, dark if (k == 2 and i % 2 == 0) else stone)
base = lathe('under', [(0, -10.1), (34, -10.1), (35, -11.5), (31, -16), (24, -23), (15, -33), (7, -42), (0, -47)], 60, rockm, False)
rs = np.random.RandomState(4)
for v in base.data.vertices:
    a = math.atan2(v.co.y, v.co.x); r = math.hypot(v.co.x, v.co.y)
    if r > 1 and v.co.z < -10.2: k = 1+.16*math.sin(a*5+v.co.z*.2)+.1*math.sin(a*11+v.co.z)+rs.uniform(-.05, .05); v.co.x *= k; v.co.y *= k
# --- pillars, arches, banners, lanterns, trees: they sit between the seats
for i in range(12):
    if i == 9 and os.environ.get('HERO'): continue  # keep the lobby picture's foreground clear
    a = i*T/12+T/24; x, y = 29.5*math.cos(a), 29.5*math.sin(a); broken = i in (3, 8); ht = R.uniform(9, 13) if broken else 21
    p = ring('pillar', [(2, -9.6), (2, -8.4), (1.55, -8), (1.35, -7.6), (1.25, 0), (1.15, ht-9.6), *([] if broken else [(1.5, ht-9), (1.8, ht-8.6), (1.8, ht-7.8)]), (0, ht-(9.3 if broken else 7.8))], 24, stone, False); p.location = (x, y, 0)
    b = ring('band', [(1.42, -6.9), (1.52, -6.8), (1.52, -6.4), (1.42, -6.3)], 24, brass, False); b.location = (x, y, 0)
    if not broken and (i+1) % 12 not in (3, 8) and i % 2 == 0:
        a2 = (i+1)*T/12+T/24; x2, y2 = 29.5*math.cos(a2), 29.5*math.sin(a2); c = Vector(((x+x2)/2, (y+y2)/2, 13.2)); d = Vector((x2-x, y2-y, 0)); L = d.length/2; d.normalize()
        for k in range(13): t = math.pi*(k+.5)/13; o = bevel(prim('cube', stone, size=1, location=c+d*(L*math.cos(t))+Vector((0, 0, L*.62*math.sin(t))), scale=(1.55, 1.7, 1.5)), .1); o.rotation_euler = (0, 0, math.atan2(d.y, d.x)); o.rotation_euler.rotate_axis('Y', -math.atan2(.62*math.cos(t), -math.sin(t))+math.pi)
        o = lathe('lan', [(0, 1), (.5, .6), (.5, .5), (.42, .5), (.42, -.5), (.5, -.55), (0, -.8)], 8, brass, False); o.location = c+Vector((0, 0, L*.62-3)); g = smooth(prim('uv_sphere', glow, radius=.38, segments=12, ring_count=8, location=c+Vector((0, 0, L*.62-3))), 180); prim('cylinder', brass, radius=.05, depth=2.4, vertices=6, location=c+Vector((0, 0, L*.62-1.3)))
    if not broken and i % 2 == 1:
        n = 10; v = []; q = Vector((-math.sin(a), math.cos(a), 0)); o0 = Vector((x, y, 0))-Vector((math.cos(a), math.sin(a), 0))*1.9
        for k in range(n+1):
            z = 10.6-k*1.15; w = 1.25; s = .22*math.sin(k*.9); 
            for e in (-1, 0, 1): v.append(tuple(o0+q*(e*w)-Vector((math.cos(a), math.sin(a), 0))*s+Vector((0, 0, z+(-1.1 if k == n and e == 0 else 0)))))
        mesh('banner', v, [f for k in range(n) for f in ((3*k, 3*k+1, 3*k+4, 3*k+3), (3*k+1, 3*k+2, 3*k+5, 3*k+4))], coral, True); prim('cylinder', brass, radius=.09, depth=3.2, vertices=8, location=o0+Vector((0, 0, 10.7)), rotation=(math.pi/2, 0, a))
def tree(x, y, z, s):
    o = lathe('tk', [(.5, -1), (.32, 1), (.26, 4)], 8, wood); o.location = (x, y, z); o.scale = (s,)*3
    for _ in range(4): l = rock(coral if R.random() < .6 else turf, R.randint(0, 99), R.uniform(1.5, 2.3), 2, .8); l.location = (x+R.uniform(-1.3, 1.3)*s, y+R.uniform(-1.3, 1.3)*s, z+R.uniform(4, 6)*s); l.scale = (s,)*3
for i in (3, 8): a = i*T/12+T/24+.1; tree(33*math.cos(a), 33*math.sin(a), -9.6, 1.5)
# --- floating islands in the distance
for i in range(11):
    a = i*T/11+R.uniform(-.2, .2); d = R.uniform(75, 170); r = R.uniform(8, 20); x, y, z = d*math.cos(a), d*math.sin(a), R.uniform(-22, 16)
    o = lathe('isle', [(0, .8), (r*.5, .7), (r*.92, .1), (r, -.8)], 26, turf, True); o.location = (x, y, z); o = lathe('isle2', [(r, -.8), (r*.86, -r*.35), (r*.5, -r*.9), (r*.2, -r*1.5), (0, -r*1.9)], 26, rockm, False); o.location = (x, y, z)
    for v in o.data.vertices: q = math.atan2(v.co.y, v.co.x); k = 1+(.18*math.sin(q*4+i)+.12*math.sin(q*9+v.co.z))*(v.co.z < -1); v.co.x *= k; v.co.y *= k
    if i % 2 == 0:
        h = r*R.uniform(.9, 1.5); w = r*.2; o = ring('tower', [(w, 0), (w*.8, h), (w*1.1, h*1.02), (w*1.1, h*1.12), (0, h*1.12)], 16, stone, False); o.location = (x, y, z); o = lathe('roof', [(w*1.35, h*1.1), (0, h*1.75)], 16, coral, False); o.location = (x, y, z)
    for _ in range(3): q = R.uniform(0, T); tree(x+r*.6*math.cos(q), y+r*.6*math.sin(q), z+.5, r*.09)
def export(path, objs):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_texcoords=False, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_yup=True)
def join_by_material(objs):
    for o in objs:
        if o.modifiers: bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.convert(target='MESH')
    out = []; groups = {}
    for o in objs: groups.setdefault(o.data.materials[0].name, []).append(o)
    for k, g in groups.items():
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in g]; bpy.context.view_layer.objects.active = g[0]
        if len(g) > 1: bpy.ops.object.join()
        o = bpy.context.object; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); o.name = k; out.append(o)
    return out
if os.environ.get('HERO'):
    # Lobby art: the same scene at dusk with a hand of cards in the air.
    fg = ('#f2a78a', 60, 330)
    for m in (stone, rockm, turf, coral, dark, wood):
        nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); cd = nt.nodes.new('ShaderNodeCameraData'); mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = fg[1]; mr.inputs[2].default_value = fg[2]; mr.inputs[4].default_value = .9; e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = rgb(fg[0]); ms = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(cd.outputs['View Distance'], mr.inputs[0]); nt.links.new(mr.outputs[0], ms.inputs[0]); nt.links.new(b.outputs[0], ms.inputs[1]); nt.links.new(e.outputs[0], ms.inputs[2]); nt.links.new(ms.outputs[0], out.inputs[0])
    sky('#17505f', '#e58d74', '#ffd9a8', strength=.85); sun((64, 0, 205), '#ffc08a', 4.2, .05); point((0, 0, 3.4), '#ff8a3c', 2600, .8)
    cl = mat('cloud', '#ffd9c4', 1, emit=.28)
    for i in range(300): a = R.uniform(0, T); d = R.uniform(60, 330); o = prim('ico_sphere', cl, subdivisions=3, radius=R.uniform(8, 26), location=(d*math.cos(a), d*math.sin(a), -52+R.uniform(-6, 5))); o.scale.z = .42; smooth(o, 180)
    from pathlib import Path
    mats = [Path(OUT)/'mats'/f'{n}.jpg' for n in ('embergate', 'tidefall', 'gloamwood', 'starwell', 'sunmeadow', 'frosthollow')]
    def picture(m, img):
        nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(str(img)); nt.links.new(t.outputs[0], b.inputs['Base Color']); return m
    for i, p in enumerate(mats):
        a = i*T/6-T/4; o = prim('plane', picture(mat('m', '#ffffff', .9), p), size=1, location=(12.2*math.cos(a), 12.2*math.sin(a), .04)); o.scale = (10.2, 6.2, 1); o.rotation_euler = (0, 0, a+T/4)
        for k in range(R.randint(4, 7)):
            c = bevel(prim('cube', (coral, dark, stone)[i % 3], size=1, location=(0, 0, 0)), .02); u = R.uniform(-3.8, 3.8); w = R.uniform(-2, 2); c.scale = (1, 1.4, .04); c.rotation_euler = (0, 0, a+T/4+R.choice((0, 0, 1.57))); c.location = ((12.2+w)*math.cos(a)-u*math.sin(a), (12.2+w)*math.sin(a)+u*math.cos(a), .1)
    for i in range(6):
        t = i/5-.5; c = bevel(prim('cube', brass, size=1), .03); c.scale = (2.5, .05, 3.5); c.location = (t*11, -2+abs(t)*4, 8.5-abs(t)*5.2+math.sin(i*2)*.5); c.rotation_euler = (.12, t*.62, -t*.5)
        f = prim('plane', picture(mat('f', '#ffffff', .6, emit=0), mats[i]), size=1); f.parent = c; f.location = (0, -.53, .1); f.scale = (.9, .62, 1); f.rotation_euler = (math.pi/2, 0, 0); point(Vector(c.location)+Vector((0, -2.5, 0)), '#ffc890', 120, .5)
    for i in range(160): a = R.uniform(0, T); r = R.uniform(0, 5); o = prim('ico_sphere', glow, subdivisions=1, radius=R.uniform(.03, .09), location=(r*math.cos(a), r*math.sin(a), R.uniform(1, 17)))
    camera((0, -43, 15.5), (0, 6, 5), 27); render(os.path.join(OUT, 'hero.jpg'), 1800, 1125, 40, 86); camera((0, -30, 27), (0, 0, 3.5), 24); render(os.path.join(OUT, 'icon.png'), 512, 512, 40); sys.exit()
objs = join_by_material([o for o in bpy.context.scene.objects if o.type == 'MESH'])
# Bake occlusion into vertex colours so phones get soft shading for free.
s = bpy.context.scene; s.cycles.samples = 24; sky('#ffffff', '#ffffff', '#ffffff'); s.world.light_settings.distance = 9; s.render.bake.target = 'VERTEX_COLORS'
for o in objs:
    if o.data.color_attributes: continue
    ca = o.data.color_attributes.new('AO', 'BYTE_COLOR', 'CORNER'); o.data.color_attributes.active_color = ca
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='AO')
export(os.path.join(OUT, 'table.glb'), objs); print('TABLE', sum(len(o.data.polygons) for o in objs), flush=True)
# --- props, each one its own named node
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
def prop(name, build):
    before = set(bpy.context.scene.objects); build(); new = [o for o in bpy.context.scene.objects if o not in before]
    for o in new: bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.convert(target='MESH'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in new]; bpy.context.view_layer.objects.active = new[0]; bpy.ops.object.join() if len(new) > 1 else None; bpy.context.object.name = name; return bpy.context.object
gem = mat('gem', '#ffffff', .12); steel = mat('steel', '#dfe8ea', .25, .9)
def crown():
    lathe('c', [(.92, 0), (1, .06), (1, .3), (.92, .36), (.88, .3), (.88, .06)], 40, brass, True, True)
    for i in range(6):
        a = i*T/6; o = mesh('p', [(-.34, 0, .3), (.34, 0, .3), (0, .1, 1.05), (-.34, .08, .3), (.34, .08, .3)], [(0, 1, 2), (4, 3, 2), (0, 2, 3), (1, 4, 2)], brass); o.location = (.93*math.cos(a), .93*math.sin(a), 0); o.rotation_euler = (0, 0, a+T/4); prim('ico_sphere', coral, subdivisions=2, radius=.13, location=(1.0*math.cos(a), 1.0*math.sin(a), 1.08)); prim('ico_sphere', coral, subdivisions=2, radius=.09, location=(1.02*math.cos(a+T/12), 1.02*math.sin(a+T/12), .18))
def tomb(): bevel(prim('cube', stone, size=1, location=(0, 0, .15), scale=(2.4, 1.3, .3)), .06); bevel(prim('cube', stone, size=1, location=(0, 0, 1.2), scale=(1.7, .5, 1.9)), .08); prim('cylinder', stone, radius=.85, depth=.5, vertices=32, location=(0, 0, 2.15), rotation=(T/4, 0, 0)); prim('cube', dark, size=1, location=(0, -.26, 1.75), scale=(.16, .06, 1)); prim('cube', dark, size=1, location=(0, -.26, 1.95), scale=(.66, .06, .16))
def gemf(): prim('cylinder', gem, radius=.5, depth=.22, vertices=8, location=(0, 0, .11)); prim('cone', gem, radius1=.5, radius2=.26, depth=.2, vertices=8, location=(0, 0, .32))
def sword(): 
    mesh('b', [(-.13, 0, 0), (0, -.05, 0), (.13, 0, 0), (0, .05, 0), (-.11, 0, 2.2), (0, -.04, 2.2), (.11, 0, 2.2), (0, .04, 2.2), (0, 0, 2.65)], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 8), (5, 6, 8), (6, 7, 8), (7, 4, 8)], steel); bevel(prim('cube', brass, size=1, location=(0, 0, -.04), scale=(.95, .18, .16)), .04); prim('cylinder', wood, radius=.07, depth=.6, vertices=10, location=(0, 0, -.4)); prim('ico_sphere', coral, subdivisions=2, radius=.13, location=(0, 0, -.76))
def tray(): 
    for x in (-1, 1): bevel(prim('cube', wood, size=1, location=(x*.62, 0, .12), scale=(.1, 1.74, .34)), .03)
    for y in (-1, 1): bevel(prim('cube', wood, size=1, location=(0, y*.82, .12), scale=(1.34, .1, .34)), .03)
def coin(): lathe('c', [(0, .05), (.72, .05), (.78, .1), (.95, .1), (1, .05), (1, -.05), (.95, -.1), (.78, -.1), (.72, -.05), (0, -.05)], 48, brass)
ps = [prop(n, f) for n, f in dict(crown=crown, tomb=tomb, gem=gemf, sword=sword, tray=tray, coin=coin).items()]
export(os.path.join(OUT, 'props.glb'), ps); print('PROPS', flush=True)
