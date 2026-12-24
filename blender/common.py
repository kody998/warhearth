"""Shared helpers for Warhearth's Blender scenes. Everything is procedural: no downloaded models or textures."""
import bpy, math, random
import numpy as np
from mathutils import Vector

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
    s.view_settings.view_transform = 'Standard'
    return s

def rgb(h, a=1):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x / 12.92) if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c) + (a,)

def mat(name, color, rough=.8, metal=0, emit=0, fog=None, noise=0, color2=None, slope=None):
    """fog=(hex, start, end) fades a surface into the sky with distance; slope=hex colours the steep parts."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links
    b = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); out = next(n for n in N if n.type == 'OUTPUT_MATERIAL')
    b.inputs['Base Color'].default_value = rgb(color); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = rgb(color); b.inputs['Emission Strength'].default_value = emit
    src = None
    if noise or color2:
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = noise or 2; n.inputs['Detail'].default_value = 6
        g = N.new('ShaderNodeTexCoord'); L.new(g.outputs['Object'], n.inputs['Vector'])
        r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .35; r.color_ramp.elements[1].position = .65
        r.color_ramp.elements[0].color = rgb(color); r.color_ramp.elements[1].color = rgb(color2 or color); L.new(n.outputs['Fac'], r.inputs['Fac']); src = r.outputs['Color']
        if emit: L.new(src, b.inputs['Emission Color'])
    if slope:
        ge = N.new('ShaderNodeNewGeometry'); sp = N.new('ShaderNodeSeparateXYZ'); L.new(ge.outputs['Normal'], sp.inputs[0])
        r2 = N.new('ShaderNodeValToRGB'); r2.color_ramp.elements[0].position = .55; r2.color_ramp.elements[1].position = .8
        L.new(sp.outputs['Z'], r2.inputs['Fac']); mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(r2.outputs['Color'], mx.inputs[0])
        mx.inputs[6].default_value = rgb(slope); mx.inputs[7].default_value = rgb(color)
        if src: L.new(src, mx.inputs[7])
        src = mx.outputs[2]
    if src: L.new(src, b.inputs['Base Color'])
    if fog:
        cd = N.new('ShaderNodeCameraData'); mr = N.new('ShaderNodeMapRange'); mr.inputs[1].default_value = fog[1]; mr.inputs[2].default_value = fog[2]; mr.inputs[4].default_value = .93
        e = N.new('ShaderNodeEmission'); e.inputs[0].default_value = rgb(fog[0]); ms = N.new('ShaderNodeMixShader')
        L.new(cd.outputs['View Distance'], mr.inputs[0]); L.new(mr.outputs[0], ms.inputs[0]); L.new(b.outputs[0], ms.inputs[1]); L.new(e.outputs[0], ms.inputs[2]); L.new(ms.outputs[0], out.inputs[0])
    return m

def fbm(x, y, seed=0, octaves=6, ridged=False):
    rs = np.random.RandomState(seed); h = np.zeros_like(x, dtype=float); amp = 1.; f = 1.; tot = 0
    for o in range(octaves):
        t = rs.rand(64, 64); X = (x * f + o * 17.3) % 64; Y = (y * f + o * 9.1) % 64
        xi = np.floor(X).astype(int); yi = np.floor(Y).astype(int); fx = X - xi; fy = Y - yi; fx = fx*fx*(3-2*fx); fy = fy*fy*(3-2*fy)
        a = t[xi % 64, yi % 64]; b = t[(xi+1) % 64, yi % 64]; c = t[xi % 64, (yi+1) % 64]; d = t[(xi+1) % 64, (yi+1) % 64]
        v = (a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy
        if ridged: v = 1 - abs(2*v-1)
        h += v * amp; tot += amp; amp *= .5; f *= 2.03
    return h / tot

def grid(name, w, d, nx, ny, fn, material, center=(0, 0, 0), smooth=True):
    xs = np.linspace(-w/2, w/2, nx) + center[0]; ys = np.linspace(-d/2, d/2, ny) + center[1]; X, Y = np.meshgrid(xs, ys); Z = fn(X, Y) + center[2]
    v = np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1); i = np.arange((nx-1)*(ny-1)); r = i // (nx-1); c = i % (nx-1); a = r*nx+c
    f = np.stack([a, a+1, a+nx+1, a+nx], 1); me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], f.tolist()); 
    if smooth: me.polygons.foreach_set('use_smooth', [True]*len(me.polygons))
    o = bpy.data.objects.new(name, me); me.materials.append(material); bpy.context.collection.objects.link(o); return o, (lambda x, y: float(fn(np.array([[x]]), np.array([[y]]))[0, 0]) + center[2])

def mesh(name, verts, faces, material=None, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    if smooth: me.polygons.foreach_set('use_smooth', [True]*len(me.polygons))
    o = bpy.data.objects.new(name, me); 
    if material: me.materials.append(material)
    bpy.context.collection.objects.link(o); return o

def lathe(name, prof, seg, material, smooth=True, close=False):
    """Spin a list of (radius, z) around Z."""
    v = []; f = []; n = len(prof)
    for i in range(seg):
        a = 2*math.pi*i/seg; v += [(r*math.cos(a), r*math.sin(a), z) for r, z in prof]
    for i in range(seg):
        j = (i+1) % seg
        for k in range(n if close else n-1): f.append((i*n+k, j*n+k, j*n+(k+1) % n, i*n+(k+1) % n))
    o = mesh(name, v, f, material, smooth); return o

def prim(kind, material=None, **k):
    getattr(bpy.ops.mesh, f'primitive_{kind}_add')(**k); o = bpy.context.object
    if material: o.data.materials.append(material)
    return o
def smooth(o, angle=40):
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle)); o.select_set(False); return o
def bevel(o, w=.05, seg=2):
    m = o.modifiers.new('b', 'BEVEL'); m.width = w; m.segments = seg; m.limit_method = 'ANGLE'; return o
def inst(src, loc, scale=1, rot=(0, 0, 0)):
    o = bpy.data.objects.new(src.name, src.data); o.location = loc; o.scale = (scale,)*3 if not hasattr(scale, '__len__') else scale; o.rotation_euler = rot; bpy.context.collection.objects.link(o); return o
def rock(material, seed, r=1, sub=3, squash=.8):
    o = prim('ico_sphere', material, subdivisions=sub, radius=r); rs = np.random.RandomState(seed)
    pl = [(Vector(rs.normal(size=3)).normalized(), rs.uniform(.62, .95)) for _ in range(16)]
    for v in o.data.vertices:
        d = v.co.normalized(); k = min([p[1] / max(.01, d.dot(p[0])) for p in pl if d.dot(p[0]) > .05] + [1.05]); v.co = d * min(k, 1.05) * r; v.co.z *= squash
    return o

def sky(top, mid, low, sun=None, strength=1, stars=0):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; nt = w.node_tree; N = nt.nodes; L = nt.links; bg = next(n for n in N if n.type == 'BACKGROUND')
    tc = N.new('ShaderNodeTexCoord'); sp = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Generated'], sp.inputs[0]); r = N.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    e[0].position = 0; e[0].color = rgb(low); e[1].position = .55; e[1].color = rgb(top); m = e.new(.16); m.color = rgb(mid); L.new(sp.outputs['Z'], r.inputs['Fac']); c = r.outputs['Color']
    if stars:
        v = N.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 90; L.new(tc.outputs['Generated'], v.inputs['Vector']); rr = N.new('ShaderNodeValToRGB'); rr.color_ramp.elements[0].position = 0; rr.color_ramp.elements[0].color = (stars,)*3+(1,); rr.color_ramp.elements[1].position = .07; rr.color_ramp.elements[1].color = (0, 0, 0, 1)
        L.new(v.outputs['Distance'], rr.inputs['Fac']); a = N.new('ShaderNodeMix'); a.data_type = 'RGBA'; a.blend_type = 'ADD'; a.inputs[0].default_value = 1; L.new(c, a.inputs[6]); L.new(rr.outputs['Color'], a.inputs[7]); c = a.outputs[2]
    L.new(c, bg.inputs[0]); bg.inputs[1].default_value = strength
def sun(rot, color, power, size=.03):
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = power; l.color = rgb(color)[:3]; l.angle = size; o = bpy.data.objects.new('sun', l); o.rotation_euler = [math.radians(a) for a in rot]; bpy.context.collection.objects.link(o); return o
def point(loc, color, power, r=.3):
    l = bpy.data.lights.new('p', 'POINT'); l.energy = power; l.color = rgb(color)[:3]; l.shadow_soft_size = r; o = bpy.data.objects.new('p', l); o.location = loc; bpy.context.collection.objects.link(o); return o
def camera(loc, look, lens=35):
    c = bpy.data.cameras.new('c'); c.lens = lens; c.clip_end = 2000; o = bpy.data.objects.new('c', c); o.location = loc; o.rotation_euler = (Vector(look)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); bpy.context.scene.camera = o; return o
def render(path, w, h, samples=40, q=88):
    s = bpy.context.scene; s.render.resolution_x = w; s.render.resolution_y = h; s.render.resolution_percentage = 100; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.denoiser = 'OPENIMAGEDENOISE'; s.cycles.max_bounces = 5
    s.render.image_settings.file_format = 'JPEG' if path.endswith('jpg') else 'PNG'; s.render.image_settings.quality = q; s.render.filepath = path; bpy.ops.render.render(write_still=True)
