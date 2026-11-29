// audio.js — a tiny WebAudio synth for thuds, clicks and pops. No audio
// files, no network: every sound is an oscillator shaped in code.

export function createAudio() {
  const audio = {
    ctx: null,
    enabled: true,
    unlock() {
      if (this.ctx) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      } catch { /* silent on browsers without WebAudio */ }
    },
    tone(freq, dur, type, vol, slideTo) {
      if (!this.ctx || !this.enabled) return;
      try {
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, t);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
        gain.gain.setValueAtTime(vol || 0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(gain); gain.connect(this.ctx.destination);
        osc.start(t); osc.stop(t + dur + 0.02);
      } catch { /* ignore */ }
    },
    // A wooden knock whose pitch follows the impact.
    thud(speed) {
      const v = Math.min(1, speed / 900);
      this.tone(140 - v * 60, 0.12, 'triangle', 0.05 + v * 0.2, 55);
      this.tone(70, 0.1, 'sine', 0.05 + v * 0.15, 40);
    },
    click() { this.tone(660, 0.05, 'square', 0.05); },
    pop() { this.tone(320, 0.08, 'sine', 0.1, 640); },
    chime() {
      this.tone(523, 0.18, 'sine', 0.1);
      setTimeout(() => this.tone(659, 0.18, 'sine', 0.1), 90);
      setTimeout(() => this.tone(784, 0.3, 'sine', 0.12), 180);
    },
  };
  return audio;
}
