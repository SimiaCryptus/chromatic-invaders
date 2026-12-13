/**
 * 10-Stage Campaign + Endless Chromatic Loop definitions for Chromatic Invaders.
 *
 * Each stage defines:
 *  - Biome palette vertices for ChromaticGraph
 *  - Concentric radial ring patterns (invader archetype codes)
 *  - Initial gravitational deflectors & Grav-Weaver spawn limits
 *  - March choreography (step vs counter-rotate vortex)
 */

// Invader codes:
//   S = Scout Drone (1 HP, 100 pts)
//   K = Striker (1 HP, 140 pts, faster shots)
//   A = Armored Vanguard (2-3 HP, 220 pts)
//   G = Grav-Weaver (2 HP, 280 pts, deploys deflectors)
//   P = Prism Carrier (1 HP, 200 pts, shifts ChromaticGraph & flips Prism Wells)
//   N = Nova Core (1 HP, 250 pts, radial chain blast)

export const CAMPAIGN_LEVELS = [
  {
    id: 1,
    name: 'First Orbit',
    subtitle: 'Learn circular strafing, braking & orbital curveballs',
    biome: ['mainMenu', 'synthwave'],
    rings: [
      { radius: 372, pattern: 'SSSSSSSSSSSS' },
      { radius: 332, pattern: 'SKSSKSSKSSKS' },
      { radius: 292, pattern: 'SSSPSSSPSSSP' },
    ],
    marchMode: 'step',
    marchSpeed: 0.42,
    descentStep: 14,
    enemyFireCooldown: 1.55,
    maxDeflectors: 0,
    initialDeflectors: [],
    bunkerCount: 5,
    ruleTags: { gravity: 'CLEAR ORBIT', formation: 'RADIAL MARCH' },
  },
  {
    id: 2,
    name: 'Coriolis Drift',
    subtitle: 'Armored vanguards & faster azimuthal sweeps',
    biome: ['synthwave', 'hydroZone'],
    rings: [
      { radius: 376, pattern: 'ASASASASASAS' },
      { radius: 334, pattern: 'KKSKKSKKSKKS' },
      { radius: 294, pattern: 'SSNPSSNPSSNP' },
    ],
    marchMode: 'step',
    marchSpeed: 0.5,
    descentStep: 15,
    enemyFireCooldown: 1.38,
    maxDeflectors: 1,
    initialDeflectors: [],
    bunkerCount: 5,
    ruleTags: { gravity: 'CORIOLIS LEAD', formation: 'ARMORED RING' },
  },
  {
    id: 3,
    name: 'Gravity Wells',
    subtitle: 'Singularity pods bend your shots — shatter or slingshot!',
    biome: ['hydroZone', 'jungleBiome'],
    rings: [
      { radius: 378, pattern: 'SGGSSGGSSGGS' },
      { radius: 336, pattern: 'ASKASKASKASK' },
      { radius: 296, pattern: 'SSSPSSSPSSSP' },
    ],
    marchMode: 'step',
    marchSpeed: 0.48,
    descentStep: 14,
    enemyFireCooldown: 1.32,
    maxDeflectors: 3,
    initialDeflectors: [
      { r: 215, theta: -Math.PI / 2, polarity: 1, kind: 'singularity' },
      { r: 225, theta: Math.PI / 2, polarity: 1, kind: 'singularity' },
    ],
    bunkerCount: 5,
    ruleTags: { gravity: 'SINGULARITY WELLS', formation: 'GRAV-WEAVERS' },
  },
  {
    id: 4,
    name: 'Repulsor Canopy',
    subtitle: 'Antigrav lenses shield Nova clusters from direct fire',
    biome: ['jungleBiome', 'solstice'],
    rings: [
      { radius: 380, pattern: 'ANASANASANAS' },
      { radius: 338, pattern: 'KGSKGSKGSKGS' },
      { radius: 298, pattern: 'SPKSPKSPKSPK' },
    ],
    marchMode: 'step',
    marchSpeed: 0.52,
    descentStep: 15,
    enemyFireCooldown: 1.24,
    maxDeflectors: 3,
    initialDeflectors: [
      { r: 218, theta: -Math.PI / 3, polarity: -1, kind: 'antigrav' },
      { r: 218, theta: Math.PI / 3, polarity: -1, kind: 'antigrav' },
      { r: 218, theta: Math.PI, polarity: -1, kind: 'antigrav' },
    ],
    bunkerCount: 5,
    ruleTags: { gravity: 'ANTIGRAV LENS', formation: 'NOVA CLUSTER' },
  },
  {
    id: 5,
    name: 'Twin Horizons',
    subtitle: 'Orbiting attractors & repulsors sweep the mid-sky',
    biome: ['solstice', 'amberCrt'],
    rings: [
      { radius: 382, pattern: 'AGKAGKAGKAGK' },
      { radius: 340, pattern: 'KNSPKNSPKNSP' },
      { radius: 298, pattern: 'SKSASKSASKSA' },
    ],
    marchMode: 'step',
    marchSpeed: 0.55,
    descentStep: 15,
    enemyFireCooldown: 1.18,
    maxDeflectors: 4,
    initialDeflectors: [
      { r: 212, theta: 0, polarity: 1, kind: 'spinner', orbitSpeed: 0.45 },
      { r: 212, theta: Math.PI, polarity: -1, kind: 'spinner', orbitSpeed: 0.45 },
    ],
    bunkerCount: 4,
    ruleTags: { gravity: 'ORBITAL SPINNERS', formation: 'DUAL SWEEP' },
  },
  {
    id: 6,
    name: 'Zenith Watch',
    subtitle: 'Try 1st-Person View (V) as dive-strikers rotate overhead',
    biome: ['amberCrt', 'rosewood'],
    rings: [
      { radius: 384, pattern: 'KKAKKAKKAKKA' },
      { radius: 342, pattern: 'GPGNGPGNGPGN' },
      { radius: 300, pattern: 'KSSPKSSPKSSP' },
    ],
    marchMode: 'step',
    marchSpeed: 0.58,
    descentStep: 16,
    enemyFireCooldown: 1.1,
    maxDeflectors: 4,
    initialDeflectors: [
      { r: 222, theta: -Math.PI / 2, polarity: 1, kind: 'singularity' },
      { r: 222, theta: Math.PI / 6, polarity: -1, kind: 'antigrav' },
      { r: 222, theta: (5 * Math.PI) / 6, polarity: 1, kind: 'singularity' },
    ],
    bunkerCount: 4,
    ruleTags: { gravity: 'MIXED LENSING', formation: 'ZENITH RAID' },
  },
  {
    id: 7,
    name: 'Prism Polarity',
    subtitle: 'Shattering Prism Carriers flips every Prism Well',
    biome: ['rosewood', 'synthwave'],
    rings: [
      { radius: 384, pattern: 'PAPGPAPGPAPG' },
      { radius: 342, pattern: 'KNANKNANKNAN' },
      { radius: 300, pattern: 'PSKSPSKSPSKS' },
    ],
    marchMode: 'step',
    marchSpeed: 0.6,
    descentStep: 16,
    enemyFireCooldown: 1.06,
    maxDeflectors: 4,
    initialDeflectors: [
      { r: 216, theta: -Math.PI / 2, polarity: 1, kind: 'prism-well', reactive: true },
      { r: 216, theta: Math.PI / 4, polarity: -1, kind: 'prism-well', reactive: true },
      { r: 216, theta: (3 * Math.PI) / 4, polarity: 1, kind: 'prism-well', reactive: true },
    ],
    bunkerCount: 4,
    ruleTags: { gravity: 'REACTIVE PRISM', formation: 'POLARITY FLIP' },
  },
  {
    id: 8,
    name: 'Kepler Vortex',
    subtitle: 'Counter-rotating invader shells with spinning deflectors',
    biome: ['synthwave', 'hydroZone'],
    rings: [
      { radius: 388, pattern: 'AGANAGANAGAN', dir: 1 },
      { radius: 346, pattern: 'KPKPKPKPKPKP', dir: -1 },
      { radius: 304, pattern: 'ASKSASKSASKS', dir: 1 },
    ],
    marchMode: 'vortex',
    marchSpeed: 0.56,
    descentStep: 15,
    enemyFireCooldown: 1.02,
    maxDeflectors: 4,
    initialDeflectors: [
      { r: 215, theta: 0, polarity: 1, kind: 'spinner', orbitSpeed: -0.55 },
      { r: 215, theta: (2 * Math.PI) / 3, polarity: -1, kind: 'spinner', orbitSpeed: 0.55 },
      { r: 215, theta: (-2 * Math.PI) / 3, polarity: 1, kind: 'spinner', orbitSpeed: -0.55 },
    ],
    bunkerCount: 4,
    ruleTags: { gravity: 'VORTEX SPINNERS', formation: 'COUNTER-ORBIT' },
  },
  {
    id: 9,
    name: 'Singularity Siege',
    subtitle: 'Grav-Weaver armada continuously deploys fresh deflectors',
    biome: ['hydroZone', 'rosewood'],
    rings: [
      { radius: 390, pattern: 'GAGAGAGAGAGA' },
      { radius: 348, pattern: 'ANPKANPKANPK' },
      { radius: 306, pattern: 'KKSNKKSNKKSN' },
    ],
    marchMode: 'step',
    marchSpeed: 0.64,
    descentStep: 16,
    enemyFireCooldown: 0.96,
    maxDeflectors: 5,
    initialDeflectors: [
      { r: 220, theta: -Math.PI / 2, polarity: 1, kind: 'singularity' },
      { r: 220, theta: 0, polarity: -1, kind: 'antigrav' },
      { r: 220, theta: Math.PI / 2, polarity: 1, kind: 'singularity' },
      { r: 220, theta: Math.PI, polarity: -1, kind: 'antigrav' },
    ],
    bunkerCount: 4,
    ruleTags: { gravity: 'SIEGE WELLS', formation: 'WEAVER ARMADA' },
  },
  {
    id: 10,
    name: 'Spectrum Overlord',
    subtitle: 'Four-shell chromatic armada with reactive spinners',
    biome: ['solstice', 'synthwave', 'rosewood'],
    rings: [
      { radius: 396, pattern: 'AGAGAGAGAGAG', dir: 1 },
      { radius: 358, pattern: 'ANPNANPNANPN', dir: -1 },
      { radius: 320, pattern: 'KPASKPASKPAS', dir: 1 },
      { radius: 282, pattern: 'SKSSKSSKSSKS', dir: -1 },
    ],
    marchMode: 'vortex',
    marchSpeed: 0.68,
    descentStep: 17,
    enemyFireCooldown: 0.9,
    maxDeflectors: 5,
    initialDeflectors: [
      { r: 208, theta: 0, polarity: 1, kind: 'prism-well', reactive: true, orbitSpeed: 0.42 },
      {
        r: 208,
        theta: Math.PI / 2,
        polarity: -1,
        kind: 'prism-well',
        reactive: true,
        orbitSpeed: 0.42,
      },
      { r: 208, theta: Math.PI, polarity: 1, kind: 'prism-well', reactive: true, orbitSpeed: 0.42 },
      {
        r: 208,
        theta: -Math.PI / 2,
        polarity: -1,
        kind: 'prism-well',
        reactive: true,
        orbitSpeed: 0.42,
      },
    ],
    bunkerCount: 4,
    ruleTags: { gravity: 'PRISM STORM', formation: 'OVERLORD SHELLS' },
  },
];

export function getLevelConfig(levelNumber) {
  const num = Math.max(1, Math.floor(levelNumber || 1));
  const idx = (num - 1) % CAMPAIGN_LEVELS.length;
  const loopIndex = Math.floor((num - 1) / CAMPAIGN_LEVELS.length);
  const base = CAMPAIGN_LEVELS[idx];

  if (loopIndex === 0) {
    return { ...base, levelNumber: num, loopIndex: 0 };
  }

  // Endless Chromatic Loop scaling
  const speedBoost = 1 + loopIndex * 0.16;
  const fireBoost = Math.pow(0.88, loopIndex);
  return {
    ...base,
    levelNumber: num,
    loopIndex,
    name: `${base.name} ${'✦'.repeat(Math.min(3, loopIndex))}`,
    marchSpeed: base.marchSpeed * speedBoost,
    enemyFireCooldown: Math.max(0.45, base.enemyFireCooldown * fireBoost),
    maxDeflectors: Math.min(6, base.maxDeflectors + loopIndex),
  };
}

