/**
 * Authoritative GameState machine for Chromatic Invaders.
 *
 * Completely decoupled from DOM & Canvas so the full game simulation can be
 * unit-tested deterministically and rendered through Orbital, 1st-Person, or Classic views.
 */

import {
  PLANET_RADIUS,
  SHIELD_ORBIT_RADIUS,
  DANGER_RADIUS,
  MAX_ORBIT_RADIUS,
  BASE_MAX_ANGULAR_SPEED,
  BASE_RADIAL_SHOT_SPEED,
  wrapAngle,
  shortestAngleDiff,
  polarToCartesian,
  computeSpreadAngle,
  stepOrbitalShip,
  computeRadialShotLaunch,
} from '../engine/polarPhysics.js';
import { DeflectorField, DEFLECTOR_SHOCKWAVE_RADIUS } from '../engine/deflectors.js';
import {
  circlesOverlap,
  createPlanetaryBunkers,
  createClassicBunkers,
  collideProjectileWithBunkers,
  repairNearestBunker,
} from '../engine/collision.js';
import { InvaderFormation } from './formation.js';
import { getLevelConfig } from './levels.js';
import { rollPowerupType, getPowerupDef } from './powerups.js';
import { getDifficultyConfig } from '../difficultyConfig.js';

export const CLASSIC_WIDTH = 960;
export const CLASSIC_HEIGHT = 640;
export const CLASSIC_PLAYER_Y = 588;

const HIGH_SCORE_KEY = 'chromatic_invaders_high_score_v1';

