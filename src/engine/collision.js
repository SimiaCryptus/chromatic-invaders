/**
 * Pure collision and bunker erosion helpers for both Planetary Defender (polar)
 * and Classic Arcade (flat Cartesian) modes.
 */

import { shortestAngleDiff, polarToCartesian } from './polarPhysics.js';

export function circlesOverlap(ax, ay, ar, bx, by, br) {
  const dx = ax - bx;
  const dy = ay - by;
  const sum = ar + br;
  return dx * dx + dy * dy <= sum * sum;
}

/**
 * Create a ring of destructible orbital bunker arcs around the planet.
 * Each arc is subdivided into `cellsPerArc` angular cells × 2 radial layers.
 */
export function createPlanetaryBunkers({
  count = 5,
  radius = 128,
  arcSpan = 0.44, // radians per bunker
  cellsPerArc = 6,
  layers = 2,
  layerThickness = 7,
} = {}) {
  const bunkers = [];
  for (let i = 0; i < count; i++) {
    const centerTheta = (i / count) * Math.PI * 2 - Math.PI / 2;
    const cells = [];
    const cellSpan = arcSpan / cellsPerArc;
    for (let layer = 0; layer < layers; layer++) {
      const r = radius + layer * layerThickness;
      for (let c = 0; c < cellsPerArc; c++) {
        const theta = centerTheta - arcSpan / 2 + (c + 0.5) * cellSpan;
        const pos = polarToCartesian(r, theta);
        cells.push({
          theta,
          r,
          x: pos.x,
          y: pos.y,
          cellSpan,
          thickness: layerThickness,
          hp: 2,
          maxHp: 2,
          alive: true,
        });
      }
    }
    bunkers.push({ id: i, centerTheta, radius, arcSpan, cells });
  }
  return bunkers;
}

/**
 * Create classic horizontal bunkers for Classic Arcade mode.
 */
export function createClassicBunkers({
  width = 960,
  y = 518,
  count = 4,
  cols = 6,
  rows = 3,
  cellSize = 11,
} = {}) {
  const bunkers = [];
  const spacing = width / (count + 1);
  for (let i = 0; i < count; i++) {
    const cx = spacing * (i + 1);
    const cells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Classic arch notch at bottom center
        if (r === rows - 1 && (c === 2 || c === 3)) continue;
        cells.push({
          x: cx + (c - (cols - 1) / 2) * cellSize,
          y: y + r * cellSize,
          size: cellSize,
          hp: 2,
          maxHp: 2,
          alive: true,
        });
      }
    }
    bunkers.push({ id: i, cx, y, cells });
  }
  return bunkers;
}

/**
 * Test a projectile against all bunker cells; erodes the first hit cell.
 * Returns the hit cell or null.
 */
export function collideProjectileWithBunkers(proj, bunkers, classicMode = false) {
  const hitRadius = classicMode ? 7 : 6;
  for (const bunker of bunkers) {
    for (const cell of bunker.cells) {
      if (!cell.alive) continue;
      if (circlesOverlap(proj.x, proj.y, proj.radius || 4, cell.x, cell.y, hitRadius)) {
        cell.hp -= 1;
        if (cell.hp <= 0) cell.alive = false;
        return cell;
      }
    }
  }
  return null;
}

/**
 * Repair up to `fraction` of destroyed cells in the bunker closest to `theta` (or `x`).
 */
export function repairNearestBunker(bunkers, refCoord, classicMode = false, fraction = 0.35) {
  if (!bunkers || bunkers.length === 0) return 0;
  let best = bunkers[0];
  let bestDist = Infinity;
  for (const b of bunkers) {
    const d = classicMode
      ? Math.abs(b.cx - refCoord)
      : Math.abs(shortestAngleDiff(b.centerTheta, refCoord));
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  const damaged = best.cells.filter((c) => !c.alive || c.hp < c.maxHp);
  const toFix = Math.max(1, Math.ceil(best.cells.length * fraction));
  let fixed = 0;
  for (let i = 0; i < Math.min(toFix, damaged.length); i++) {
    damaged[i].alive = true;
    damaged[i].hp = damaged[i].maxHp;
    fixed++;
  }
  return fixed;
}

