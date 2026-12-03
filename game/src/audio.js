// Midnight Asphalt — synthesised sound, no audio files.
// One job: engine hum, skid noise, countdown beeps, impacts and the
// finish fanfare, all from WebAudio oscillators and filtered noise.

export function makeAudio() {
  const audio = {
    ctx: null,
    muted: false,
    engineOsc: null,
    engineGain: null,
    engineFilter: null,
    skidSrc: null,
    skidGain: null,
    skidFilter: null,
    enabled: false,

    init() {
      if (this.ctx || this.enabled) return;
      try {
        const Ctx = window.AudioContext ?? window.webkitAudioContext;
        this.ctx = new Ctx();
        this.enabled = true;
      } catch {
        this.enabled = false;
        return;
      }
      // Engine: two detuned saws through a lowpass, pitch follows speed.
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      const osc2 = this.ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.value = 55 * 1.01;
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 420;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(this.engineFilter);
      osc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      osc2.start();
      this._osc2 = osc2;
      // Skid: looped noise through a bandpass.
      const len = this.ctx.sampleRate * 1;
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.skidSrc = this.ctx.createBufferSource();
      this.skidSrc.buffer = buffer;
      this.skidSrc.loop = true;
      this.skidFilter = this.ctx.createBiquadFilter();
      this.skidFilter.type = 'bandpass';
      this.skidFilter.frequency.value = 900;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      this.skidSrc.connect(this.skidFilter);
      this.skidFilter.connect(this.skidGain);
      this.skidGain.connect(this.ctx.destination);
      this.skidSrc.start();
    },

    resume() {
      if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
    },

    // Called every frame with the player's speed and slide.
    update(speed, sliding, racing) {
      if (!this.enabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      const target = this.muted || !racing ? 0 : 0.05 + Math.min(0.075, Math.abs(speed) / 60 * 0.075);
      this.engineGain.gain.setTargetAtTime(target, t, 0.08);
      const freq = 52 + Math.abs(speed) * 2.6;
      this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
      this._osc2.frequency.setTargetAtTime(freq * 1.01, t, 0.06);
      this.engineFilter.frequency.setTargetAtTime(320 + Math.abs(speed) * 14, t, 0.1);
      const skidTarget = this.muted || !sliding ? 0 : 0.09;
      this.skidGain.gain.setTargetAtTime(skidTarget, t, 0.05);
    },

    beep(final) {
      if (!this.enabled || !this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = final ? 880 : 440;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (final ? 0.5 : 0.18));
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    },

    thud() {
      if (!this.enabled || !this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(120, t);
      osc.frequency.exponentialRampToValueAtTime(40, t + 0.16);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    },

    fanfare() {
      if (!this.enabled || !this.ctx || this.muted) return;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const t = this.ctx.currentTime + i * 0.14;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.45);
      });
    },

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    },
  };
  return audio;
}
