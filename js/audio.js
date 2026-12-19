'use strict';

// صوت: تسجيل موتور حقيقي بيلف لوب + مارش متولّد
class Sound {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.engineSrc = null;
    this.engineGain = null;
    this.buffer = null;
    this.rpm = 0;
    this.throttle = 0;
    this.engineOn = false;
    this.muted = false;
    this.crankUntil = 0;
    this.noise = null;
  }

  async init(url) {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    try {
      const res = await fetch(url);
      const buf = await res.arrayBuffer();
      this.buffer = await this.ctx.decodeAudioData(buf);
      this.ready = true;
      // ضوضاء المارش
      const n = this.ctx.sampleRate * 0.4;
      this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
    } catch (e) { this.ready = false; }
  }

  // لازم تتنادى من لمسة المستخدم (iOS)
  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  startEngine() {
    if (!this.ready || this.engineSrc) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;
    src.loop = true;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    src.connect(g).connect(this.ctx.destination);
    src.start(0);
    this.engineSrc = src;
    this.engineGain = g;
  }

  update(rpm, throttle, engineOn) {
    if (!this.ready || !this.ctx) return;
    if (engineOn && !this.engineSrc) this.startEngine();
    if (!this.engineSrc) return;
    const rate = clamp(0.55 + min(1, rpm / 9000) * 1.15, 0.5, 2.0);
    this.engineSrc.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.05);
    const vol = engineOn && !this.muted ? clamp(0.30 + throttle * 0.55 + min(0.15, rpm / 40000), 0, 1) : 0;
    this.engineGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.06);
  }

  crank() {
    if (!this.ready || !this.ctx || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const g = this.ctx.createGain();
    g.gain.value = 0.18;
    src.connect(g).connect(this.ctx.destination);
    src.start(0);
    src.stop(this.ctx.currentTime + 0.35);
  }
}
