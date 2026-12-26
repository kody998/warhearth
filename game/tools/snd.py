"""Small audio toolkit shared by the sound and music builders."""
import numpy as np, subprocess, glob, os
SR = 48000; rng = np.random.default_rng(7)
def load(p, mono=False):
    p = p if os.path.exists(p) else sorted(glob.glob(p, recursive=True))[0]; b = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1' if mono else '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout; x = np.frombuffer(b, np.float32).astype(np.float64); return x if mono else x.reshape(-1, 2)
def eq(x, pts):
    """Gain curve in dB at given frequencies, applied in one FFT."""
    n = len(x); m = n + SR // 4; f = np.fft.rfftfreq(m, 1 / SR); g = 10 ** (np.interp(np.log10(np.maximum(f, 10)), np.log10([p[0] for p in pts]), [p[1] for p in pts]) / 20); g = g.reshape((-1,) + (1,) * (x.ndim - 1)); return np.fft.irfft(np.fft.rfft(x, m, axis=0) * g, m, axis=0)[:n]
def conv(x, h): n = len(x) + len(h) - 1; m = 1 << int(np.ceil(np.log2(n))); h = h if h.ndim == x.ndim else h.reshape(-1, 1); return np.fft.irfft(np.fft.rfft(x, m, axis=0) * np.fft.rfft(h, m, axis=0), m, axis=0)[:n]
def norm(x, pk=.95): return x * (pk / max(1e-9, np.abs(x).max()))
def fade(x, a=.001, b=.02):
    x = x.copy(); n, k = max(1, int(a * SR)), max(1, int(b * SR)); w = np.linspace(0, 1, n); v = np.linspace(1, 0, k) ** 2
    if x.ndim == 2: w, v = w[:, None], v[:, None]
    x[:n] *= w[:len(x)]; x[-k:] *= v[-len(x):]; return x
def cut(x, t, d, a=.001, b=.03): i = max(0, int(t * SR)); return fade(x[i:i + int(d * SR)], a, b)
def onset(x, near, w=.12): i = max(0, int((near - w) * SR)); s = np.abs(x[i:i + int(2 * w * SR)]); s = s.max(1) if s.ndim == 2 else s; return (i + int(np.argmax(s > s.max() * .25))) / SR
def pitch(x, r): n = int(len(x) / r); t = np.arange(n) * r; f = lambda c: np.interp(t, np.arange(len(x)), c); return f(x) if x.ndim == 1 else np.stack([f(x[:, i]) for i in range(x.shape[1])], 1)
def sat(x, d): return np.tanh(x * d) / np.tanh(d)
def env(n, tau): return np.exp(-np.arange(n) / (tau * SR))
def noise(n): return rng.standard_normal(n)
def at(buf, x, t, g=1.0):
    i = int(t * SR); n = min(len(x), len(buf) - i)
    if n > 0: buf[i:i + n] += (x[:n] if x.ndim == buf.ndim else x[:n, None]) * g
    return buf
def thump(f0, f1, tau, d, drive=1.5): n = int(d * SR); t = np.arange(n) / SR; f = f1 + (f0 - f1) * np.exp(-t / (tau * .35)); return sat(np.sin(2 * np.pi * np.cumsum(f) / SR), drive) * env(n, tau)
def room(d, lo=6000, pre=0, echoes=(), stereo=True):
    """Synthetic impulse response: decaying filtered noise plus discrete slaps."""
    n = int(d * 1.3 * SR); h = np.stack([noise(n), noise(n)], 1) * env(n, d / 5)[:, None]; e = eq(h, [(80, -14), (250, 0), (lo * .5, -2), (lo, -9), (16000, -30)]); e *= np.minimum(1, np.arange(n) / (.02 * SR))[:, None]; e /= np.sqrt((e ** 2).sum(0)).mean()
    for t, g, p in echoes: b = noise(int(.012 * SR)) * env(int(.012 * SR), .003); b = eq(b, [(100, 0), (lo * .6, 0), (12000, -20)]); at(e, np.stack([b * (1 - p), b * (1 + p)], 1), t, g / np.sqrt((b ** 2).sum()))
    e = np.concatenate([np.zeros((int(pre * SR), 2)), e]); return e if stereo else e.mean(1)
def opus(x, path, kb=96): c = 1 if x.ndim == 1 else 2; subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', str(c), '-i', '-', '-c:a', 'libopus', '-b:a', f'{kb}k', '-vbr', 'on', path], input=np.clip(x, -1, 1).astype(np.float32).tobytes(), check=True)
