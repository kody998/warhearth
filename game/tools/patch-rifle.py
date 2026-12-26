"""Paints the third-party markings off the rifle textures and stamps the weapon's own name.
usage: python3 -I tools/patch-rifle.py <dir with ar15_1.png, ar15_1_n.png, optic_001.png> <out dir>"""
import sys, cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont
src, out = sys.argv[1:3]
rd = lambda n: np.array(Image.open(f'{src}/{n}.png').convert('RGB'))
wr = lambda n, a: Image.fromarray(a).save(f'{out}/{n}.webp', quality=96, method=6)
F = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

def clean(a, box, pad=6):
    """Replaces a box with smooth surroundings plus grain sampled from the same part."""
    x0, y0, x1, y1 = box; m = np.zeros(a.shape[:2], np.uint8); m[y0:y1, x0:x1] = 255
    f = cv2.inpaint(a, m, 9, cv2.INPAINT_TELEA); w, h = x1 - x0, y1 - y0
    rng = np.random.default_rng(4); g = cv2.GaussianBlur(rng.normal(0, 1, (h, w)).astype(np.float32), (0, 0), .8) * 2.2
    f[y0:y1, x0:x1] = np.clip(cv2.GaussianBlur(f[y0:y1, x0:x1], (0, 0), 3) + g[..., None], 0, 255); return f

def stamp(a, text, cx, cy, h, squash, ink):
    """Lettering on this sheet reads bottom to top and is mirrored."""
    f = ImageFont.truetype(F, h * 4); w = int(f.getlength(text)) + 16; im = Image.new('L', (w, h * 5), 0); ImageDraw.Draw(im).text((8, 0), text, 255, f)
    im = im.crop(im.getbbox()); im = im.resize((max(1, int(im.width / 4 * squash)), max(1, im.height // 4)), Image.LANCZOS).rotate(90, expand=True).transpose(Image.FLIP_LEFT_RIGHT)
    k = np.array(im, np.float32)[..., None] / 255; y, x = int(cy - k.shape[0] / 2), int(cx - k.shape[1] / 2); r = a[y:y + k.shape[0], x:x + k.shape[1]]; a[y:y + k.shape[0], x:x + k.shape[1]] = np.clip(r * (1 - k) + np.array(ink) * k, 0, 255); return k, x, y

c = rd('ar15_1'); n = rd('ar15_1_n'); o = rd('optic_001')
c = clean(c, (511, 588, 533, 656)); c = clean(c, (714, 757, 782, 828)); n = clean(n, (714, 757, 782, 828))
stamp(c, 'HARROW', 765, 793, 13, .82, (9, 9, 9)); stamp(c, 'KR-6', 745, 793, 18, .9, (9, 9, 9)); stamp(c, '5.56 mm  SEMI AUTO', 523, 622, 6, .8, (96, 96, 92))
o = clean(o, (164, 64, 228, 134)); wr('rifle_receiver', c); wr('rifle_receiver_n', n); wr('rifle_optic', o)
