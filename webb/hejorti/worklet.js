/**
 * Hej ORTI på webben: mikrofonen → 16 kHz mono, 16 bit, i block om 480 sampel (30 ms), till hejorti.js.
 *
 * Webbläsaren ger oftast 44,1 eller 48 kHz. Ljudet tas om till 16 kHz med ett fönstrat sinc-filter (lågpass vid
 * 7,6 kHz, Blackman, 32 tappar på var sida), samma format som Paddans AudioRecord ger väckordsmotorn och Home
 * Assistant. Kontroll 2026-12-10: samma träffar som Paddans motor på testklippen vid 44,1 och 48 kHz.
 */
class HejOrtiMic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000;               // insampel per utsampel
    this.fc = Math.min(7600, 0.45 * sampleRate) / sampleRate;   // gräns, del av insamplingsfrekvensen
    this.H = 32;                                   // tappar på var sida (i insampel)
    this.buf = new Float32Array(8192);
    this.len = this.H;                             // börjar med H nollor som historik
    this.pos = this.H;                             // nästa utsampel, i buf
    this.out = new Int16Array(480);
    this.n = 0;
    this.on = true;
    // Filtret som tabell (256 steg per insampel), så att telefonen inte räknar sin/cos för varje tapp.
    this.R = 256;
    this.tab = new Float32Array(2 * this.H * this.R + 2);
    for (let i = 0; i < this.tab.length; i++) this.tab[i] = this.kernel(i / this.R - this.H);
    this.port.onmessage = (e) => { if (e.data === 'stop') this.on = false; };
  }

  kernel(x) {   // fönstrad sinc, x i insampel från mitten
    const H = this.H;
    if (x <= -H || x >= H) return 0;
    const w = 0.42 + 0.5 * Math.cos(Math.PI * x / H) + 0.08 * Math.cos(2 * Math.PI * x / H);
    const a = 2 * Math.PI * this.fc * x;
    return w * 2 * this.fc * (x === 0 ? 1 : Math.sin(a) / a);
  }

  process(inputs) {
    if (!this.on) return false;
    const ch = inputs[0] && inputs[0][0];
    if (!ch || !ch.length) return true;
    if (this.len + ch.length > this.buf.length) {          // flytta det som behövs till början
      const keep = Math.floor(this.pos) - this.H;
      this.buf.copyWithin(0, keep, this.len);
      this.len -= keep; this.pos -= keep;
    }
    this.buf.set(ch, this.len);
    this.len += ch.length;
    const H = this.H, b = this.buf;
    while (this.pos + H < this.len) {
      const p = this.pos, c = Math.floor(p);
      let s = 0;
      const t = this.tab, R = this.R;
      for (let k = c - H + 1; k <= c + H; k++) {
        const x = (p - k + H) * R, i = x | 0;
        s += b[k] * (t[i] + (t[i + 1] - t[i]) * (x - i));
      }
      let v = s * 32767;
      this.out[this.n++] = v > 32767 ? 32767 : v < -32768 ? -32768 : v;
      if (this.n === this.out.length) {
        this.port.postMessage(this.out.buffer, [this.out.buffer]);
        this.out = new Int16Array(480);
        this.n = 0;
      }
      this.pos += this.step;
    }
    return true;
  }
}
registerProcessor('hejorti-mic', HejOrtiMic);
