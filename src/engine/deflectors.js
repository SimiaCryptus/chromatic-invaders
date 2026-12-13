/**
 * Destroyable Gravitational Deflector Field Engine.
 *
 * Supports:
 *  - Singularity Pods (polarity = +1, attractive gravity well)
 *  - Antigrav Lenses  (polarity = -1, repulsive gravity lens)
 *  - Orbital Spinners (orbiting around the planet at constant radius)
 *  - Prism Wells      (flip polarity when a Prism Invader is shattered)
 *
 * Uses softened inverse-square acceleration so shots curve smoothly and
 * players can either shatter cores directly or slingshot shots around obstacles.
 */

import { polarToCartesian, wrapAngle } from './polarPhysics.js';

export const DEFLECTOR_SOFTENING_SQ = 46 * 46;
export const DEFLECTOR_MAX_ACCEL = 2400;
export const DEFLECTOR_CORE_RADIUS = 16;
export const DEFLECTOR_SHOCKWAVE_RADIUS = 88;
export const SLINGSHOT_ANGLE_THRESHOLD = (18 * Math.PI) / 180; // 18 deg

let nextDeflectorId = 1;

export class DeflectorField {
  constructor() {
    this.deflectors = [];
    this.strengthScale = 1;
    this.dampenerTimer = 0;
    this.time = 0;
  }

  reset({ strengthScale = 1 } = {}) {
    this.deflectors = [];
    this.strengthScale = Number.isFinite(strengthScale) ? strengthScale : 1;
    this.dampenerTimer = 0;
    this.time = 0;
  }

  setStrengthScale(scale) {
    if (Number.isFinite(scale) && scale > 0) {
      this.strengthScale = scale;
    }
  }

  activateDampener(duration = 9) {
    this.dampenerTimer = Math.max(this.dampenerTimer, duration);
  }

  isActive() {
    return this.dampenerTimer <= 0 && this.deflectors.some((d) => d.alive);
  }

  /**
   * Spawn a destroyable gravitational deflector in polar or Cartesian coordinates.
   */
  spawn({
    r = 225,
    theta = 0,
    x = null,
    y = null,
    polarity = 1,
    strength = 8_500_000,
    hp = 3,
    kind = 'singularity',
    orbitSpeed = 0,
    reactive = false,
    influenceRadius = 170,
    classicMode = false,
  } = {}) {
    const pos = x !== null && y !== null ? { x, y } : polarToCartesian(r, theta);

    const deflector = {
      id: nextDeflectorId++,
      kind, // 'singularity' | 'antigrav' | 'spinner' | 'prism-well'
      x: pos.x,
      y: pos.y,
      r: x !== null && y !== null ? Math.hypot(x, y) : r,
      theta: x !== null && y !== null ? Math.atan2(y, x) : wrapAngle(theta),
      polarity: polarity >= 0 ? 1 : -1,
      strength,
      hp,
      maxHp: hp,
      coreRadius: DEFLECTOR_CORE_RADIUS,
      influenceRadius,
      orbitSpeed,
      reactive: Boolean(reactive || kind === 'prism-well'),
      classicMode: Boolean(classicMode),
      vx: classicMode ? orbitSpeed * 90 : 0,
      hitFlash: 0,
      pulsePhase: Math.random() * Math.PI * 2,
      alive: true,
    };
    this.deflectors.push(deflector);
    return deflector;
  }

  /**
   * Flip polarity on all Prism-reactive deflectors (called on Prism Invader kill).
   */
  flipReactivePolarities() {
    let flipped = 0;
    for (const d of this.deflectors) {
      if (d.alive && d.reactive) {
        d.polarity *= -1;
        d.hitFlash = 0.25;
        flipped++;
      }
    }
    return flipped;
  }

