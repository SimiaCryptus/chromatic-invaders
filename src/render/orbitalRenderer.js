/**
 * Top-Down 360° Orbital Renderer for Planetary Defender mode.
 */

import {
  PLANET_RADIUS,
  DANGER_RADIUS,
  MAX_ORBIT_RADIUS,
  polarToCartesian,
  predictShotTrajectory,
} from '../engine/polarPhysics.js';

export function drawInvaderGlyph(
  ctx,
  x,
  y,
  radius,
  type,
  color,
  animPhase,
  hitFlash,
  rotation = 0
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);

  const pulse = 1 + Math.sin(animPhase) * 0.06;
  ctx.scale(pulse, pulse);

  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : color;
  ctx.strokeStyle = hitFlash > 0 ? '#ffffff' : color;
  ctx.lineWidth = 1.8;

  if (type === 'armored') {
    // Hexagonal heavy shield hull
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius * 0.85;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.stroke();
  } else if (type === 'weaver') {
    // Diamond gravity-weaver with orbiting prongs
    ctx.beginPath();
    ctx.moveTo(0, -radius * 1.05);
    ctx.lineTo(radius * 0.95, 0);
    ctx.lineTo(0, radius * 1.05);
    ctx.lineTo(-radius * 0.95, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();
  } else if (type === 'prism') {
    // Faceted prism crystal
    ctx.beginPath();
    ctx.moveTo(0, -radius * 1.1);
    ctx.lineTo(radius * 0.9, radius * 0.4);
    ctx.lineTo(0, radius * 0.95);
    ctx.lineTo(-radius * 0.9, radius * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else if (type === 'nova') {
    // 8-point star core
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + animPhase * 0.15;
      const r = i % 2 === 0 ? radius * 1.08 : radius * 0.52;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (type === 'striker') {
    // Swept chevron striker
    ctx.beginPath();
    ctx.moveTo(0, radius * 0.95);
    ctx.lineTo(radius * 1.05, -radius * 0.65);
    ctx.lineTo(0, -radius * 0.2);
    ctx.lineTo(-radius * 1.05, -radius * 0.65);
    ctx.closePath();
    ctx.fill();
  } else {
    // Classic crab-silhouette scout drone
    const wing = Math.sin(animPhase * 2) * 2.5;
    ctx.beginPath();
    ctx.roundRect(-radius * 0.78, -radius * 0.55, radius * 1.56, radius * 0.95, 4);
    ctx.fill();
    ctx.fillRect(-radius * 1.05, -radius * 0.1 + wing, radius * 0.35, radius * 0.55);
    ctx.fillRect(radius * 0.7, -radius * 0.1 - wing, radius * 0.35, radius * 0.55);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(-radius * 0.38, -radius * 0.25, radius * 0.24, radius * 0.24);
    ctx.fillRect(radius * 0.14, -radius * 0.25, radius * 0.24, radius * 0.24);
  }

  ctx.restore();
}

export function renderOrbitalView(ctx, state, palette, effects, width, height, alpha = 1) {
  if (alpha <= 0.005) return;

  const cx = width * 0.5;
  const cy = height * 0.5;
  const fitRadius = Math.min(width, height) * 0.47;
  const worldScale = fitRadius / MAX_ORBIT_RADIUS;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.scale(worldScale, worldScale);

  // 1. Subtle polar radar grid
  ctx.strokeStyle = palette.border;
  ctx.globalAlpha = alpha * 0.16;
  ctx.lineWidth = 1;
  for (const r of [165, 245, 325, 405]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * PLANET_RADIUS, Math.sin(a) * PLANET_RADIUS);
    ctx.lineTo(Math.cos(a) * MAX_ORBIT_RADIUS, Math.sin(a) * MAX_ORBIT_RADIUS);
    ctx.stroke();
  }
  ctx.globalAlpha = alpha;

  // 2. Danger atmosphere ring
  const dangerProx = state.formation.getDangerProximity(DANGER_RADIUS, MAX_ORBIT_RADIUS);
  ctx.save();
  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = dangerProx > 0.6 ? palette.danger : palette.warning;
  ctx.globalAlpha = alpha * (0.24 + dangerProx * 0.55);
  ctx.lineWidth = dangerProx > 0.6 ? 2.4 : 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, DANGER_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 3. Central Planet
  const planetGrad = ctx.createRadialGradient(-22, -22, 12, 0, 0, PLANET_RADIUS);
  planetGrad.addColorStop(0, palette.surface2);
  planetGrad.addColorStop(0.7, palette.surface1);
  planetGrad.addColorStop(1, palette.canvas);
  ctx.fillStyle = planetGrad;
  ctx.beginPath();
  ctx.arc(0, 0, PLANET_RADIUS, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = palette.brand;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, PLANET_RADIUS, 0, Math.PI * 2);
  ctx.stroke();

  // Planet longitude hint lines
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, PLANET_RADIUS - 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = palette.brand;
  ctx.globalAlpha = alpha * 0.22;
  ctx.lineWidth = 1.2;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.ellipse(
      0,
      0,
      Math.max(10, Math.abs(i) * 28 + 18),
      PLANET_RADIUS,
      state.time * 0.08,
      0,
      Math.PI * 2
    );
    ctx.stroke();
  }
  ctx.restore();

  // 4. Orbital Bunker Shield Arcs
  for (const bunker of state.bunkers) {
    for (const cell of bunker.cells) {
      if (!cell.alive) continue;
      ctx.strokeStyle = cell.hp > 1 ? palette.success : palette.warning;
      ctx.globalAlpha = alpha * (cell.hp > 1 ? 0.88 : 0.58);
      ctx.lineWidth = cell.thickness - 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, cell.r, cell.theta - cell.cellSpan * 0.44, cell.theta + cell.cellSpan * 0.44);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = alpha;

  // 5. Destroyable Gravitational Deflectors
  const dampened = state.deflectors.dampenerTimer > 0;
  for (const d of state.deflectors.deflectors) {
    if (!d.alive) continue;
    const baseColor = d.polarity > 0 ? palette.gravity : palette.portal;
    ctx.save();
    ctx.translate(d.x, d.y);

    // Animated concentric lensing ripples
    const rippleCount = 3;
    for (let i = 0; i < rippleCount; i++) {
      const phase = (((d.pulsePhase * 0.25 + i / rippleCount) % 1) + 1) % 1;
      const frac = d.polarity > 0 ? 1 - phase : phase;
      const rr = d.coreRadius + frac * (d.influenceRadius * 0.58);
      ctx.strokeStyle = baseColor;
      ctx.globalAlpha = alpha * (dampened ? 0.1 : (1 - frac) * 0.45);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Core crystal
    ctx.globalAlpha = alpha * (dampened ? 0.45 : 1);
    ctx.fillStyle = d.hitFlash > 0 ? '#ffffff' : baseColor;
    ctx.beginPath();
    ctx.arc(0, 0, d.coreRadius * 0.72, 0, Math.PI * 2);
    ctx.fill();

    // Polarity symbol (+ pull / - push)
    ctx.strokeStyle = palette.canvas;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.lineTo(5, 0);
    if (d.polarity > 0) {
      ctx.moveTo(0, -5);
      ctx.lineTo(0, 5);
    }
    ctx.stroke();

    // HP segmented fracture ring around core
    const hpFrac = d.hp / Math.max(1, d.maxHp);
    ctx.strokeStyle = d.reactive ? palette.accent : '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, d.coreRadius + 3, -Math.PI / 2, -Math.PI / 2 + hpFrac * Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 6. Curved Trajectory Aim Preview (pedagogical / Stabilizer Gyro)
  const guideMode = state.getActiveAimGuideMode();
  if (guideMode !== 'none' && state.phase === 'playing') {
    const steps = guideMode === 'full' ? 28 : 12;
    const pts = predictShotTrajectory(state.ship.theta, state.ship.omega, state.deflectors, {
      steps,
      tangentialFactor: state.difficulty.tangentialFactor,
    });
    if (pts.length > 1) {
      ctx.save();
      ctx.strokeStyle = palette.ball;
      ctx.globalAlpha = alpha * 0.48;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  // 7. Dynamic Accuracy / Dispersion Cone & Player Orbital Ship
  const shipPos = polarToCartesian(PLANET_RADIUS, state.ship.theta);
  ctx.save();
  ctx.translate(shipPos.x, shipPos.y);
  ctx.rotate(state.ship.theta + Math.PI / 2);

  // Aim dispersion cone
  const spread = state.ship.spreadAngle || 0.01;
  ctx.fillStyle = state.ship.braking ? palette.success : palette.paddle;
  ctx.globalAlpha = alpha * 0.14;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.arc(0, -14, 72, -Math.PI / 2 - spread, -Math.PI / 2 + spread);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = alpha;

  // Ship hull (flashes when invulnerable)
  const blink = state.invulnerableTimer > 0 && Math.floor(state.time * 16) % 2 === 0;
  if (!blink) {
    ctx.fillStyle = palette.paddle;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(13, 8);
    ctx.lineTo(4, 4);
    ctx.lineTo(0, 9);
    ctx.lineTo(-4, 4);
    ctx.lineTo(-13, 8);
    ctx.closePath();
    ctx.fill();

    // Cockpit glow
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.arc(0, -4, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Phase shield bubble
  if (state.ship.shieldActive) {
    ctx.strokeStyle = palette.success;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -2, 21, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // 8. Invaders
  for (const inv of state.formation.invaders) {
    if (!inv.alive) continue;
    const col = palette[inv.token] || palette.brick1;
    // Rotate invaders so they face inward toward the planet
    drawInvaderGlyph(
      ctx,
      inv.x,
      inv.y,
      inv.radius,
      inv.type,
      col,
      state.formation.animPhase,
      inv.hitFlash,
      inv.theta - Math.PI / 2
    );
    if (inv.maxHp > 1 && inv.hp > 1) {
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = alpha * 0.55;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(inv.x, inv.y, inv.radius + 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = alpha;
    }
  }

  // 9. Orbital UFO
  if (state.ufo && state.ufo.alive) {
    ctx.save();
    ctx.translate(state.ufo.x, state.ufo.y);
    ctx.rotate(state.ufo.theta + Math.PI / 2);
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.ellipse(0, 0, 19, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, -4, 9, 5, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 10. Powerup drops
  for (const drop of state.drops) {
    if (!drop.alive) continue;
    const col = palette[drop.token] || palette.accent;
    ctx.save();
    ctx.translate(drop.x, drop.y);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, 0, drop.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.canvas;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(drop.glyph, 0, 0.5);
    ctx.restore();
  }

  // 11. Player Laser Bolts & Curved Trails
  for (const shot of state.playerShots) {
    if (!shot.alive) continue;
    const col = shot.isSlingshot ? palette.accent : palette.ball;
    if (shot.trail.length > 1) {
      ctx.strokeStyle = col;
      ctx.lineWidth = shot.isSlingshot ? 3.2 : 2.2;
      ctx.globalAlpha = alpha * 0.55;
      ctx.beginPath();
      ctx.moveTo(shot.trail[0].x, shot.trail[0].y);
      for (let i = 1; i < shot.trail.length; i++) {
        ctx.lineTo(shot.trail[i].x, shot.trail[i].y);
      }
      ctx.stroke();
      ctx.globalAlpha = alpha;
    }
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(shot.x, shot.y, shot.radius + (shot.isSlingshot ? 1 : 0), 0, Math.PI * 2);
    ctx.fill();
  }

  // 12. Enemy Bolts
  ctx.fillStyle = palette.danger;
  for (const bolt of state.enemyBolts) {
    if (!bolt.alive) continue;
    ctx.beginPath();
    ctx.arc(bolt.x, bolt.y, bolt.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // 13. Shockwave Rings & Particles
  for (const ring of effects.rings) {
    ctx.strokeStyle = ring.color;
    ctx.globalAlpha = alpha * Math.max(0, ring.life / ring.maxLife);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const p of effects.particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = alpha * Math.max(0, p.life / p.maxLife);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }

  // 14. Floating Style Callouts
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const c of effects.callouts) {
    ctx.fillStyle = c.color;
    ctx.globalAlpha = alpha * Math.min(1, c.life / 0.4);
    ctx.fillText(c.text, c.x, c.y);
  }

  ctx.restore();
}
