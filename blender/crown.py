"""The winner's crown, as a light model for the browser. Usage: python crown.py OUT.glb [look.png]"""
import bpy, math, sys, random
from mathutils import Vector
OUT = sys.argv[1]; T = math.tau; bpy.ops.wm.read_factory_settings(use_empty=True); R = 1.0
def mat(n, c, metal, rough, em=None):
    m = bpy.data.materials.new(n); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; h = lambda s: [(int(s[i:i+2], 16)/255)**2.2 for i in (1, 3, 5)]+[1]
    p.inputs['Base Color'].default_value = h(c); p.inputs['Metallic'].default_value = metal; p.inputs['Roughness'].default_value = rough
    if em: p.inputs['Emission Color'].default_value = h(em); p.inputs['Emission Strength'].default_value = .5
    return m
AU, AG = mat('crownGold', '#f2b24a', 1, .27), mat('crownPale', '#ffdf9c', 1, .18); GEMS = [mat('crownRuby', '#c00a26', 0, .06, '#a00018'), mat('crownAmethyst', '#6a24e0', 0, .06, '#4a10b8'), mat('crownEmerald', '#0c9a52', 0, .06, '#046a34')]; PE, VE = mat('crownPearl', '#fff2dc', .15, .16), mat('crownVelvet', '#3a1066', 0, .85)
rad = lambda y: R+.055*math.sin(max(0, y)*2.2)+.17*max(0, y)**1.7      # the wall leans outwards as it rises
def wrap(x, y, z=0): r = rad(y)+z; a = x/R; return Vector((r*math.sin(a), -r*math.cos(a), y))
def add(v, f, m, smooth=True, angle=42):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(p) for p in v], [], f); me.update(); o = bpy.data.objects.new('m', me); me.materials.append(m); bpy.context.collection.objects.link(o)
    if smooth:
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(angle))
    return o
def rim(y, r, m, n=60, k=8, dz=0):
    v, f = [], []
    for i in range(n):
        for j in range(k): b = j*T/k; v.append(wrap(i*T/n*R, y+r*math.sin(b), dz+r*math.cos(b)))
    for i in range(n):
        for j in range(k): f.append((i*k+j, ((i+1) % n)*k+j, ((i+1) % n)*k+(j+1) % k, i*k+(j+1) % k))
    add(v, f, m)
def band(y0, y1, t, m, n=72, rows=4):
    v, f = [], []; prof = [(y0+(y1-y0)*j/rows, t+.018*math.sin(j/rows*math.pi)) for j in range(rows+1)]+[(y1-(y1-y0)*j/rows, -t) for j in range(rows+1)]; k = len(prof)
    for i in range(n):
        for y, z in prof: v.append(wrap(i*T/n*R, y, z))
    for i in range(n):
        for j in range(k): f.append((i*k+j, ((i+1) % n)*k+j, ((i+1) % n)*k+(j+1) % k, i*k+(j+1) % k))
    add(v, f, m)
def blade(x0, y0, pts, m, swell=.075, n=6):
    """A leaf of metal: half its outline as (width, height), domed in the middle, thin at the edge, wrapped round the wall."""
    v, f = [], []; k = 2*n+1
    for w, y in pts:
        for j in range(-n, n+1): t = j/n; v.append(wrap(x0+w*t, y0+y, .03+swell*(1-t*t)*min(1, w*7)))
    for w, y in pts:
        for j in range(-n, n+1): t = j/n; v.append(wrap(x0+w*t, y0+y, .0-.02*(1-abs(t))))
    N = len(pts)*k
    for i in range(len(pts)-1):
        for j in range(k-1): a = i*k+j; f += [(a, a+1, a+k+1, a+k), (N+a, N+a+k, N+a+k+1, N+a+1)]
        a = i*k; f += [(a, a+k, N+a+k, N+a), (a+k-1, N+a+k-1, N+a+2*k-1, a+2*k-1)]
    add(v, f, m, angle=60)
def ball(x, y, z, r, m, sy=1, seg=12, flat=1):
    v, f = [], []; c = wrap(x, y, z); a = x/R; out = Vector((math.sin(a), -math.cos(a), 0)); side = Vector((math.cos(a), math.sin(a), 0)); up = Vector((0, 0, 1)); H = seg//2
    for i in range(H+1):
        th = math.pi*i/H
        for j in range(seg): ph = j*T/seg; v.append(c+side*(r*math.sin(th)*math.cos(ph))+up*(r*sy*math.cos(th))+out*(r*flat*math.sin(th)*math.sin(ph)))
    for i in range(H):
        for j in range(seg): f.append((i*seg+j, (i+1)*seg+j, (i+1)*seg+(j+1) % seg, i*seg+(j+1) % seg))
    add(v, f, m, angle=180)
