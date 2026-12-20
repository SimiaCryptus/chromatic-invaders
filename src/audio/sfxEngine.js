/**
 * Procedural Web Audio SFX Engine for Chromatic Invaders.
 * Zero audio assets required; defers AudioContext creation until unlocked.
 */

export class SfxEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.7;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctx) return;
    try {
      this.ctx = new Ctx();
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  setVolume(vol) {
    if (Number.isFinite(vol)) {
      this.volume = Math.max(0, Math.min(1, vol));
    }
  }

  _tone({
    type = 'triangle',
    freqStart = 440,
    freqEnd = 220,
    duration = 0.12,
    gain = 0.16,
    delay = 0,
  }) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);

    const peak = Math.max(0.001, gain * this.volume);
    g.gain.setValueAtTime(peak, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playLaser({ spread = 0.02, spreadActive = false } = {}) {
    const pitchBoost = Math.max(0, 1 - spread * 9) * 140;
    this._tone({
      type: spreadActive ? 'sawtooth' : 'square',
      freqStart: 740 + pitchBoost,
      freqEnd: 195,
      duration: 0.09,
      gain: 0.1,
    });
  }

  playInvaderPop({ combo = 1, isPrism = false } = {}) {
    const base = 260 + Math.min(12, combo) * 28;
    this._tone({
      type: isPrism ? 'triangle' : 'square',
      freqStart: base,
      freqEnd: isPrism ? base * 2.1 : base * 0.52,
      duration: isPrism ? 0.18 : 0.11,
      gain: 0.13,
    });
  }

  playSlingshot() {
    this._tone({ type: 'sine', freqStart: 320, freqEnd: 880, duration: 0.16, gain: 0.14 });
    this._tone({
      type: 'triangle',
      freqStart: 660,
      freqEnd: 1320,
      duration: 0.14,
      gain: 0.08,
      delay: 0.05,
    });
  }

  playDeflectorHit() {
    this._tone({ type: 'triangle', freqStart: 420, freqEnd: 280, duration: 0.09, gain: 0.14 });
  }

  playDeflectorShatter() {
    this._tone({ type: 'sawtooth', freqStart: 340, freqEnd: 65, duration: 0.28, gain: 0.2 });
    this._tone({
      type: 'sine',
      freqStart: 920,
      freqEnd: 220,
      duration: 0.22,
      gain: 0.12,
      delay: 0.03,
    });
  }

  playNova() {
    this._tone({ type: 'sawtooth', freqStart: 220, freqEnd: 48, duration: 0.34, gain: 0.22 });
  }

  playPowerup() {
    this._tone({ type: 'triangle', freqStart: 440, freqEnd: 660, duration: 0.1, gain: 0.14 });
    this._tone({
      type: 'triangle',
      freqStart: 660,
      freqEnd: 990,
      duration: 0.14,
      gain: 0.14,
      delay: 0.08,
    });
  }

  playPlayerHit() {
    this._tone({ type: 'sawtooth', freqStart: 190, freqEnd: 42, duration: 0.38, gain: 0.24 });
  }

  playShieldAbsorb() {
    this._tone({ type: 'sine', freqStart: 580, freqEnd: 310, duration: 0.16, gain: 0.16 });
  }

  playUfo() {
    this._tone({ type: 'sine', freqStart: 520, freqEnd: 680, duration: 0.16, gain: 0.09 });
    this._tone({
      type: 'sine',
      freqStart: 680,
      freqEnd: 520,
      duration: 0.16,
      gain: 0.09,
      delay: 0.16,
    });
  }

  playStageClear() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      this._tone({
        type: 'triangle',
        freqStart: n,
        freqEnd: n * 1.02,
        duration: 0.18,
        gain: 0.14,
        delay: idx * 0.08,
      });
    });
  }

  playMarchBeat(beatIndex = 0) {
    const freqs = [110, 98, 87.3, 82.4];
    const f = freqs[beatIndex % freqs.length];
    this._tone({ type: 'triangle', freqStart: f, freqEnd: f * 0.92, duration: 0.07, gain: 0.07 });
  }
}
