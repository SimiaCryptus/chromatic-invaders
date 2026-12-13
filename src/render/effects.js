/**
 * Visual effects manager: particles, shockwave rings, floating style callouts,
 * and reduced-motion-safe screen shake.
 */

export class EffectsManager {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.callouts = [];
    this.shakeTime = 0;
    this.shakeAmp = 0;
    this.reducedMotion = false;
  }

  setReducedMotion(flag) {
    this.reducedMotion = Boolean(flag);
  }

  reset() {
    this.particles = [];
    this.rings = [];
    this.callouts = [];
    this.shakeTime = 0;
    this.shakeAmp = 0;
  }

  triggerShake(amp = 5, duration = 0.2) {
    if (this.reducedMotion) return;
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  spawnBurst(x, y, color, count = 14, speed = 145) {
    const n = this.reducedMotion ? Math.ceil(count * 0.4) : count;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      const spd = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        size: 2 + Math.random() * 2.5,
        color,
      });
    }
  }

  spawnRing(x, y, maxRadius, color, duration = 0.42) {
    this.rings.push({
      x,
      y,
      radius: 8,
      maxRadius,
      life: duration,
      maxLife: duration,
      color,
    });
  }

  spawnCallout(x, y, text, color) {
    if (!text) return;
    this.callouts.push({
      x,
      y,
      text,
      color,
      life: 1.15,
      maxLife: 1.15,
    });
  }

  update(dt) {
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeAmp = 0;
    }

    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-3.5 * dt);
      p.vy *= Math.exp(-3.5 * dt);
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const r of this.rings) {
      r.life -= dt;
      const prog = 1 - Math.max(0, r.life / r.maxLife);
      r.radius = 8 + (r.maxRadius - 8) * (1 - Math.pow(1 - prog, 2));
    }
    this.rings = this.rings.filter((r) => r.life > 0);

    for (const c of this.callouts) {
      c.life -= dt;
      c.y -= 18 * dt;
    }
    this.callouts = this.callouts.filter((c) => c.life > 0);
  }

  getShakeOffset() {
    if (this.reducedMotion || this.shakeTime <= 0 || this.shakeAmp <= 0) {
      return { dx: 0, dy: 0 };
    }
    const scale = this.shakeAmp * (this.shakeTime / 0.25);
    return {
      dx: (Math.random() * 2 - 1) * scale,
      dy: (Math.random() * 2 - 1) * scale,
    };
  }
}

