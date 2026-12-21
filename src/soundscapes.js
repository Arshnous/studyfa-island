/**
 * Procedural Offline Focus Soundscapes using Web Audio API (0 KB bundle overhead!).
 * Sounds: rain | brown | wind | fireplace | none
 */
class FocusSoundscapes {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.currentNodes = [];
    this.currentKind = 'none';
    this.volume = 0.35;
  }

  _ensureCtx() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _makeNoiseBuffer(kind = 'pink', seconds = 3) {
    const sr = this.ctx.sampleRate;
    const len = sr * seconds;
    const buf = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      if (kind === 'brown') {
        let last = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.02 * white) / 1.02;
          data[i] = last * 3.0;
        }
      } else {
        // Pink-ish noise
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
          b6 = white * 0.115926;
        }
      }
    }
    return buf;
  }

  stop() {
    for (const node of this.currentNodes) {
      try {
        if (typeof node.stop === 'function') node.stop();
        node.disconnect();
      } catch { /* ignore */ }
    }
    this.currentNodes = [];
    this.currentKind = 'none';
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, Number(vol) || 0));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  play(kind) {
    if (!kind || kind === 'none') {
      this.stop();
      return;
    }
    if (this.currentKind === kind) return;
    this.stop();
    this._ensureCtx();

    const now = this.ctx.currentTime;
    const bus = this.ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.exponentialRampToValueAtTime(1.0, now + 0.6);
    bus.connect(this.master);
    this.currentNodes.push(bus);

    if (kind === 'rain') {
      // Soft rain curtain + subtle high-frequency droplet sheen
      const src = this.ctx.createBufferSource();
      src.buffer = this._makeNoiseBuffer('pink', 4);
      src.loop = true;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2600;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 260;

      const g = this.ctx.createGain();
      g.gain.value = 0.85;

      src.connect(lp);
      lp.connect(hp);
      hp.connect(g);
      g.connect(bus);
      src.start();
      this.currentNodes.push(src, lp, hp, g);

      // Gentle swell LFO
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.14;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 320;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);
      lfo.start();
      this.currentNodes.push(lfo, lfoGain);
    } else if (kind === 'brown') {
      const src = this.ctx.createBufferSource();
      src.buffer = this._makeNoiseBuffer('brown', 4);
      src.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 540;
      const g = this.ctx.createGain();
      g.gain.value = 0.9;
      src.connect(lp);
      lp.connect(g);
      g.connect(bus);
      src.start();
      this.currentNodes.push(src, lp, g);
    } else if (kind === 'wind') {
      const src = this.ctx.createBufferSource();
      src.buffer = this._makeNoiseBuffer('pink', 5);
      src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 420;
      bp.Q.value = 0.9;
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.09;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 220;
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);
      const g = this.ctx.createGain();
      g.gain.value = 1.05;
      src.connect(bp);
      bp.connect(g);
      g.connect(bus);
      src.start();
      lfo.start();
      this.currentNodes.push(src, bp, lfo, lfoGain, g);
    } else if (kind === 'fireplace') {
      // Warm hearth rumble + sparse soft crackles
      const src = this.ctx.createBufferSource();
      src.buffer = this._makeNoiseBuffer('brown', 4);
      src.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 290;
      const g = this.ctx.createGain();
      g.gain.value = 0.78;
      src.connect(lp);
      lp.connect(g);
      g.connect(bus);
      src.start();
      this.currentNodes.push(src, lp, g);

      const crackleBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 4, this.ctx.sampleRate);
      const cd = crackleBuf.getChannelData(0);
      for (let i = 0; i < cd.length; i++) {
        if (Math.random() < 0.0014) {
          cd[i] = (Math.random() * 2 - 1) * (0.25 + Math.random() * 0.55);
        }
      }
      const crSrc = this.ctx.createBufferSource();
      crSrc.buffer = crackleBuf;
      crSrc.loop = true;
      const crHp = this.ctx.createBiquadFilter();
      crHp.type = 'bandpass';
      crHp.frequency.value = 2200;
      crHp.Q.value = 1.2;
      const crG = this.ctx.createGain();
      crG.gain.value = 0.42;
      crSrc.connect(crHp);
      crHp.connect(crG);
      crG.connect(bus);
      crSrc.start();
      this.currentNodes.push(crSrc, crHp, crG);
    }

    this.currentKind = kind;
  }
}

window.FocusSoundscapes = FocusSoundscapes;
