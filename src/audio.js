// 全部声音由 WebAudio 合成：古琴拨弦、割肉、剁骨、环境
const PENTA = [0, 2, 4, 7, 9]; const hz = (d) => 98 * Math.pow(2, (PENTA[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5)) / 12);
export class Audio2 {
  constructor() { this.ctx = null; this.mute = false; this.vol = .8; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; } const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.out = c.createGain(); this.out.gain.value = this.mute ? 0 : this.vol; const cp = c.createDynamicsCompressor(); this.out.connect(cp).connect(c.destination);
    const n = this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const L = c.sampleRate * 2.6, ir = c.createBuffer(2, L, c.sampleRate); for (let k = 0; k < 2; k++) { const a = ir.getChannelData(k); for (let i = 0; i < L; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 3.2); } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .34; this.rev.connect(rg).connect(this.out);
    this.cache = new Map(); this.amb(); this.cutNode();
  }
  setMute(m) { this.mute = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : this.vol, this.ctx.currentTime, .1); }
  amb() { // 风声 + 灯花
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.nb; s.loop = true; s.playbackRate.value = .5; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; const g = c.createGain(); g.gain.value = .035; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = .07; lg.gain.value = .016; l.connect(lg).connect(g.gain); l.start(); s.connect(f).connect(g).connect(this.out); s.start();
    const crack = () => { if (!this.mute && document.visibilityState === 'visible') this.noise(.018 + Math.random() * .02, 2600 + Math.random() * 2500, .012 + Math.random() * .02, 3); setTimeout(crack, 300 + Math.random() * 2200); }; crack();
  }
  noise(dur, freq, vol, q = 1, type = 'bandpass', when = 0, end) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime + when, s = c.createBufferSource(); s.buffer = this.nb; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (end) f.frequency.exponentialRampToValueAtTime(end, t + dur); const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f).connect(g).connect(this.out); g.connect(this.rev); s.start(t, Math.random()); s.stop(t + dur + .05); }
  /** 古琴：Karplus-Strong，加一点吟猱 */
  pluck(deg, vol = .5, when = 0) {
    if (!this.ctx) return; const c = this.ctx, f = hz(deg); let b = this.cache.get(deg);
    if (!b) { const sr = c.sampleRate, N = Math.round(sr / f), L = Math.floor(sr * 3.6), x = new Float32Array(L), r = new Float32Array(N); let lp = 0; for (let i = 0; i < N; i++) { lp += ((Math.random() * 2 - 1) - lp) * .42; r[i] = lp * (i < N * .82 ? 1 : .3); } let p = 0, y = 0; const damp = .9972 - Math.min(.004, f / 200000); for (let i = 0; i < L; i++) { const v = r[p], nx = r[(p + 1) % N]; x[i] = v; y = damp * (.52 * v + .48 * nx); r[p] = y; p = (p + 1) % N; } let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); for (let i = 0; i < L; i++) x[i] *= Math.min(1, i / 60) / m; b = c.createBuffer(1, L, sr); b.copyToChannel(x, 0); this.cache.set(deg, b); }
    const t = c.currentTime + when, s = c.createBufferSource(); s.buffer = b; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(7, t + .7); l.connect(lg).connect(s.detune); l.start(t); l.stop(t + 3.6); const g = c.createGain(); g.gain.value = vol * .55; s.connect(g).connect(this.out); g.connect(this.rev); s.start(t);
  }
  phrase(ds, gap = .16, v = .45) { ds.forEach((d, i) => this.pluck(d, v, i * gap)); }
  cutNode() { const c = this.ctx, s = c.createBufferSource(); s.buffer = this.nb; s.loop = true; const f = this.cf = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = .8; const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 3600; this.cg = c.createGain(); this.cg.gain.value = 0; s.connect(f).connect(f2).connect(this.cg).connect(this.out); s.start(); }
  cutting(speed) { if (!this.ctx) return; const t = this.ctx.currentTime; this.cg.gain.setTargetAtTime(Math.min(.20, speed * .32), t, .04); this.cf.frequency.setTargetAtTime(650 + Math.min(1500, speed * 1700), t, .06); }
  tone(f, dur, vol, type = 'sine', end) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (end) o.frequency.exponentialRampToValueAtTime(end, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(this.out); g.connect(this.rev); o.start(t); o.stop(t + dur + .02); }
  bone() { this.noise(.07, 3100, .32, 5); this.tone(1870, .22, .07, 'triangle'); this.tone(2790, .16, .04, 'triangle'); }
  chop(good) { this.tone(130, .24, .7, 'sine', 46); this.noise(.13, 700, .7, .7, 'lowpass'); this.noise(.05, 3800, good ? .25 : .5, 2); if (!good) this.bone(); }
  squish() { this.noise(.32, 420, .30, 1.4, 'bandpass', 0, 1100); this.noise(.16, 900, .16, 2, 'bandpass', .12, 380); }
  thud() { this.tone(92, .2, .42, 'sine', 44); this.noise(.1, 380, .26, .8, 'lowpass'); }
  tap() { this.noise(.03, 1900, .09, 3); }
}
