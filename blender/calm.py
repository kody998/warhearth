"""Quieter colours for the drawings of the table. Usage: python calm.py IN OUT.webp"""
import sys, numpy as np
from PIL import Image
a = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype('f4')/255; g = (a*[.3, .59, .11]).sum(2, keepdims=True); m = (g+(a-g)*.7)*[1, .985, .97]
m = np.where(m < .5, m*.92, .46+(m-.5)*.84); Image.fromarray((m.clip(0, 1)*255+.5).astype('u1')).save(sys.argv[2], quality=82, method=6)
