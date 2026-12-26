"""Records the lines in voice/lines.json that have no recording yet, with the Kokoro speech model (Apache 2.0).
Needs ffmpeg, `pip install kokoro-onnx soundfile`, and Kokoro's model.onnx and voices.bin in the current folder.
Run: python voice/record.py"""
import json, os, re, subprocess
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../public/assets/learn/')
N = 'zero one two three four five six seven eight nine ten'.split()

def said(t):  # 3/3 is read "three three", and a few names need help
    t = t.replace('+1/+1', 'plus one plus one'); t = re.sub(r'\b(\d+)/(\d+)\b', lambda m: f'{N[int(m[1])]} {N[int(m[2])]}', t)
    return t.replace('Llanowar', 'Lannowar').replace('“', '').replace('”', '').replace('’', "'").replace(' 21 ', ' twenty-one ')

k = Kokoro('model.onnx', 'voices.bin')
for key, text in json.load(open(os.path.join(HERE, 'lines.json'))).items():
    f = OUT + key + '.mp3'
    if os.path.exists(f): continue
    a, sr = k.create(said(text), voice='bm_george', speed=1.0, lang='en-gb'); sf.write('line.wav', np.concatenate([a, np.zeros(int(sr * .15))]), sr)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', 'line.wav', '-af', f'asetrate={sr}*0.965,aresample=24000,highpass=60,equalizer=f=160:t=q:w=1:g=1.5,acompressor=threshold=-22dB:ratio=2.2:attack=8:release=120,loudnorm=I=-17:TP=-2:LRA=8,aresample=24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '40k', f], check=True); print(key, text)
