// Procedural WebAudio tactile card foley (zero external audio dependencies)
export class CardFoley {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise?: AudioBuffer;
  private muted = true;
  private toggle = 0;

  destroy() {
    this.setMuted(true);
    void this.ctx?.close();
  }

  private unlock() {
    if (this.muted || !window.AudioContext) return null;
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    let ctx: AudioContext;
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 14;
    comp.ratio.value = 3;
    const master = ctx.createGain();
    master.gain.value = 0.72;
    master.connect(comp);
    comp.connect(ctx.destination);

    // 1.5s white noise buffer for paper grain, slides, and flips
    const len = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    this.ctx = ctx;
    this.master = master;
    this.noise = buf;
    return ctx;
  }

  setMuted(flag: boolean) {
    if (flag === this.muted) return;
    this.muted = flag;
    if (this.master && this.ctx) {
      this.master.gain.setValueAtTime(
        this.muted ? 0 : 0.72,
        this.ctx.currentTime,
      );
    }
  }

  private _noiseBurst({
    start = 0,
    dur = 0.09,
    freq = 1800,
    endFreq = 900,
    q = 1.6,
    gain = 0.25,
    pan = 0,
  }) {
    if (this.muted || !this.ctx || !this.noise) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + start;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.85 + Math.random() * 0.35;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq, t0);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(80, endFreq),
      t0 + dur,
    );
    filter.Q.value = q;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.012, dur * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    let tail: AudioNode = env;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      env.connect(p);
      tail = p;
    }
    src.connect(filter);
    filter.connect(env);
    tail.connect(this.master);
    src.start(t0, Math.random() * 0.7, dur + 0.04);
  }

  private _tone({
    start = 0,
    dur = 0.1,
    f0 = 240,
    f1 = 120,
    type = "sine" as OscillatorType,
    gain = 0.18,
  }) {
    if (this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(env);
    env.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  cardFlick(dir = 1) {
    if (!this.unlock()) return;
    const alt = this.toggle++ % 2;
    const base = alt ? 2450 : 2100;
    this._noiseBurst({
      dur: 0.085,
      freq: base,
      endFreq: 980,
      q: 1.5,
      gain: 0.34,
      pan: dir * 0.42,
    });
    this._noiseBurst({
      start: 0.015,
      dur: 0.14,
      freq: 1050,
      endFreq: 420,
      q: 0.9,
      gain: 0.16,
      pan: dir * 0.55,
    });
    this._tone({
      dur: 0.045,
      f0: alt ? 220 : 185,
      f1: 92,
      type: "triangle",
      gain: 0.09,
    });
  }

  cardDropBack() {
    if (!this.unlock()) return;
    this._tone({
      dur: 0.085,
      f0: 155,
      f1: 68,
      type: "sine",
      gain: 0.2,
    });
    this._noiseBurst({
      dur: 0.06,
      freq: 520,
      endFreq: 210,
      q: 1.1,
      gain: 0.12,
    });
  }

  inspectPop() {
    if (!this.unlock()) return;
    this._noiseBurst({
      dur: 0.12,
      freq: 1300,
      endFreq: 3100,
      q: 1.8,
      gain: 0.14,
    });
    this._tone({
      dur: 0.16,
      f0: 420,
      f1: 660,
      type: "sine",
      gain: 0.075,
    });
  }

  dropBackSoft() {
    if (!this.unlock()) return;
    this._noiseBurst({
      dur: 0.09,
      freq: 1700,
      endFreq: 680,
      q: 1.4,
      gain: 0.12,
    });
    this._tone({
      dur: 0.09,
      f0: 260,
      f1: 120,
      type: "sine",
      gain: 0.07,
    });
  }

  flipWhoosh() {
    if (!this.unlock()) return;
    this._noiseBurst({
      dur: 0.19,
      freq: 820,
      endFreq: 2300,
      q: 1.25,
      gain: 0.19,
    });
    this._noiseBurst({
      start: 0.11,
      dur: 0.14,
      freq: 2100,
      endFreq: 650,
      q: 1.4,
      gain: 0.12,
    });
    this._tone({
      start: 0.02,
      dur: 0.08,
      f0: 310,
      f1: 490,
      type: "sine",
      gain: 0.055,
    });
  }
}
