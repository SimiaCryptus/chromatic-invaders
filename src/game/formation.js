/**
 * Radial concentric-shell and Classic horizontal invader formation choreography.
 */

import { polarToCartesian, wrapAngle, MAX_ORBIT_RADIUS } from '../engine/polarPhysics.js';

export const INVADER_SPECS = {
  S: { type: 'scout', label: 'Scout Drone', hp: 1, score: 100, radius: 13, token: 'brick1' },
  K: { type: 'striker', label: 'Striker', hp: 1, score: 140, radius: 14, token: 'brick2' },
  A: { type: 'armored', label: 'Armored Vanguard', hp: 2, score: 220, radius: 15, token: 'brick3' },
  G: { type: 'weaver', label: 'Grav-Weaver', hp: 2, score: 280, radius: 15, token: 'gravity' },
  P: { type: 'prism', label: 'Prism Carrier', hp: 1, score: 200, radius: 14, token: 'portal' },
  N: { type: 'nova', label: 'Nova Core', hp: 1, score: 250, radius: 14, token: 'warning' },
};

let nextInvaderId = 1;

export class InvaderFormation {
  constructor() {
    this.invaders = [];
    this.totalCount = 0;
    this.marchMode = 'step';
    this.marchDir = 1;
    this.baseMarchSpeed = 0.45;
    this.descentStep = 14;
    this.sweepAccum = 0;
    this.sweepLimit = 0.58; // radians before reversing and stepping inward
    this.animPhase = 0;
    this.classicMode = false;
    this.classicWidth = 960;
    this.stepTickTimer = 0;
    this.stepTickIndex = 0;
  }

  spawnFromLevel(levelCfg, { classicMode = false, classicWidth = 960, extraArmoredHp = 0 } = {}) {
    this.invaders = [];
    this.classicMode = Boolean(classicMode);
    this.classicWidth = classicWidth;
    this.marchMode = levelCfg.marchMode || 'step';
    this.marchDir = 1;
    this.baseMarchSpeed = levelCfg.marchSpeed || 0.45;
    this.descentStep = levelCfg.descentStep || 14;
    this.sweepAccum = 0;
    this.animPhase = 0;
    this.stepTickTimer = 0;
    this.stepTickIndex = 0;

    if (this.classicMode) {
      this._spawnClassic(levelCfg, extraArmoredHp);
    } else {
      this._spawnPlanetary(levelCfg, extraArmoredHp);
    }

    this.totalCount = this.invaders.length;
  }

  _spawnPlanetary(levelCfg, extraArmoredHp) {
    levelCfg.rings.forEach((ring, ringIndex) => {
      const pattern = ring.pattern || 'SSSSSSSSSSSS';
      const count = pattern.length;
      const ringDir = ring.dir || 1;
      for (let i = 0; i < count; i++) {
        const code = pattern[i];
        if (code === '.' || code === ' ') continue;
        const spec = INVADER_SPECS[code] || INVADER_SPECS.S;
        const theta = wrapAngle((i / count) * Math.PI * 2 - Math.PI / 2);
        const r = Math.min(MAX_ORBIT_RADIUS - 10, ring.radius);
        const pos = polarToCartesian(r, theta);
        const hp = spec.hp + (code === 'A' ? extraArmoredHp : 0);

        this.invaders.push({
          id: nextInvaderId++,
          code,
          type: spec.type,
          token: spec.token,
          score: spec.score,
          radius: spec.radius,
          hp,
          maxHp: hp,
          ringIndex,
          ringDir,
          r,
          theta,
          x: pos.x,
          y: pos.y,
          hitFlash: 0,
          alive: true,
        });
      }
    });
  }

  _spawnClassic(levelCfg, extraArmoredHp) {
    const rows = levelCfg.rings.length;
    const cols = Math.min(11, levelCfg.rings[0]?.pattern?.length || 10);
    const colSpacing = 62;
    const rowSpacing = 48;
    const startX = (this.classicWidth - (cols - 1) * colSpacing) / 2;
    const startY = 86;

    for (let rIdx = 0; rIdx < rows; rIdx++) {
      const pattern = levelCfg.rings[rIdx].pattern || 'SSSSSSSSSS';
      for (let c = 0; c < cols; c++) {
        const code = pattern[c % pattern.length];
        if (code === '.' || code === ' ') continue;
        const spec = INVADER_SPECS[code] || INVADER_SPECS.S;
        const hp = spec.hp + (code === 'A' ? extraArmoredHp : 0);
        const x = startX + c * colSpacing;
        const y = startY + rIdx * rowSpacing;

        this.invaders.push({
          id: nextInvaderId++,
          code,
          type: spec.type,
          token: spec.token,
          score: spec.score,
          radius: spec.radius,
          hp,
          maxHp: hp,
          ringIndex: rIdx,
          ringDir: 1,
          r: 0,
          theta: 0,
          x,
          y,
          hitFlash: 0,
          alive: true,
        });
      }
    }
  }

