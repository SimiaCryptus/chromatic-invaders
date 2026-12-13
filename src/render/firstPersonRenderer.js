/**
 * 1st-Person Rotating-Sky View Renderer.
 *
 * The player stands on the planetary surface looking up into the sky dome.
 * Moving around the planet rotates the entire starfield, meridian sky grid,
 * approaching invader rings, gravitational lensing fields, and curved laser
 * arcs overhead.
 */

import {
  PLANET_RADIUS,
  MAX_ORBIT_RADIUS,
  cartesianToPolar,
  predictShotTrajectory,
  shortestAngleDiff,
} from '../engine/polarPhysics.js';
import { projectToSkyDome } from './firstPersonProjection.js';
import { drawInvaderGlyph } from './orbitalRenderer.js';

// Deterministic celestial starfield in polar sky coordinates (angle + altitude)
const SKY_STARS = Array.from({ length: 110 }, (_, i) => {
  const s1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
  const f1 = s1 - Math.floor(s1);
  const f2 = s2 - Math.floor(s2);
  return {
    theta: f1 * Math.PI * 2 - Math.PI,
    r: PLANET_RADIUS + 40 + f2 * (MAX_ORBIT_RADIUS - PLANET_RADIUS + 40),
    size: 1 + (i % 3) * 0.65,
    twinkleOffset: f1 * 6.28,
  };
});