  update(dt, classicWidth = 960) {
    this.time += dt;
    if (this.dampenerTimer > 0) {
      this.dampenerTimer = Math.max(0, this.dampenerTimer - dt);
    }

    for (const d of this.deflectors) {
      if (!d.alive) continue;
      if (d.hitFlash > 0) d.hitFlash = Math.max(0, d.hitFlash - dt);
      d.pulsePhase += dt * (d.polarity > 0 ? 3.2 : -3.2);

      if (d.classicMode) {
        if (d.vx !== 0) {
          d.x += d.vx * dt;
          if (d.x < 120 || d.x > classicWidth - 120) {
            d.vx *= -1;
            d.x = Math.max(120, Math.min(classicWidth - 120, d.x));
          }
        }
      } else if (d.orbitSpeed !== 0) {
        d.theta = wrapAngle(d.theta + d.orbitSpeed * dt);
        const pos = polarToCartesian(d.r, d.theta);
        d.x = pos.x;
        d.y = pos.y;
      }
    }

    // Prune dead deflectors
    if (this.deflectors.length > 0) {
      this.deflectors = this.deflectors.filter((d) => d.alive);
    }
  }

  /**
   * Evaluate net gravitational acceleration { ax, ay, influence } at world position (x, y).
   */
  sample(x, y) {
    if (!this.isActive()) return { ax: 0, ay: 0, influence: 0 };

    let ax = 0;
    let ay = 0;
    let maxInfluence = 0;

    for (const d of this.deflectors) {
      if (!d.alive) continue;
      const dx = d.x - x;
      const dy = d.y - y;
      const distSq = dx * dx + dy * dy;
      const maxRange = d.influenceRadius * 1.65;
      if (distSq > maxRange * maxRange) continue;

      const dist = Math.sqrt(distSq);
      const softDenom = Math.pow(distSq + DEFLECTOR_SOFTENING_SQ, 1.5);
      // Smooth edge taper near outer boundary so forces don't pop discontinuously
      const taper = Math.max(0, 1 - dist / maxRange);
      const mag = (d.strength * this.strengthScale * taper) / softDenom;

      ax += dx * mag * d.polarity;
      ay += dy * mag * d.polarity;
      maxInfluence = Math.max(maxInfluence, taper);
    }

    const totalMag = Math.hypot(ax, ay);
    if (totalMag > DEFLECTOR_MAX_ACCEL) {
      const s = DEFLECTOR_MAX_ACCEL / totalMag;
      ax *= s;
      ay *= s;
    }

    return { ax, ay, influence: maxInfluence };
  }

  /**
   * Apply gravitational acceleration to a projectile and track its cumulative
   * angular deflection so we can award "Gravity Slingshot!" bonuses.
   */
  applyToProjectile(proj, dt) {
    if (!this.isActive()) return 0;
    const { ax, ay, influence } = this.sample(proj.x, proj.y);
    if (influence <= 0) return 0;

    const prevHeading = Math.atan2(proj.vy, proj.vx);
    const prevSpeed = Math.hypot(proj.vx, proj.vy);

    proj.vx += ax * dt;
    proj.vy += ay * dt;

    // Preserve energetic bolt speed within a readable band so attractors curve
    // shots dramatically without trapping them forever at near-zero speed.
    const newSpeed = Math.hypot(proj.vx, proj.vy);
    const minSpeed = Math.max(260, prevSpeed * 0.72);
    const maxSpeed = Math.max(760, prevSpeed * 1.38);
    if (newSpeed > 0.001) {
      if (newSpeed < minSpeed) {
        const s = minSpeed / newSpeed;
        proj.vx *= s;
        proj.vy *= s;
      } else if (newSpeed > maxSpeed) {
        const s = maxSpeed / newSpeed;
        proj.vx *= s;
        proj.vy *= s;
      }
    }

    const newHeading = Math.atan2(proj.vy, proj.vx);
    let delta = newHeading - prevHeading;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    proj.deflectedAngle = (proj.deflectedAngle || 0) + Math.abs(delta);
    if (proj.deflectedAngle >= SLINGSHOT_ANGLE_THRESHOLD) {
      proj.isSlingshot = true;
    }

    return influence;
  }

  /**
   * Damage a deflector core. Returns { destroyed, deflector }.
   */
  damageDeflector(deflector, dmg = 1) {
    if (!deflector || !deflector.alive) return { destroyed: false, deflector };
    deflector.hp = Math.max(0, deflector.hp - dmg);
    deflector.hitFlash = 0.18;
    if (deflector.hp <= 0) {
      deflector.alive = false;
      return { destroyed: true, deflector };
    }
    return { destroyed: false, deflector };
  }

  activeCount() {
    let n = 0;
    for (const d of this.deflectors) {
      if (d.alive) n++;
    }
    return n;
  }
}
