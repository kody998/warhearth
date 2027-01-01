"""Sixteen finishes in one picture, each a lit ball. The game looks a surface up in it by the way it faces, so metal, bone and wet skin look lit and shiny for next to nothing.
Usage: python finishes.py OUT.png [size]"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); exec(open(os.path.join(HERE, 'common.py')).read())
OUT = sys.argv[1]; SIZE = int(sys.argv[2]) if len(sys.argv) > 2 else 512; reset(); sc = bpy.context.scene
# The room they shine in: a warm window high on the left, a cold one low on the right, a soft ceiling.
H, WW = 256, 512; v, u = np.mgrid[0:H, 0:WW]; lat = (v+.5)/H*math.pi-math.pi/2; lon = (u+.5)/WW*2*math.pi-math.pi; d = np.stack([np.cos(lat)*np.sin(lon), np.cos(lat)*np.cos(lon), np.sin(lat)], -1)
def box(to, c, size, soft, k): t = np.array(to, float); t /= np.linalg.norm(t); a = np.arccos(np.clip(d@t, -1, 1)); return (1/(1+np.exp((a-size)/soft)))[..., None]*np.array(rgb(c)[:3])*k
# x right, y up in the picture, z toward whoever looks
env = np.ones((H, WW, 3))*np.array(rgb('#2c2a33')[:3])+box((-.55, .7, .55), '#ffe9c8', .42, .05, 9)+box((.9, -.35, .15), '#6f8cff', .3, .09, 4.2)+box((.1, 1, -.25), '#fff2e0', .6, .2, 1.6)+box((-.9, -.4, .2), '#ff8a4a', .2, .12, 1.4)+box((0, 0, 1), '#8a8078', .9, .3, .3)
im = bpy.data.images.new('env', WW, H, float_buffer=True); im.pixels.foreach_set(np.concatenate([env, np.ones((H, WW, 1))], -1).astype(np.float32).ravel())
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; N = w.node_tree.nodes; L = w.node_tree.links; e = N.new('ShaderNodeTexEnvironment'); e.image = im; m = N.new('ShaderNodeMapping'); tc = N.new('ShaderNodeTexCoord'); L.new(tc.outputs['Generated'], m.inputs[0]); L.new(m.outputs[0], e.inputs[0]); L.new(e.outputs[0], next(n for n in N if n.type == 'BACKGROUND').inputs[0]); m.inputs['Rotation'].default_value = (0, 0, 0)
def fin(c, rough, metal=0, coat=0, sub=0, rim=None, sheen=0, spec=.5):
    a = mat('f', c, rough, metal); p = next(n for n in a.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = .08; p.inputs['Specular IOR Level'].default_value = spec
    if sub: p.inputs['Subsurface Weight'].default_value = sub; p.inputs['Subsurface Radius'].default_value = (.5, .25, .15); p.inputs['Subsurface Scale'].default_value = .5
    if rim: l = a.node_tree; f = l.nodes.new('ShaderNodeLayerWeight'); f.inputs[0].default_value = .35; r = l.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .45; r.color_ramp.elements[0].color = (0, 0, 0, 1); r.color_ramp.elements[1].color = rgb(rim[0]); l.links.new(f.outputs['Facing'], r.inputs[0]); l.links.new(r.outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = rim[1]
    return a
ALL = [fin('#ffc458', .2, 1), fin('#a86a34', .36, 1, rim=('#2a6a50', .25)), fin('#c9d2e0', .18, 1), fin('#3c3a42', .34, 1),
       fin('#d9c8a4', .5, 0, .15, .3), fin('#8c1810', .3, .25, .5, 0, ('#ff5a1a', .5)), fin('#2c1d14', .22, 0, .8, 0, ('#a06a3a', .3)), fin('#2b4a5c', .25, 0, 1, .3, ('#48e0d0', .45)),
       fin('#c98a90', .25, 0, 1, .4, ('#ffb0a0', .3)), fin('#737a80', .72, 0, 0), fin('#54381f', .7, 0, 0, 0, ('#a8803a', .12)), fin('#4c7a24', .5, 0, .2, .2, ('#c8f060', .35)),
       fin('#a8d8f0', .06, 0, 1, 0, ('#e0f8ff', .9)), fin('#08080c', .08, 0, 1, 0, ('#5a4aff', .35)), fin('#e8e4f0', .2, 0, .8, .4, ('#c0d0ff', .4)), fin('#b8b4ae', .55, 0, .2)]
for i, a in enumerate(ALL):
    o = prim('uv_sphere', a, radius=.5, segments=96, ring_count=64, location=(i % 4-1.5, 0, 1.5-i//4)); smooth(o, 180); o.visible_diffuse = o.visible_glossy = o.visible_shadow = o.visible_transmission = False
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 4; o = bpy.data.objects.new('c', c); o.location = (0, 10, 0); o.rotation_euler = (math.pi/2, 0, math.pi); bpy.context.collection.objects.link(o); sc.camera = o
for q in bpy.data.objects:
    if q.type == 'MESH': q.location.x *= -1 # the camera looks from behind, so the picture's right is the room's right
sc.render.film_transparent = False; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.render.resolution_x = sc.render.resolution_y = SIZE; sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = OUT; bpy.ops.render.render(write_still=True)
