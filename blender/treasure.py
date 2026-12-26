"""Things that sit on the table between the players: candles, a hoard of coins, a crystal orb with books and a skull.
Each is one mesh with its light baked into one picture. Usage: python treasure.py OUT_DIR [size] [samples]"""
import sys, os
sys.argv = [sys.argv[0], sys.argv[1], 'none']+sys.argv[2:]; SIZE = int(sys.argv[3]) if len(sys.argv) > 3 else 1024; SPP = int(sys.argv[4]) if len(sys.argv) > 4 else 64; sys.argv = sys.argv[:3]
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vault.py')).read())
gold2 = metal('gold2', '#f7c765', '#b57a2a', .3); oak = wood('oak', '#1a0c07', '#4a2815', '#7d5029'); bone = stoneb('bone', '#8f7c60', '#e2d3b4', 2.2); waxm = plain('waxm', '#ecd9b6', .5, 0, .05, '#ff9a48'); wick = plain('wick', '#1a1210', .9); leath = [stoneb('le'+str(i), a, b, 5) for i, (a, b) in enumerate([('#3a0f18', '#6a2230'), ('#12203a', '#28446c'), ('#2a1440', '#4c2a70')])]; page = plain('page', '#d9c7a0', .9); dish = metal('dish', '#c9984f', '#7a5022', .36)
for m_ in (gold2, dish): next(n for n in m_.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Metallic'].default_value = .45
dish = dish; orbm = plain('orbm', '#160a2c', .06, 0, .22, '#5a34b0')
def base(): 
    g = prim('plane', plain('ground', '#2a170d', .5), size=40); g.name = 'ground'; return g
def mcandle(x, y, z, h, r, lean=0):
    q = random.Random(int(x*91+y*37+h*13)); n = 16; prof = [(.02, h-.1), (.55*r, h-.09), (.82*r, h+.03), (r, h-.02), (1.02*r, h*.7), (1.0*r, h*.2), (1.08*r, 0), (0, 0)]; o = lathe('w', prof, n, waxm, False)
    for v in o.data.vertices: # soft shoulders and runs of wax
        a = math.atan2(v.co.y, v.co.x); k = 1+.06*math.sin(a*3+x)+.05*math.sin(a*5+y*3); v.co.x *= k; v.co.y *= k
        if v.co.z > h*.9: v.co.z += .07*math.sin(a*2+y)
    o.location = (x, y, z); smooth(o, 70)
    for i in range(3): a = q.uniform(0, T); d = smooth(prim('uv_sphere', waxm, radius=1, segments=8, ring_count=6), 180); L = q.uniform(.2, .55)*h; d.scale = (.075, .075, L/2); d.location = (x+r*1.0*math.cos(a), y+r*1.0*math.sin(a), z+h-L/2-.03)
    w = prim('cylinder', wick, radius=.025, depth=.2, vertices=6, location=(x, y, z+h)); point((x, y, z+h+.55), '#ffc07a', 9, .2); FL.append((x, y, z+h+.08, r))
def mcoin(x, y, z, rot, r=.42): o = smooth(lathe('co', [(0, .05), (.68, .05), (.74, .1), (.93, .1), (1, .05), (1, -.05), (.93, -.1), (0, -.1)], 16, gold2, False), 40); o.scale = (r,)*3; o.location = (x, y, z); o.rotation_euler = rot; return o
def stack(x, y, n, r=.42, z=0):
    for i in range(n): mcoin(x+R.uniform(-.03, .03), y+R.uniform(-.03, .03), z+.045+i*.085, (0, 0, R.uniform(0, 6)), r)
def pile(n, w, h, cx=0, cy=0):
    for i in range(n): d = w*math.sqrt(R.random()); a = R.uniform(0, T); z = h*max(0, 1-(d/w)**1.5)*R.uniform(.75, 1); t = .55*(d/w); mcoin(cx+d*math.cos(a), cy+d*math.sin(a), .05+z, (R.uniform(-.25, .25)-t*math.sin(a), R.uniform(-.25, .25)+t*math.cos(a), R.uniform(0, 6)), R.uniform(.34, .44))
    smooth(prim('uv_sphere', gold2, radius=1, segments=20, ring_count=10, location=(cx, cy, -.12), scale=(w*.8, w*.8, h*.95)), 180)
def jewel(x, y, z, r, c, e): m = plain('jw'+c, c, .05, 0, .22, e); o = prim('cylinder', m, radius=r, depth=r*.5, vertices=8, location=(x, y, z)); prim('cone', m, radius1=r, radius2=r*.55, depth=r*.42, vertices=8, location=(x, y, z+r*.45)); return o
def book(x, y, z, a, w, d, h, m):
    def b(mm, l, s): o = bevel(prim('cube', mm, size=1), .025); o.scale = s; c, q = math.cos(a), math.sin(a); o.location = (x+l[0]*c-l[1]*q, y+l[0]*q+l[1]*c, z+l[2]); o.rotation_euler.z = a
    b(m, (0, 0, .05), (w, d, .09)); b(m, (0, 0, h-.05), (w, d, .09)); b(m, (-w/2, 0, h/2), (.1, d, h)); b(page, (.03, 0, h/2), (w-.14, d-.14, h-.14))
    for q in (-1, 1): b(gold2, (w/2-.13, q*(d/2-.13), h-.03), (.28, .28, .075))
FL = []
def one():  # candles on a brass dish
    ring('d', [(0, .1), (1.9, .1), (2.1, .3), (2.22, .28), (2.05, .02), (0, .0)], 48, dish, False)
    for x, y, h, r in ((-.55, .5, 2.5, .42), (.55, .62, 1.75, .46), (.15, -.55, 1.15, .5), (-1.05, -.45, .8, .36), (1.15, -.35, .62, .34)): mcandle(x, y, .1, h, r)
    mcoin(1.55, .75, .14, (.1, 0, 0)); mcoin(-1.5, .35, .14, (0, .1, 1))
def two():  # a hoard
    pile(92, 1.95, 1.05); stack(1.75, .75, 9); stack(1.15, 1.45, 6); stack(-1.75, .9, 5)
    g = ring('gob', [(0, 0), (.52, .02), (.48, .1), (.13, .22), (.1, .62), (.2, .74), (.52, 1.02), (.6, 1.5), (.55, 1.5), (.46, 1.1), (0, .85)], 28, gold2, False, 50); g.location = (-.35, .35, .85); g.rotation_euler = (.35, -.5, 0)
    jewel(.75, -.9, .72, .3, '#8f1024', '#ff2b45'); jewel(-1.05, -.95, .52, .26, '#0f3f9c', '#3f86ff'); jewel(.1, -1.55, .36, .22, '#0b6b3a', '#2ee07a'); jewel(1.35, -.2, .5, .2, '#5a1fb0', '#a066ff')
def three():  # an orb on a stand of claws, spellbooks, a skull and one candle
    book(-.75, .5, 0, .35, 2.1, 1.5, .5, leath[0]); book(-.7, .45, .5, -.15, 1.85, 1.4, .42, leath[1]); book(-.75, .5, .92, .5, 1.6, 1.25, .36, leath[2]); mcandle(-.75, .5, 1.28, .85, .34)
    ring('st', [(0, 0), (.95, .02), (.98, .16), (.7, .28), (.5, .42), (.56, .56), (.72, .62), (.6, .5), (0, .45)], 32, dish, False).location = (.95, -.45, 0); smooth(prim('uv_sphere', orbm, radius=.86, segments=36, ring_count=20, location=(.95, -.45, 1.25)), 180)
    for i in range(4): a = i*T/4+.6; c = [(.95+(.62+.36*math.sin(t*2.2))*math.cos(a), -.45+(.62+.36*math.sin(t*2.2))*math.sin(a), .5+t*.95) for t in [k/8 for k in range(9)]]; cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .075; cu.bevel_resolution = 2; q = cu.splines.new('POLY'); q.points.add(8); [setattr(q.points[k], 'co', (*p, 1)) for k, p in enumerate(c)]; o = bpy.data.objects.new('cl', cu); cu.materials.append(dish); bpy.context.collection.objects.link(o)
    x, y = -1.15, -1.05; sk = smooth(prim('uv_sphere', bone, radius=.52, segments=24, ring_count=16, location=(x, y, .62)), 180); sk.scale = (.92, 1.08, .95); jw = bevel(prim('cube', bone, size=1, location=(x+.03, y-.4, .24)), .1); jw.scale = (.52, .42, .34)
    for q in (-1, 1): e = smooth(prim('uv_sphere', wick, radius=.15, segments=12, ring_count=8, location=(x+q*.2, y-.47, .56)), 180); ck = smooth(prim('uv_sphere', bone, radius=.13, segments=12, ring_count=8, location=(x+q*.34, y-.4, .42)), 180)
    prim('cone', wick, radius1=.08, depth=.16, vertices=3, location=(x, y-.56, .42)); 
    for q in range(-2, 3): t = bevel(prim('cube', page, size=1, location=(x+q*.095+.02, y-.6, .22)), .02, 1); t.scale = (.08, .05, .13)
    mcoin(.2, -1.6, .05, (0, 0, 0)); mcoin(.55, -1.75, .08, (.2, 0, 1)); stack(-2.0, .1, 4)
import json
flames = {}; keep = []
for name, fn, off in (('candles', one, 0), ('hoard', two, 0), ('orb', three, 0)):
    bpy.ops.object.select_all(action='SELECT'); [o.select_set(False) for o in keep]; bpy.ops.object.delete(); [setattr(o, 'hide_render', True) for o in keep]; FL.clear(); _c.clear(); R.seed(5); g = base(); fn()
    point((3, 4, 11), '#ffcf9c', 1900, 1.8); point((-6, -5, 9), '#ffd9b0', 900, 2.5); l = bpy.data.lights.new('w', 'AREA'); l.energy = 700; l.color = rgb('#8f78ff')[:3]; l.size = 7; o = bpy.data.objects.new('w', l); o.location = (-11, 6, 6); o.rotation_euler = (-Vector(o.location)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; b = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); b.inputs[0].default_value = rgb('#6a5670'); b.inputs[1].default_value = .55
    obs = [o for o in bpy.context.scene.objects if o.type in ('MESH', 'CURVE') and o != g and o not in keep]; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join(); o = bpy.context.object; o.name = name
    # nobody can see the inside of a heap, so those faces go
    from mathutils.bvhtree import BVHTree
    import bmesh; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    me = o.data; bv = BVHTree.FromPolygons([v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons]); dirs = [Vector((math.cos(i*2.4)*math.sqrt(1-z*z), math.sin(i*2.4)*math.sqrt(1-z*z), z)) for i in range(60) for z in [.04+.96*i/60]]
    def seen(p):
        n = p.normal
        for c in [p.center]+[p.center.lerp(me.vertices[v].co, k) for v in p.vertices for k in (.5, .9)]:
            for d in dirs:
                if d.dot(n) > .02 and bv.ray_cast(c+n*.004, d)[0] is None: return True
        return False
    dead = {p.index for p in me.polygons if not seen(p)}; bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.faces[i] for i in dead], context='FACES'); bm.to_mesh(me); bm.free(); print('hidden', len(dead), flush=True)
    [o.data.uv_layers.remove(u) for u in list(o.data.uv_layers)]; o.data.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.0025, area_weight=.4); bpy.ops.object.mode_set(mode='OBJECT')
    img = bpy.data.images.new(name, SIZE, SIZE, float_buffer=True)
    for m in {m for m in o.data.materials}: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n; [setattr(x, 'select', False) for x in m.node_tree.nodes]; n.select = True
    s.cycles.samples = SPP; s.cycles.max_bounces = 5; s.cycles.sample_clamp_indirect = 3; s.cycles.use_denoising = False; s.render.bake.margin = 6; s.render.bake.view_from = 'ABOVE_SURFACE'; bpy.ops.object.bake(type='COMBINED'); img.filepath_raw = os.path.join(OUT, name+'.exr'); img.file_format = 'OPEN_EXR'; img.save(); flames[name] = [[round(v, 3) for v in f] for f in FL]
    m = bpy.data.materials.new(name); o.data.materials.clear(); o.data.materials.append(m); [setattr(p, 'material_index', 0) for p in o.data.polygons]; keep.append(o); print('BAKED', name, len(o.data.polygons), flush=True)
for o in keep: o.hide_render = False
if os.environ.get('LOOK'):
    for i, o in enumerate(keep):
        o.location.x = (i-1)*5.2; m, N, L, p, out = nodes('v'); t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images[o.name]; e = N.new('ShaderNodeEmission'); L.new(t.outputs[0], e.inputs[0]); L.new(e.outputs[0], out.inputs[0]); o.data.materials[0] = m
    for l in [x for x in bpy.data.objects if x.type == 'LIGHT']: bpy.data.objects.remove(l)
    camera((0, -13, 9), (0, 0, .6), 34); s.render.film_transparent = False; cycles(1500, 620, 16, os.path.join(OUT, 'look.exr')); [setattr(o.location, 'x', 0) for o in keep]
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in keep]
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'treasure.glb'), export_format='GLB', use_selection=True, export_apply=True, export_normals=False, export_materials='PLACEHOLDER', export_yup=True); json.dump(flames, open(os.path.join(OUT, 'flames.json'), 'w')); print('DONE', flush=True)
