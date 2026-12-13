import test from 'node:test';
import assert from 'node:assert/strict';
import { GameState } from '../src/game/state.js';
import { getDifficultyConfig } from '../src/difficultyConfig.js';
import { DIFFICULTY_LEVELS } from '../src/difficultySync.js';

test('11-level difficulty calibration is monotonic and anchored at grade-10 Normal', () => {
  const configs = DIFFICULTY_LEVELS.map((l) => getDifficultyConfig(l.id));
  for (let i = 1; i < configs.length; i++) {
    assert.ok(configs[i].marchSpeedScale >= configs[i - 1].marchSpeedScale);
    assert.ok(configs[i].enemyFireRateScale >= configs[i - 1].enemyFireRateScale);
    assert.ok(configs[i].deflectorStrengthScale >= configs[i - 1].deflectorStrengthScale);
    assert.ok(configs[i].startingLives <= configs[i - 1].startingLives);
  }
  const normal = getDifficultyConfig('grade-10');
  assert.equal(normal.startingLives, 3);
  assert.equal(normal.marchSpeedScale, 1);
  assert.equal(normal.aimGuide, 'none');
  assert.equal(getDifficultyConfig('grade-3').aimGuide, 'full');
});

test('GameState supports Planetary Defender, Classic mode, and view toggling', () => {
  const gs = new GameState({ mode: 'planetary', view: 'orbital', level: 3, rng: () => 0.5 });
  gs.startNewGame({ level: 3, mode: 'planetary' });

  assert.equal(gs.phase, 'playing');
  assert.ok(gs.formation.aliveCount() > 20);
  assert.ok(gs.deflectors.activeCount() >= 2, 'Stage 3 should spawn initial Singularity Pods');

  // Fire & step simulation
  assert.equal(gs.firePlayerShot(), true);
  assert.equal(gs.playerShots.length, 1);

  gs.toggleView();
  assert.equal(gs.view, 'fpv');
  for (let i = 0; i < 40; i++) {
    gs.update(1 / 60, { moveDir: 1, fire: false });
  }
  assert.ok(
    gs.cameraBlend > 0.75,
    'Camera blend should smoothly transition toward 1st-person view'
  );

  // Switch to Classic mode
  gs.setMode('classic');
  assert.equal(gs.mode, 'classic');
  assert.equal(gs.phase, 'playing');
  assert.ok(gs.formation.aliveCount() > 10);
});

test('Clearing all invaders transitions to stage-clear and advances to next wave', () => {
  const gs = new GameState({ mode: 'planetary', level: 1, rng: () => 0.5 });
  gs.startNewGame({ level: 1, mode: 'planetary' });

  for (const inv of gs.formation.invaders) {
    inv.alive = false;
  }
  gs.update(1 / 60, {});
  assert.equal(gs.phase, 'stage-clear');

  for (let i = 0; i < 150; i++) {
    gs.update(1 / 60, {});
  }
  assert.equal(gs.phase, 'playing');
  assert.equal(gs.levelNumber, 2);
});
