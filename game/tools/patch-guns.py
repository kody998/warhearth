"""Paints real makers' names and emblems off the downloaded gun textures.
usage: python3 -I tools/patch-guns.py assets-src/sketchfab tools/patches [g_smg ...]"""
import sys, json, struct, io, cv2, numpy as np
from PIL import Image
src, out = sys.argv[1:3]
# model: {material: {'c' colour / 'n' normal: [boxes]}}; a box with a fifth value is filled as a round boss of that radius.
JOBS = {
    'g_auto12': {'TTI_Benelli_M4': [(752, 37, 801, 104), (771, 91, 793, 181), (785, 204, 804, 268), (405, 494, 425, 558), (390, 599, 412, 688), (372, 691, 418, 757),
                                    (499, 22, 524, 142), (645, 333, 667, 478), (393, 457, 405, 574), (943, 703, 953, 742), (773, 186, 784, 202), (257, 852, 269, 926), (501, 785, 511, 829)], '12gauge': [(435, 85, 722, 342)]},
    'g_pump': {'12gauge_federal': [(155, 74, 632, 400)], 'R870': [(137, 428, 153, 505), (137, 526, 153, 676), (565, 350, 583, 444), (605, 468, 618, 582), (926, 485, 943, 565)]},
    'g_smg': {'Scene_-_Root': [(447, 4, 482, 44), (536, 4, 580, 44)]},
    'g_mpistol': {'default_material': [(294, 356, 435, 408), (612, 383, 670, 398), (172, 417, 242, 487), (637, 840, 693, 896)]},
    'g_glauncher': {'Material_27': [(556, 236, 577, 300), (739, 440, 755, 464), (739, 500, 755, 567)]},
    'g_magnum': {'Slide': [(251, 276, 289, 458), (303, 185, 339, 364), (413, 541, 430, 604), (398, 648, 411, 711), (693, 148, 745, 158)], 'MainBody': [(129, 219, 147, 305), (801, 420, 0, 0, 23), (801, 686, 0, 0, 23)]},
    'g_pdw': {'P90Body': [(668, 457, 709, 494)], 'Magazine': [(84, 508, 740, 527)]},
    'g_revolver': {'gun_diffuse': [(16, 314, 254, 344)]},
    'g_rocket': {'rocket': [(440, 26, 540, 245)], 'with_metal': [(692, 2, 872, 342)]},
    'g_iron': {'Kar98k_Materials': [(617, 160, 631, 192), (677, 160, 690, 192), (646, 829, 680, 841)]},
    'g_heavy': {'Base': [(8, 405, 30, 612), (808, 438, 834, 706), (900, 290, 926, 556)], 'Zoom': [(310, 526, 402, 552), (318, 670, 408, 695)]},
    'a_brake': {'Rifle.001': [(520, 20, 612, 78), (106, 436, 174, 471), (378, 284, 400, 362), (414, 332, 436, 355)]},
    'a_laser': {'Default_OBJ': [(42, 108, 98, 250), (14, 348, 90, 443), (112, 465, 152, 556)]},
    'a_holo': {'01_-_Default': [(74, 472, 147, 506), (312, 518, 439, 540), (3, 584, 129, 600)]},
    'g_dmr': {'material_1': [(710, 387, 722, 434), (723, 389, 735, 433)]},
}

def clean(a, x0, y0, x1, y1, rng):
    if a.shape[2] == 4: return np.dstack([clean(a[..., :3].copy(), x0, y0, x1, y1, rng), clean(a[..., 3:].repeat(3, 2), x0, y0, x1, y1, rng)[..., 0]])
    m = np.zeros(a.shape[:2], np.uint8); m[y0:y1, x0:x1] = 255
    f = cv2.inpaint(a, m, 7, cv2.INPAINT_TELEA); w, h = x1 - x0, y1 - y0
    g = cv2.GaussianBlur(rng.normal(0, 1, (h, w)).astype(np.float32), (0, 0), .8) * 2
    f[y0:y1, x0:x1] = np.clip(cv2.GaussianBlur(f[y0:y1, x0:x1], (0, 0), 3) + g[..., None], 0, 255); return f

# Bare silver painted down to gun black, leaving coloured paint alone.
DARK = {'g_match': ['02___Default']}
for name in DARK: JOBS.setdefault(name, {}).update({m: [] for m in DARK[name]})
for name, mats in JOBS.items():
    if sys.argv[3:] and name not in sys.argv[3:]: continue
    b = open(f'{src}/{name}.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]
    for mat, boxes in mats.items():
        m = next(x for x in j['materials'] if x['name'] == mat)
        p = m.get('pbrMetallicRoughness', {}); s = m.get('extensions', {}).get('KHR_materials_pbrSpecularGlossiness', {})  # the older format
        for tag, t in (('', p.get('baseColorTexture', s.get('diffuseTexture'))), ('_n', m.get('normalTexture')), ('_r', p.get('metallicRoughnessTexture', s.get('specularGlossinessTexture')))):
            if t is None: continue
            v = j['bufferViews'][j['images'][j['textures'][t['index']]['source']]['bufferView']]; o = v.get('byteOffset', 0)
            a = np.array(Image.open(io.BytesIO(B[o:o + v['byteLength']])).convert('RGBA' if s and tag == '_r' else 'RGB')); rng = np.random.default_rng(4)
            for q in boxes:
                if len(q) == 4: a = clean(a, *q, rng)
                else:
                    x, y, r = q[0], q[1], q[4]; yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]; k = np.hypot(xx - x, yy - y) <= r
                    a[k] = (128, 128, 255) if tag == '_n' else np.clip(np.median(a[k], 0) + rng.normal(0, 3, (k.sum(), 1)), 0, 255)
            if tag == '' and mat in DARK.get(name, []):
                f = a.astype(np.float32); grey = 1 - np.clip((f.max(2) - f.min(2)) / np.maximum(f.max(2), 1) / .12, 0, 1)
                a = np.clip(f * (1 - grey[..., None] * .72), 0, 255).astype(np.uint8)
            Image.fromarray(a).save(f'{out}/{name}_{mat}{tag}.webp', quality=95, method=6); print(name, mat, tag or 'colour', a.shape)
