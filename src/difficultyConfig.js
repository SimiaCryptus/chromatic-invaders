/**
 * Chromatic Invaders — 11-Level Difficulty Calibration
 * (`grade-3`..`grade-10` [Normal], `hard`, `very-hard`, `insane`).
 *
 * `grade-10` (Normal) is the canonical arcade baseline:
 *   - 3 starting lives (max 5), extra life at 4,000 then +6,500
 *   - Invader march speed 1.0x, enemy fire rate 1.0x, enemy bolt speed 1.0x
 *   - Tangential inheritance factor 0.75, max angular spread 0.085 rad
 *   - Deflector strength 1.0x, deflector HP 3
 *   - Pedagogical curved aim preview: full (grade-3..6), short (grade-7..9), none (grade-10+)
 */

import { describeDifficulty, interpolateDifficulty } from './difficultySync.js';

function roundTo(value, decimals = 3) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function getDifficultyConfig(levelOrId = 'grade-10') {
  const info = describeDifficulty(levelOrId);
  const { id, rank } = info;

  const startingLives = Math.max(1, Math.round(interpolateDifficulty(5, 3, 1, id)));
  const maxLives = Math.max(3, startingLives + 2);
  const extraLifeScore = Math.round(interpolateDifficulty(2500, 4000, 7500, id) / 250) * 250;
  const extraLifeStep = Math.round(interpolateDifficulty(4000, 6500, 10000, id) / 250) * 250;

  const marchSpeedScale = roundTo(interpolateDifficulty(0.6, 1.0, 1.45, id), 3);
  const enemyFireRateScale = roundTo(interpolateDifficulty(0.45, 1.0, 1.6, id), 3);
  const enemyBoltSpeedScale = roundTo(interpolateDifficulty(0.65, 1.0, 1.35, id), 3);

  const tangentialFactor = roundTo(interpolateDifficulty(0.35, 0.75, 0.9, id), 3);
  const maxSpread = roundTo(interpolateDifficulty(0.025, 0.085, 0.13, id), 4);
  const minSpread = roundTo(interpolateDifficulty(0.002, 0.005, 0.008, id), 4);

  const deflectorStrengthScale = roundTo(interpolateDifficulty(0.55, 1.0, 1.4, id), 3);
  const deflectorBaseHp = rank <= 6 ? 2 : rank <= 10 ? 3 : rank <= 12 ? 4 : 5;
  const maxDeflectorsBonus = rank <= 6 ? -1 : rank >= 12 ? 1 : 0;

  const powerupDropScale = roundTo(interpolateDifficulty(1.6, 1.0, 0.55, id), 3);
  const powerupDurationScale = roundTo(interpolateDifficulty(1.4, 1.0, 0.7, id), 3);
  const comboWindow = roundTo(interpolateDifficulty(5.2, 3.6, 2.2, id), 2);

  const startWithShield = rank <= 5;
  const aimGuide = rank <= 6 ? 'full' : rank <= 9 ? 'short' : 'none';

  return Object.freeze({
    id: info.id,
    label: info.label,
    shortLabel: info.shortLabel,
    rank: info.rank,
    startingLives,
    maxLives,
    extraLifeScore,
    extraLifeStep,
    marchSpeedScale,
    enemyFireRateScale,
    enemyBoltSpeedScale,
    tangentialFactor,
    maxSpread,
    minSpread,
    deflectorStrengthScale,
    deflectorBaseHp,
    maxDeflectorsBonus,
    powerupDropScale,
    powerupDurationScale,
    comboWindow,
    startWithShield,
    aimGuide,
  });
}