function loadHighScore() {
  try {
    const raw = globalThis.localStorage?.getItem(HIGH_SCORE_KEY);
    const n = Number.parseInt(raw || '0', 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(score) {
  try {
    globalThis.localStorage?.setItem(HIGH_SCORE_KEY, String(Math.floor(score)));
  } catch {
    // ignore storage errors
  }
}

export class GameState {
  constructor({
    mode = 'planetary',
    view = 'orbital',
    level = 1,
    difficulty = 'grade-10',
    aimGuideOverride = false,
    onEvent = null,
    rng = Math.random,
  } = {}) {
    this.mode = mode === 'classic' ? 'classic' : 'planetary';
    this.view = view === 'fpv' ? 'fpv' : 'orbital';
    this.cameraBlend = this.view === 'fpv' ? 1 : 0;
    this.aimGuideOverride = Boolean(aimGuideOverride);
    this.onEvent = onEvent || (() => {});
    this.rng = rng;

    this.difficulty = getDifficultyConfig(difficulty);
    this.levelNumber = Math.max(1, Math.floor(level || 1));
    this.levelConfig = getLevelConfig(this.levelNumber);

    this.phase = 'title'; // 'title' | 'playing' | 'paused' | 'stage-clear' | 'gameover'
    this.score = 0;
    this.highScore = loadHighScore();
    this.lives = this.difficulty.startingLives;
    this.nextExtraLife = this.difficulty.extraLifeScore;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.stageClearTimer = 0;
    this.invulnerableTimer = 0;
    this.time = 0;

    // Player ship (polar in planetary mode, x in classic mode)
    this.ship = {
      theta: -Math.PI / 2,
      omega: 0,
      x: CLASSIC_WIDTH / 2,
      y: CLASSIC_PLAYER_Y,
      vx: 0,
      fireCooldown: 0,
      braking: false,
      spreadAngle: this.difficulty.minSpread,
      shieldActive: this.difficulty.startWithShield,
    };

    // Active powerup timers
    this.powerups = {
      spread: 0,
      stabilizer: 0,
      dampener: 0,
      overdrive: 0,
      dilation: 0,
    };

    this.formation = new InvaderFormation();
    this.deflectors = new DeflectorField();
    this.bunkers = [];
    this.playerShots = [];
    this.enemyBolts = [];
    this.drops = [];
    this.ufo = null;

    this.enemyFireTimer = 1.2;
    this.weaverSpawnTimer = 6.5;
    this.ufoTimer = 16;

    // Stats for HUD & style feedback
    this.stats = {
      shotsFired: 0,
      shotsHit: 0,
      slingshotKills: 0,
      curveballKills: 0,
      snipeKills: 0,
      deflectorsDestroyed: 0,
    };

    this.loadLevel(this.levelNumber, { resetScore: false, keepPhase: true });
  }

  emit(type, payload = {}) {
    this.onEvent(type, payload);
  }

  setDifficulty(levelOrId) {
    this.difficulty = getDifficultyConfig(levelOrId);
    this.deflectors.setStrengthScale(this.difficulty.deflectorStrengthScale);
    if (this.phase === 'title') {
      this.lives = this.difficulty.startingLives;
      this.nextExtraLife = this.difficulty.extraLifeScore;
      this.ship.shieldActive = this.difficulty.startWithShield;
    }
    this.emit('difficultyChange', { difficulty: this.difficulty });
  }

  setView(view) {
    const next = view === 'fpv' ? 'fpv' : 'orbital';
    if (this.view === next) return;
    this.view = next;
    this.emit('viewChange', { view: next });
  }

  toggleView() {
    this.setView(this.view === 'fpv' ? 'orbital' : 'fpv');
    return this.view;
  }

  setMode(mode) {
    const next = mode === 'classic' ? 'classic' : 'planetary';
    if (this.mode === next) return;
    this.mode = next;
    this.startNewGame({ level: this.levelNumber });
  }

  getActiveAimGuideMode() {
    if (this.aimGuideOverride || this.powerups.stabilizer > 0) return 'full';
    return this.difficulty.aimGuide;
  }

  startNewGame({ level = 1, mode = this.mode } = {}) {
    this.mode = mode === 'classic' ? 'classic' : 'planetary';
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.lives = this.difficulty.startingLives;
    this.nextExtraLife = this.difficulty.extraLifeScore;
    this.stats = {
      shotsFired: 0,
      shotsHit: 0,
      slingshotKills: 0,
      curveballKills: 0,
      snipeKills: 0,
      deflectorsDestroyed: 0,
    };
    this.phase = 'playing';
    this.loadLevel(level, { resetScore: false, keepPhase: true });
    this.emit('gameStart', { level: this.levelNumber, mode: this.mode });
  }

  loadLevel(levelNumber, { keepPhase = false } = {}) {
    this.levelNumber = Math.max(1, Math.floor(levelNumber || 1));
    this.levelConfig = getLevelConfig(this.levelNumber);
    const classicMode = this.mode === 'classic';

    this.playerShots = [];
    this.enemyBolts = [];
    this.drops = [];
    this.ufo = null;
    this.stageClearTimer = 0;
    this.invulnerableTimer = 1.2;

    this.powerups = {
      spread: 0,
      stabilizer: 0,
      dampener: 0,
      overdrive: 0,
      dilation: 0,
    };

    this.ship.theta = -Math.PI / 2;
    this.ship.omega = 0;
    this.ship.x = CLASSIC_WIDTH / 2;
    this.ship.y = CLASSIC_PLAYER_Y;
    this.ship.vx = 0;
    this.ship.fireCooldown = 0;
    this.ship.shieldActive = this.difficulty.startWithShield;

    const extraArmoredHp = this.levelConfig.loopIndex > 0 || this.difficulty.rank >= 11 ? 1 : 0;
    this.formation.spawnFromLevel(this.levelConfig, {
      classicMode,
      classicWidth: CLASSIC_WIDTH,
      extraArmoredHp,
    });

    this.bunkers = classicMode
      ? createClassicBunkers({ width: CLASSIC_WIDTH, y: 518, count: 4 })
      : createPlanetaryBunkers({
          count: this.levelConfig.bunkerCount || 5,
          radius: SHIELD_ORBIT_RADIUS,
        });

    this.deflectors.reset({ strengthScale: this.difficulty.deflectorStrengthScale });
    const initialList = this.levelConfig.initialDeflectors || [];
    for (let i = 0; i < initialList.length; i++) {
      const def = initialList[i];
      if (classicMode) {
        const cx = ((i + 1) / (initialList.length + 1)) * CLASSIC_WIDTH;
        const cy = 350 + (i % 2 === 0 ? -24 : 24);
        this.deflectors.spawn({
          x: cx,
          y: cy,
          polarity: def.polarity,
          hp: this.difficulty.deflectorBaseHp,
          kind: def.kind,
          orbitSpeed: def.orbitSpeed || 0,
          reactive: Boolean(def.reactive),
          classicMode: true,
        });
      } else {
        this.deflectors.spawn({
          r: def.r,
          theta: def.theta,
          polarity: def.polarity,
          hp: this.difficulty.deflectorBaseHp,
          kind: def.kind,
          orbitSpeed: def.orbitSpeed || 0,
          reactive: Boolean(def.reactive),
          classicMode: false,
        });
      }
    }

    this.enemyFireTimer = this.levelConfig.enemyFireCooldown / this.difficulty.enemyFireRateScale;
    this.weaverSpawnTimer = 6.0;
    this.ufoTimer = 14 + this.rng() * 8;

    if (!keepPhase) {
      this.phase = 'playing';
    }

    this.emit('levelLoad', { level: this.levelNumber, config: this.levelConfig });
  }

  togglePause() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.emit('pauseChange', { paused: true });
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.emit('pauseChange', { paused: false });
    }
  }

  addScore(points, { x = 0, y = 0, label = '' } = {}) {
    const mult = 1 + Math.min(4, Math.floor(this.combo / 4)) * 0.25;
    const gained = Math.round(points * mult);
    this.score += gained;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      saveHighScore(this.highScore);
    }
    while (this.score >= this.nextExtraLife) {
      this.nextExtraLife += this.difficulty.extraLifeStep;
      if (this.lives < this.difficulty.maxLives) {
        this.lives++;
        this.emit('extraLife', { lives: this.lives, x, y });
      }
    }
    this.emit('score', { gained, total: this.score, combo: this.combo, x, y, label });
    return gained;
  }

  registerKillCombo() {
    this.combo += 1;
    this.comboTimer = this.difficulty.comboWindow;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
  }

  /**
   * Fire player weapon(s) according to current mode, angular velocity, spread, and powerups.
   */
  firePlayerShot() {
    if (this.phase !== 'playing' || this.ship.fireCooldown > 0) return false;

    const overdrive = this.powerups.overdrive > 0;
    const stabilized = this.powerups.stabilizer > 0;
    const spreadActive = this.powerups.spread > 0;

    this.ship.fireCooldown = overdrive ? 0.16 : 0.24;
    const fans = spreadActive ? [-0.15, 0, 0.15] : [0];

    if (this.mode === 'classic') {
      const spread = computeSpreadAngle(this.ship.vx / 220, {
        maxOmega: 1.5,
        minSpread: this.difficulty.minSpread,
        maxSpread: this.difficulty.maxSpread * 0.7,
        stabilized,
      });
      for (const fan of fans) {
        const jitter = (this.rng() * 2 - 1) * spread;
        const ang = -Math.PI / 2 + fan + jitter;
        const speed = BASE_RADIAL_SHOT_SPEED * 1.05;
        this.playerShots.push({
          x: this.ship.x,
          y: this.ship.y - 16,
          vx: Math.cos(ang) * speed + this.ship.vx * 0.22,
          vy: Math.sin(ang) * speed,
          radius: 4,
          age: 0,
          deflectedAngle: 0,
          isSlingshot: false,
          wasCurveball: Math.abs(this.ship.vx) > 220,
          wasAnchored: Math.abs(this.ship.vx) < 40,
          trail: [],
          alive: true,
        });
      }
    } else {
      const maxOmega = BASE_MAX_ANGULAR_SPEED * (overdrive ? 1.35 : 1);
      const spread = computeSpreadAngle(this.ship.omega, {
        maxOmega,
        minSpread: this.difficulty.minSpread,
        maxSpread: this.difficulty.maxSpread,
        stabilized,
      });
      this.ship.spreadAngle = spread;

      const wasCurveball = Math.abs(this.ship.omega) >= maxOmega * 0.55;
      const wasAnchored = Math.abs(this.ship.omega) <= maxOmega * 0.16;

      for (const fan of fans) {
        const jitter = (this.rng() * 2 - 1) * spread;
        const launch = computeRadialShotLaunch(this.ship.theta, this.ship.omega, {
          planetRadius: PLANET_RADIUS,
          radialSpeed: BASE_RADIAL_SHOT_SPEED * (overdrive ? 1.12 : 1),
          tangentialFactor: this.difficulty.tangentialFactor,
          spreadOffset: jitter,
          fanOffset: fan,
        });

        this.playerShots.push({
          x: launch.x,
          y: launch.y,
          vx: launch.vx,
          vy: launch.vy,
          radius: 4,
          age: 0,
          deflectedAngle: 0,
          isSlingshot: false,
          wasCurveball,
          wasAnchored,
          trail: [{ x: launch.x, y: launch.y }],
          alive: true,
        });
      }
    }

    this.stats.shotsFired += fans.length;
    this.emit('playerFire', {
      omega: this.ship.omega,
      spread: this.ship.spreadAngle,
      spreadActive,
      overdrive,
    });
    return true;
  }

  /**
   * Advance the simulation by fixed timestep `dt` (seconds).
   */
  update(dt, input = {}) {
    this.time += dt;

    // Smooth camera projection blend (always updates even while paused/title)
    const targetBlend = this.view === 'fpv' && this.mode === 'planetary' ? 1 : 0;
    const blendStep = Math.min(1, dt * 5.2);
    this.cameraBlend += (targetBlend - this.cameraBlend) * blendStep;
    if (Math.abs(targetBlend - this.cameraBlend) < 0.002) this.cameraBlend = targetBlend;

    if (this.phase === 'stage-clear') {
      this.stageClearTimer -= dt;
      if (this.stageClearTimer <= 0) {
        this.loadLevel(this.levelNumber + 1);
      }
      return;
    }

    if (this.phase !== 'playing') return;

    // Timers
    if (this.invulnerableTimer > 0)
      this.invulnerableTimer = Math.max(0, this.invulnerableTimer - dt);
    if (this.ship.fireCooldown > 0)
      this.ship.fireCooldown = Math.max(0, this.ship.fireCooldown - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }

    for (const key of Object.keys(this.powerups)) {
      if (this.powerups[key] > 0) {
        this.powerups[key] = Math.max(0, this.powerups[key] - dt);
      }
    }

    // 1. Update player ship
    const overdrive = this.powerups.overdrive > 0;
    this.ship.braking = Boolean(input.braking);

    if (this.mode === 'classic') {
      const move = Math.max(-1, Math.min(1, input.moveDir || 0));
      const maxSpeed = 360 * (overdrive ? 1.32 : 1) * (this.ship.braking ? 0.45 : 1);
      if (typeof input.classicTargetX === 'number' && Number.isFinite(input.classicTargetX)) {
        const diff = input.classicTargetX - this.ship.x;
        this.ship.vx = Math.max(-maxSpeed, Math.min(maxSpeed, diff * 10));
      } else if (move !== 0) {
        this.ship.vx += move * 1850 * dt;
        this.ship.vx = Math.max(-maxSpeed, Math.min(maxSpeed, this.ship.vx));
      } else {
        this.ship.vx *= Math.exp(-(this.ship.braking ? 22 : 10) * dt);
        if (Math.abs(this.ship.vx) < 2) this.ship.vx = 0;
      }
      this.ship.x = Math.max(36, Math.min(CLASSIC_WIDTH - 36, this.ship.x + this.ship.vx * dt));
      this.ship.y = CLASSIC_PLAYER_Y;
    } else {
      const maxOmega = BASE_MAX_ANGULAR_SPEED * (overdrive ? 1.35 : 1);
      stepOrbitalShip(this.ship, input, dt, { maxOmega });
      const pos = polarToCartesian(PLANET_RADIUS, this.ship.theta);
      this.ship.x = pos.x;
      this.ship.y = pos.y;
      this.ship.spreadAngle = computeSpreadAngle(this.ship.omega, {
        maxOmega,
        minSpread: this.difficulty.minSpread,
        maxSpread: this.difficulty.maxSpread,
        stabilized: this.powerups.stabilizer > 0,
      });
    }

    if (input.fire) {
      this.firePlayerShot();
    }

    // 2. Time dilation scales enemy & deflector motion
    const enemyDt = this.powerups.dilation > 0 ? dt * 0.45 : dt;

    // 3. Update deflectors
    this.deflectors.update(enemyDt, CLASSIC_WIDTH);

    // 4. Update invader formation
    const { steppedBeat, beatIndex, breached } = this.formation.update(enemyDt, {
      speedScale: this.difficulty.marchSpeedScale,
      dangerRadius: DANGER_RADIUS,
      classicDangerY: 522,
    });
    if (steppedBeat) {
      this.emit('marchBeat', { beatIndex, tempo: this.formation.getTempoMultiplier() });
    }
    if (breached) {
      this._triggerGameOver('invasion');
      return;
    }

    // 5. Grav-Weaver deflector spawning
    this._updateWeaverSpawns(enemyDt);

    // 6. Enemy firing
    this._updateEnemyFiring(enemyDt);

    // 7. Orbital UFO / Mystery Saucer
    this._updateUfo(enemyDt);

    // 8. Update player shots (with gravitational deflection!)
    this._updatePlayerShots(dt);

    // 9. Update enemy bolts
    this._updateEnemyBolts(enemyDt);

    // 10. Update falling/drifting powerup drops
    this._updatePowerupDrops(dt);

    // 11. Check wave clear
    if (this.formation.aliveCount() === 0) {
      this.phase = 'stage-clear';
      this.stageClearTimer = 2.1;
      const bonus = 500 + this.levelNumber * 150;
      this.addScore(bonus, { x: 0, y: 0, label: `WAVE ${this.levelNumber} CLEAR +${bonus}` });
      this.emit('stageClear', { level: this.levelNumber, bonus });
    }
  }

  _updateWeaverSpawns(dt) {
    const maxDeflectors = Math.max(
      0,
      (this.levelConfig.maxDeflectors || 0) + this.difficulty.maxDeflectorsBonus
    );
    if (maxDeflectors <= 0 || this.deflectors.activeCount() >= maxDeflectors) return;

    const weavers = this.formation.invaders.filter((inv) => inv.alive && inv.type === 'weaver');
    if (weavers.length === 0) return;

    this.weaverSpawnTimer -= dt;
    if (this.weaverSpawnTimer > 0) return;
    this.weaverSpawnTimer = Math.max(4.5, 8.5 - this.levelNumber * 0.35);

    const weaver = weavers[Math.floor(this.rng() * weavers.length)];
    const polarity = this.rng() < 0.55 ? 1 : -1;

    if (this.mode === 'classic') {
      const targetY = Math.min(430, weaver.y + 115);
      // Avoid stacking
      const tooClose = this.deflectors.deflectors.some(
        (d) => d.alive && Math.hypot(d.x - weaver.x, d.y - targetY) < 95
      );
      if (tooClose) return;
      const spawned = this.deflectors.spawn({
        x: weaver.x,
        y: targetY,
        polarity,
        hp: this.difficulty.deflectorBaseHp,
        kind: polarity > 0 ? 'singularity' : 'antigrav',
        classicMode: true,
      });
      this.emit('deflectorSpawn', { deflector: spawned, from: weaver });
    } else {
      const targetR = Math.max(185, Math.min(248, weaver.r - 85));
      const tooClose = this.deflectors.deflectors.some(
        (d) => d.alive && Math.abs(shortestAngleDiff(d.theta, weaver.theta)) < 0.65
      );
      if (tooClose) return;
      const spawned = this.deflectors.spawn({
        r: targetR,
        theta: weaver.theta,
        polarity,
        hp: this.difficulty.deflectorBaseHp,
        kind: polarity > 0 ? 'singularity' : 'antigrav',
        classicMode: false,
      });
      this.emit('deflectorSpawn', { deflector: spawned, from: weaver });
    }
  }

  _updateEnemyFiring(dt) {
    this.enemyFireTimer -= dt;
    if (this.enemyFireTimer > 0) return;

    const alive = this.formation.aliveInvaders();
    if (alive.length === 0) return;

    const tempo = this.formation.getTempoMultiplier();
    const baseCd = this.levelConfig.enemyFireCooldown / this.difficulty.enemyFireRateScale;
    this.enemyFireTimer = Math.max(0.28, (baseCd / Math.sqrt(tempo)) * (0.75 + this.rng() * 0.5));

    // Prefer strikers or front-line invaders
    const shooter = alive[Math.floor(this.rng() * alive.length)];
    const boltSpeed =
      245 * this.difficulty.enemyBoltSpeedScale * (shooter.type === 'striker' ? 1.2 : 1);

    if (this.mode === 'classic') {
      this.enemyBolts.push({
        x: shooter.x,
        y: shooter.y + 12,
        vx: 0,
        vy: boltSpeed,
        radius: 4.5,
        alive: true,
      });
    } else {
      // Aim radially inward toward the planet center (with slight lead on strikers)
      const invAngle = Math.atan2(-shooter.y, -shooter.x);
      const lead =
        shooter.type === 'striker' ? shortestAngleDiff(shooter.theta, this.ship.theta) * 0.14 : 0;
      const ang = invAngle + lead;
      this.enemyBolts.push({
        x: shooter.x,
        y: shooter.y,
        vx: Math.cos(ang) * boltSpeed,
        vy: Math.sin(ang) * boltSpeed,
        radius: 4.5,
        alive: true,
      });
    }

    this.emit('enemyFire', { shooter });
  }

  _updateUfo(dt) {
    if (!this.ufo) {
      this.ufoTimer -= dt;
      if (this.ufoTimer <= 0) {
        this.ufoTimer = 18 + this.rng() * 12;
        if (this.mode === 'classic') {
          const dir = this.rng() < 0.5 ? 1 : -1;
          this.ufo = {
            x: dir > 0 ? -30 : CLASSIC_WIDTH + 30,
            y: 44,
            vx: dir * 155,
            radius: 18,
            alive: true,
          };
        } else {
          const dir = this.rng() < 0.5 ? 1 : -1;
          const theta = wrapAngle(this.ship.theta + Math.PI);
          const r = MAX_ORBIT_RADIUS - 14;
          const pos = polarToCartesian(r, theta);
          this.ufo = {
            r,
            theta,
            omega: dir * 0.62,
            x: pos.x,
            y: pos.y,
            radius: 18,
            life: 11,
            alive: true,
          };
        }
        this.emit('ufoSpawn', { ufo: this.ufo });
      }
      return;
    }

    if (this.mode === 'classic') {
      this.ufo.x += this.ufo.vx * dt;
      if (this.ufo.x < -50 || this.ufo.x > CLASSIC_WIDTH + 50) {
        this.ufo = null;
      }
    } else {
      this.ufo.life -= dt;
      this.ufo.theta = wrapAngle(this.ufo.theta + this.ufo.omega * dt);
      const pos = polarToCartesian(this.ufo.r, this.ufo.theta);
      this.ufo.x = pos.x;
      this.ufo.y = pos.y;
      if (this.ufo.life <= 0) {
        this.ufo = null;
      }
    }
  }

  _updatePlayerShots(dt) {
    let maxGravInfluence = 0;

    for (const shot of this.playerShots) {
      if (!shot.alive) continue;
      shot.age += dt;

      // Apply gravitational deflectors
      const wasSlingshot = shot.isSlingshot;
      const influence = this.deflectors.applyToProjectile(shot, dt);
      if (influence > maxGravInfluence) maxGravInfluence = influence;
      if (!wasSlingshot && shot.isSlingshot) {
        this.emit('slingshotBend', { x: shot.x, y: shot.y });
      }

      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;

      shot.trail.push({ x: shot.x, y: shot.y });
      if (shot.trail.length > 14) shot.trail.shift();

      // Bounds check
      if (this.mode === 'classic') {
        if (
          shot.x < -20 ||
          shot.x > CLASSIC_WIDTH + 20 ||
          shot.y < -20 ||
          shot.y > CLASSIC_HEIGHT + 20
        ) {
          shot.alive = false;
          continue;
        }
      } else {
        const r = Math.hypot(shot.x, shot.y);
        if (
          r > MAX_ORBIT_RADIUS + 40 ||
          (shot.age > 0.14 && r < PLANET_RADIUS - 4) ||
          shot.age > 3.2
        ) {
          shot.alive = false;
          continue;
        }
      }

      // Bunker collision (only after leaving muzzle area)
      if (shot.age > 0.05) {
        const hitCell = collideProjectileWithBunkers(shot, this.bunkers, this.mode === 'classic');
        if (hitCell) {
          shot.alive = false;
          this.emit('bunkerHit', { x: hitCell.x, y: hitCell.y });
          continue;
        }
      }

      // Gravitational deflector core collision (destroyable!)
      let hitDeflector = false;
      for (const d of this.deflectors.deflectors) {
        if (!d.alive) continue;
        if (circlesOverlap(shot.x, shot.y, shot.radius, d.x, d.y, d.coreRadius)) {
          shot.alive = false;
          hitDeflector = true;
          this.stats.shotsHit++;
          const { destroyed } = this.deflectors.damageDeflector(d, 1);
          if (destroyed) {
            this.stats.deflectorsDestroyed++;
            this.registerKillCombo();
            this.addScore(180, { x: d.x, y: d.y, label: 'DEFLECTOR SHATTER +180' });
            this._triggerDeflectorShockwave(d);
            if (d.kind === 'spinner') {
              this._spawnPowerupDrop(d.x, d.y, d.r, d.theta);
            }
            this.emit('deflectorDestroyed', { deflector: d });
          } else {
            this.emit('deflectorHit', { deflector: d, x: shot.x, y: shot.y });
          }
          break;
        }
      }
      if (hitDeflector) continue;

      // UFO collision
      if (
        this.ufo &&
        this.ufo.alive &&
        circlesOverlap(shot.x, shot.y, shot.radius, this.ufo.x, this.ufo.y, this.ufo.radius)
      ) {
        shot.alive = false;
        this.stats.shotsHit++;
        const ufoPos = { x: this.ufo.x, y: this.ufo.y, r: this.ufo.r, theta: this.ufo.theta };
        this.ufo = null;
        this.registerKillCombo();
        this.addScore(500, { x: ufoPos.x, y: ufoPos.y, label: 'UFO +500' });
        this._spawnPowerupDrop(ufoPos.x, ufoPos.y, ufoPos.r, ufoPos.theta);
        this.emit('ufoDestroyed', ufoPos);
        continue;
      }

      // Invader collision
      for (const inv of this.formation.invaders) {
        if (!inv.alive) continue;
        if (circlesOverlap(shot.x, shot.y, shot.radius, inv.x, inv.y, inv.radius)) {
          shot.alive = false;
          this.stats.shotsHit++;
          this._damageInvader(inv, 1, shot);
          break;
        }
      }
    }

    this.lastGravityInfluence = maxGravInfluence;
    this.playerShots = this.playerShots.filter((s) => s.alive);
  }

  _damageInvader(inv, dmg, shot = null) {
    if (!inv.alive) return;
    inv.hp -= dmg;
    inv.hitFlash = 0.16;
    if (inv.hp > 0) {
      this.emit('invaderHit', { invader: inv });
      return;
    }

    inv.alive = false;
    this.registerKillCombo();

    let pts = inv.score;
    let label = '';

    if (shot) {
      if (shot.isSlingshot) {
        pts = Math.round(pts * 2);
        this.stats.slingshotKills++;
        label = `GRAVITY SLINGSHOT +${pts}`;
      } else if (shot.wasCurveball && this.mode === 'planetary') {
        pts += 60;
        this.stats.curveballKills++;
        label = `CURVEBALL +${pts}`;
      } else if (
        shot.wasAnchored &&
        this.mode === 'planetary' &&
        inv.r >= PLANET_RADIUS + (MAX_ORBIT_RADIUS - PLANET_RADIUS) * 0.6
      ) {
        pts += 75;
        this.stats.snipeKills++;
        label = `ANCHORED SNIPE +${pts}`;
      }
    }

    this.addScore(pts, { x: inv.x, y: inv.y, label });
    this.emit('invaderKilled', { invader: inv, shot, combo: this.combo });

    // Special invader effects
    if (inv.type === 'prism') {
      const flipped = this.deflectors.flipReactivePolarities();
      this.emit('prismBreak', { invader: inv, flipped });
      if (this.rng() < Math.min(0.85, 0.55 * this.difficulty.powerupDropScale)) {
        this._spawnPowerupDrop(inv.x, inv.y, inv.r, inv.theta);
      }
    } else if (inv.type === 'nova') {
      this._triggerNovaChain(inv);
    } else if (this.rng() < Math.min(0.35, 0.13 * this.difficulty.powerupDropScale)) {
      this._spawnPowerupDrop(inv.x, inv.y, inv.r, inv.theta);
    }
  }

  _triggerNovaChain(source) {
    const blastRadius = 78;
    this.emit('novaBlast', { x: source.x, y: source.y, radius: blastRadius });
    for (const other of this.formation.invaders) {
      if (!other.alive || other.id === source.id) continue;
      if (Math.hypot(other.x - source.x, other.y - source.y) <= blastRadius) {
        this._damageInvader(other, 2, null);
      }
    }
  }

  _triggerDeflectorShockwave(deflector) {
    this.emit('deflectorShockwave', {
      x: deflector.x,
      y: deflector.y,
      radius: DEFLECTOR_SHOCKWAVE_RADIUS,
      polarity: deflector.polarity,
    });
    // Damage nearby invaders
    for (const inv of this.formation.invaders) {
      if (!inv.alive) continue;
      if (Math.hypot(inv.x - deflector.x, inv.y - deflector.y) <= DEFLECTOR_SHOCKWAVE_RADIUS) {
        this._damageInvader(inv, 2, null);
      }
    }
    // Repulsor destruction also clears nearby enemy bolts
    if (deflector.polarity < 0) {
      for (const bolt of this.enemyBolts) {
        if (
          Math.hypot(bolt.x - deflector.x, bolt.y - deflector.y) <=
          DEFLECTOR_SHOCKWAVE_RADIUS * 1.2
        ) {
          bolt.alive = false;
        }
      }
    }
  }

  _spawnPowerupDrop(x, y, r = 0, theta = 0) {
    const def = rollPowerupType({
      hasDeflectors: this.deflectors.activeCount() > 0 || (this.levelConfig.maxDeflectors || 0) > 0,
      rng: this.rng,
    });
    this.drops.push({
      id: `${Date.now()}_${this.rng()}`,
      type: def.id,
      label: def.label,
      shortLabel: def.shortLabel,
      glyph: def.glyph,
      token: def.token,
      x,
      y,
      r: this.mode === 'classic' ? 0 : r || Math.hypot(x, y),
      theta: this.mode === 'classic' ? 0 : theta || Math.atan2(y, x),
      radius: 12,
      alive: true,
    });
  }

  _updateEnemyBolts(dt) {
    for (const bolt of this.enemyBolts) {
      if (!bolt.alive) continue;

      // Subtle gravitational deflection on enemy bolts too (35% coupling)
      if (this.deflectors.isActive()) {
        const { ax, ay } = this.deflectors.sample(bolt.x, bolt.y);
        bolt.vx += ax * 0.32 * dt;
        bolt.vy += ay * 0.32 * dt;
      }

      bolt.x += bolt.vx * dt;
      bolt.y += bolt.vy * dt;

      // Bunker hit
      const hitCell = collideProjectileWithBunkers(bolt, this.bunkers, this.mode === 'classic');
      if (hitCell) {
        bolt.alive = false;
        this.emit('bunkerHit', { x: hitCell.x, y: hitCell.y });
        continue;
      }

      // Player hit
      if (circlesOverlap(bolt.x, bolt.y, bolt.radius, this.ship.x, this.ship.y, 15)) {
        bolt.alive = false;
        this._hitPlayer();
        continue;
      }

      // Out of bounds / hit planet surface
      if (this.mode === 'classic') {
        if (bolt.y > CLASSIC_HEIGHT + 20 || bolt.x < -20 || bolt.x > CLASSIC_WIDTH + 20) {
          bolt.alive = false;
        }
      } else {
        const r = Math.hypot(bolt.x, bolt.y);
        if (r < PLANET_RADIUS - 2 || r > MAX_ORBIT_RADIUS + 40) {
          bolt.alive = false;
        }
      }
    }
    this.enemyBolts = this.enemyBolts.filter((b) => b.alive);
  }

  _updatePowerupDrops(dt) {
    for (const drop of this.drops) {
      if (!drop.alive) continue;
      if (this.mode === 'classic') {
        drop.y += 145 * dt;
        if (circlesOverlap(drop.x, drop.y, drop.radius, this.ship.x, this.ship.y, 24)) {
          drop.alive = false;
          this._applyPowerup(drop.type, drop.x, drop.y);
        } else if (drop.y > CLASSIC_HEIGHT + 20) {
          drop.alive = false;
        }
      } else {
        drop.r -= 115 * dt;
        const pos = polarToCartesian(drop.r, drop.theta);
        drop.x = pos.x;
        drop.y = pos.y;
        if (
          drop.r <= PLANET_RADIUS + 26 &&
          Math.abs(shortestAngleDiff(drop.theta, this.ship.theta)) <= 0.3
        ) {
          drop.alive = false;
          this._applyPowerup(drop.type, drop.x, drop.y);
        } else if (drop.r < PLANET_RADIUS - 12) {
          drop.alive = false;
        }
      }
    }
    this.drops = this.drops.filter((d) => d.alive);
  }

  _applyPowerup(type, x, y) {
    const def = getPowerupDef(type);
    const dur = def.duration * this.difficulty.powerupDurationScale;

    if (type === 'shield') {
      this.ship.shieldActive = true;
      repairNearestBunker(
        this.bunkers,
        this.mode === 'classic' ? this.ship.x : this.ship.theta,
        this.mode === 'classic',
        0.35
      );
    } else if (type === 'dampener') {
      this.powerups.dampener = Math.max(this.powerups.dampener, dur);
      this.deflectors.activateDampener(dur);
    } else if (type in this.powerups) {
      this.powerups[type] = Math.max(this.powerups[type], dur);
    }

    this.addScore(100, { x, y, label: def.label.toUpperCase() });
    this.emit('powerupPickup', { type, def, x, y });
  }

  _hitPlayer() {
    if (this.invulnerableTimer > 0) return;
    if (this.ship.shieldActive) {
      this.ship.shieldActive = false;
      this.invulnerableTimer = 1.0;
      this.emit('shieldAbsorb', { x: this.ship.x, y: this.ship.y });
      return;
    }

    this.lives -= 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.invulnerableTimer = 2.0;
    this.emit('playerHit', { lives: this.lives, x: this.ship.x, y: this.ship.y });

    if (this.lives <= 0) {
      this._triggerGameOver('destroyed');
    }
  }

  _triggerGameOver(reason) {
    this.phase = 'gameover';
    this.emit('gameOver', {
      reason,
      score: this.score,
      highScore: this.highScore,
      level: this.levelNumber,
    });
  }

  getActivePowerupList() {
    const list = [];
    for (const [id, remaining] of Object.entries(this.powerups)) {
      if (remaining > 0) {
        const def = getPowerupDef(id);
        list.push({ id, label: def.shortLabel, remaining });
      }
    }
    if (this.ship.shieldActive) {
      list.push({ id: 'shield', label: 'SHIELD', remaining: Infinity });
    }
    return list;
  }
}
