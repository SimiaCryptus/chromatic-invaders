/**
 * Six radial powerup capsules that drift inward toward the planet (or fall in Classic mode).
 */

export const POWERUP_TYPES = [
  {
    id: 'spread',
    label: 'Spread Beam',
    shortLabel: 'SPREAD',
    glyph: '⫶',
    duration: 10,
    weight: 22,
    token: 'brick1',
  },
  {
    id: 'stabilizer',
    label: 'Stabilizer Gyro',
    shortLabel: 'GYRO',
    glyph: '◎',
    duration: 12,
    weight: 20,
    token: 'brick2',
  },
  {
    id: 'dampener',
    label: 'Gravity Dampener',
    shortLabel: 'ZERO-G',
    glyph: '⊘',
    duration: 9,
    weight: 18,
    token: 'gravity',
  },
  {
    id: 'shield',
    label: 'Phase Shield',
    shortLabel: 'SHIELD',
    glyph: '◈',
    duration: 0, // Passive 1-hit absorption + bunker repair
    weight: 16,
    token: 'success',
  },
  {
    id: 'overdrive',
    label: 'Overdrive Thrusters',
    shortLabel: 'TURBO',
    glyph: '⚡',
    duration: 10,
    weight: 14,
    token: 'warning',
  },
  {
    id: 'dilation',
    label: 'Time Dilation',
    shortLabel: 'SLOW',
    glyph: '⧗',
    duration: 7,
    weight: 12,
    token: 'portal',
  },
];

const BY_ID = new Map(POWERUP_TYPES.map((p) => [p.id, p]));

export function getPowerupDef(id) {
  return BY_ID.get(id) || POWERUP_TYPES[0];
}

export function rollPowerupType({ hasDeflectors = true, rng = Math.random } = {}) {
  const pool = POWERUP_TYPES.filter((p) => (p.id === 'dampener' ? hasDeflectors : true));
  const total = pool.reduce((sum, p) => sum + p.weight, 0);
  let pick = rng() * total;
  for (const p of pool) {
    pick -= p.weight;
    if (pick <= 0) return p;
  }
  return pool[pool.length - 1];
}

