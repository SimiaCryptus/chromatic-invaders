import { defineTartletPlayer } from '../../vendor/tartlet-player.mjs';
import { SfxEngine } from './sfxEngine.js';

/**
 * Coordinates the adaptive Tartlet soundtrack (`<tartlet-player>`) and procedural SfxEngine.
 * Strictly defers Web Audio startup until the first user gesture, and batches
 * parameter IPC at ~5Hz with quantization & diffing.
 */

const PARAM_BATCH_INTERVAL = 0.2;

function quantize(val, step) {
  return Math.round(val / step) * step;
}

export class AudioManager {
  constructor(playerElement) {
    defineTartletPlayer();
    this.player = playerElement;
    this.sfx = new SfxEngine();
    this.unlocked = false;
    this.muted = false;
    this._sourceLoaded = false;
    this._paramAccum = 0;
    this._sentParams = {};
  }

  async unlock() {
    this.sfx.unlock();
    if (this.unlocked) return;
    this.unlocked = true;

    if (!this.player) return;
    try {
      if (!this._sourceLoaded) {
        const res = await fetch('./audio/soundtrack.tartlet');
        if (res.ok) {
          const code = await res.text();
          if (typeof this.player.setCode === 'function') {
            this.player.setCode(code);
          } else {
            this.player.setAttribute('code', code);
          }
          this._sourceLoaded = true;
        }
      }
      if (!this.muted && typeof this.player.play === 'function') {
        await this.player.play();
      }
    } catch {
      // Non-fatal in headless / restricted audio environments
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this.sfx.setMuted(this.muted);
    if (!this.player) return;
    try {
      if (this.muted) {
        if (typeof this.player.pause === 'function') this.player.pause();
      } else if (this.unlocked && typeof this.player.play === 'function') {
        this.player.play();
      }
    } catch {
      // ignore
    }
  }

  setVolume(vol) {
    this.sfx.setVolume(vol);
  }

  update(dt, state) {
    if (!this.unlocked || this.muted || !this.player) return;
    this._paramAccum += dt;
    if (this._paramAccum < PARAM_BATCH_INTERVAL) return;
    this._paramAccum = 0;

    const danger = state.formation.getDangerProximity();
    const tempo = state.formation.getTempoMultiplier();
    const comboNorm = Math.min(1, state.combo / 12);
    const omegaNorm = Math.max(-1, Math.min(1, state.ship.omega / 2.5));
    const gravActive = state.deflectors.activeCount() > 0 && state.deflectors.dampenerTimer <= 0;

    const next = {
      cutoff: quantize(950 + comboNorm * 2200 + (tempo - 1) * 600, 50),
      space: quantize(0.24 + state.cameraBlend * 0.36 + danger * 0.1, 0.02),
      energy: quantize(0.32 + comboNorm * 0.45 + (state.powerups.overdrive > 0 ? 0.15 : 0), 0.02),
      tension: quantize(0.16 + danger * 0.55 + Math.min(0.2, (tempo - 1) * 0.12), 0.02),
      leadPan: quantize(0.5 + omegaNorm * 0.32, 0.04),
      leadDetune: quantize(4 + Math.abs(omegaNorm) * 20, 2),
      leadPly: state.combo >= 6 || state.powerups.overdrive > 0 ? 2 : 1,
      gravGain: quantize(gravActive ? 0.16 + (state.lastGravityInfluence || 0) * 0.18 : 0, 0.02),
    };

    const diff = {};
    let changed = false;
    for (const [k, v] of Object.entries(next)) {
      if (this._sentParams[k] !== v) {
        diff[k] = v;
        this._sentParams[k] = v;
        changed = true;
      }
    }

    if (changed && typeof this.player.setParams === 'function') {
      try {
        this.player.setParams(diff);
      } catch {
        // ignore worker IPC errors
      }
    }
  }
}