  aliveInvaders() {
    return this.invaders.filter((inv) => inv.alive);
  }

  aliveCount() {
    let n = 0;
    for (const inv of this.invaders) {
      if (inv.alive) n++;
    }
    return n;
  }

  /**
   * Iconic Space Invaders speed ramp: as invaders fall, tempo climbs 1.0x -> 2.6x.
   */
  getTempoMultiplier() {
    if (this.totalCount <= 0) return 1;
    const remainingRatio = this.aliveCount() / this.totalCount;
    return 1 + Math.pow(1 - remainingRatio, 1.35) * 1.65;
  }

  /**
   * Returns normalized danger in [0, 1] based on closest invader to planet/bottom.
   */
  getDangerProximity(dangerRadius = 114, maxRadius = MAX_ORBIT_RADIUS, classicDangerY = 515) {
    let worst = 0;
    for (const inv of this.invaders) {
      if (!inv.alive) continue;
      if (this.classicMode) {
        const prog = (inv.y - 80) / Math.max(1, classicDangerY - 80);
        if (prog > worst) worst = prog;
      } else {
        const prog = 1 - (inv.r - dangerRadius) / Math.max(1, maxRadius - dangerRadius);
        if (prog > worst) worst = prog;
      }
    }
    return Math.max(0, Math.min(1, worst));
  }

  /**
   * Advance the formation by dt. Returns { steppedBeat, breached }.
   */
  update(dt, { speedScale = 1, dangerRadius = 114, classicDangerY = 520 } = {}) {
    const tempo = this.getTempoMultiplier();
    const effScale = speedScale * tempo;
    this.animPhase += dt * (2.4 * tempo);

    // Classic 4-beat march pulse trigger for audio/visual sync
    const beatInterval = Math.max(0.18, 0.72 / tempo);
    this.stepTickTimer += dt * speedScale;
    let steppedBeat = false;
    if (this.stepTickTimer >= beatInterval) {
      this.stepTickTimer -= beatInterval;
      this.stepTickIndex = (this.stepTickIndex + 1) % 4;
      steppedBeat = true;
    }

    let breached = false;

    if (this.classicMode) {
      const dx = this.marchDir * this.baseMarchSpeed * 135 * effScale * dt;
      let hitEdge = false;
      for (const inv of this.invaders) {
        if (!inv.alive) continue;
        if (inv.hitFlash > 0) inv.hitFlash = Math.max(0, inv.hitFlash - dt);
        inv.x += dx;
        if (inv.x < 42 || inv.x > this.classicWidth - 42) hitEdge = true;
      }
      if (hitEdge) {
        this.marchDir *= -1;
        for (const inv of this.invaders) {
          if (!inv.alive) continue;
          inv.x = Math.max(42, Math.min(this.classicWidth - 42, inv.x));
          inv.y += this.descentStep * 1.15;
          if (inv.y >= classicDangerY) breached = true;
        }
      } else {
        for (const inv of this.invaders) {
          if (inv.alive && inv.y >= classicDangerY) breached = true;
        }
      }
      return { steppedBeat, beatIndex: this.stepTickIndex, breached };
    }

    // Planetary Defender radial choreography
    if (this.marchMode === 'vortex') {
      const dTheta = this.baseMarchSpeed * 0.62 * effScale * dt;
      const dRadial = this.descentStep * 0.42 * effScale * dt;
      for (const inv of this.invaders) {
        if (!inv.alive) continue;
        if (inv.hitFlash > 0) inv.hitFlash = Math.max(0, inv.hitFlash - dt);
        inv.theta = wrapAngle(inv.theta + dTheta * inv.ringDir);
        inv.r -= dRadial;
        const pos = polarToCartesian(inv.r, inv.theta);
        inv.x = pos.x;
        inv.y = pos.y;
        if (inv.r <= dangerRadius) breached = true;
      }
    } else {
      const dTheta = this.marchDir * this.baseMarchSpeed * 0.68 * effScale * dt;
      this.sweepAccum += Math.abs(dTheta);
      let descendNow = false;
      if (this.sweepAccum >= this.sweepLimit) {
        this.sweepAccum = 0;
        this.marchDir *= -1;
        descendNow = true;
      }

      for (const inv of this.invaders) {
        if (!inv.alive) continue;
        if (inv.hitFlash > 0) inv.hitFlash = Math.max(0, inv.hitFlash - dt);
        inv.theta = wrapAngle(inv.theta + dTheta);
        if (descendNow) {
          inv.r -= this.descentStep;
        }
        const pos = polarToCartesian(inv.r, inv.theta);
        inv.x = pos.x;
        inv.y = pos.y;
        if (inv.r <= dangerRadius) breached = true;
      }
    }

    return { steppedBeat, beatIndex: this.stepTickIndex, breached };
  }
}