def ringlet(x, y, z, r, t, m, sy=1, n=20, k=6):
    v, f = [], []
    for i in range(n):
        a = i*T/n
        for j in range(k): b = j*T/k; q = r+t*math.cos(b); v.append(wrap(x+q*math.cos(a), y+q*math.sin(a)*sy, z+t*math.sin(b)))
    for i in range(n):
        for j in range(k): f.append((i*k+j, ((i+1) % n)*k+j, ((i+1) % n)*k+(j+1) % k, i*k+(j+1) % k))
    add(v, f, m)
def curl(x, y, d, m, r=.13):
    n, k = 18, 6; v, f = [], []; P = []
    for i in range(n+1): t = i/n; a = -math.pi/2+t*T*.86; q = r*(1-t*.55); P.append((x+d*(r*.35+q*math.cos(a)), y+q*math.sin(a)+r, .035+.03*t, .042*(1-t*.45)))
    for i, (px, py, pz, pr) in enumerate(P):
        a, b = P[max(0, i-1)], P[min(n, i+1)]; tx, ty = b[0]-a[0], b[1]-a[1]; l = math.hypot(tx, ty) or 1; nx, ny = -ty/l, tx/l
        for j in range(k): g = j*T/k; v.append(wrap(px+nx*pr*math.cos(g), py+ny*pr*math.cos(g), pz+pr*math.sin(g)))
    for i in range(n):
        for j in range(k): f.append((i*k+j, (i+1)*k+j, (i+1)*k+(j+1) % k, i*k+(j+1) % k))
    add(v, f, m); ball(P[-1][0], P[-1][1], P[-1][2], .055, m, seg=10)
band(0, .4, .045, AU); rim(0, .062, AG); rim(.4, .05, AG)
fleur = [(.13, 0), (.10, .10), (.085, .18), (.13, .27), (.2, .38), (.225, .5), (.205, .63), (.15, .77), (.085, .9), (.03, 1.0), (.004, 1.05)]; spear = [(.1, 0), (.06, .1), (.05, .18), (.085, .27), (.1, .36), (.075, .46), (.03, .54), (.004, .57)]
S = T*R/5
for i in range(5):
    x = i*S; blade(x, .4, fleur, AU); ball(x, 1.5, .03, .085, AG); curl(x+.13, .42, 1, AG); curl(x-.13, .42, -1, AG); ringlet(x, .88, .1, .1, .024, AG, 1.35); ball(x, .88, .1, .098, GEMS[0], 1.35, 14, .6)
    q = x+S/2; blade(q, .4, spear, AU, .05); ball(q, 1.04, .03, .08, PE); ringlet(x, .2, .06, .115, .026, AG); ball(x, .2, .06, .112, GEMS[1], 1, 14, .62); ringlet(q, .2, .06, .095, .024, AG); ball(q, .2, .06, .092, GEMS[2], 1, 14, .62)
    for k in (-1, 1): ball(q+k*S*.25, .2, .05, .04, PE, seg=8); ball(q+k*S*.14, .47, .03, .034, AG, seg=8)
v, f = [], []; n, H = 40, 7          # the velvet cap inside
for i in range(H+1):
    t = i/H*math.pi/2
    for j in range(n): a = j*T/n; r = .93*math.cos(t)*(1+.035*math.cos(a*10)*math.sin(t*2)); v.append((r*math.cos(a), r*math.sin(a), .3+.62*math.sin(t)))
for i in range(H):
    for j in range(n): f.append((i*n+j, i*n+(j+1) % n, (i+1)*n+(j+1) % n, (i+1)*n+j))
add(v, f, VE, angle=180)
bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active = bpy.context.scene.objects[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = o.data.name = 'crown'; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); print('faces', len(o.data.polygons), [round(d, 2) for d in o.dimensions])
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True)
if len(sys.argv) > 2:
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.render.resolution_x = s.render.resolution_y = 520; s.render.filepath = sys.argv[2]; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.16, .1, .12, 1)
    for loc, e, z in (((-3, -4, 4), 260, 2), ((4, -2, 2), 120, 1.4), ((0, 4, 5), 200, 2)): l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = z; q = bpy.data.objects.new('l', l); q.location = loc; q.rotation_euler = (Vector((0, 0, .6))-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(q)
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); c.location = (0, -5.2, 2.1); c.rotation_euler = (Vector((0, 0, .72))-c.location).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = 58; bpy.context.collection.objects.link(c); s.camera = c; bpy.ops.render.render(write_still=True)
