// Voice chat's part that runs beside the page, so speech stays smooth while the table is busy drawing. It has no imports on purpose.
// Changes sound from one rate to another, with a short filter so nothing whistles.
export class Resample {
  constructor(from, to) { this.step = from / to; this.cut = Math.min(1, to / from) * .92; this.half = Math.ceil(9 / this.cut); this.buf = new Float32Array(this.half * 2 + 4096); this.n = this.half; this.pos = this.half; }
  put(x) { if (this.n + x.length > this.buf.length) { const b = new Float32Array((this.n + x.length) * 2); b.set(this.buf.subarray(0, this.n)); this.buf = b; } this.buf.set(x, this.n); this.n += x.length; }
  // Hands every finished sample to `f`.
  take(f) { const { half: H, cut, buf } = this; while (this.pos + H < this.n) { const c = Math.floor(this.pos), r = this.pos - c; let s = 0, w = 0; for (let k = -H + 1; k <= H; k++) { const t = k - r, a = Math.PI * t * cut, g = (Math.abs(a) < 1e-6 ? 1 : Math.sin(a) / a) * (.5 + .5 * Math.cos(Math.PI * Math.max(-1, Math.min(1, t / H)))); s += buf[c + k] * g; w += g; } f(s / w); this.pos += this.step; } const drop = Math.floor(this.pos) - H; if (drop > 2048) { buf.copyWithin(0, drop, this.n); this.n -= drop; this.pos -= drop; } }
}
// One person's voice as it arrives in bursts, played back evenly. Waits a moment before a sentence, a bit longer on a shaky line, and
// catches up when it has fallen behind by talking a touch faster.
export class Line {
  constructor(rate, frame = 960, from = 24000) { this.k = from / rate; this.frame = frame; this.q = new Float32Array(from * 3); this.r = this.w = 0; this.pos = 0; this.need = 2; this.gain = 1; this.fade = 0; this.on = false; this.ended = true; this.good = 0; }
  get left() { return this.w - this.r - this.pos; }
  put(pcm, last) { const N = this.q.length; if (this.left + pcm.length > N - this.frame) { this.r = this.w - this.frame * 3; this.pos = 0; } for (let i = 0; i < pcm.length; i++) this.q[(this.w + i) % N] = pcm[i]; this.w += pcm.length; this.ended = last; }
  mix(out) {
    const F = this.frame, N = this.q.length; if (!this.on) { if (this.left >= F * this.need || (this.ended && this.left > 8)) { this.on = true; this.good = 0; } else return false; }
    const over = this.left - F * (this.need + 2), k = this.k * (over > F * 12 ? 1.35 : over > 0 ? 1.07 : 1), at = i => this.q[((this.r + i) % N + N) % N];
    for (let i = 0; i < out.length; i++) { if (this.left < 3) { this.on = false; this.fade = 0; if (this.ended) { this.r = this.w; this.pos = 0; this.need = Math.max(2, this.need - .25); } else this.need = Math.min(9, this.need + 1); return true; } const c = Math.floor(this.pos), t = this.pos - c, a = at(c - 1), b = at(c), d = at(c + 1), e = at(c + 2); this.fade = Math.min(1, this.fade + .004); const end = Math.min(1, (this.left - 3) / 90); out[i] += (b + .5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)))) * this.gain * this.fade * end; this.pos += k; if (this.pos >= 1) { const m = Math.floor(this.pos); this.r += m; this.pos -= m; } } return true;
  }
}
if (globalThis.registerProcessor) {
  registerProcessor('mic', class extends AudioWorkletProcessor { // your microphone, in even slices for sending
    constructor(o) { super(); this.rs = new Resample(sampleRate, 24000); this.out = new Float32Array(960); this.n = 0; this.port.onmessage = e => { if (e.data === 'stop') this.done = true; }; }
    process([i]) { const x = i[0]; if (x?.length) { this.rs.put(x); this.rs.take(s => { this.out[this.n++] = s; if (this.n === 960) { const f = this.out; this.port.postMessage(f, [f.buffer]); this.out = new Float32Array(960); this.n = 0; } }); } return !this.done; }
  });
  registerProcessor('table', class extends AudioWorkletProcessor { // everyone else
    constructor() { super(); this.lines = new Map(); this.port.onmessage = ({ data: m }) => { if (m === 'stop') { this.done = true; return; } if (m.gone) return void this.lines.delete(m.gone); let l = this.lines.get(m.n); if (!l) this.lines.set(m.n, l = new Line(sampleRate)); if (m.gain != null) l.gain = m.gain; if (m.pcm) l.put(m.pcm, m.last); }; }
    process(_, [o]) { const x = o[0]; for (const l of this.lines.values()) l.mix(x); for (let c = 1; c < o.length; c++) o[c].set(x); return !this.done; }
  });
}