export function renderFirstPersonView(
  ctx,
  state,
  palette,
  effects,
  width,
  height,
  alpha = 1,
  { reducedMotion = false } = {}
) {
  if (alpha <= 0.005) return;

  const shipTheta = state.ship.theta;
  const bankAngle = reducedMotion
    ? 0
    : -Math.max(-0.11, Math.min(0.11, state.ship.omega * 0.042));

  ctx.save();
  ctx.globalAlpha = alpha;

  // Apply gentle horizon banking around lower-center pivot
  ctx.translate(width * 0.5, height * 0.86);
  ctx.rotate(bankAngle);
  ctx.translate(-width * 0.5, -height * 0.86);

  // 1. Rotating Starfield Overhead
  for (const star of SKY_STARS) {
    const p = projectToSkyDome(star.r, star.theta, shipTheta, width, height);
    if (!p.visible) continue;
    const tw = 0.45 + 0.55 * Math.sin(state.time * 2.2 + star.twinkleOffset);
    ctx.fillStyle = palette.text;
    ctx.globalAlpha = alpha * tw * 0.65;
    ctx.beginPath();
    ctx.arc(p.x, p.y, star.size, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Rotating Sky Dome Meridian & Altitude Grid (makes sky rotation unmistakable)
  ctx.strokeStyle = palette.brand;
  ctx.lineWidth = 1.1;
  ctx.globalAlpha = alpha * 0.16;

  // Altitude dome rings
  for (const altR of [170, 250, 330, 405]) {
    ctx.beginPath();
    let started = false;
    for (let deg = -96; deg <= 96; deg += 8) {
      const th = shipTheta + (deg * Math.PI) / 180;
      const p = projectToSkyDome(altR, th, shipTheta, width, height);
      if (!started) {
        ctx.moveTo(p.x, p.y);
        started = true;
      } else {
        ctx.lineTo(p.x, p.y);
      }
    }
    ctx.stroke();
  }

  // Rotating meridian arcs fixed to planet sky longitude
  for (let m = 0; m < 16; m++) {
    const worldTheta = (m / 16) * Math.PI * 2 - Math.PI;
    const rel = Math.abs(shortestAngleDiff(shipTheta, worldTheta));
    if (rel > (102 * Math.PI) / 180) continue;
    ctx.beginPath();
    let started = false;
    for (let r = PLANET_RADIUS + 20; r <= MAX_ORBIT_RADIUS + 10; r += 32) {
      const p = projectToSkyDome(r, worldTheta, shipTheta, width, height);
      if (!started) {
        ctx.moveTo(p.x, p.y);
        started = true;
      } else {
        ctx.lineTo(p.x, p.y);
      }
    }
    ctx.stroke();
  }
  ctx.globalAlpha = alpha;

  // 3. Orbital Bunker Shield Cells on the Low Horizon
  for (const bunker of state.bunkers) {
    for (const cell of bunker.cells) {
      if (!cell.alive) continue;
      const p = projectToSkyDome(cell.r, cell.theta, shipTheta, width, height);
      if (!p.visible) continue;
      const w = 15 * p.scale;
      const h = 7 * p.scale;
      ctx.fillStyle = cell.hp > 1 ? palette.success : palette.warning;
      ctx.globalAlpha = alpha * (cell.hp > 1 ? 0.82 : 0.52);
      ctx.fillRect(p.x - w / 2, p.y - h / 2, w, h);
    }
  }
  ctx.globalAlpha = alpha;

  // 4. Destroyable Gravitational Deflectors in the Sky Dome
  const dampened = state.deflectors.dampenerTimer > 0;
  for (const d of state.deflectors.deflectors) {
    if (!d.alive) continue;
    const p = projectToSkyDome(d.r, d.theta, shipTheta, width, height);
    if (!p.visible) continue;
    const baseColor = d.polarity > 0 ? palette.gravity : palette.portal;
    const coreR = d.coreRadius * p.scale * 0.9;

    ctx.save();
    ctx.translate(p.x, p.y);
    for (let i = 0; i < 3; i++) {
      const phase = ((d.pulsePhase * 0.25 + i / 3) % 1 + 1) % 1;
      const frac = d.polarity > 0 ? 1 - phase : phase;
      const rr = coreR + frac * coreR * 3.1;
      ctx.strokeStyle = baseColor;
      ctx.globalAlpha = alpha * (dampened ? 0.08 : (1 - frac) * 0.45);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, rr, rr * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.globalAlpha = alpha * (dampened ? 0.45 : 1);
    ctx.fillStyle = d.hitFlash > 0 ? '#ffffff' : baseColor;
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 0.72, 0, Math.PI * 2);
    ctx.fill();

    // HP ring
    const hpFrac = d.hp / Math.max(1, d.maxHp);
    ctx.strokeStyle = d.reactive ? palette.accent : '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, coreR + 3, -Math.PI / 2, -Math.PI / 2 + hpFrac * Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Curved Trajectory Preview climbing into the rotating sky
  const guideMode = state.getActiveAimGuideMode();
  if (guideMode !== 'none' && state.phase === 'playing') {
    const steps = guideMode === 'full' ? 28 : 12;
    const pts = predictShotTrajectory(state.ship.theta, state.ship.omega, state.deflectors, {
      steps,
      tangentialFactor: state.difficulty.tangentialFactor,
    });
    ctx.save();
    ctx.strokeStyle = palette.ball;
    ctx.globalAlpha = alpha * 0.55;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    let started = false;
    for (const pt of pts) {
      const pol = cartesianToPolar(pt.x, pt.y);
      const proj = projectToSkyDome(pol.r, pol.theta, shipTheta, width, height);
      if (!proj.visible) continue;
      if (!started) {
        ctx.moveTo(proj.x, proj.y);
        started = true;
      } else {
        ctx.lineTo(proj.x, proj.y);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  // 6. Approaching Invaders (sorted far-to-near so closer invaders draw in front)
  const visibleInvaders = [];
  let leftEdgeThreat = false;
  let rightEdgeThreat = false;

  for (const inv of state.formation.invaders) {
    if (!inv.alive) continue;
    const proj = projectToSkyDome(inv.r, inv.theta, shipTheta, width, height);
    if (proj.visible) {
      visibleInvaders.push({ inv, proj });
    } else if (proj.altitude < 0.45) {
      if (proj.horizonEdge < 0) leftEdgeThreat = true;
      else rightEdgeThreat = true;
    }
  }

  visibleInvaders.sort((a, b) => b.inv.r - a.inv.r);
  for (const { inv, proj } of visibleInvaders) {
    const col = palette[inv.token] || palette.brick1;
    const rad = inv.radius * proj.scale * 0.85;
    drawInvaderGlyph(
      ctx,
      proj.x,
      proj.y,
      rad,
      inv.type,
      col,
      state.formation.animPhase,
      inv.hitFlash,
      0
    );
  }

  // 7. Orbital UFO Overhead
  if (state.ufo && state.ufo.alive) {
    const proj = projectToSkyDome(state.ufo.r, state.ufo.theta, shipTheta, width, height);
    if (proj.visible) {
      ctx.save();
      ctx.translate(proj.x, proj.y);
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.ellipse(0, 0, 20 * proj.scale, 8 * proj.scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 8. Powerup Drops descending from the sky
  for (const drop of state.drops) {
    if (!drop.alive) continue;
    const proj = projectToSkyDome(drop.r, drop.theta, shipTheta, width, height);
    if (!proj.visible) continue;
    const col = palette[drop.token] || palette.accent;
    const rad = drop.radius * proj.scale * 0.85;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.canvas;
    ctx.font = `bold ${Math.max(10, Math.round(rad))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(drop.glyph, proj.x, proj.y);
  }

  // 9. Player Laser Bolts curving upward into the sky
  for (const shot of state.playerShots) {
    if (!shot.alive) continue;
    const col = shot.isSlingshot ? palette.accent : palette.ball;
    if (shot.trail.length > 1) {
      ctx.strokeStyle = col;
      ctx.lineWidth = shot.isSlingshot ? 3.2 : 2.2;
      ctx.globalAlpha = alpha * 0.6;
      ctx.beginPath();
      let started = false;
      for (const pt of shot.trail) {
        const pol = cartesianToPolar(pt.x, pt.y);
        const proj = projectToSkyDome(pol.r, pol.theta, shipTheta, width, height);
        if (!proj.visible) continue;
        if (!started) {
          ctx.moveTo(proj.x, proj.y);
          started = true;
        } else {
          ctx.lineTo(proj.x, proj.y);
        }
      }
      ctx.stroke();
      ctx.globalAlpha = alpha;
    }
    const pol = cartesianToPolar(shot.x, shot.y);
    const proj = projectToSkyDome(pol.r, pol.theta, shipTheta, width, height);
    if (proj.visible) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, Math.max(2.5, shot.radius * proj.scale * 0.7), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 10. Enemy Plasma Bolts descending toward the cockpit
  ctx.fillStyle = palette.danger;
  for (const bolt of state.enemyBolts) {
    if (!bolt.alive) continue;
    const pol = cartesianToPolar(bolt.x, bolt.y);
    const proj = projectToSkyDome(pol.r, pol.theta, shipTheta, width, height);
    if (!proj.visible) continue;
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, Math.max(3, bolt.radius * proj.scale * 0.85), 0, Math.PI * 2);
    ctx.fill();
  }

  // 11. Particles & Callouts projected into sky
  for (const p of effects.particles) {
    const pol = cartesianToPolar(p.x, p.y);
    const proj = projectToSkyDome(pol.r, pol.theta, shipTheta, width, height);
    if (!proj.visible) continue;
    ctx.fillStyle = p.color;
    ctx.globalAlpha = alpha * Math.max(0, p.life / p.maxLife);
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, Math.max(1.5, p.size * proj.scale * 0.7), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = alpha;
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const c of effects.callouts) {
    const pol = cartesianToPolar(c.x, c.y);
    const proj = projectToSkyDome(pol.r, pol.theta, shipTheta, width, height);
    if (!proj.visible) continue;
    ctx.fillStyle = c.color;
    ctx.globalAlpha = alpha * Math.min(1, c.life / 0.4);
    ctx.fillText(c.text, proj.x, proj.y);
  }
  ctx.globalAlpha = alpha;

  // 12. Curved Planetary Surface Horizon & Cockpit Turret
  const horizonGrad = ctx.createLinearGradient(0, height * 0.82, 0, height);
  horizonGrad.addColorStop(0, palette.surface2);
  horizonGrad.addColorStop(1, palette.canvas);
  ctx.fillStyle = horizonGrad;
  ctx.beginPath();
  ctx.ellipse(width * 0.5, height * 1.18, width * 0.76, height * 0.34, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = palette.brand;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(width * 0.5, height * 1.18, width * 0.76, height * 0.34, 0, Math.PI, Math.PI * 2);
  ctx.stroke();

  // Dynamic accuracy spread brackets at center turret aim
  const spreadPx = 14 + (state.ship.spreadAngle || 0.01) * 520;
  const reticleY = height * 0.52;
  ctx.strokeStyle = state.ship.braking ? palette.success : palette.paddle;
  ctx.lineWidth = 2;
  ctx.globalAlpha = alpha * 0.75;
  ctx.beginPath();
  ctx.moveTo(width * 0.5 - spreadPx, reticleY - 12);
  ctx.lineTo(width * 0.5 - spreadPx, reticleY + 12);
  ctx.moveTo(width * 0.5 + spreadPx, reticleY - 12);
  ctx.lineTo(width * 0.5 + spreadPx, reticleY + 12);
  ctx.stroke();

  // Turret barrel silhouette at bottom center
  ctx.globalAlpha = alpha;
  ctx.fillStyle = palette.paddle;
  ctx.beginPath();
  ctx.moveTo(width * 0.5, height * 0.79);
  ctx.lineTo(width * 0.5 + 22, height * 0.94);
  ctx.lineTo(width * 0.5 - 22, height * 0.94);
  ctx.closePath();
  ctx.fill();

  if (state.ship.shieldActive) {
    ctx.strokeStyle = palette.success;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.88, 36, Math.PI, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  // 13. Unbanked Peripheral Threat Arrows & 360° Polar Mini-Radar
  ctx.save();
  ctx.globalAlpha = alpha;
  if (leftEdgeThreat) {
    ctx.fillStyle = palette.danger;
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText('◀ THREAT', 18, height * 0.52);
  }
  if (rightEdgeThreat) {
    ctx.fillStyle = palette.danger;
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('THREAT ▶', width - 18, height * 0.52);
  }
  drawPolarMiniRadar(ctx, state, palette, width - 66, height - 66, 48);
  ctx.restore();
}

function drawPolarMiniRadar(ctx, state, palette, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);

  ctx.fillStyle = palette.canvas;
  ctx.globalAlpha = 0.78;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  // FOV wedge pointing straight UP (player is always facing up on radar)
  ctx.fillStyle = palette.brand;
  ctx.globalAlpha = 0.14;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, -Math.PI / 2 - 1.45, -Math.PI / 2 + 1.45);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  const scale = (r - 4) / MAX_ORBIT_RADIUS;
  const rot = -state.ship.theta - Math.PI / 2;

  // Deflectors on radar
  for (const d of state.deflectors.deflectors) {
    if (!d.alive) continue;
    const a = d.theta + rot;
    ctx.fillStyle = d.polarity > 0 ? palette.gravity : palette.portal;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * d.r * scale, Math.sin(a) * d.r * scale, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Invaders on radar
  for (const inv of state.formation.invaders) {
    if (!inv.alive) continue;
    const a = inv.theta + rot;
    ctx.fillStyle = palette[inv.token] || palette.brick1;
    ctx.fillRect(Math.cos(a) * inv.r * scale - 1.5, Math.sin(a) * inv.r * scale - 1.5, 3, 3);
  }

  // Planet center + player dot at top of planet circle
  ctx.fillStyle = palette.paddle;
  ctx.beginPath();
  ctx.arc(0, -PLANET_RADIUS * scale, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

