/**
 * Master Canvas Renderer for Chromatic Invaders.
 *
 * Orchestrates:
 *  - Planetary Defender mode: seamless Orbital <-> 1st-Person crossfade
 *  - Classic Arcade mode: traditional flat 2D Space Invaders with Chromatic styling
 */

import { CLASSIC_WIDTH, CLASSIC_HEIGHT } from '../game/state.js';
import { renderOrbitalView, drawInvaderGlyph } from './orbitalRenderer.js';
import { renderFirstPersonView } from './firstPersonRenderer.js';

const BG_STARS = Array.from({ length: 70 }, (_, i) => {
  const s1 = Math.sin(i * 91.7 + 12.3) * 43758.5453;
  const s2 = Math.sin(i * 213.3 + 47.9) * 43758.5453;
  return {
    u: s1 - Math.floor(s1),
    v: s2 - Math.floor(s2),
    size: 0.9 + (i % 3) * 0.55,
  };
});

export class Renderer {
  constructor(canvas, effects) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.effects = effects;
    this.width = 960;
    this.height = 640;
    this.dpr = 1;
    this.reducedMotion = false;
  }

  setReducedMotion(flag) {
    this.reducedMotion = Boolean(flag);
    this.effects.setReducedMotion(flag);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || 960));
    const h = Math.max(260, Math.round(rect.height || 640));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
  }

  render(state, palette) {
    const ctx = this.ctx;
    const { width, height, dpr } = this;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background fill
    ctx.fillStyle = palette.canvas;
    ctx.fillRect(0, 0, width, height);

    // Ambient starfield (for Orbital & Classic views)
    const fpvAlpha = state.mode === 'planetary' ? state.cameraBlend : 0;
    if (fpvAlpha < 0.98) {
      ctx.fillStyle = palette.text;
      for (const s of BG_STARS) {
        ctx.globalAlpha = (1 - fpvAlpha) * 0.28;
        ctx.fillRect(s.u * width, s.v * height, s.size, s.size);
      }
      ctx.globalAlpha = 1;
    }

    // Screen shake offset
    const { dx, dy } = this.effects.getShakeOffset();
    ctx.translate(dx, dy);

    if (state.mode === 'classic') {
      this._renderClassic(ctx, state, palette, width, height);
    } else {
      const orbitalAlpha = 1 - fpvAlpha;
      if (orbitalAlpha > 0.01) {
        renderOrbitalView(ctx, state, palette, this.effects, width, height, orbitalAlpha);
      }
      if (fpvAlpha > 0.01) {
        renderFirstPersonView(ctx, state, palette, this.effects, width, height, fpvAlpha, {
          reducedMotion: this.reducedMotion,
        });
      }
    }

    // Active powerup pills along bottom-left of canvas
    this._renderPowerupPills(ctx, state, palette, height);

    ctx.restore();
  }

  _renderClassic(ctx, state, palette, width, height) {
    const scale = Math.min(width / CLASSIC_WIDTH, height / CLASSIC_HEIGHT);
    const ox = (width - CLASSIC_WIDTH * scale) * 0.5;
    const oy = (height - CLASSIC_HEIGHT * scale) * 0.5;

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    // Danger line
    ctx.strokeStyle = palette.danger;
    ctx.globalAlpha = 0.28;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(20, 522);
    ctx.lineTo(CLASSIC_WIDTH - 20, 522);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Bunkers
    for (const bunker of state.bunkers) {
      for (const cell of bunker.cells) {
        if (!cell.alive) continue;
        ctx.fillStyle = cell.hp > 1 ? palette.success : palette.warning;
        ctx.fillRect(cell.x - cell.size / 2, cell.y - cell.size / 2, cell.size - 1, cell.size - 1);
      }
    }

    // Deflectors
    for (const d of state.deflectors.deflectors) {
      if (!d.alive) continue;
      const col = d.polarity > 0 ? palette.gravity : palette.portal;
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.coreRadius * 2.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = d.hitFlash > 0 ? '#ffffff' : col;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.coreRadius * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }

    // Invaders
    for (const inv of state.formation.invaders) {
      if (!inv.alive) continue;
      drawInvaderGlyph(
        ctx,
        inv.x,
        inv.y,
        inv.radius,
        inv.type,
        palette[inv.token] || palette.brick1,
        state.formation.animPhase,
        inv.hitFlash,
        0
      );
    }

    // UFO
    if (state.ufo && state.ufo.alive) {
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.ellipse(state.ufo.x, state.ufo.y, 22, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Powerup drops
    for (const drop of state.drops) {
      if (!drop.alive) continue;
      ctx.fillStyle = palette[drop.token] || palette.accent;
      ctx.beginPath();
      ctx.arc(drop.x, drop.y, drop.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette.canvas;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(drop.glyph, drop.x, drop.y);
    }

    // Player ship
    ctx.fillStyle = palette.paddle;
    ctx.beginPath();
    ctx.moveTo(state.ship.x, state.ship.y - 16);
    ctx.lineTo(state.ship.x + 18, state.ship.y + 10);
    ctx.lineTo(state.ship.x - 18, state.ship.y + 10);
    ctx.closePath();
    ctx.fill();

    // Shots
    for (const shot of state.playerShots) {
      ctx.fillStyle = shot.isSlingshot ? palette.accent : palette.ball;
      ctx.beginPath();
      ctx.arc(shot.x, shot.y, shot.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = palette.danger;
    for (const bolt of state.enemyBolts) {
      ctx.beginPath();
      ctx.arc(bolt.x, bolt.y, bolt.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Effects
    for (const ring of this.effects.rings) {
      ctx.strokeStyle = ring.color;
      ctx.globalAlpha = Math.max(0, ring.life / ring.maxLife);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of this.effects.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const c of this.effects.callouts) {
      ctx.fillStyle = c.color;
      ctx.globalAlpha = Math.min(1, c.life / 0.4);
      ctx.fillText(c.text, c.x, c.y);
    }
    ctx.restore();
  }

  _renderPowerupPills(ctx, state, palette, height) {
    const active = state.getActivePowerupList();
    if (active.length === 0) return;

    ctx.save();
    ctx.font = '700 11px system-ui, sans-serif';
    let x = 14;
    const y = height - 22;
    for (const p of active) {
      const text = Number.isFinite(p.remaining)
        ? `${p.label} ${p.remaining.toFixed(1)}s`
        : p.label;
      const w = ctx.measureText(text).width + 16;
      ctx.fillStyle = palette.surface1;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.roundRect(x, y - 12, w, 20, 10);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = palette.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + 8, y - 2);
      x += w + 8;
    }
    ctx.restore();
  }
}

